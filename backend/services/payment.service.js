const orderRepository = require("../repository/order.repository");
const paymentRepository = require("../repository/payment.repository");
const bookingRepository = require("../repository/booking.repository");
const orderService = require("./order.service");
const stripeService = require("./stripe.service");
const AppError = require("./utils/appError");
const { withTransaction } = require("../utils/transaction");

function toCents(amount) {
  const cents = Math.round(Number(amount) * 100);

  if (!Number.isSafeInteger(cents) || cents <= 0) {
    throw new AppError(
      "El importe del pedido no es válido para el pago.",
      409,
      "INVALID_ORDER_TOTAL"
    );
  }

  return cents;
}

class PaymentService {
  async createIntent(userId, orderId) {
    const order = await this.loadOrder(orderId);

    if (String(order.user_id) !== String(userId)) {
      throw new AppError(
        "No tienes permisos para pagar este pedido.",
        403,
        "FORBIDDEN"
      );
    }

    if (order.status === "paid") {
      throw new AppError(
        "El pedido ya está pagado.",
        409,
        "ORDER_ALREADY_PAID"
      );
    }

    if (order.status !== "pending") {
      throw new AppError(
        "El pedido no está pendiente de pago.",
        409,
        "ORDER_NOT_PENDING"
      );
    }

    const payment = await paymentRepository.findByOrderId(orderId);

    if (!payment) {
      throw new AppError(
        "No existe un pago asociado al pedido.",
        409,
        "PAYMENT_NOT_FOUND"
      );
    }

    if (payment.status === "paid") {
      throw new AppError(
        "El pago ya está confirmado. Confirma el pedido.",
        409,
        "PAYMENT_ALREADY_PAID"
      );
    }

    if (payment.status === "refunded") {
      throw new AppError(
        "El pago ya ha sido reembolsado.",
        409,
        "PAYMENT_REFUNDED"
      );
    }

    const amountCents = toCents(order.amount);

    if (payment.stripe_payment_intent_id) {
      const existing = await stripeService.retrievePaymentIntent(
        payment.stripe_payment_intent_id
      );

      if (existing.status === "canceled") {
        throw new AppError(
          "El intento de pago está cancelado. Crea un pedido nuevo.",
          409,
          "PAYMENT_INTENT_CANCELED"
        );
      }

      return this.intentResponse(order, payment, existing);
    }

    // Clave determinista: el mismo pedido siempre reutiliza el mismo
    // PaymentIntent, incluso ante retries o peticiones concurrentes.
    const idempotencyKey = `allersafe-order-${order._id}`;

    const intent = await stripeService.createPaymentIntent({
      amountCents,
      currency: stripeService.currency(),
      metadata: {
        order_id: String(order._id),
        user_id: String(userId)
      },
      idempotencyKey
    });

    const updated = await paymentRepository.attachStripeIntent(payment._id, {
      paymentIntentId: intent.id,
      idempotencyKey
    });

    if (!updated) {
      // Otra petición concurrente pudo guardar el intento antes.
      const current = await paymentRepository.findByOrderId(orderId);

      if (current?.stripe_payment_intent_id) {
        const existing = await stripeService.retrievePaymentIntent(
          current.stripe_payment_intent_id
        );
        return this.intentResponse(order, current, existing);
      }

      throw new AppError(
        "No se ha podido guardar el intento de pago.",
        500,
        "PAYMENT_INTENT_SAVE_FAILED"
      );
    }

    return this.intentResponse(order, updated, intent);
  }

  async confirm(userId, orderId) {
    const order = await this.loadOrder(orderId);

    if (String(order.user_id) !== String(userId)) {
      throw new AppError(
        "No tienes permisos para confirmar este pedido.",
        403,
        "FORBIDDEN"
      );
    }

    // Retry/doble clic después de un pago ya confirmado.
    if (order.status === "paid") {
      return orderService.getByIdForUser(orderId, userId);
    }

    if (order.status !== "pending") {
      throw new AppError(
        "El pedido no está pendiente de pago.",
        409,
        "ORDER_NOT_PENDING"
      );
    }

    const payment = await paymentRepository.findByOrderId(orderId);

    if (!payment) {
      throw new AppError(
        "No existe un pago asociado al pedido.",
        409,
        "PAYMENT_NOT_FOUND"
      );
    }

    if (!payment.stripe_payment_intent_id) {
      throw new AppError(
        "No hay un intento de pago para este pedido.",
        409,
        "PAYMENT_INTENT_NOT_FOUND"
      );
    }

    const intent = await stripeService.retrievePaymentIntent(
      payment.stripe_payment_intent_id
    );

    if (intent.status !== "succeeded") {
      if (intent.status === "canceled") {
        await paymentRepository
          .markFailed(payment._id, intent.id)
          .catch(() => {});
      }

      throw new AppError(
        "El pago no se ha completado en Stripe.",
        409,
        "PAYMENT_NOT_SUCCEEDED"
      );
    }

    this.assertIntentMatchesOrder(intent, order);

    await withTransaction(async (session) => {
      const currentOrder = await orderRepository.findById(orderId, { session });

      if (!currentOrder) {
        throw new AppError("Pedido no encontrado.", 404, "ORDER_NOT_FOUND");
      }

      if (currentOrder.status === "paid") return;

      if (currentOrder.status !== "pending") {
        throw new AppError(
          "El pedido ya no está pendiente de pago.",
          409,
          "ORDER_NOT_PENDING"
        );
      }

      const currentPayment = await paymentRepository.findByOrderId(orderId, {
        session
      });

      if (
        !currentPayment ||
        currentPayment.stripe_payment_intent_id !== intent.id
      ) {
        throw new AppError(
          "El pago no coincide con el pedido.",
          409,
          "PAYMENT_MISMATCH"
        );
      }

      const paid = await paymentRepository.markPaid(
        currentPayment._id,
        intent.id,
        { session }
      );

      if (!paid) {
        const check = await paymentRepository.findByOrderId(orderId, {
          session
        });

        if (
          !check ||
          check.stripe_payment_intent_id !== intent.id ||
          check.status !== "paid"
        ) {
          throw new AppError(
            "No se ha podido actualizar el pago.",
            409,
            "PAYMENT_STATE_CONFLICT"
          );
        }
      }

      await orderRepository.updateStatusById(orderId, "paid", { session });
      await bookingRepository.updateStatusByOrderId(orderId, "confirmed", {
        session
      });
    });

    return orderService.getByIdForUser(orderId, userId);
  }

  async loadOrder(orderId) {
    try {
      const order = await orderRepository.findById(orderId);

      if (!order) {
        throw new AppError("Pedido no encontrado.", 404, "ORDER_NOT_FOUND");
      }

      return order;
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error.name === "CastError") {
        throw new AppError("ID de pedido no válido.", 400, "INVALID_ID");
      }
      throw error;
    }
  }

  assertIntentMatchesOrder(intent, order) {
    if (intent.amount !== toCents(order.amount)) {
      throw new AppError(
        "El importe del pago no coincide con el pedido.",
        409,
        "PAYMENT_AMOUNT_MISMATCH"
      );
    }

    if (String(intent.currency).toLowerCase() !== stripeService.currency()) {
      throw new AppError(
        "La moneda del pago no coincide con el pedido.",
        409,
        "PAYMENT_CURRENCY_MISMATCH"
      );
    }

    const metadataOrderId = intent.metadata?.order_id;

    if (metadataOrderId && String(metadataOrderId) !== String(order._id)) {
      throw new AppError(
        "El pago no corresponde a este pedido.",
        409,
        "PAYMENT_MISMATCH"
      );
    }
  }

  intentResponse(order, payment, intent) {
    return {
      order_id: String(order._id),
      payment_id: String(payment._id),
      stripe_payment_intent_id: intent.id,
      client_secret: intent.client_secret,
      amount: order.amount,
      currency: intent.currency,
      status: intent.status
    };
  }
}

module.exports = new PaymentService();

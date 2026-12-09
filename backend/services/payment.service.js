const Stripe = require("stripe");

const AppError = require("./utils/appError");

let stripeClient = null;

class PaymentService {
  getStripeClient() {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new AppError(
        "Stripe no está configurado.",
        500,
        "STRIPE_NOT_CONFIGURED"
      );
    }

    if (!stripeClient) {
      stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
    }

    return stripeClient;
  }
   async createPaymentIntent({ order, payment, userId }) {
    const orderId = this.#validateOrderId(order._id);
    const amount = this.#getAmountInCents(order.amount);
    const idempotencyKey = this.#getOrAssignIdempotencyKey(payment, orderId);

    if (payment.stripe_payment_intent_id) {
      const intent = await this.#retrievePaymentIntent(
        payment.stripe_payment_intent_id
      );
      if (intent.status === "canceled") {
        throw new AppError(
          "El intento de pago está cancelado. Crea un pedido nuevo.",
          409,
          "PAYMENT_INTENT_CANCELED"
        );
      }

      this.#validateIntent(intent, order);
      return { intent, idempotencyKey };
    }

    let intent;
    try {
      intent = await this.getStripeClient().paymentIntents.create(
        {
          amount,
          currency: this.#currency(),
          automatic_payment_methods: { enabled: true },
          metadata: {
            order_id: String(order._id),
            user_id: String(userId)
          }
        },
        { idempotencyKey }
      );
    } catch (error) {
      throw this.#translateStripeError(error);
    }

    this.#validateIntent(intent, order);
    return { intent, idempotencyKey };
  }

  async confirmPayment({ order, payment }) {
    this.#validateOrderId(order._id);
    if (!payment.stripe_payment_intent_id) {
      throw new AppError(
        "No hay un intento de pago para este pedido.",
        409,
        "PAYMENT_INTENT_NOT_FOUND"
      );
    }

    const intent = await this.#retrievePaymentIntent(
      payment.stripe_payment_intent_id
    );
    this.#validateIntent(intent, order);
    return intent;
  }

  async cancelPaymentIntent({ order, payment }) {
    this.#validateOrderId(order._id);
    if (!payment.stripe_payment_intent_id) return null;

    const current = await this.#retrievePaymentIntent(
      payment.stripe_payment_intent_id
    );
    this.#validateIntent(current, order);

    if (
      current.status === "succeeded" ||
      current.status === "canceled" ||
      current.status === "processing"
    ) {
      return current;
    }

    try {
      const canceled = await this.getStripeClient().paymentIntents.cancel(
        current.id
      );
      this.#validateIntent(canceled, order);
      return canceled;
    } catch (error) {
      throw this.#translateStripeError(error);
    }
  }

  async #retrievePaymentIntent(paymentIntentId) {
    try {
      return await this.getStripeClient().paymentIntents.retrieve(
        paymentIntentId
      );
    } catch (error) {
      throw this.#translateStripeError(error);
    }
  }

  #currency() {
    return (process.env.STRIPE_CURRENCY || "eur").toLowerCase();
  }

  #getOrAssignIdempotencyKey(payment, orderId) {
    return payment.stripe_idempotency_key || `allersafe-order-${orderId}`;
  }

  #validateOrderId(orderId) {
    const value = String(orderId);
    if (!/^[a-f\d]{24}$/i.test(value)) {
      throw new AppError("ID de pedido no válido.", 400, "INVALID_ID");
    }
    return value;
  }

  #getAmountInCents(amount) {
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

  #validateIntent(intent, order) {
    if (intent.amount !== this.#getAmountInCents(order.amount)) {
      throw new AppError(
        "El importe del pago no coincide con el pedido.",
        409,
        "PAYMENT_AMOUNT_MISMATCH"
      );
    }

    if (String(intent.currency).toLowerCase() !== this.#currency()) {
      throw new AppError(
        "La moneda del pago no coincide con el pedido.",
        409,
        "PAYMENT_CURRENCY_MISMATCH"
      );
    }

    const metadataOrderId = intent.metadata?.order_id;
    if (
      metadataOrderId &&
      String(metadataOrderId) !== String(order._id)
    ) {
      throw new AppError(
        "El pago no corresponde a este pedido.",
        409,
        "PAYMENT_MISMATCH"
      );
    }
  }

  #translateStripeError(error) {
    if (error instanceof AppError) return error;

    if (error?.type === "StripeInvalidRequestError") {
      return new AppError(
        "Stripe ha rechazado la solicitud de pago.",
        400,
        "STRIPE_INVALID_REQUEST"
      );
    }

    if (error?.type === "StripeAuthenticationError") {
      return new AppError(
        "La configuración de Stripe no es válida.",
        500,
        "STRIPE_AUTH_ERROR"
      );
    }

    if (
      error?.type === "StripeConnectionError" ||
      error?.type === "StripeAPIError"
    ) {
      return new AppError(
        "No se ha podido contactar con Stripe. Reintenta en unos instantes.",
        502,
        "STRIPE_UNAVAILABLE"
      );
    }

    return new AppError(
      "No se ha podido procesar el pago con Stripe.",
      502,
      "STRIPE_ERROR"
    );
  }
}

module.exports = new PaymentService();

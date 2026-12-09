const cartRepository = require("../repository/cart.repository");
const cartItemRepository = require("../repository/cartItem.repository");
const orderRepository = require("../repository/order.repository");
const orderItemRepository = require("../repository/orderItem.repository");
const paymentRepository = require("../repository/payment.repository");
const bookingRepository = require("../repository/booking.repository");
const departureRepository = require("../repository/departure.repository");
const cartService = require("./cart.service");
const orderService = require("./order.service");
const paymentService = require("./payment.service");
const idempotencyService = require("./idempotency.service");
const { idempotencyKeySchema } = require("../schemas/cart.schema");
const AppError = require("./utils/appError");
const { withTransaction } = require("../utils/transaction");

function groupParticipants(items, participants) {
  const grouped = new Map();

  for (const participant of participants) {
    const departureId = participant.departure.toLowerCase();
    const list = grouped.get(departureId) ?? [];
    list.push(participant);
    grouped.set(departureId, list);
  }

  for (const item of items) {
    const departureId = String(item.departure._id).toLowerCase();
    const list = grouped.get(departureId);

    if (!list || list.length !== item.quantity) {
      throw new AppError(
        "Debes indicar los datos de cada plaza del carrito.",
        400,
        "PARTICIPANTS_MISMATCH"
      );
    }
  }

  if (grouped.size !== items.length) {
    throw new AppError(
      "Los participantes no coinciden con las salidas del carrito.",
      400,
      "PARTICIPANTS_MISMATCH"
    );
  }

  return grouped;
}

function validateCartItem(item, cartId) {
  if (String(item.cart) !== String(cartId)) {
    throw new AppError(
      "Hay un artículo que no pertenece al carrito.",
      409,
      "CART_ITEM_MISMATCH"
    );
  }

  if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
    throw new AppError(
      "La cantidad de un artículo del carrito no es válida.",
      409,
      "INVALID_CART_QUANTITY"
    );
  }

  const departure = item.departure;
  const event = departure?.event;
  if (
    !departure?._id ||
    !event?._id ||
    typeof event.name !== "string" ||
    !event.name.trim() ||
    typeof event.slug !== "string" ||
    !event.slug.trim()
  ) {
    throw new AppError(
      "Un artículo del carrito ya no tiene un producto válido asociado.",
      409,
      "INVALID_CART_PRODUCT"
    );
  }

  if (!Number.isFinite(departure.price) || departure.price < 0) {
    throw new AppError(
      "El precio actual de un artículo no es válido.",
      409,
      "INVALID_PRODUCT_PRICE"
    );
  }
}

class CheckoutService {
  #validateIdempotencyKey(key) {
    const parsed = idempotencyKeySchema.safeParse(key);
    if (!parsed.success) {
      throw new AppError(
        "La cabecera Idempotency-Key debe ser un UUID válido.",
        400,
        "INVALID_IDEMPOTENCY_KEY"
      );
    }

    return parsed.data;
  }

  async checkout(userId, payload, idempotencyKey, { method, path } = {}) {
    const key = this.#validateIdempotencyKey(idempotencyKey);
    await this.expirePendingBookings();

    return idempotencyService.execute({
      user: userId,
      key,
      scope: "checkout",
      method,
      path,
      payload,
      operation: async (session) => {
        const order = await this.#createCheckout(userId, payload, session);
        return {
          statusCode: 201,
          body: { success: true, data: order }
        };
      }
    });
  }

  async #createCheckout(userId, { version, participants }, session) {
    const cart = await cartRepository.findByUserId(userId, { session });

    if (!cart || String(cart.user) !== String(userId)) {
      throw new AppError("El carrito no existe.", 404, "CART_NOT_FOUND");
    }

    if (version !== undefined && cart.version !== version) {
      throw new AppError(
        "El carrito ha cambiado. Vuelve a cargarlo y reintenta.",
        409,
        "CART_VERSION_CONFLICT"
      );
    }

    const populated = await cartService.populate(cart, session);
    const items = populated.items ?? [];

    if (items.length === 0) {
      throw new AppError("No hay reservas en el carrito.", 400, "CART_EMPTY");
    }

    for (const item of items) {
      validateCartItem(item, cart._id);
    }

    const grouped = groupParticipants(items, participants);
    const amount = items.reduce(
      (total, item) => total + item.departure.price * item.quantity,
      0
    );

    if (!Number.isFinite(amount) || amount < 0) {
      throw new AppError(
        "No se ha podido calcular el total del pedido.",
        409,
        "INVALID_ORDER_TOTAL"
      );
    }

    // Bloqueo pesimista: reserva plazas al crear el checkout (pedido pendiente).
    // La confirmación de pago solo cambia estados; si el pedido expira, se liberan.
    for (const item of items) {
      const reserved = await departureRepository.reserveSpots(
        item.departure._id,
        item.quantity,
        { session }
      );
      if (!reserved) {
        throw new AppError(
          "No hay plazas disponibles o la salida ya no está disponible.",
          409,
          "DEPARTURE_NOT_AVAILABLE"
        );
      }
    }

    const order = await orderRepository.create(
      { user_id: userId, amount, status: "pending" },
      { session }
    );

    for (const item of items) {
      const departure = item.departure;
      const event = departure.event;
      const lineTotal = departure.price * item.quantity;
      const orderItem = await orderItemRepository.create(
        {
          order_id: order._id,
          event: event._id,
          event_name: event.name,
          event_slug: event.slug,
          departure: departure._id,
          start_datetime: departure.start_datetime,
          end_datetime: departure.end_datetime,
          unit_price: departure.price,
          quantity: item.quantity,
          line_total: lineTotal
        },
        { session }
      );

      const departureId = String(departure._id).toLowerCase();
      const bookings = grouped.get(departureId).map((participant) => ({
        user: userId,
        order: order._id,
        order_item_id: orderItem._id,
        event: event._id,
        departure: departure._id,
        amount: departure.price,
        status: "pending",
        participant: {
          first_name: participant.first_name,
          last_name: participant.last_name,
          email: participant.email,
          phone: participant.phone,
          allergies: participant.allergies,
          dietary_restrictions: participant.dietary_restrictions,
          notes: participant.notes
        }
      }));

      await bookingRepository.createMany(bookings, { session });
    }

    await paymentRepository.create(
      {
        order_id: order._id,
        user_id: userId,
        amount,
        status: "pending",
        method: "stripe",
        reference: ""
      },
      { session }
    );

    const deletedItems = await cartItemRepository.deleteByCart(cart._id, {
      session
    });
    if (deletedItems.deletedCount !== items.length) {
      throw new AppError(
        "El carrito ha cambiado durante el checkout.",
        409,
        "CART_CHANGED"
      );
    }

    const resetCart = await cartRepository.reset(cart._id, { session });
    if (!resetCart) {
      throw new AppError(
        "No se ha podido vaciar el carrito.",
        409,
        "CART_RESET_FAILED"
      );
    }

    return this.#getCheckoutResult(order, session);
  }

  async #getCheckoutResult(order, session = null) {
    const [orderItems, payment, bookings] = await Promise.all([
      orderItemRepository.findByOrderId(order._id, { session }),
      paymentRepository.findByOrderId(order._id, { session }),
      bookingRepository.findByOrderId(order._id, { session })
    ]);

    return {
      ...order.toObject(),
      items: orderItems.map((item) => item.toObject()),
      payment: payment ? payment.toObject() : null,
      bookings: bookings.map((booking) => booking.toObject())
    };
  }

  async createPaymentIntent(userId, orderId) {
    const order = await this.#loadOrder(orderId);
    this.#assertOrderOwner(order, userId);

    if (order.status === "paid") {
      throw new AppError("El pedido ya está pagado.", 409, "ORDER_ALREADY_PAID");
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

    const { intent, idempotencyKey } =
      await paymentService.createPaymentIntent({
        order,
        payment,
        userId
      });

    let updated = payment;
    if (!payment.stripe_payment_intent_id) {
      updated = await paymentRepository.attachStripeIntent(payment._id, {
        paymentIntentId: intent.id,
        idempotencyKey
      });

      if (!updated) {
        const current = await paymentRepository.findByOrderId(orderId);
        if (!current?.stripe_payment_intent_id) {
          throw new AppError(
            "No se ha podido guardar el intento de pago.",
            500,
            "PAYMENT_INTENT_SAVE_FAILED"
          );
        }
        updated = current;
        const currentIntent = await paymentService.confirmPayment({
          order,
          payment: current
        });
        return this.#paymentIntentResponse(order, updated, currentIntent);
      }
    }

    return this.#paymentIntentResponse(order, updated, intent);
  }

  async confirmPayment(userId, orderId) {
    const order = await this.#loadOrder(orderId);
    this.#assertOrderOwner(order, userId);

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

    const intent = await paymentService.confirmPayment({ order, payment });
    if (intent.status !== "succeeded") {
      if (intent.status === "canceled") {
        await paymentRepository.markFailed(payment._id, intent.id);
      }
      throw new AppError(
        "El pago no se ha completado en Stripe.",
        409,
        "PAYMENT_NOT_SUCCEEDED"
      );
    }

    await this.#completePayment(order, intent);
    return orderService.getByIdForUser(orderId, userId);
  }

  async #completePayment(order, intent) {
    await withTransaction(async (session) => {
      const currentOrder = await orderRepository.findById(order._id, { session });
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

      const currentPayment = await paymentRepository.findByOrderId(order._id, {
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
        const check = await paymentRepository.findByOrderId(order._id, {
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

      await orderRepository.updateStatusById(order._id, "paid", { session });
      await bookingRepository.updateStatusByOrderId(order._id, "confirmed", {
        session
      });
    });
  }

  async expirePendingBookings() {
    const expiresBefore = new Date(Date.now() - 15 * 60 * 1000);
    const orders = await orderRepository.findPendingCreatedBefore(expiresBefore);
    let expired = 0;

    for (const order of orders) {
      if (await this.#expirePendingOrder(order)) expired += 1;
    }

    return expired;
  }

  async #expirePendingOrder(order) {
    const payment = await paymentRepository.findByOrderId(order._id);
    if (payment?.status === "paid") {
      throw new AppError(
        "El pedido está pendiente aunque su pago ya consta como pagado.",
        409,
        "PAYMENT_STATE_CONFLICT"
      );
    }

    if (payment?.stripe_payment_intent_id) {
      const intent = await paymentService.cancelPaymentIntent({ order, payment });
      if (intent?.status === "succeeded") {
        await this.#completePayment(order, intent);
        return false;
      }
      if (intent?.status === "processing") return false;
    }

    return withTransaction(async (session) => {
      const currentOrder = await orderRepository.findById(order._id, { session });
      if (!currentOrder || currentOrder.status !== "pending") return false;

      const currentPayment = await paymentRepository.findByOrderId(order._id, {
        session
      });
      if (currentPayment?.status === "paid") {
        throw new AppError(
          "El pago se confirmó mientras se expiraba el pedido.",
          409,
          "PAYMENT_STATE_CONFLICT"
        );
      }

      const bookings = await bookingRepository.findPendingByOrderId(
        order._id,
        { session }
      );
      const spotsByDeparture = new Map();
      for (const booking of bookings) {
        const departureId = String(
          booking.departure?._id || booking.departure
        );
        spotsByDeparture.set(
          departureId,
          (spotsByDeparture.get(departureId) || 0) + 1
        );
      }

      await bookingRepository.updateStatusByOrderId(
        order._id,
        "cancelled",
        { session }
      );
      if (currentPayment?.status === "pending") {
        const failed = await paymentRepository.markFailedById(
          currentPayment._id,
          { session }
        );
        if (!failed) {
          throw new AppError(
            "No se ha podido actualizar el pago expirado.",
            409,
            "PAYMENT_STATE_CONFLICT"
          );
        }
      }
      const cancelled = await orderRepository.updateStatusById(
        order._id,
        "cancelled",
        { session }
      );
      if (!cancelled) {
        throw new AppError(
          "No se ha podido cancelar el pedido expirado.",
          409,
          "ORDER_STATE_CONFLICT"
        );
      }

      for (const [departureId, quantity] of spotsByDeparture) {
        const released = await departureRepository.releaseSpot(
          departureId,
          quantity,
          { session }
        );
        if (!released) {
          throw new AppError(
            "No se han podido liberar las plazas del pedido.",
            409,
            "BOOKING_SPOT_RELEASE_FAILED"
          );
        }
      }

      return true;
    });
  }

  async getBookings(userId) {
    await this.expirePendingBookings();
    return bookingRepository.findByUserId(userId);
  }

  async getDepartureBookings(departureId) {
    await this.expirePendingBookings();
    try {
      return await bookingRepository.findByDepartureId(departureId);
    } catch (error) {
      if (error.name === "CastError") {
        throw new AppError("ID de salida no válido.", 400, "INVALID_ID");
      }
      throw error;
    }
  }

  async getAllBookings() {
    await this.expirePendingBookings();
    return bookingRepository.findAll();
  }

  async updateBookingStatus(id, status) {
    try {
      const updated = await bookingRepository.updateStatusById(id, status);
      if (!updated) {
        throw new AppError("Reserva no encontrada.", 404, "BOOKING_NOT_FOUND");
      }
      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error.name === "CastError") {
        throw new AppError("ID de reserva no válido.", 400, "INVALID_ID");
      }
      throw error;
    }
  }

  async #loadOrder(orderId) {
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

  #assertOrderOwner(order, userId) {
    if (String(order.user_id) !== String(userId)) {
      throw new AppError(
        "No tienes permisos para pagar este pedido.",
        403,
        "FORBIDDEN"
      );
    }
  }

  #paymentIntentResponse(order, payment, intent) {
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

module.exports = new CheckoutService();

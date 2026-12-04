const cartRepository = require("../repository/cart.repository");
const cartItemRepository = require("../repository/cartItem.repository");
const orderRepository = require("../repository/order.repository");
const orderItemRepository = require("../repository/orderItem.repository");
const paymentRepository = require("../repository/payment.repository");
const bookingRepository = require("../repository/booking.repository");
const cartService = require("./cart.service");
const AppError = require("./utils/appError");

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
  async checkout(userId, { version, participants }, { session } = {}) {
    if (!session) {
      throw new AppError(
        "El checkout debe ejecutarse dentro de una transacción.",
        500,
        "TRANSACTION_REQUIRED"
      );
    }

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
      throw new AppError(
        "No hay reservas en el carrito.",
        400,
        "CART_EMPTY"
      );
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

    const order = await orderRepository.create(
      { user_id: userId, amount, status: "pending" },
      { session }
    );

    for (const item of items) {
      const departure = item.departure;
      const event = departure.event;
      const lineTotal = departure.price * item.quantity;

      // Snapshot del producto comprado: nombre, fechas y precio quedan
      // congelados aunque después se edite el evento o la salida.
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
        // La reserva queda pendiente hasta que Stripe confirme el cobro.
        status: "pending",
        participant: {
          first_name: participant.first_name,
          last_name: participant.last_name,
          allergies: participant.allergies,
          dietary_restrictions: participant.dietary_restrictions,
          notes: participant.notes
        }
      }));

      await bookingRepository.createMany(bookings, { session });
    }

    // El pedido queda pendiente de pago: Stripe se encarga de confirmar el
    // cobro y el endpoint /payments/:orderId/confirm completa el flujo.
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

    // Las plazas ya se reservaron al añadir los ítems al carrito; aquí solo
    // se vacía el carrito sin liberarlas.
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

    const orderItems = await orderItemRepository.findByOrderId(order._id, {
      session
    });
    const payment = await paymentRepository.findByOrderId(order._id, {
      session
    });
    const bookings = await bookingRepository.findByOrderId(order._id, {
      session
    });

    return {
      ...order.toObject(),
      items: orderItems.map((item) => item.toObject()),
      payment: payment ? payment.toObject() : null,
      bookings: bookings.map((booking) => booking.toObject())
    };
  }
}

module.exports = new CheckoutService();

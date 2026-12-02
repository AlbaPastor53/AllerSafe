const cartRepository = require("../repository/cart.repository");
const cartItemRepository = require("../repository/cartItem.repository");
const orderRepository = require("../repository/order.repository");
const orderItemRepository = require("../repository/orderItem.repository");
const paymentRepository = require("../repository/payment.repository");
const bookingRepository = require("../repository/booking.repository");
const cartService = require("./cart.service");
const orderService = require("./order.service");
const AppError = require("./utils/appError");
const { withTransaction } = require("../utils/transaction");

function groupParticipants(items, participants) {
  const grouped = new Map();

  for (const participant of participants) {
    const list = grouped.get(participant.departure) ?? [];
    list.push(participant);
    grouped.set(participant.departure, list);
  }

  for (const item of items) {
    const departureId = String(item.departure?._id ?? item.departure);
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

class CheckoutService {
  async checkout(userId, { version, participants }) {
    const orderId = await withTransaction(async (session) => {
      const cart = await cartRepository.findByUserId(userId, { session });

      if (!cart) {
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

      const grouped = groupParticipants(items, participants);
      const amount = items.reduce(
        (total, item) => total + item.departure.price * item.quantity,
        0
      );

      const order = await orderRepository.create(
        { user_id: userId, amount, status: "pending" },
        { session }
      );

      for (const item of items) {
        const departure = item.departure;
        const event = departure.event;

        if (!event) {
          throw new AppError(
            "La salida no tiene un evento asociado.",
            409,
            "DEPARTURE_WITHOUT_EVENT"
          );
        }

        const departureId = String(departure._id);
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

        const bookings = grouped.get(departureId).map((participant) => ({
          user: userId,
          order: order._id,
          order_item_id: orderItem._id,
          event: event._id,
          departure: departure._id,
          amount: departure.price,
          status: "confirmed",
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

      // Pago simulado: se registra como pagado para completar el flujo sin
      // pasarela real.
      await paymentRepository.create(
        {
          order_id: order._id,
          user_id: userId,
          amount,
          status: "paid",
          method: "simulated",
          reference: `SIM-${order._id}`
        },
        { session }
      );

      await orderRepository.updateStatusById(order._id, "paid", { session });

      // Las plazas ya se reservaron al añadir los ítems al carrito; aquí solo
      // se vacía el carrito sin liberarlas.
      await cartItemRepository.deleteByCart(cart._id, { session });
      await cartRepository.reset(cart._id, { session });

      return order._id;
    });

    return orderService.getByIdForUser(orderId, userId);
  }
}

module.exports = new CheckoutService();

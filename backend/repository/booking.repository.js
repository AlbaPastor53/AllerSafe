const Booking = require("../models/booking.model");

const BOOKING_POPULATE = [
  { path: "user", select: "name email" },
  { path: "order", select: "amount status created_at" },
  { path: "order_item_id", select: "unit_price quantity line_total" },
  { path: "event", select: "name slug" },
  {
    path: "departure",
    select: "start_datetime end_datetime price capacity booked_participants status"
  }
];

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class BookingRepository {
  async createMany(documents, { session = null } = {}) {
    if (session) {
      return Booking.create(documents, { session, ordered: true });
    }

    return Booking.create(documents);
  }

  async findById(id, { session = null } = {}) {
    return Booking.findOne({ _id: id }, null, withSession({}, session)).populate(
      BOOKING_POPULATE
    );
  }

  async findByUserId(userId, { session = null } = {}) {
    return Booking.find({ user: userId }, null, withSession({}, session))
      .sort({ created_at: -1 })
      .populate(BOOKING_POPULATE);
  }

  async findByDepartureId(departureId, { session = null } = {}) {
    return Booking.find(
      { departure: departureId },
      null,
      withSession({}, session)
    )
      .sort({ created_at: -1 })
      .populate(BOOKING_POPULATE);
  }

  async findAll({ session = null } = {}) {
    return Booking.find({}, null, withSession({}, session))
      .sort({ created_at: -1 })
      .populate(BOOKING_POPULATE);
  }

  async findPendingByOrderId(orderId, { session = null } = {}) {
    return Booking.find(
      { order: orderId, status: "pending" },
      null,
      withSession({}, session)
    );
  }

  async findByOrderId(orderId, { session = null } = {}) {
    return Booking.find({ order: orderId }, null, withSession({}, session))
      .sort({ _id: 1 })
      .populate(BOOKING_POPULATE);
  }

  async updateStatusById(id, status, { session = null } = {}) {
    return Booking.findOneAndUpdate(
      { _id: id },
      { status },
      withSession({ new: true, runValidators: true }, session)
    ).populate(BOOKING_POPULATE);
  }

  // Se usa al confirmar el pago: solo las reservas pendientes del pedido
  // pasan a confirmadas, sin tocar las que ya estuvieran en otro estado.
  async updateStatusByOrderId(orderId, status, { session = null } = {}) {
    return Booking.updateMany(
      { order: orderId, status: "pending" },
      { $set: { status } },
      withSession({}, session)
    );
  }
}

module.exports = new BookingRepository();

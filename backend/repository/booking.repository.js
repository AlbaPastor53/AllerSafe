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
      return Booking.create(documents, { session });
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

  async findAll({ session = null } = {}) {
    return Booking.find({}, null, withSession({}, session))
      .sort({ created_at: -1 })
      .populate(BOOKING_POPULATE);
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
}

module.exports = new BookingRepository();

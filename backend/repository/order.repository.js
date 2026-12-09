const Order = require("../models/order.model");

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class OrderRepository {
  async create(data, { session = null } = {}) {
    if (session) {
      const [order] = await Order.create([data], { session });
      return order;
    }

    return Order.create(data);
  }

  async findById(id, { session = null } = {}) {
    return Order.findOne({ _id: id }, null, withSession({}, session));
  }

  async findByUserId(userId, { session = null } = {}) {
    return Order.find({ user_id: userId }, null, withSession({}, session)).sort({
      created_at: -1
    });
  }

  async findPendingCreatedBefore(date) {
    return Order.find({
      status: "pending",
      created_at: { $lte: date }
    }).sort({ created_at: 1 });
  }

  async updateStatusById(id, status, { session = null } = {}) {
    return Order.findOneAndUpdate(
      { _id: id },
      { status },
      withSession({ new: true, runValidators: true }, session)
    );
  }
}

module.exports = new OrderRepository();

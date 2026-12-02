const OrderItem = require("../models/orderItem.model");

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class OrderItemRepository {
  async create(data, { session = null } = {}) {
    if (session) {
      const [item] = await OrderItem.create([data], { session });
      return item;
    }

    return OrderItem.create(data);
  }

  async findByOrderId(orderId, { session = null } = {}) {
    return OrderItem.find({ order_id: orderId }, null, withSession({}, session)).sort({
      _id: 1
    });
  }
}

module.exports = new OrderItemRepository();

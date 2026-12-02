const Payment = require("../models/payment.model");

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class PaymentRepository {
  async create(data, { session = null } = {}) {
    if (session) {
      const [payment] = await Payment.create([data], { session });
      return payment;
    }

    return Payment.create(data);
  }

  async findByOrderId(orderId, { session = null } = {}) {
    return Payment.findOne({ order_id: orderId }, null, withSession({}, session)).sort({
      created_at: -1
    });
  }
}

module.exports = new PaymentRepository();

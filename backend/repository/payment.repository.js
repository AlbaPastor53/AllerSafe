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

  async findById(id, { session = null } = {}) {
    return Payment.findById(id, null, withSession({}, session));
  }

  async attachStripeIntent(
    id,
    { paymentIntentId, idempotencyKey },
    { session = null } = {}
  ) {
    return Payment.findOneAndUpdate(
      {
        _id: id,
        $or: [
          { stripe_payment_intent_id: null },
          { stripe_payment_intent_id: paymentIntentId }
        ]
      },
      {
        $set: {
          stripe_payment_intent_id: paymentIntentId,
          stripe_idempotency_key: idempotencyKey,
          method: "stripe",
          reference: paymentIntentId
        }
      },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async markPaid(id, paymentIntentId, { session = null } = {}) {
    return Payment.findOneAndUpdate(
      {
        _id: id,
        stripe_payment_intent_id: paymentIntentId,
        status: { $in: ["pending", "failed"] }
      },
      {
        $set: {
          status: "paid",
          paid_at: new Date(),
          reference: paymentIntentId
        }
      },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async markFailed(id, paymentIntentId, { session = null } = {}) {
    return Payment.findOneAndUpdate(
      {
        _id: id,
        stripe_payment_intent_id: paymentIntentId,
        status: "pending"
      },
      { $set: { status: "failed" } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async markFailedById(id, { session = null } = {}) {
    return Payment.findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "failed" } },
      withSession({ new: true, runValidators: true }, session)
    );
  }
}

module.exports = new PaymentRepository();

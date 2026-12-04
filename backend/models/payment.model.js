const mongoose = require("mongoose");

const PAYMENT_STATUSES = ["pending", "paid", "failed", "refunded"];

const paymentSchema = new mongoose.Schema(
  {
    order_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true
    },
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    amount: {
      type: Number,
      required: true,
      min: 0
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      default: "pending",
      index: true
    },
    // Pasarela utilizada: "stripe" para pagos reales con tarjeta.
    method: {
      type: String,
      default: "simulated",
      trim: true
    },
    reference: {
      type: String,
      default: "",
      trim: true
    },
    stripe_payment_intent_id: {
      type: String,
      default: null,
      trim: true
    },
    // Clave determinista enviada a Stripe para no crear dos PaymentIntents
    // del mismo pedido ante reintentos o doble clic.
    stripe_idempotency_key: {
      type: String,
      default: null,
      trim: true
    },
    paid_at: {
      type: Date,
      default: null
    },
    created_at: {
      type: Date,
      default: Date.now
    },
    updated_at: {
      type: Date,
      default: Date.now
    }
  },
  {
    versionKey: false
  }
);

paymentSchema.index({ order_id: 1, created_at: -1 });
// Un PaymentIntent solo puede estar asociado a un pago. El filtro parcial
// permite que los pagos antiguos/simulados sigan sin este campo.
paymentSchema.index(
  { stripe_payment_intent_id: 1 },
  {
    unique: true,
    partialFilterExpression: { stripe_payment_intent_id: { $type: "string" } }
  }
);

paymentSchema.pre("save", function (next) {
  this.updated_at = new Date();
  next();
});

paymentSchema.pre(["findOneAndUpdate", "updateOne", "updateMany"], function (next) {
  this.set({ updated_at: new Date() });
  next();
});

module.exports = mongoose.model("Payment", paymentSchema);

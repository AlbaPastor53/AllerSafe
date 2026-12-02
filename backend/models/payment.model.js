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
    // Pago simulado mientras no existe pasarela real.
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

paymentSchema.pre("save", function (next) {
  this.updated_at = new Date();
  next();
});

paymentSchema.pre(["findOneAndUpdate", "updateOne", "updateMany"], function (next) {
  this.set({ updated_at: new Date() });
  next();
});

module.exports = mongoose.model("Payment", paymentSchema);

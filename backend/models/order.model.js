const mongoose = require("mongoose");

const ORDER_STATUSES = ["pending", "paid", "cancelled", "refunded"];

const orderSchema = new mongoose.Schema(
  {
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
      enum: ORDER_STATUSES,
      default: "pending",
      index: true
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

orderSchema.index({ user_id: 1, created_at: -1 });

orderSchema.pre("save", function (next) {
  this.updated_at = new Date();
  next();
});

orderSchema.pre(["findOneAndUpdate", "updateOne", "updateMany"], function (next) {
  this.set({ updated_at: new Date() });
  next();
});

module.exports = mongoose.model("Order", orderSchema);

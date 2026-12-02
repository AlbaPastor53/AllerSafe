const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
  {
    order_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true
    },
    // Snapshot en el momento de la compra: el evento o la salida pueden cambiar
    // después y el pedido debe conservar lo que el usuario compró.
    event_name: {
      type: String,
      required: true,
      trim: true
    },
    event_slug: {
      type: String,
      required: true,
      trim: true
    },
    departure: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Departure",
      required: true
    },
    start_datetime: {
      type: Date,
      required: true
    },
    end_datetime: {
      type: Date,
      required: true
    },
    unit_price: {
      type: Number,
      required: true,
      min: 0
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    line_total: {
      type: Number,
      required: true,
      min: 0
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
    versionKey: false,
    collection: "order_items"
  }
);

orderItemSchema.index({ order_id: 1, _id: 1 });

orderItemSchema.pre("save", function (next) {
  this.updated_at = new Date();
  next();
});

orderItemSchema.pre(["findOneAndUpdate", "updateOne", "updateMany"], function (next) {
  this.set({ updated_at: new Date() });
  next();
});

module.exports = mongoose.model("OrderItem", orderItemSchema);

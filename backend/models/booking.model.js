const mongoose = require("mongoose");

const BOOKING_STATUSES = ["pending", "confirmed", "cancelled", "completed"];

const participantSchema = new mongoose.Schema(
  {
    first_name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80
    },
    last_name: {
      type: String,
      default: "",
      trim: true,
      maxlength: 80
    },
    email: {
      type: String,
      default: "",
      trim: true,
      lowercase: true,
      maxlength: 120
    },
    phone: {
      type: String,
      default: "",
      trim: true,
      maxlength: 30
    },
    allergies: {
      type: [String],
      default: []
    },
    dietary_restrictions: {
      type: [String],
      default: []
    },
    notes: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500
    }
  },
  {
    _id: false
  }
);

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
      index: true
    },
    order_item_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "OrderItem",
      required: true,
      index: true
    },
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true
    },
    departure: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Departure",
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
      enum: BOOKING_STATUSES,
      default: "confirmed",
      index: true
    },
    // Una booking por plaza: aquí se guardan los datos del asistente concreto,
    // que puede no ser el usuario que paga.
    participant: {
      type: participantSchema,
      required: true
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

bookingSchema.index({ user: 1, created_at: -1 });
bookingSchema.index({ order: 1, _id: 1 });
bookingSchema.index({ departure: 1, status: 1 });

bookingSchema.pre("save", function (next) {
  this.updated_at = new Date();
  next();
});

bookingSchema.pre(["findOneAndUpdate", "updateOne", "updateMany"], function (next) {
  this.set({ updated_at: new Date() });
  next();
});

module.exports = mongoose.model("Booking", bookingSchema);

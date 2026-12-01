const mongoose = require("mongoose");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

const idempotencyKeySchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    scope: {
      type: String,
      required: true
    },
    request_hash: {
      type: String,
      required: true
    },
    status: {
      type: String,
      enum: ["in_progress", "completed"],
      default: "in_progress"
    },
    response: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    expires_at: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + ONE_DAY_MS)
    }
  },
  {
    collection: "idempotency_keys",
    timestamps: true,
    versionKey: false
  }
);

// El índice único actúa como lock atómico para claves concurrentes.
idempotencyKeySchema.index({ user: 1, key: 1 }, { unique: true });
// TTL: limpieza en segundo plano de claves antiguas (~24 h).
idempotencyKeySchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("IdempotencyKey", idempotencyKeySchema);

const mongoose = require("mongoose");

const Cart = require("../models/cart.model");
const CartItem = require("../models/cartItem.model");
const Departure = require("../models/departure.model");
const IdempotencyKey = require("../models/idempotencyKey.model");
const Order = require("../models/order.model");
const OrderItem = require("../models/orderItem.model");
const Payment = require("../models/payment.model");
const Booking = require("../models/booking.model");

// El carrito, el checkout y la idempotencia dependen de índices únicos. Se
// crean antes de aceptar peticiones para que ninguna transacción empiece con
// el esquema a medio sincronizar.
const MODELS_WITH_INDEXES = [
  ["Cart", Cart],
  ["CartItem", CartItem],
  ["Departure", Departure],
  ["IdempotencyKey", IdempotencyKey],
  ["Order", Order],
  ["OrderItem", OrderItem],
  ["Payment", Payment],
  ["Booking", Booking]
];

async function syncIndexes() {
  for (const [name, Model] of MODELS_WITH_INDEXES) {
    await Model.syncIndexes();
    console.log(`Índices sincronizados: ${name}`);
  }
}

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI no está definida en las variables de entorno.");
  }

  await mongoose.connect(uri);
  await syncIndexes();

  console.log("MongoDB conectado");
}

module.exports = connectDB;

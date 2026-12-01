require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Cart = require("../models/cart.model");

async function main() {
  await connectDB();

  const result = await Cart.updateMany(
    { version: { $exists: false } },
    { $set: { version: 0 } }
  );

  console.log(`Carritos migrados a version 0: ${result.modifiedCount}`);
}

main()
  .catch((error) => {
    console.error("No se pudo migrar la versión de los carritos:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

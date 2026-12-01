// Verificación sin exponer credenciales: conecta con la MONGODB_URI configurada,
// comprueba el nombre del replica set y confirma una transacción de solo lectura.
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

async function main() {
  await connectDB();

  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  console.log(`Replica set detectado por el driver: ${hello.setName || "(ninguno)"}`);

  const session = await mongoose.startSession();
  try {
    let transactionOk = false;
    await session.withTransaction(async () => {
      await mongoose.connection.db.collection("carts").findOne({}, { session });
      transactionOk = true;
    });
    console.log(`Transacción de prueba: ${transactionOk ? "OK" : "FALLIDA"}`);
  } finally {
    await session.endSession();
  }
}

main()
  .catch((error) => {
    console.error("Verificación fallida:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

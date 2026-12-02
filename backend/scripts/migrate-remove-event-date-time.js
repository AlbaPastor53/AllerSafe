// Migración de desarrollo: elimina date/time de eventos y sincroniza índices.
// Usa la configuración del proyecto (MONGODB_URI desde .env).
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Event = require("../models/event.model");

async function dropLegacyDateIndexes() {
  const indexes = await Event.collection.indexes();
  const legacy = indexes.filter(
    (index) => index.name !== "_id_" && index.key && Object.prototype.hasOwnProperty.call(index.key, "date")
  );

  for (const index of legacy) {
    await Event.collection.dropIndex(index.name);
    console.log(`Índice eliminado: ${index.name}`);
  }

  if (legacy.length === 0) {
    console.log("No se encontraron índices legacy con campo date.");
  }
}

async function main() {
  await connectDB();

  const unsetResult = await Event.collection.updateMany(
    {
      $or: [{ date: { $exists: true } }, { time: { $exists: true } }]
    },
    { $unset: { date: "", time: "" } }
  );

  console.log(`Eventos actualizados (unset date/time): ${unsetResult.modifiedCount}`);

  await dropLegacyDateIndexes();
  await Event.syncIndexes();
  console.log("Índices de Event sincronizados.");

  const remaining = await Event.collection.countDocuments({
    $or: [{ date: { $exists: true } }, { time: { $exists: true } }]
  });
  console.log(`Eventos con date/time restantes: ${remaining}`);
}

main()
  .catch((error) => {
    console.error("Migración fallida:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });

const mongoose = require("mongoose");

const AppError = require("../services/utils/appError");

function isTransactionUnsupported(error) {
  return (
    error &&
    (error.code === 20 ||
      /Transaction numbers are only allowed on a replica set member or mongos/i.test(
        error.message || ""
      ))
  );
}

// Toda operación que use este helper exige MongoDB en replica set (o mongos).
// No hay fallback sin transacción: en standalone se pierde la atomicidad de
// las mutaciones del carrito y de la idempotencia.
async function withTransaction(work) {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      result = await work(session);
    });

    return result;
  } catch (error) {
    if (isTransactionUnsupported(error)) {
      throw new AppError(
        "La base de datos no soporta transacciones. Configura un replica set.",
        500,
        "TRANSACTIONS_UNAVAILABLE"
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction };

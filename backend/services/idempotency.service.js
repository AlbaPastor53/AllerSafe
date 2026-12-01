const crypto = require("crypto");

const idempotencyKeyRepository = require("../repository/idempotencyKey.repository");
const { idempotencyKeySchema } = require("../schemas/cart.schema");
const AppError = require("./utils/appError");
const { withTransaction } = require("../utils/transaction");

class IdempotencyService {
  /**
   * Ejecuta `operation(session)` como máximo una vez por clave.
   * `operation` debe devolver { statusCode, body } para poder replayar la
   * respuesta exacta cuando el cliente reintente con la misma clave.
   */
  async execute({ user, key, scope, method, path, payload, operation }) {
    const parsed = idempotencyKeySchema.safeParse(key);
    if (!parsed.success) {
      throw new AppError(
        "La cabecera Idempotency-Key debe ser un UUID válido.",
        400,
        "INVALID_IDEMPOTENCY_KEY"
      );
    }
    const idempotencyKey = parsed.data;

    const requestHash = crypto
      .createHash("sha256")
      .update(JSON.stringify({ method, path, payload }))
      .digest("hex");

    let record;
    try {
      // Inserción fuera de la transacción: el índice único actúa como lock.
      record = await idempotencyKeyRepository.create({
        key: idempotencyKey,
        user,
        scope,
        request_hash: requestHash
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;

      const existing = await idempotencyKeyRepository.findByUserAndKey(
        user,
        idempotencyKey
      );
      if (!existing) throw error;

      if (existing.request_hash !== requestHash) {
        throw new AppError(
          "La clave de idempotencia ya se usó para otra operación.",
          409,
          "IDEMPOTENCY_KEY_REUSED"
        );
      }

      if (existing.status === "completed") {
        return existing.response;
      }

      throw new AppError(
        "La operación anterior todavía está en curso. Reintenta en unos instantes.",
        409,
        "IDEMPOTENCY_IN_PROGRESS"
      );
    }

    try {
      return await withTransaction(async (session) => {
        const response = await operation(session);

        const completed = await idempotencyKeyRepository.markCompleted(
          record._id,
          response,
          { session }
        );
        if (!completed) {
          throw new AppError(
            "No se ha podido registrar la respuesta de la operación.",
            500,
            "IDEMPOTENCY_SAVE_FAILED"
          );
        }

        return response;
      });
    } catch (error) {
      // Sin efectos aplicados (la transacción se ha deshecho), liberamos la
      // clave para que el cliente pueda reintentar con una versión nueva.
      await idempotencyKeyRepository.deleteById(record._id).catch(() => {});
      throw error;
    }
  }
}

module.exports = new IdempotencyService();

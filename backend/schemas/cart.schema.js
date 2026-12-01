const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const objectId = z.string().regex(objectIdRegex, "Debe ser un ObjectId válido");
const version = z.number().int().nonnegative("Debe ser una versión válida");

const addItemBodySchema = z.object({
  departure: objectId,
  version
});

const departureParamSchema = z.object({
  departure: objectId
});

const decreaseItemBodySchema = z.object({
  delta: z.literal(-1),
  version
});

const deleteItemQuerySchema = z.object({
  // Los parámetros de query llegan como strings.
  version: z.coerce.number().int().nonnegative("Debe ser una versión válida")
});

const idempotencyKeySchema = z.string().uuid("Debe ser un UUID válido");

module.exports = {
  addItemBodySchema,
  departureParamSchema,
  decreaseItemBodySchema,
  deleteItemQuerySchema,
  idempotencyKeySchema
};

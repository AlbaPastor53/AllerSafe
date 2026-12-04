const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const orderIdParamSchema = z
  .object({
    orderId: z
      .string()
      .regex(objectIdRegex, "Debe ser un ObjectId válido")
  })
  .strict();

module.exports = {
  orderIdParamSchema
};

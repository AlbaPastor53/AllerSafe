const { z } = require("zod");

const bookingStatusBodySchema = z
  .object({
    status: z.enum(["pending", "confirmed", "cancelled", "completed"])
  })
  .strict();

module.exports = {
  bookingStatusBodySchema
};

const { z } = require("zod");

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const objectId = z.string().regex(objectIdRegex, "Debe ser un ObjectId válido");

const participantSchema = z
  .object({
    departure: objectId,
    first_name: z.string().trim().min(1, "El nombre es obligatorio").max(80),
    last_name: z.string().trim().max(80).default(""),
    email: z
      .string()
      .trim()
      .email("El correo electrónico no es válido")
      .max(120),
    phone: z
      .string()
      .trim()
      .min(6, "El teléfono es obligatorio")
      .max(30)
      .regex(/^[+]?[\d\s().-]{6,30}$/, "El teléfono no es válido"),
    allergies: z
      .array(z.string().trim().min(1).max(80))
      .max(30, "No se pueden indicar más de 30 alergias")
      .default([]),
    dietary_restrictions: z
      .array(z.string().trim().min(1).max(80))
      .max(30, "No se pueden indicar más de 30 restricciones")
      .default([]),
    notes: z.string().trim().max(500).default("")
  })
  .strict();

const checkoutBodySchema = z
  .object({
    user_id: objectId.optional(),
    version: z.number().int().nonnegative("Debe ser una versión válida").optional(),
    participants: z
      .array(participantSchema)
      .max(100, "No se pueden reservar más de 100 plazas de una vez")
      .default([])
  })
  .strict();

const checkoutConfirmBodySchema = z
  .object({
    orderId: objectId
  })
  .strict();

const checkoutParticipantsBodySchema = z
  .object({
    participants: z
      .array(participantSchema)
      .min(1)
      .max(100)
  })
  .strict();

module.exports = {
  checkoutBodySchema,
  checkoutConfirmBodySchema,
  checkoutParticipantsBodySchema
};

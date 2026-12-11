const express = require("express");
const controller = require("../controllers/checkout.controller");
const validate = require("../middlewares/validate");
const {
  checkoutBodySchema,
  checkoutConfirmBodySchema,
  checkoutParticipantsBodySchema
} = require("../schemas/checkout.schema");
const { orderIdParamSchema } = require("../schemas/payment.schema");

const router = express.Router();

router.post("/", validate(checkoutBodySchema), controller.create);
router.post("/confirm", validate(checkoutConfirmBodySchema), controller.confirm);
router.post(
  "/:orderId/participants",
  validate(orderIdParamSchema, "params"),
  validate(checkoutParticipantsBodySchema),
  controller.attachParticipants
);
router.post("/:orderId/confirm", validate(orderIdParamSchema, "params"), controller.confirm);

module.exports = router;

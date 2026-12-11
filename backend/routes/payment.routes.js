const express = require("express");
const controller = require("../controllers/payment.controller");
const validate = require("../middlewares/validate");
const { orderIdParamSchema } = require("../schemas/payment.schema");

const router = express.Router();

for (const route of ["intent", "create_intent"]) {
  router.post(
    `/:orderId/${route}`,
    validate(orderIdParamSchema, "params"),
    controller.createIntent
  );
}

for (const route of ["confirm", "confirm_payment"]) {
  router.post(
    `/:orderId/${route}`,
    validate(orderIdParamSchema, "params"),
    controller.confirm
  );
}

module.exports = router;

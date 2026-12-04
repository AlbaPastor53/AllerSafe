const express = require("express");
const controller = require("../controllers/payment.controller");
const validate = require("../middlewares/validate");
const { orderIdParamSchema } = require("../schemas/payment.schema");

const router = express.Router();

router.post(
  "/:orderId/intent",
  validate(orderIdParamSchema, "params"),
  controller.createIntent
);

router.post(
  "/:orderId/confirm",
  validate(orderIdParamSchema, "params"),
  controller.confirm
);

module.exports = router;

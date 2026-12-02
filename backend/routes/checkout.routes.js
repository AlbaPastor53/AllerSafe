const express = require("express");
const controller = require("../controllers/checkout.controller");
const validate = require("../middlewares/validate");
const { checkoutBodySchema } = require("../schemas/checkout.schema");

const router = express.Router();

router.post("/", validate(checkoutBodySchema), controller.create);

module.exports = router;

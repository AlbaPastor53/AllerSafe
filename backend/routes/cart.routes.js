const express = require("express");
const controller = require("../controllers/cart.controller");
const validate = require("../middlewares/validate");
const {
  addItemBodySchema,
  departureParamSchema,
  decreaseItemBodySchema,
  deleteItemQuerySchema
} = require("../schemas/cart.schema");

const router = express.Router();

router.get("/", controller.get);
router.post("/items", validate(addItemBodySchema), controller.addItem);
router.patch(
  "/items/:departure",
  validate(departureParamSchema, "params"),
  validate(decreaseItemBodySchema),
  controller.decreaseItem
);
router.delete(
  "/items/:departure",
  validate(departureParamSchema, "params"),
  validate(deleteItemQuerySchema, "query"),
  controller.removeItem
);

module.exports = router;

const express = require("express");
const controller = require("../controllers/order.controller");

const router = express.Router();

router.get("/", controller.getMine);
router.get("/:id", controller.getById);
router.post("/:id/cancel", controller.cancelPending);

module.exports = router;

const express = require("express");
const controller = require("../controllers/order.controller");

const router = express.Router();

router.get("/", controller.getMine);
router.get("/:id", controller.getById);

module.exports = router;

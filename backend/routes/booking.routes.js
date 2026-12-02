const express = require("express");
const controller = require("../controllers/booking.controller");
const validate = require("../middlewares/validate");
const { admin } = require("../middlewares/admin");
const { bookingStatusBodySchema } = require("../schemas/booking.schema");

const router = express.Router();

router.get("/me", controller.getMine);
router.get("/", admin, controller.getAll);
router.patch(
  "/:id/status",
  admin,
  validate(bookingStatusBodySchema),
  controller.updateStatus
);

module.exports = router;

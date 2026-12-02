const bookingService = require("../services/booking.service");

class BookingController {
  async getMine(req, res, next) {
    try {
      const bookings = await bookingService.getMine(req.user.id);
      res.json({ success: true, data: bookings });
    } catch (error) {
      next(error);
    }
  }

  async getAll(req, res, next) {
    try {
      const bookings = await bookingService.getAll();
      res.json({ success: true, data: bookings });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req, res, next) {
    try {
      const booking = await bookingService.updateStatus(
        req.params.id,
        req.body.status
      );
      res.json({ success: true, data: booking });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new BookingController();

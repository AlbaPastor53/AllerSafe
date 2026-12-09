const checkoutService = require("../services/checkout.service");

class BookingController {
  async getMine(req, res, next) {
    try {
      const bookings = await checkoutService.getBookings(req.user.id);
      res.json({ success: true, data: bookings });
    } catch (error) {
      next(error);
    }
  }

  async getAll(req, res, next) {
    try {
      const bookings = await checkoutService.getAllBookings();
      res.json({ success: true, data: bookings });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req, res, next) {
    try {
      const booking = await checkoutService.updateBookingStatus(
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

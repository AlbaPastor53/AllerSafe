const bookingRepository = require("../repository/booking.repository");
const AppError = require("./utils/appError");

class BookingService {
  async getMine(userId) {
    return bookingRepository.findByUserId(userId);
  }

  async getAll() {
    return bookingRepository.findAll();
  }

  async updateStatus(id, status) {
    try {
      const updated = await bookingRepository.updateStatusById(id, status);

      if (!updated) {
        throw new AppError("Reserva no encontrada.", 404, "BOOKING_NOT_FOUND");
      }

      return updated;
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error.name === "CastError") {
        throw new AppError("ID de reserva no válido.", 400, "INVALID_ID");
      }
      throw error;
    }
  }
}

module.exports = new BookingService();

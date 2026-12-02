const orderRepository = require("../repository/order.repository");
const orderItemRepository = require("../repository/orderItem.repository");
const paymentRepository = require("../repository/payment.repository");
const bookingRepository = require("../repository/booking.repository");
const AppError = require("./utils/appError");

class OrderService {
  async getMine(userId) {
    const orders = await orderRepository.findByUserId(userId);
    return Promise.all(orders.map((order) => this.attach(order)));
  }

  async getByIdForUser(id, userId) {
    try {
      const order = await orderRepository.findById(id);

      if (!order) {
        throw new AppError("Pedido no encontrado.", 404, "ORDER_NOT_FOUND");
      }

      if (String(order.user_id) !== String(userId)) {
        throw new AppError(
          "No tienes permisos para ver este pedido.",
          403,
          "FORBIDDEN"
        );
      }

      return this.attach(order);
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error.name === "CastError") {
        throw new AppError("ID de pedido no válido.", 400, "INVALID_ID");
      }
      throw error;
    }
  }

  async attach(order) {
    const orderId = order._id;

    const [items, payment, bookings] = await Promise.all([
      orderItemRepository.findByOrderId(orderId),
      paymentRepository.findByOrderId(orderId),
      bookingRepository.findByOrderId(orderId)
    ]);

    return {
      ...order.toObject(),
      items,
      payment: payment ?? null,
      bookings
    };
  }
}

module.exports = new OrderService();

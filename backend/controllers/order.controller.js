const orderService = require("../services/order.service");
const checkoutService = require("../services/checkout.service");

class OrderController {
  async getMine(req, res, next) {
    try {
      const orders = await orderService.getMine(req.user.id);
      res.json({ success: true, data: orders });
    } catch (error) {
      next(error);
    }
  }

  async getById(req, res, next) {
    try {
      const order = await orderService.getByIdForUser(
        req.params.id,
        req.user.id
      );
      res.json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  }

  async cancelPending(req, res, next) {
    try {
      const order = await checkoutService.cancelPendingOrder(
        req.user.id,
        req.params.id
      );
      res.json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new OrderController();

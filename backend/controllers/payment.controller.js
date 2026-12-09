const checkoutService = require("../services/checkout.service");

class PaymentController {
  async createIntent(req, res, next) {
    try {
      const intent = await checkoutService.createPaymentIntent(
        req.user.id,
        req.params.orderId
      );
      res.json({ success: true, data: intent });
    } catch (error) {
      next(error);
    }
  }

  async confirm(req, res, next) {
    try {
      const order = await checkoutService.confirmPayment(
        req.user.id,
        req.params.orderId
      );
      res.json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new PaymentController();

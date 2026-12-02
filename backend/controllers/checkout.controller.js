const checkoutService = require("../services/checkout.service");

class CheckoutController {
  async create(req, res, next) {
    try {
      const order = await checkoutService.checkout(req.user.id, req.body);
      res.status(201).json({ success: true, data: order });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CheckoutController();

const checkoutService = require("../services/checkout.service");
const AppError = require("../services/utils/appError");

class CheckoutController {
  async create(req, res, next) {
    try {
      if (
        req.body.user_id &&
        req.body.user_id.toLowerCase() !== req.user.id.toLowerCase()
      ) {
        throw new AppError(
          "El usuario indicado no coincide con el usuario autenticado.",
          403,
          "USER_ID_MISMATCH"
        );
      }

      const result = await checkoutService.checkout(
        req.user.id,
        req.body,
        req.get("Idempotency-Key"),
        {
          method: req.method,
          path: req.path
        }
      );

      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CheckoutController();

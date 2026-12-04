const checkoutService = require("../services/checkout.service");
const idempotencyService = require("../services/idempotency.service");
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

      const result = await idempotencyService.execute({
        user: req.user.id,
        key: req.get("Idempotency-Key"),
        scope: "checkout",
        method: req.method,
        path: req.path,
        payload: req.body,
        operation: async (session) => {
          const order = await checkoutService.checkout(req.user.id, req.body, {
            session
          });
          return {
            statusCode: 201,
            body: { success: true, data: order }
          };
        }
      });

      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CheckoutController();

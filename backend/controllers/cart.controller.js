const cartService = require("../services/cart.service");
const idempotencyService = require("../services/idempotency.service");

function cartResponse(cart) {
  return {
    statusCode: 200,
    body: {
      success: true,
      data: cart.toObject({ virtuals: true })
    }
  };
}

class CartController {
  async get(req, res, next) {
    try {
      const cart = await cartService.getByUserId(req.user.id);
      res.json({ success: true, data: cart });
    } catch (error) {
      next(error);
    }
  }

  async addItem(req, res, next) {
    try {
      const result = await idempotencyService.execute({
        user: req.user.id,
        key: req.get("Idempotency-Key"),
        scope: "cart.addItem",
        method: req.method,
        path: req.path,
        // La versión se excluye: puede cambiar entre reintentos de una misma
        // acción (tras un conflicto 409) sin que la operación sea distinta.
        payload: { departure: req.body.departure },
        operation: (session) =>
          cartService
            .addItem(
              req.user.id,
              req.body.departure,
              req.body.version,
              { session }
            )
            .then(cartResponse)
      });

      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  }

  async decreaseItem(req, res, next) {
    try {
      const result = await idempotencyService.execute({
        user: req.user.id,
        key: req.get("Idempotency-Key"),
        scope: "cart.decreaseItem",
        method: req.method,
        path: req.path,
        payload: { departure: req.params.departure, delta: req.body.delta },
        operation: (session) =>
          cartService
            .decreaseItem(
              req.user.id,
              req.params.departure,
              req.body.version,
              { session }
            )
            .then(cartResponse)
      });

      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  }

  async removeItem(req, res, next) {
    try {
      const result = await idempotencyService.execute({
        user: req.user.id,
        key: req.get("Idempotency-Key"),
        scope: "cart.removeItem",
        method: req.method,
        path: req.path,
        payload: { departure: req.params.departure },
        operation: (session) =>
          cartService
            .removeItem(
              req.user.id,
              req.params.departure,
              Number(req.query.version),
              { session }
            )
            .then(cartResponse)
      });

      res.status(result.statusCode).json(result.body);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new CartController();

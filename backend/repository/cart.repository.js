const Cart = require("../models/cart.model");

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class CartRepository {
  async findByUserId(userId, { session = null } = {}) {
    return Cart.findOne({ user: userId }, null, withSession({}, session));
  }

  async findById(id, { session = null } = {}) {
    return Cart.findOne({ _id: id }, null, withSession({}, session));
  }

  async create(data, { session = null } = {}) {
    if (session) {
      const [cart] = await Cart.create([data], { session });
      return cart;
    }

    return Cart.create(data);
  }

  /**
   * Upsert atómico: evita la carrera de dos peticiones creando el carrito del
   * mismo usuario a la vez (existe un índice único sobre `user`).
   */
  async getOrCreate(userId, { session = null } = {}) {
    return Cart.findOneAndUpdate(
      { user: userId },
      {
        // El campo `user` se toma automáticamente del filtro del upsert.
        $setOnInsert: {
          version: 0,
          total_products: 0,
          total_price: 0
        }
      },
      withSession({ new: true, upsert: true, runValidators: true }, session)
    );
  }

  /**
   * Compare-and-swap: solo avanza la versión si coincide con la que envió el
   * cliente. `null` significa que otra petición ganó la carrera.
   */
  async bumpVersion(id, expectedVersion, { session = null } = {}) {
    return Cart.findOneAndUpdate(
      { _id: id, version: expectedVersion },
      { $inc: { version: 1 } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async addProduct(id, price, { session = null } = {}) {
    return Cart.findOneAndUpdate(
      { _id: id },
      { $inc: { total_products: 1, total_price: price } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async removeProduct(id, quantity, price, { session = null } = {}) {
    const amount = price * quantity;

    return Cart.findOneAndUpdate(
      {
        _id: id,
        total_products: { $gte: quantity },
        total_price: { $gte: amount }
      },
      { $inc: { total_products: -quantity, total_price: -amount } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  /**
   * Vacía el carrito tras el checkout. La versión se incrementa para que un
   * cliente con una copia antigua del carrito no pueda seguir mutándolo.
   */
  async reset(id, { session = null } = {}) {
    return Cart.findOneAndUpdate(
      { _id: id },
      {
        $inc: { version: 1 },
        $set: { total_products: 0, total_price: 0 }
      },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async setTotals(id, totalProducts, totalPrice, { session = null } = {}) {
    return Cart.findOneAndUpdate(
      { _id: id },
      { $set: { total_products: totalProducts, total_price: totalPrice } },
      withSession({ new: true, runValidators: true }, session)
    );
  }
}

module.exports = new CartRepository();

const CartItem = require("../models/cartItem.model");

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class CartItemRepository {
  async findByCartAndDeparture(cartId, departureId, { session = null } = {}) {
    return CartItem.findOne(
      { cart: cartId, departure: departureId },
      null,
      withSession({}, session)
    );
  }

  async create(data, { session = null } = {}) {
    if (session) {
      const [item] = await CartItem.create([data], { session });
      return item;
    }

    return CartItem.create(data);
  }

  async incrementQuantity(id, { session = null } = {}) {
    return CartItem.findOneAndUpdate(
      { _id: id },
      { $inc: { quantity: 1 } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async decrementQuantity(id, { session = null } = {}) {
    return CartItem.findOneAndUpdate(
      { _id: id, quantity: { $gt: 1 } },
      { $inc: { quantity: -1 } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async deleteById(id, { session = null } = {}) {
    return CartItem.findOneAndDelete(
      { _id: id },
      withSession({}, session)
    );
  }

  async deleteByCart(cartId, { session = null } = {}) {
    return CartItem.deleteMany({ cart: cartId }, withSession({}, session));
  }
}

module.exports = new CartItemRepository();

const cartRepository = require("../repository/cart.repository");
const cartItemRepository = require("../repository/cartItem.repository");
const departureRepository = require("../repository/departure.repository");
const AppError = require("./utils/appError");

const CART_ITEMS_POPULATE = {
  path: "items",
  populate: {
    path: "departure",
    select: "start_datetime end_datetime price capacity booked_participants status",
    populate: {
      path: "event",
      select: "name slug date time",
      populate: {
        path: "images",
        select: "url alt isCover position"
      }
    }
  }
};

function populateWithSession(populate, session) {
  if (!session) return populate;

  const result = {
    ...populate,
    options: { ...(populate.options || {}), session }
  };

  if (populate.populate) {
    result.populate = populateWithSession(populate.populate, session);
  }

  return result;
}

class CartService {
  async getByUserId(userId) {
    const cart = await this.getOrCreateCart(userId);
    return this.populate(cart);
  }

  async addItem(userId, departureId, version, { session = null } = {}) {
    const cart = await this.getOrCreateCart(userId, { session });
    await this.claimVersion(cart._id, version, session);

    const departure = await this.findDeparture(departureId, { session });

    if (
      departure.deleted_at ||
      !departure.is_active ||
      departure.status !== "scheduled"
    ) {
      throw new AppError(
        "La salida no está disponible para reservas.",
        409,
        "DEPARTURE_NOT_AVAILABLE"
      );
    }

    if (departure.booked_participants >= departure.capacity) {
      throw new AppError(
        "No quedan plazas disponibles en esta salida.",
        409,
        "DEPARTURE_FULL"
      );
    }

    // El filtro del repositorio vuelve a comprobar las plazas de forma atómica
    // para que dos reservas simultáneas no puedan superar la capacidad.
    const reserved = await departureRepository.reserveSpot(departureId, {
      session
    });
    if (!reserved) {
      throw new AppError(
        "No quedan plazas disponibles en esta salida.",
        409,
        "DEPARTURE_FULL"
      );
    }

    const item = await cartItemRepository.findByCartAndDeparture(
      cart._id,
      departureId,
      { session }
    );

    if (item) {
      await cartItemRepository.incrementQuantity(item._id, { session });
    } else {
      await this.createItem(cart._id, departureId, departure.capacity, {
        session
      });
    }

    const updated = await cartRepository.addProduct(cart._id, reserved.price, {
      session
    });
    return this.populate(updated, session);
  }

  async decreaseItem(userId, departureId, version, { session = null } = {}) {
    const cart = await this.getCartOrThrow(userId, { session });
    await this.claimVersion(cart._id, version, session);

    const item = await cartItemRepository.findByCartAndDeparture(
      cart._id,
      departureId,
      { session }
    );

    if (!item) {
      throw new AppError(
        "La reserva no está en el carrito.",
        404,
        "CART_ITEM_NOT_FOUND"
      );
    }

    const departure = await this.findDeparture(departureId, {
      includeDeleted: true,
      session
    });

    if (item.quantity <= 1) {
      const updated = await this.removeItemCore(cart._id, item, departure.price, session);
      return this.populate(updated, session);
    }

    const decremented = await cartItemRepository.decrementQuantity(item._id, {
      session
    });
    if (!decremented) {
      throw new AppError(
        "La reserva ha cambiado. Vuelve a intentarlo.",
        409,
        "CART_ITEM_CHANGED"
      );
    }

    await departureRepository.releaseSpot(departureId, 1, { session });

    const updated = await this.applyRemoval(cart._id, 1, departure.price, session);
    return this.populate(updated, session);
  }

  async removeItem(userId, departureId, version, { session = null } = {}) {
    const cart = await this.getCartOrThrow(userId, { session });
    await this.claimVersion(cart._id, version, session);

    const item = await cartItemRepository.findByCartAndDeparture(
      cart._id,
      departureId,
      { session }
    );

    if (!item) {
      throw new AppError(
        "La reserva no está en el carrito.",
        404,
        "CART_ITEM_NOT_FOUND"
      );
    }

    const departure = await this.findDeparture(departureId, {
      includeDeleted: true,
      session
    });

    const updated = await this.removeItemCore(cart._id, item, departure.price, session);
    return this.populate(updated, session);
  }

  async removeItemCore(cartId, item, price, session) {
    const deleted = await cartItemRepository.deleteById(item._id, { session });
    if (!deleted) {
      throw new AppError(
        "La reserva ha cambiado. Vuelve a intentarlo.",
        409,
        "CART_ITEM_CHANGED"
      );
    }

    await departureRepository.releaseSpot(item.departure, deleted.quantity, {
      session
    });

    return this.applyRemoval(cartId, deleted.quantity, price, session);
  }

  /**
   * Incrementa la versión solo si coincide con la que envió el cliente.
   * Se llama antes de cualquier otra escritura para fallar rápido y no
   * reservar plazas de una salida que luego habría que deshacer.
   */
  async claimVersion(cartId, expectedVersion, session) {
    if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
      throw new AppError(
        "La versión del carrito no es válida.",
        400,
        "INVALID_CART_VERSION"
      );
    }

    const claimed = await cartRepository.bumpVersion(cartId, expectedVersion, {
      session
    });
    if (!claimed) {
      throw new AppError(
        "El carrito ha cambiado. Vuelve a cargarlo y reintenta.",
        409,
        "CART_VERSION_CONFLICT"
      );
    }

    return claimed;
  }

  async applyRemoval(cartId, quantity, price, session) {
    const updated = await cartRepository.removeProduct(cartId, quantity, price, {
      session
    });
    if (!updated) {
      throw new AppError(
        "No se ha podido actualizar el carrito.",
        409,
        "CART_TOTALS_CONFLICT"
      );
    }
    return updated;
  }

  async getCartOrThrow(userId, { session = null } = {}) {
    const cart = await cartRepository.findByUserId(userId, { session });
    if (!cart) {
      throw new AppError("El carrito no existe.", 404, "CART_NOT_FOUND");
    }
    return cart;
  }

  async getOrCreateCart(userId, { session = null } = {}) {
    try {
      const cart = await cartRepository.getOrCreate(userId, { session });
      if (!cart) {
        throw new AppError("No se ha podido crear el carrito.", 500, "CART_CREATE_FAILED");
      }
      return cart;
    } catch (error) {
      // Dos peticiones concurrentes pueden intentar crear el carrito a la vez.
      if (error?.code === 11000) {
        const createdByOther = await cartRepository.findByUserId(userId, {
          session
        });
        if (createdByOther) return createdByOther;
      }

      throw error;
    }
  }

  async createItem(cartId, departureId, capacity, { session = null } = {}) {
    try {
      return await cartItemRepository.create(
        { cart: cartId, departure: departureId, capacity, quantity: 1 },
        { session }
      );
    } catch (error) {
      if (error?.code === 11000) {
        const existing = await cartItemRepository.findByCartAndDeparture(
          cartId,
          departureId,
          { session }
        );
        if (existing) {
          return cartItemRepository.incrementQuantity(existing._id, { session });
        }
      }

      throw error;
    }
  }

  async findDeparture(id, { includeDeleted = false, session = null } = {}) {
    try {
      const departure = await departureRepository.findById(id, {
        includeDeleted,
        session
      });
      if (!departure) {
        throw new AppError("Salida no encontrada.", 404, "DEPARTURE_NOT_FOUND");
      }
      return departure;
    } catch (error) {
      if (error instanceof AppError) throw error;
      if (error.name === "CastError") {
        throw new AppError("ID de salida no válido.", 400, "INVALID_ID");
      }
      throw error;
    }
  }

  async populate(cart, session = null) {
    if (!cart) return null;
    await cart.populate(populateWithSession(CART_ITEMS_POPULATE, session));
    return cart;
  }
}

module.exports = new CartService();

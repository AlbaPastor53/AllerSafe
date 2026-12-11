const Departure = require("../models/departure.model");

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class DepartureRepository {
  async findAll({ eventId = null, includeDeleted = false } = {}) {
    const filter = {};

    if (eventId) filter.event = eventId;
    if (!includeDeleted) filter.deleted_at = null;

    return Departure.find(filter).sort({ start_datetime: 1 });
  }

  async findById(id, { includeDeleted = false, session = null } = {}) {
    const filter = includeDeleted ? { _id: id } : { _id: id, deleted_at: null };
    return Departure.findOne(filter, null, withSession({}, session));
  }

  async findBySlug(slug, { includeDeleted = false } = {}) {
    const filter = includeDeleted
      ? { slug: slug.toLowerCase() }
      : { slug: slug.toLowerCase(), deleted_at: null };
    return Departure.findOne(filter);
  }

  async countByEventId(eventId) {
    return Departure.countDocuments({ event: eventId, deleted_at: null });
  }

  async countActiveByEventIds(eventIds) {
    if (!Array.isArray(eventIds) || eventIds.length === 0) return 0;

    return Departure.countDocuments({
      event: { $in: eventIds },
      deleted_at: null,
      status: { $in: ["scheduled", "full"] }
    });
  }

  async create(data) {
    return Departure.create(data);
  }

  async updateById(id, data) {
    return Departure.findOneAndUpdate(
      { _id: id, deleted_at: null },
      data,
      { new: true, runValidators: true }
    );
  }

  async softDelete(id) {
    return Departure.findOneAndUpdate(
      { _id: id, deleted_at: null },
      { deleted_at: new Date(), is_active: false },
      { new: true, runValidators: true }
    );
  }

  async restoreById(id) {
    return Departure.findOneAndUpdate(
      { _id: id, deleted_at: { $ne: null } },
      { deleted_at: null, is_active: true },
      { new: true, runValidators: true }
    );
  }

  async updateStatusById(id, status) {
    return Departure.findOneAndUpdate(
      { _id: id, deleted_at: null },
      { status, is_active: status !== "cancelled" },
      { new: true, runValidators: true }
    );
  }

  async reserveSpot(id, { session = null } = {}) {
    return Departure.findOneAndUpdate(
      {
        _id: id,
        deleted_at: null,
        is_active: true,
        status: "scheduled",
        $expr: { $lt: ["$booked_participants", "$capacity"] }
      },
      { $inc: { booked_participants: 1 } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async reserveSpots(id, quantity, { session = null } = {}) {
    if (!Number.isInteger(quantity) || quantity <= 0) return null;

    return Departure.findOneAndUpdate(
      {
        _id: id,
        deleted_at: null,
        is_active: true,
        status: "scheduled",
        $expr: {
          $gte: [{ $subtract: ["$capacity", "$booked_participants"] }, quantity]
        }
      },
      { $inc: { booked_participants: quantity } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async releaseSpot(id, quantity = 1, { session = null } = {}) {
    return Departure.findOneAndUpdate(
      { _id: id, booked_participants: { $gte: quantity } },
      { $inc: { booked_participants: -quantity } },
      withSession({ new: true, runValidators: true }, session)
    );
  }
}

module.exports = new DepartureRepository();

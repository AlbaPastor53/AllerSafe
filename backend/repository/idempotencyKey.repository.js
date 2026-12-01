const IdempotencyKey = require("../models/idempotencyKey.model");

function withSession(options, session) {
  return session ? { ...options, session } : options;
}

class IdempotencyKeyRepository {
  async findByUserAndKey(userId, key, { session = null } = {}) {
    return IdempotencyKey.findOne(
      { user: userId, key },
      null,
      withSession({}, session)
    );
  }

  async create(data, { session = null } = {}) {
    if (session) {
      const [record] = await IdempotencyKey.create([data], { session });
      return record;
    }

    return IdempotencyKey.create(data);
  }

  async markCompleted(id, response, { session = null } = {}) {
    return IdempotencyKey.findOneAndUpdate(
      { _id: id, status: "in_progress" },
      { $set: { status: "completed", response } },
      withSession({ new: true, runValidators: true }, session)
    );
  }

  async deleteById(id) {
    return IdempotencyKey.findOneAndDelete({ _id: id });
  }
}

module.exports = new IdempotencyKeyRepository();

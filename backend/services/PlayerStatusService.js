const Game = require('../models/Game');
const { createHttpError } = require('../utils/roomHelpers');

const VALID_STATUSES = ['ACTIVE', 'CAUGHT', 'ESCAPED', 'DISCONNECTED'];

/**
 * Updates a player's gameplay status in an active Game document.
 * Preserves CAUGHT and ESCAPED terminal states against disconnect/reconnect overrides.
 */
const updatePlayerStatus = async (
  roomId,
  userId,
  nextStatus,
  { allowOverrideTerminal = false, extraFields = {} } = {}
) => {
  if (!VALID_STATUSES.includes(nextStatus)) {
    throw createHttpError(`Invalid player status: ${nextStatus}`);
  }

  const game = await Game.findOne({ roomId });
  if (!game) return null;

  const entry = game.playerStatuses.find(
    (p) => p.userId.toString() === userId.toString()
  );
  if (!entry) return null;

  if (
    !allowOverrideTerminal &&
    (entry.status === 'CAUGHT' || entry.status === 'ESCAPED')
  ) {
    return { game, entry, changed: false };
  }

  if (entry.status === nextStatus) {
    return { game, entry, changed: false };
  }

  entry.status = nextStatus;
  Object.assign(entry, extraFields);
  await game.save();

  return { game, entry, changed: true };
};

const getPlayerStatus = (game, userId) => {
  const entry = game?.playerStatuses?.find(
    (p) => p.userId.toString() === userId.toString()
  );
  return entry?.status || null;
};

module.exports = {
  VALID_STATUSES,
  updatePlayerStatus,
  getPlayerStatus,
};

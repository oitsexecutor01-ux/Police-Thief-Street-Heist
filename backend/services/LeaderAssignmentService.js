const { createHttpError, isRoomHost } = require('../utils/roomHelpers');

/**
 * Host selects initial Thief Team Leader in the lobby before starting.
 */
const assignInitialLeader = async (room, actorUserId, targetUserId) => {
  if (!isRoomHost(room, actorUserId)) {
    throw createHttpError('Only the Host can assign the Thief Team Leader', 403);
  }

  const target = room.players.find(
    (p) => p.userId.toString() === targetUserId.toString()
  );
  if (!target || target.team !== 'thief') {
    throw createHttpError('Selected leader must be a member of the Thief Team');
  }

  room.initialThiefLeaderId = target.userId;
  await room.save();
  return { room, leader: target };
};

/**
 * Automatically reassigns Thief Team Leader if current leader is CAUGHT or DISCONNECTED.
 * Ensures only one active Thief Leader at a time.
 */
const reassignLeaderIfNeeded = async (io, room, game, reason = 'unavailable') => {
  const currentLeaderId = game.thiefLeaderId?.toString();
  const currentEntry = game.playerStatuses.find(
    (p) => p.userId.toString() === currentLeaderId
  );

  const stillEligible =
    currentEntry &&
    currentEntry.team === 'thief' &&
    currentEntry.status === 'ACTIVE';

  if (stillEligible) return null;

  // Prefer ACTIVE thief; fallback to any non-CAUGHT/non-ESCAPED thief
  const nextLeader =
    game.playerStatuses.find(
      (p) =>
        p.team === 'thief' &&
        p.status === 'ACTIVE' &&
        p.userId.toString() !== currentLeaderId
    ) ||
    game.playerStatuses.find(
      (p) =>
        p.team === 'thief' &&
        p.status !== 'CAUGHT' &&
        p.status !== 'ESCAPED' &&
        p.userId.toString() !== currentLeaderId
    );

  if (!nextLeader) return null;

  game.thiefLeaderId = nextLeader.userId;
  await game.save();

  if (io && room) {
    io.to(room.roomCode).emit('leader:changed', {
      roomCode: room.roomCode,
      previousLeaderId: currentLeaderId,
      thiefLeaderId: nextLeader.userId.toString(),
      username: nextLeader.username,
      reason,
    });
    io.to(room.roomCode).emit('game:state:update', {
      roomCode: room.roomCode,
      game,
    });
    io.to(room.roomCode).emit('game:notification', {
      type: 'warning',
      message: `New Thief Leader assigned: ${nextLeader.username} (${reason})`,
      timestamp: new Date().toISOString(),
    });
  }

  return nextLeader;
};

module.exports = {
  assignInitialLeader,
  reassignLeaderIfNeeded,
};

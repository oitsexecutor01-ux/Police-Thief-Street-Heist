const PlayerLocation = require('../models/PlayerLocation');
const { evaluatePoliceDetection } = require('./PoliceDetectionService');

/**
 * Broadcasts the latest authorized Thief Leader snapshot to Police every 30 seconds.
 */
const broadcastLeaderSnapshot = async (io, room, game) => {
  if (game.currentPhase !== 'LEADER_TRACKING' || !['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game.status)) {
    return false;
  }

  const leaderId = game.thiefLeaderId.toString();
  const leaderLoc = await PlayerLocation.findOne({
    roomId: room._id,
    userId: game.thiefLeaderId,
  });

  const leaderStatus = game.playerStatuses.find(
    (p) => p.userId.toString() === leaderId
  );

  const now = new Date();
  const intervalMs = game.trackingInterval || 30 * 1000;
  game.nextLeaderUpdateAt = new Date(now.getTime() + intervalMs);

  if (leaderLoc && leaderStatus?.status === 'ACTIVE') {
    game.lastLeaderLocationUpdateAt = now;
    game.lastLeaderBroadcastAt = now;
    game.lastLeaderLocation = {
      latitude: leaderLoc.latitude,
      longitude: leaderLoc.longitude,
      accuracy: leaderLoc.accuracy,
      updatedAt: leaderLoc.updatedAt,
    };
    await game.save();

    const payload = {
      userId: leaderId,
      username: leaderStatus.username || 'Thief Leader',
      team: 'thief',
      playerStatus: leaderStatus.status,
      isLeader: true,
      latitude: leaderLoc.latitude,
      longitude: leaderLoc.longitude,
      accuracy: leaderLoc.accuracy,
      updatedAt: leaderLoc.updatedAt,
    };

    if (io) {
      io.to(`${room.roomCode}:police`).emit('location:received', payload);
      io.to(`${room.roomCode}:police`).emit('leader:location:update', {
        roomCode: room.roomCode,
        location: payload,
        lastLeaderLocationUpdateAt: game.lastLeaderLocationUpdateAt,
        nextLeaderUpdateAt: game.nextLeaderUpdateAt,
      });
      io.to(room.roomCode).emit('leader:location:next-update', {
        roomCode: room.roomCode,
        nextLeaderUpdateAt: game.nextLeaderUpdateAt,
        lastLeaderLocationUpdateAt: game.lastLeaderLocationUpdateAt,
      });
      io.to(`${room.roomCode}:police`).emit('game:notification', {
        type: 'info',
        message: 'Leader location updated.',
        timestamp: now.toISOString(),
      });
    }
    await evaluatePoliceDetection(io, room, game);
    return true;
  }

  await game.save();
  if (io) {
    io.to(room.roomCode).emit('leader:location:next-update', {
      roomCode: room.roomCode,
      nextLeaderUpdateAt: game.nextLeaderUpdateAt,
      lastLeaderLocationUpdateAt: game.lastLeaderLocationUpdateAt,
    });
  }
  return false;
};

/**
 * Checks whether the strict 30-second interval has elapsed and triggers a broadcast.
 */
const checkAndBroadcastLeaderTick = async (io, room, game) => {
  if (game.currentPhase !== 'LEADER_TRACKING' || !['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game.status)) {
    return false;
  }

  const nowMs = Date.now();
  const nextAtMs = game.nextLeaderUpdateAt
    ? new Date(game.nextLeaderUpdateAt).getTime()
    : 0;

  if (nowMs >= nextAtMs) {
    return broadcastLeaderSnapshot(io, room, game);
  }
  return false;
};

module.exports = {
  broadcastLeaderSnapshot,
  checkAndBroadcastLeaderTick,
};

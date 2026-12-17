const Room = require('../models/Room');
const Game = require('../models/Game');
const { evaluateGamePhase } = require('./GamePhaseService');
const { checkAndBroadcastLeaderTick } = require('./LeaderTrackingService');

let loopHandle = null;
let tickCounter = 0;

/**
 * Builds authoritative timer sync payload from MongoDB timestamps.
 */
const buildTimerSyncPayload = (roomCode, game) => {
  const nowMs = Date.now();
  const startedMs = new Date(game.gameStartedAt).getTime();
  const endsMs = new Date(game.gameEndsAt).getTime();
  const hidingEndMs = startedMs + (game.hidingDuration || 5 * 60 * 1000);

  return {
    roomCode,
    serverTime: nowMs,
    gameStartedAt: game.gameStartedAt,
    gameEndsAt: game.gameEndsAt,
    remainingMs: Math.max(0, endsMs - nowMs),
    hidingRemainingMs: Math.max(0, hidingEndMs - nowMs),
    nextLeaderUpdateAt: game.nextLeaderUpdateAt,
    lastLeaderLocationUpdateAt: game.lastLeaderLocationUpdateAt,
    currentPhase: game.currentPhase,
    status: game.status,
  };
};

/**
 * Single centralized server game loop (prevents duplicate per-socket timers
 * and automatically recovers all ACTIVE games after server restarts).
 */
const startCentralTimerLoop = (io) => {
  if (loopHandle) return loopHandle;

  loopHandle = setInterval(async () => {
    tickCounter += 1;
    try {
      const activeGames = await Game.find({
        status: { $in: ['ESCAPE', 'HUNTING', 'ACTIVE'] },
      });
      if (activeGames.length === 0) return;

      for (const game of activeGames) {
        const room = await Room.findById(game.roomId);
        if (!room) continue;

        await evaluateGamePhase(io, room, game);

        if (
          ['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game.status) &&
          game.currentPhase === 'LEADER_TRACKING'
        ) {
          await checkAndBroadcastLeaderTick(io, room, game);
        }

        // Broadcast timer sync every 5 seconds to keep all clients aligned
        if (tickCounter % 5 === 0 && io) {
          io.to(room.roomCode).emit(
            'game:timer:sync',
            buildTimerSyncPayload(room.roomCode, game)
          );
        }
      }
    } catch (err) {
      console.error('Central timer loop error:', err.message);
    }
  }, 1000);

  return loopHandle;
};

module.exports = {
  buildTimerSyncPayload,
  startCentralTimerLoop,
};

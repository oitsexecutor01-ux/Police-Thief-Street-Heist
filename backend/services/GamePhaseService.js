const { broadcastLeaderSnapshot } = require('./LeaderTrackingService');
const { finalizeGameResult } = require('./ScoringService');

const ACTIVE_STATES = ['ESCAPE', 'HUNTING', 'ACTIVE'];

/**
 * Evaluates and transitions Game phase & winning conditions:
 * - 1 minute remaining in HIDING -> notification
 * - HIDING (ESCAPE) -> LEADER_TRACKING (HUNTING) at gameStartedAt + hidingDuration
 * - Timer expired without Thief Leader capture -> THIEF_WIN + ScoringService
 */
const evaluateGamePhase = async (io, room, game) => {
  if (!game || !ACTIVE_STATES.includes(game.status)) return;

  const nowMs = Date.now();
  const startedMs = new Date(game.gameStartedAt).getTime();
  const endsMs = new Date(game.gameEndsAt).getTime();
  const hidingEndMs = startedMs + (game.hidingDuration || 5 * 60 * 1000);
  const roomCode = room.roomCode;

  // 1. Check game timer expiration -> THIEF_WIN if Thief Leader not captured
  if (nowMs >= endsMs && game.currentPhase !== 'EXPIRED') {
    game.currentPhase = 'EXPIRED';
    await game.save();

    const finalizedGame = await finalizeGameResult({
      gameId: game._id,
      room,
      winnerTeam: 'thief',
      terminalStatus: 'THIEF_WIN',
    });

    if (io) {
      io.to(roomCode).emit('game:timer:expired', {
        roomCode,
        gameEndsAt: finalizedGame.gameEndsAt,
        winnerTeam: 'thief',
      });
      io.to(roomCode).emit('game:ended', {
        roomCode,
        winnerTeam: 'thief',
        status: 'THIEF_WIN',
        game: finalizedGame,
      });
      io.to(roomCode).emit('game:state:update', {
        roomCode,
        game: finalizedGame,
      });
      io.to(roomCode).emit('room:update', { room });
      io.to(roomCode).emit('game:notification', {
        type: 'escape',
        message: 'Timer expired! Thief Team wins the match!',
        timestamp: new Date().toISOString(),
      });
    }
    return;
  }

  // 2. Check 1-minute remaining warning in HIDING phase
  if (
    game.currentPhase === 'HIDING' &&
    !game.oneMinuteWarningSent &&
    hidingEndMs - nowMs <= 60 * 1000 &&
    hidingEndMs - nowMs > 0
  ) {
    game.oneMinuteWarningSent = true;
    await game.save();

    if (io) {
      io.to(roomCode).emit('game:notification', {
        type: 'warning',
        message: '1 minute remaining in hiding phase!',
        timestamp: new Date().toISOString(),
      });
    }
  }

  // 3. Transition HIDING (ESCAPE) -> LEADER_TRACKING (HUNTING)
  if (game.currentPhase === 'HIDING' && nowMs >= hidingEndMs) {
    game.currentPhase = 'LEADER_TRACKING';
    game.visibilityPhase = 'leader_reveal';
    game.status = 'HUNTING';
    game.hidingCompletedSent = true;
    game.nextLeaderUpdateAt = new Date(
      nowMs + (game.trackingInterval || 30 * 1000)
    );
    await game.save();

    if (io) {
      io.to(roomCode).emit('game:hiding:completed', {
        roomCode,
        currentPhase: game.currentPhase,
        status: game.status,
        thiefLeaderId: game.thiefLeaderId.toString(),
      });
      io.to(roomCode).emit('game:phase:changed', {
        roomCode,
        currentPhase: game.currentPhase,
        visibilityPhase: game.visibilityPhase,
        status: game.status,
        gameStartedAt: game.gameStartedAt,
        nextLeaderUpdateAt: game.nextLeaderUpdateAt,
      });
      io.to(roomCode).emit('game:state:update', { roomCode, game });
      io.to(roomCode).emit('game:notification', {
        type: 'warning',
        message:
          'Escape phase completed! Hunting phase active — Leader tracking enabled.',
        timestamp: new Date().toISOString(),
      });
    }

    await broadcastLeaderSnapshot(io, room, game);
  }
};

module.exports = {
  evaluateGamePhase,
};

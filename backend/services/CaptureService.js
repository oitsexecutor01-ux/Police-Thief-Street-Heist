const Game = require('../models/Game');
const PlayerLocation = require('../models/PlayerLocation');
const { createHttpError } = require('../utils/roomHelpers');
const { calculateDistanceKm } = require('../utils/geoUtils');
const { finalizeGameResult } = require('./ScoringService');
const { reassignLeaderIfNeeded } = require('./LeaderAssignmentService');

const MAX_GPS_AGE_MS = 60 * 1000;
const MAX_GPS_ACCURACY_METERS = 50;
const AUTO_ELIMINATE_RADIUS_METERS = 5;
const ACTIVE_STATES = ['ESCAPE', 'HUNTING', 'ACTIVE'];

const pendingCaptures = new Set();

/**
 * Server-authoritative capture verification and POLICE_WIN execution.
 */
const attemptCapture = async ({ room, actorUserId, targetUserId }) => {
  if (!targetUserId) {
    throw createHttpError('Target player ID is required');
  }

  if (actorUserId.toString() === targetUserId.toString()) {
    throw createHttpError('You cannot capture yourself');
  }

  const lockKey = `${room._id.toString()}:${targetUserId.toString()}`;
  if (pendingCaptures.has(lockKey)) {
    throw createHttpError('Capture request already in progress for this target', 409);
  }

  pendingCaptures.add(lockKey);

  try {
    const game = await Game.findOne({ roomId: room._id });
    if (!game) {
      throw createHttpError('Game session has not started', 404);
    }

    if (!ACTIVE_STATES.includes(game.status)) {
      throw createHttpError(`Cannot capture while game is ${game.status}`);
    }

    const actorStatus = game.playerStatuses.find(
      (p) => p.userId.toString() === actorUserId.toString()
    );
    const targetStatus = game.playerStatuses.find(
      (p) => p.userId.toString() === targetUserId.toString()
    );

    if (!actorStatus || actorStatus.team !== 'police') {
      throw createHttpError('Only Police team members can capture Thieves', 403);
    }

    if (actorStatus.status !== 'ACTIVE') {
      throw createHttpError('You must be ACTIVE to perform a capture', 403);
    }

    if (!targetStatus || targetStatus.team !== 'thief') {
      throw createHttpError('Target must be a Thief team member', 400);
    }

    if (targetUserId.toString() !== game.thiefLeaderId.toString()) {
      throw createHttpError('Only the Thief Team Leader can be captured', 400);
    }

    if (targetStatus.status === 'CAUGHT') {
      throw createHttpError('Target has already been caught', 409);
    }

    if (targetStatus.status !== 'ACTIVE') {
      throw createHttpError(
        `Target cannot be caught (current status: ${targetStatus.status})`,
        400
      );
    }

    const [actorLoc, targetLoc] = await Promise.all([
      PlayerLocation.findOne({ roomId: room._id, userId: actorUserId }),
      PlayerLocation.findOne({ roomId: room._id, userId: targetUserId }),
    ]);

    if (!actorLoc || !targetLoc) {
      throw createHttpError(
        'Both Police and Thief Leader must have active GPS locations to verify capture'
      );
    }

    const now = Date.now();
    if (now - new Date(actorLoc.updatedAt).getTime() > MAX_GPS_AGE_MS) {
      throw createHttpError('Your GPS location is stale. Please wait for a fresh fix.');
    }
    if (now - new Date(targetLoc.updatedAt).getTime() > MAX_GPS_AGE_MS) {
      throw createHttpError("Target's GPS location is stale.");
    }

    if (
      (actorLoc.accuracy || 0) > MAX_GPS_ACCURACY_METERS ||
      (targetLoc.accuracy || 0) > MAX_GPS_ACCURACY_METERS
    ) {
      throw createHttpError(
        `GPS accuracy too low (must be <= ${MAX_GPS_ACCURACY_METERS}m) to verify capture`
      );
    }

    const distanceMeters =
      calculateDistanceKm(
        actorLoc.latitude,
        actorLoc.longitude,
        targetLoc.latitude,
        targetLoc.longitude
      ) * 1000;

    const effectiveRadius = game.captureRadiusMeters || 100;
    if (distanceMeters > effectiveRadius) {
      throw createHttpError(
        `Target is ${Math.round(distanceMeters)}m away (must be within ${effectiveRadius}m)`
      );
    }

    const capturedAt = new Date();
    const updatedGame = await Game.findOneAndUpdate(
      {
        _id: game._id,
        status: { $in: ACTIVE_STATES },
        playerStatuses: {
          $elemMatch: { userId: targetUserId, status: 'ACTIVE' },
        },
      },
      {
        $set: {
          'playerStatuses.$.status': 'CAUGHT',
          'playerStatuses.$.caughtAt': capturedAt,
          'playerStatuses.$.caughtBy': actorUserId,
        },
      },
      { new: true }
    );

    if (!updatedGame) {
      throw createHttpError('Target was already caught', 409);
    }

    const captureDetails = {
      capturedBy: actorUserId,
      capturedByUsername: actorStatus.username,
      targetUserId,
      targetUsername: targetStatus.username,
      capturedAt,
      distanceMeters: Math.round(distanceMeters),
    };

    const finalizedGame = await finalizeGameResult({
      gameId: updatedGame._id,
      room,
      winnerTeam: 'police',
      terminalStatus: 'POLICE_WIN',
      captureDetails,
    });

    const caughtPlayer = finalizedGame.playerStatuses.find(
      (p) => p.userId.toString() === targetUserId.toString()
    );

    return {
      game: finalizedGame,
      caughtPlayer,
      capturedBy: actorStatus,
      distanceMeters: Math.round(distanceMeters),
      policeWon: true,
    };
  } finally {
    pendingCaptures.delete(lockKey);
  }
};

/**
 * Automatically eliminates any ACTIVE Thief within 10 meters of an ACTIVE Police player.
 * Notifies all players (and specifically the Thief team) when a Thief is eliminated.
 * Ends the game with POLICE_WIN only when all Thieves are eliminated, or reassigns leader if needed.
 */
const evaluateAutoElimination = async (io, room, game) => {
  if (!game || !ACTIVE_STATES.includes(game.status)) {
    return [];
  }

  const activePolice = game.playerStatuses.filter(
    (p) => p.team === 'police' && p.status === 'ACTIVE'
  );
  const activeThieves = game.playerStatuses.filter(
    (p) => p.team === 'thief' && p.status === 'ACTIVE'
  );

  if (activePolice.length === 0 || activeThieves.length === 0) {
    return [];
  }

  const allUserIds = [
    ...activePolice.map((p) => p.userId),
    ...activeThieves.map((p) => p.userId),
  ];

  const locs = await PlayerLocation.find({
    roomId: room._id,
    userId: { $in: allUserIds },
  });

  const locMap = new Map(locs.map((l) => [l.userId.toString(), l]));
  const nowMs = Date.now();
  const effectiveEliminateRadius =
    Number(game.captureRadiusMeters) > 0
      ? Number(game.captureRadiusMeters)
      : AUTO_ELIMINATE_RADIUS_METERS;
  const eliminations = [];

  for (const thief of activeThieves) {
    const thiefId = thief.userId.toString();
    const thiefLoc = locMap.get(thiefId);
    if (!thiefLoc) continue;
    if (nowMs - new Date(thiefLoc.updatedAt).getTime() > MAX_GPS_AGE_MS) continue;

    let closestPolice = null;
    let closestDist = Infinity;

    for (const police of activePolice) {
      const policeLoc = locMap.get(police.userId.toString());
      if (!policeLoc) continue;
      if (nowMs - new Date(policeLoc.updatedAt).getTime() > MAX_GPS_AGE_MS) continue;

      const distMeters =
        calculateDistanceKm(
          policeLoc.latitude,
          policeLoc.longitude,
          thiefLoc.latitude,
          thiefLoc.longitude
        ) * 1000;

      if (distMeters <= effectiveEliminateRadius && distMeters < closestDist) {
        closestDist = distMeters;
        closestPolice = police;
      }
    }

    if (!closestPolice) continue;

    const lockKey = `${room._id.toString()}:${thiefId}`;
    if (pendingCaptures.has(lockKey)) continue;
    pendingCaptures.add(lockKey);

    try {
      const caughtAt = new Date();
      const updatedGame = await Game.findOneAndUpdate(
        {
          _id: game._id,
          status: { $in: ACTIVE_STATES },
          playerStatuses: {
            $elemMatch: { userId: thief.userId, status: 'ACTIVE' },
          },
        },
        {
          $set: {
            'playerStatuses.$.status': 'CAUGHT',
            'playerStatuses.$.caughtAt': caughtAt,
            'playerStatuses.$.caughtBy': closestPolice.userId,
          },
        },
        { new: true }
      );

      if (!updatedGame) continue;

      const roundedDist = Math.round(closestDist);
      const remainingThieves = updatedGame.playerStatuses.filter(
        (p) => p.team === 'thief' && p.status === 'ACTIVE'
      );

      const payload = {
        roomCode: room.roomCode,
        thiefUserId: thiefId,
        thiefUsername: thief.username,
        policeUserId: closestPolice.userId.toString(),
        policeUsername: closestPolice.username,
        distanceMeters: roundedDist,
        remainingThievesCount: remainingThieves.length,
        timestamp: caughtAt.toISOString(),
      };

      eliminations.push(payload);

      if (io) {
        io.to(room.roomCode).emit('player:eliminated', payload);
        io.to(`${room.roomCode}:thief`).emit('game:notification', {
          type: 'warning',
          message: `🚨 ${thief.username} was eliminated by ${closestPolice.username} (${roundedDist}m)! ${remainingThieves.length} thief(s) remaining.`,
          timestamp: caughtAt.toISOString(),
        });
        io.to(`${room.roomCode}:police`).emit('game:notification', {
          type: 'capture',
          message: `🎯 ${closestPolice.username} eliminated ${thief.username} (${roundedDist}m)!`,
          timestamp: caughtAt.toISOString(),
        });
      }

      if (remainingThieves.length === 0) {
        const finalizedGame = await finalizeGameResult({
          gameId: updatedGame._id,
          room,
          winnerTeam: 'police',
          terminalStatus: 'POLICE_WIN',
          captureDetails: {
            capturedBy: closestPolice.userId,
            capturedByUsername: closestPolice.username,
            targetUserId: thief.userId,
            targetUsername: thief.username,
            capturedAt: caughtAt,
            distanceMeters: roundedDist,
          },
        });

        if (io) {
          io.to(room.roomCode).emit('police:win', {
            roomCode: room.roomCode,
            winnerTeam: 'police',
            game: finalizedGame,
            captureDetails: finalizedGame.captureDetails,
          });
          io.to(room.roomCode).emit('game:ended', {
            roomCode: room.roomCode,
            winnerTeam: 'police',
            status: 'POLICE_WIN',
            game: finalizedGame,
          });
          io.to(room.roomCode).emit('game:state:update', {
            roomCode: room.roomCode,
            game: finalizedGame,
          });
        }
        break;
      }

      if (updatedGame.thiefLeaderId?.toString() === thiefId) {
        await reassignLeaderIfNeeded(io, room, updatedGame, 'leader eliminated');
      } else if (io) {
        io.to(room.roomCode).emit('game:state:update', {
          roomCode: room.roomCode,
          game: updatedGame,
        });
      }
    } finally {
      pendingCaptures.delete(lockKey);
    }
  }

  return eliminations;
};

module.exports = {
  MAX_GPS_AGE_MS,
  MAX_GPS_ACCURACY_METERS,
  AUTO_ELIMINATE_RADIUS_METERS,
  attemptCapture,
  evaluateAutoElimination,
};

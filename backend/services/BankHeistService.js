const Game = require('../models/Game');
const PlayerLocation = require('../models/PlayerLocation');
const { createHttpError } = require('../utils/roomHelpers');
const { calculateDistanceKm } = require('../utils/geoUtils');

const BANK_HEIST_DURATION_MS = 2 * 60 * 1000; // 2 minutes
const BANK_HEIST_RADIUS_METERS = 50;
const BANK_CASH_AMOUNT = 500;
const ACTIVE_STATES = ['ESCAPE', 'HUNTING', 'ACTIVE'];

const getActiveHeistForThief = (game, userId) =>
  (game.activeBankHeists || []).find(
    (h) => h.thiefUserId.toString() === userId.toString()
  );

const startBankHeist = async ({ io, room, userId, poiId }) => {
  const game = await Game.findOne({ roomId: room._id });
  if (!game || !ACTIVE_STATES.includes(game.status)) {
    throw createHttpError('Game is not active');
  }

  const playerStatus = game.playerStatuses.find(
    (p) => p.userId.toString() === userId.toString()
  );
  if (!playerStatus || playerStatus.team !== 'thief' || playerStatus.status !== 'ACTIVE') {
    throw createHttpError('Only ACTIVE thieves can start a bank heist', 403);
  }

  const poi = (game.mapPois || []).find((p) => p.id === poiId && p.type === 'bank');
  if (!poi) {
    throw createHttpError('Bank not found on this map', 404);
  }
  if (poi.robbed) {
    throw createHttpError('This bank has already been robbed', 409);
  }

  const existingByPlayer = getActiveHeistForThief(game, userId);
  if (existingByPlayer) {
    throw createHttpError('You already have an active bank heist in progress', 409);
  }

  const existingOnBank = (game.activeBankHeists || []).find((h) => h.poiId === poiId);
  if (existingOnBank) {
    throw createHttpError('Another thief is already robbing this bank', 409);
  }

  const loc = await PlayerLocation.findOne({ roomId: room._id, userId });
  if (!loc) {
    throw createHttpError('GPS location required to start bank heist');
  }

  const distMeters =
    calculateDistanceKm(loc.latitude, loc.longitude, poi.latitude, poi.longitude) * 1000;
  if (distMeters > BANK_HEIST_RADIUS_METERS) {
    throw createHttpError(
      `Move within ${BANK_HEIST_RADIUS_METERS}m of ${poi.name} to start (currently ${Math.round(
        distMeters
      )}m away)`
    );
  }

  const startedAt = new Date();
  const completesAt = new Date(startedAt.getTime() + BANK_HEIST_DURATION_MS);

  const heist = {
    poiId: poi.id,
    poiName: poi.name,
    thiefUserId: userId,
    thiefUsername: playerStatus.username,
    startedAt,
    completesAt,
  };

  game.activeBankHeists.push(heist);
  await game.save();

  if (io) {
    io.to(`${room.roomCode}:thief`).emit('bank:heist:started', {
      roomCode: room.roomCode,
      heist,
    });
    io.to(room.roomCode).emit('game:state:update', {
      roomCode: room.roomCode,
      game,
    });
  }

  return { game, heist };
};

const collectBankCash = async ({ io, room, userId, poiId }) => {
  const game = await Game.findOne({ roomId: room._id });
  if (!game || !ACTIVE_STATES.includes(game.status)) {
    throw createHttpError('Game is not active');
  }

  const playerStatus = game.playerStatuses.find(
    (p) => p.userId.toString() === userId.toString()
  );
  if (!playerStatus || playerStatus.team !== 'thief' || playerStatus.status !== 'ACTIVE') {
    throw createHttpError('Only ACTIVE thieves can collect bank cash', 403);
  }

  const poi = (game.mapPois || []).find((p) => p.id === poiId && p.type === 'bank');
  if (!poi) {
    throw createHttpError('Bank not found on this map', 404);
  }
  if (poi.robbed) {
    throw createHttpError('This bank has already been robbed', 409);
  }

  const heistIdx = (game.activeBankHeists || []).findIndex(
    (h) => h.poiId === poiId && h.thiefUserId.toString() === userId.toString()
  );
  if (heistIdx === -1) {
    throw createHttpError('No active heist found for this bank');
  }

  const heist = game.activeBankHeists[heistIdx];
  if (Date.now() < new Date(heist.completesAt).getTime()) {
    const remainingSec = Math.ceil((new Date(heist.completesAt).getTime() - Date.now()) / 1000);
    throw createHttpError(`Heist still in progress (${remainingSec}s remaining)`);
  }

  const loc = await PlayerLocation.findOne({ roomId: room._id, userId });
  if (!loc) {
    throw createHttpError('GPS location required to collect cash');
  }

  const distMeters =
    calculateDistanceKm(loc.latitude, loc.longitude, poi.latitude, poi.longitude) * 1000;
  if (distMeters > BANK_HEIST_RADIUS_METERS) {
    throw createHttpError(
      `Stay within ${BANK_HEIST_RADIUS_METERS}m of ${poi.name} to collect cash`
    );
  }

  const amount = poi.cashAmount || BANK_CASH_AMOUNT;
  poi.robbed = true;
  poi.robbedBy = userId;
  poi.robbedByUsername = playerStatus.username;
  poi.robbedAt = new Date();

  game.activeBankHeists.splice(heistIdx, 1);
  game.thiefBankCash = (game.thiefBankCash || 0) + amount;
  await game.save();

  if (io) {
    io.to(room.roomCode).emit('bank:heist:completed', {
      roomCode: room.roomCode,
      poiId: poi.id,
      poiName: poi.name,
      amount,
      thiefBankCash: game.thiefBankCash,
      thiefUsername: playerStatus.username,
    });
    io.to(`${room.roomCode}:thief`).emit('game:notification', {
      type: 'info',
      message: `💰 ${playerStatus.username} collected $${amount} from ${poi.name}! Team Cash: $${game.thiefBankCash}`,
      timestamp: new Date().toISOString(),
    });
    io.to(room.roomCode).emit('game:state:update', {
      roomCode: room.roomCode,
      game,
    });
  }

  return { game, amount, thiefBankCash: game.thiefBankCash };
};

const cancelBankHeist = async ({ io, room, userId, reason = 'escaped' }) => {
  const game = await Game.findOne({ roomId: room._id });
  if (!game || !Array.isArray(game.activeBankHeists) || game.activeBankHeists.length === 0) {
    return null;
  }

  const idx = game.activeBankHeists.findIndex(
    (h) => h.thiefUserId.toString() === userId.toString()
  );
  if (idx === -1) return null;

  const [removed] = game.activeBankHeists.splice(idx, 1);
  await game.save();

  if (io) {
    io.to(`${room.roomCode}:thief`).emit('bank:heist:cancelled', {
      roomCode: room.roomCode,
      poiId: removed.poiId,
      poiName: removed.poiName,
      thiefUserId: userId.toString(),
      reason,
    });
    io.to(room.roomCode).emit('game:state:update', {
      roomCode: room.roomCode,
      game,
    });
  }

  return removed;
};

/**
 * Automatically aborts active bank heists if the thief leaves the bank radius or is no longer ACTIVE.
 */
const evaluateActiveBankHeists = async (io, room, game) => {
  if (!game || !Array.isArray(game.activeBankHeists) || game.activeBankHeists.length === 0) {
    return;
  }

  const freshGame = await Game.findById(game._id);
  if (!freshGame || !freshGame.activeBankHeists.length) return;

  const remaining = [];
  const cancelled = [];

  for (const heist of freshGame.activeBankHeists) {
    const pStatus = freshGame.playerStatuses.find(
      (p) => p.userId.toString() === heist.thiefUserId.toString()
    );
    if (!pStatus || pStatus.status !== 'ACTIVE') {
      cancelled.push({ heist, reason: 'eliminated' });
      continue;
    }

    const poi = (freshGame.mapPois || []).find((p) => p.id === heist.poiId);
    const loc = await PlayerLocation.findOne({
      roomId: room._id,
      userId: heist.thiefUserId,
    });

    if (!poi || !loc) {
      remaining.push(heist);
      continue;
    }

    const distMeters =
      calculateDistanceKm(loc.latitude, loc.longitude, poi.latitude, poi.longitude) * 1000;

    if (distMeters > BANK_HEIST_RADIUS_METERS) {
      cancelled.push({ heist, reason: 'left_area' });
    } else {
      remaining.push(heist);
    }
  }

  if (cancelled.length === 0) return;

  freshGame.activeBankHeists = remaining;
  await freshGame.save();

  if (io) {
    for (const { heist, reason } of cancelled) {
      io.to(`${room.roomCode}:thief`).emit('bank:heist:cancelled', {
        roomCode: room.roomCode,
        poiId: heist.poiId,
        poiName: heist.poiName,
        thiefUserId: heist.thiefUserId.toString(),
        reason,
      });
      if (reason === 'left_area') {
        io.to(`${room.roomCode}:thief`).emit('game:notification', {
          type: 'warning',
          message: `⚠️ ${heist.thiefUsername} left ${heist.poiName} — bank heist aborted!`,
          timestamp: new Date().toISOString(),
        });
      }
    }
    io.to(room.roomCode).emit('game:state:update', {
      roomCode: room.roomCode,
      game: freshGame,
    });
  }
};

module.exports = {
  BANK_HEIST_DURATION_MS,
  BANK_HEIST_RADIUS_METERS,
  BANK_CASH_AMOUNT,
  startBankHeist,
  collectBankCash,
  cancelBankHeist,
  evaluateActiveBankHeists,
};

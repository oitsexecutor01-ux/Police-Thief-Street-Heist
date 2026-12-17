const Game = require('../models/Game');
const PlayerLocation = require('../models/PlayerLocation');
const { createHttpError } = require('../utils/roomHelpers');
const { calculateDistanceKm } = require('../utils/geoUtils');

const POI_ABILITY_RADIUS_METERS = 50;
const ACTIVE_STATES = ['ESCAPE', 'HUNTING', 'ACTIVE'];

const getOrCreateEffectEntry = (game, userId) => {
  if (!Array.isArray(game.playerEffects)) {
    game.playerEffects = [];
  }
  let entry = game.playerEffects.find(
    (e) => e.userId.toString() === userId.toString()
  );
  if (!entry) {
    game.playerEffects.push({ userId });
    entry = game.playerEffects[game.playerEffects.length - 1];
  }
  return entry;
};

const isThiefHiddenInPark = (game, lat, lon) => {
  if (!game || lat == null || lon == null) return false;
  return (game.mapPois || []).some(
    (p) =>
      p.type === 'park' &&
      calculateDistanceKm(lat, lon, p.latitude, p.longitude) * 1000 <=
        POI_ABILITY_RADIUS_METERS
  );
};

const getPlayerEffect = (game, userId) =>
  (game?.playerEffects || []).find(
    (e) => e.userId.toString() === userId.toString()
  );

const isEffectActive = (dateVal) =>
  Boolean(dateVal && new Date(dateVal).getTime() > Date.now());

const activatePoiAbility = async ({ io, room, userId, poiId }) => {
  const game = await Game.findOne({ roomId: room._id });
  if (!game || !ACTIVE_STATES.includes(game.status)) {
    throw createHttpError('Game is not active');
  }

  const playerStatus = game.playerStatuses.find(
    (p) => p.userId.toString() === userId.toString()
  );
  if (!playerStatus || playerStatus.status !== 'ACTIVE') {
    throw createHttpError('Only ACTIVE players can use POI abilities', 403);
  }

  const poi = (game.mapPois || []).find((p) => p.id === poiId);
  if (!poi) {
    throw createHttpError('POI not found on this map', 404);
  }
  if (poi.collected) {
    throw createHttpError('This location ability has already been used', 409);
  }

  const loc = await PlayerLocation.findOne({ roomId: room._id, userId });
  if (!loc) {
    throw createHttpError('GPS location required to use this location');
  }

  const distMeters =
    calculateDistanceKm(loc.latitude, loc.longitude, poi.latitude, poi.longitude) *
    1000;
  if (distMeters > POI_ABILITY_RADIUS_METERS) {
    throw createHttpError(
      `Move within ${POI_ABILITY_RADIUS_METERS}m of ${poi.name} (currently ${Math.round(
        distMeters
      )}m away)`
    );
  }

  const now = new Date();
  let message = '';
  let abilityName = '';

  if (poi.type === 'petrol_bunk') {
    const effect = getOrCreateEffectEntry(game, userId);
    const until = new Date(now.getTime() + 2 * 60 * 1000);
    if (playerStatus.team === 'police') {
      effect.radarBoostUntil = until;
      abilityName = 'Radar Range Boost (2:00)';
      message = `⛽ ${playerStatus.username} refueled at ${poi.name}! Radar range boosted to 200m for 2 minutes.`;
    } else {
      effect.speedBoostUntil = until;
      abilityName = 'Speed Boost (2:00)';
      message = `⛽ ${playerStatus.username} refueled at ${poi.name}! Speed Boost active for 2 minutes.`;
    }
    poi.collected = true;
    poi.collectedBy = userId;
    poi.collectedAt = now;
  } else if (poi.type === 'food_stall') {
    if (playerStatus.team !== 'thief') {
      throw createHttpError('Only Thieves can activate Food Stall Stealth', 403);
    }
    const effect = getOrCreateEffectEntry(game, userId);
    effect.stealthUntil = new Date(now.getTime() + 60 * 1000);
    abilityName = 'Stealth Mode (1:00)';
    message = `🍔 ${playerStatus.username} used ${poi.name}! Hidden from Police 100m alerts for 1 minute.`;
    poi.collected = true;
    poi.collectedBy = userId;
    poi.collectedAt = now;
  } else if (poi.type === 'hospital') {
    if (playerStatus.team !== 'thief') {
      throw createHttpError('Only Thieves can use Hospital Revive / Safe Zone', 403);
    }
    const caughtTeammate = game.playerStatuses.find(
      (p) => p.team === 'thief' && p.status === 'CAUGHT'
    );
    if (!game.hospitalReviveUsed && caughtTeammate) {
      caughtTeammate.status = 'ACTIVE';
      caughtTeammate.caughtAt = null;
      caughtTeammate.caughtBy = null;
      game.hospitalReviveUsed = true;
      abilityName = `Revived ${caughtTeammate.username}`;
      message = `🏥 ${playerStatus.username} revived ${caughtTeammate.username} at ${poi.name}!`;
    } else {
      const effect = getOrCreateEffectEntry(game, userId);
      effect.safeZoneUntil = new Date(now.getTime() + 30 * 1000);
      abilityName = 'Safe Zone Shield (0:30)';
      message = `🏥 ${playerStatus.username} activated a 30s Safe Zone shield at ${poi.name}!`;
    }
    poi.collected = true;
    poi.collectedBy = userId;
    poi.collectedAt = now;
  } else if (poi.type === 'police_station') {
    if (playerStatus.team !== 'police') {
      throw createHttpError('Only Police can use Police Station Fast Tracking', 403);
    }
    game.trackingInterval = 15 * 1000;
    game.nextLeaderUpdateAt = now;
    abilityName = 'Fast Tracking (15s)';
    message = `🚓 ${playerStatus.username} activated Fast Tracking at ${poi.name}! Leader updates now every 15s.`;
    poi.collected = true;
    poi.collectedBy = userId;
    poi.collectedAt = now;
  } else {
    throw createHttpError(`No activatable ability for ${poi.type}`);
  }

  await game.save();

  if (io) {
    io.to(room.roomCode).emit('poi:ability:activated', {
      roomCode: room.roomCode,
      poiId: poi.id,
      poiType: poi.type,
      abilityName,
      userId: userId.toString(),
      username: playerStatus.username,
    });
    io.to(room.roomCode).emit('game:notification', {
      type: 'info',
      message,
      timestamp: now.toISOString(),
    });
    io.to(room.roomCode).emit('game:state:update', {
      roomCode: room.roomCode,
      game,
    });
  }

  return { game, abilityName, message };
};

module.exports = {
  POI_ABILITY_RADIUS_METERS,
  isThiefHiddenInPark,
  getPlayerEffect,
  isEffectActive,
  activatePoiAbility,
};

const Game = require('../models/Game');
const PlayerLocation = require('../models/PlayerLocation');
const { createHttpError } = require('../utils/roomHelpers');
const { calculateDistanceKm } = require('../utils/geoUtils');

const POLICE_BOOST_DURATION_MS = 2 * 60 * 1000; // 2 minutes
const POLICE_BOOST_AUTO_PICKUP_METERS = 30;
const POLICE_BOOST_MANUAL_PICKUP_METERS = 50;
const ACTIVE_STATES = ['ESCAPE', 'HUNTING', 'ACTIVE'];

const isPoliceBoostActive = (game) =>
  Boolean(
    game?.policeBoostActiveUntil &&
      new Date(game.policeBoostActiveUntil).getTime() > Date.now()
  );

const broadcastAllThievesToPolice = async (io, room, game) => {
  if (!io) return;

  const activeThieves = (game.playerStatuses || []).filter(
    (p) => p.team === 'thief' && p.status === 'ACTIVE'
  );
  if (activeThieves.length === 0) return;

  const thiefLocs = await PlayerLocation.find({
    roomId: room._id,
    userId: { $in: activeThieves.map((t) => t.userId) },
  });

  const statusMap = new Map(
    activeThieves.map((t) => [t.userId.toString(), t])
  );

  for (const loc of thiefLocs) {
    const uid = loc.userId.toString();
    const ps = statusMap.get(uid);
    const payload = {
      userId: uid,
      username: ps?.username || 'Thief',
      team: 'thief',
      playerStatus: ps?.status || 'ACTIVE',
      isLeader: uid === game.thiefLeaderId?.toString(),
      latitude: loc.latitude,
      longitude: loc.longitude,
      accuracy: loc.accuracy || 0,
      updatedAt: loc.updatedAt,
      boostRevealed: true,
    };
    io.to(`${room.roomCode}:police`).emit('location:received', payload);
    io.to(`${room.roomCode}:police`).emit('player:location:changed', payload);
  }
};

const activateBoostOnGame = async ({
  io,
  room,
  game,
  poiId,
  policeUserId,
  policeUsername,
}) => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + POLICE_BOOST_DURATION_MS);

  const updatedGame = await Game.findOneAndUpdate(
    {
      _id: game._id,
      status: { $in: ACTIVE_STATES },
      mapPois: {
        $elemMatch: { id: poiId, type: 'police_boost', collected: { $ne: true } },
      },
    },
    {
      $set: {
        'mapPois.$.collected': true,
        'mapPois.$.collectedBy': policeUserId,
        'mapPois.$.collectedAt': now,
        policeBoostActiveUntil: expiresAt,
        policeBoostActivatedBy: policeUsername,
      },
    },
    { new: true }
  );

  if (!updatedGame) {
    return null;
  }

  if (io) {
    io.to(room.roomCode).emit('police:boost:activated', {
      roomCode: room.roomCode,
      poiId,
      activatedBy: policeUsername,
      expiresAt: expiresAt.toISOString(),
    });
    io.to(`${room.roomCode}:police`).emit('game:notification', {
      type: 'info',
      message: `⚡ ${policeUsername} collected Radar Boost! All thieves' locations revealed for 2 minutes!`,
      timestamp: now.toISOString(),
    });
    io.to(`${room.roomCode}:thief`).emit('game:notification', {
      type: 'warning',
      message: `🚨 ${policeUsername} activated Radar Boost! All thieves are visible to Police for 2 minutes!`,
      timestamp: now.toISOString(),
    });
    io.to(room.roomCode).emit('game:state:update', {
      roomCode: room.roomCode,
      game: updatedGame,
    });
  }

  await broadcastAllThievesToPolice(io, room, updatedGame);
  return updatedGame;
};

const collectPoliceBoost = async ({ io, room, userId, poiId }) => {
  const game = await Game.findOne({ roomId: room._id });
  if (!game || !ACTIVE_STATES.includes(game.status)) {
    throw createHttpError('Game is not active');
  }

  const playerStatus = game.playerStatuses.find(
    (p) => p.userId.toString() === userId.toString()
  );
  if (!playerStatus || playerStatus.team !== 'police' || playerStatus.status !== 'ACTIVE') {
    throw createHttpError('Only ACTIVE Police can collect a Police Boost', 403);
  }

  const poi = (game.mapPois || []).find(
    (p) => p.id === poiId && p.type === 'police_boost'
  );
  if (!poi) {
    throw createHttpError('Police Boost not found on this map', 404);
  }
  if (poi.collected) {
    throw createHttpError('This boost has already been collected', 409);
  }

  const loc = await PlayerLocation.findOne({ roomId: room._id, userId });
  if (!loc) {
    throw createHttpError('GPS location required to collect boost');
  }

  const distMeters =
    calculateDistanceKm(loc.latitude, loc.longitude, poi.latitude, poi.longitude) * 1000;
  if (distMeters > POLICE_BOOST_MANUAL_PICKUP_METERS) {
    throw createHttpError(
      `Move within ${POLICE_BOOST_MANUAL_PICKUP_METERS}m of ${poi.name} to collect (currently ${Math.round(
        distMeters
      )}m away)`
    );
  }

  const updatedGame = await activateBoostOnGame({
    io,
    room,
    game,
    poiId: poi.id,
    policeUserId: userId,
    policeUsername: playerStatus.username,
  });

  if (!updatedGame) {
    throw createHttpError('Boost was already collected', 409);
  }

  return { game: updatedGame };
};

const evaluatePoliceBoostPickup = async (
  io,
  room,
  game,
  policeUserId,
  policeUsername,
  latitude,
  longitude
) => {
  if (!game || !ACTIVE_STATES.includes(game.status)) return null;

  const boostPois = (game.mapPois || []).filter(
    (p) => p.type === 'police_boost' && !p.collected
  );
  if (boostPois.length === 0) return null;

  for (const poi of boostPois) {
    const distMeters =
      calculateDistanceKm(latitude, longitude, poi.latitude, poi.longitude) * 1000;
    if (distMeters <= POLICE_BOOST_AUTO_PICKUP_METERS) {
      return activateBoostOnGame({
        io,
        room,
        game,
        poiId: poi.id,
        policeUserId,
        policeUsername,
      });
    }
  }

  return null;
};

module.exports = {
  POLICE_BOOST_DURATION_MS,
  POLICE_BOOST_AUTO_PICKUP_METERS,
  POLICE_BOOST_MANUAL_PICKUP_METERS,
  isPoliceBoostActive,
  collectPoliceBoost,
  evaluatePoliceBoostPickup,
};

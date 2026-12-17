const Room = require('../models/Room');
const Game = require('../models/Game');
const PlayerLocation = require('../models/PlayerLocation');
const {
  createHttpError,
  isRoomHost,
  validateLobbyReady,
} = require('../utils/roomHelpers');
const { isValidCoordinates, calculateDistanceKm } = require('../utils/geoUtils');
const {
  getAuthorizedLocationsForUser,
} = require('./LocationVisibilityService');
const { generateMapPois } = require('./MapPoiService');

const HIDE_DURATION_MS = 5 * 60 * 1000;
const LEADER_UPDATE_INTERVAL_MS = 30 * 1000;
const NEARBY_POLICE_RADIUS_KM = 0.1;
const DEFAULT_MAP_CENTER = { latitude: 28.6139, longitude: 77.209 };

const ACTIVE_GAME_STATES = ['ESCAPE', 'HUNTING', 'ACTIVE'];
const TERMINAL_GAME_STATES = ['POLICE_WIN', 'THIEF_WIN', 'COMPLETED'];

const VALID_GAME_STATES = [
  'WAITING',
  'ROLE_ASSIGNMENT',
  'ESCAPE',
  'HUNTING',
  'CAPTURED',
  'ACTIVE',
  'PAUSED',
  'POLICE_WIN',
  'THIEF_WIN',
  'COMPLETED',
];

const isGameActive = (game) => Boolean(game && ACTIVE_GAME_STATES.includes(game.status));
const isGameCompleted = (game) =>
  Boolean(game && TERMINAL_GAME_STATES.includes(game.status));

/**
 * Starts a new Game session in ESCAPE state, preventing duplicate starts.
 */
const startGame = async ({ roomCode, hostUserId, mapCenterInput, captureRadiusInput }) => {
  const room = await Room.findOne({ roomCode: roomCode.trim().toUpperCase() });
  if (!room) {
    throw createHttpError(`Room "${roomCode}" not found`, 404);
  }

  if (!isRoomHost(room, hostUserId)) {
    throw createHttpError('Only the Host can start the game', 403);
  }

  const existingGame = await Game.findOne({ roomId: room._id });
  if (existingGame && !isGameCompleted(existingGame)) {
    throw createHttpError('Game has already started for this room', 409);
  }

  validateLobbyReady(room);

  const selectedLeader = room.initialThiefLeaderId
    ? room.players.find(
        (p) =>
          p.team === 'thief' &&
          p.userId.toString() === room.initialThiefLeaderId.toString()
      )
    : null;
  const firstThief = selectedLeader || room.players.find((p) => p.team === 'thief');

  const lat = Number(mapCenterInput?.latitude);
  const lon = Number(mapCenterInput?.longitude);
  const mapCenter = isValidCoordinates(lat, lon)
    ? { latitude: lat, longitude: lon }
    : DEFAULT_MAP_CENTER;

  const now = new Date();
  const durationMs = (room.gameDuration || 20) * 60 * 1000;
  const gameEndsAt = new Date(now.getTime() + durationMs);

  const playerStatuses = room.players.map((p) => ({
    userId: p.userId,
    username: p.username,
    team: p.team,
    status: p.connectionStatus === 'online' ? 'ACTIVE' : 'DISCONNECTED',
  }));

  const mapRadius = room.mapRadius || 5;
  const parsedCaptureRadius = Number(captureRadiusInput);
  const captureRadiusMeters =
    Number.isFinite(parsedCaptureRadius) &&
    parsedCaptureRadius >= 1 &&
    parsedCaptureRadius <= 200
      ? parsedCaptureRadius
      : room.captureRadiusMeters || 5;
  const mapPois = await generateMapPois(mapCenter, mapRadius);

  const game = await Game.create({
    roomId: room._id,
    gameStartedAt: now,
    gameEndsAt,
    currentPhase: 'HIDING',
    visibilityPhase: 'hidden',
    hidingDuration: HIDE_DURATION_MS,
    trackingInterval: LEADER_UPDATE_INTERVAL_MS,
    mapCenter,
    mapRadius,
    mapPois,
    captureRadiusMeters,
    thiefLeaderId: firstThief.userId,
    playerStatuses,
    status: 'ESCAPE',
  });

  room.captureRadiusMeters = captureRadiusMeters;

  room.status = 'active';
  await room.save();

  return { room, game };
};

/**
 * Transitions Game state by Host, blocking modifications to completed games.
 */
const updateGameState = async ({ roomCode, hostUserId, nextState }) => {
  if (!VALID_GAME_STATES.includes(nextState)) {
    throw createHttpError(`Invalid game state: ${nextState}`);
  }

  const room = await Room.findOne({ roomCode: roomCode.trim().toUpperCase() });
  if (!room) {
    throw createHttpError(`Room "${roomCode}" not found`, 404);
  }

  if (!isRoomHost(room, hostUserId)) {
    throw createHttpError('Only the Host can change game state', 403);
  }

  const game = await Game.findOne({ roomId: room._id });
  if (!game) {
    throw createHttpError('Game session not found', 404);
  }

  if (isGameCompleted(game)) {
    throw createHttpError('Completed games cannot be modified', 400);
  }

  if (nextState === 'PAUSED' && isGameActive(game)) {
    game.pausedAt = new Date();
    game.status = 'PAUSED';
  } else if (
    (nextState === 'ACTIVE' || nextState === 'ESCAPE' || nextState === 'HUNTING') &&
    game.status === 'PAUSED' &&
    game.pausedAt
  ) {
    const pausedMs = Date.now() - new Date(game.pausedAt).getTime();
    game.gameStartedAt = new Date(new Date(game.gameStartedAt).getTime() + pausedMs);
    game.gameEndsAt = new Date(new Date(game.gameEndsAt).getTime() + pausedMs);
    if (game.nextLeaderUpdateAt) {
      game.nextLeaderUpdateAt = new Date(
        new Date(game.nextLeaderUpdateAt).getTime() + pausedMs
      );
    }
    game.pausedAt = null;
    game.status = game.currentPhase === 'LEADER_TRACKING' ? 'HUNTING' : 'ESCAPE';
  } else {
    game.status = nextState;
  }

  await game.save();

  if (isGameCompleted(game)) {
    room.status = 'finished';
    await room.save();
  }

  return { room, game };
};

const findNearbyOpponents = async (room, game, userId, team, latitude, longitude) => {
  const targetTeam = team === 'police' ? 'thief' : 'police';
  const activeOpponents = (game.playerStatuses || []).filter(
    (p) => p.team === targetTeam && p.status === 'ACTIVE'
  );
  if (activeOpponents.length === 0) return [];

  const opponentIds = activeOpponents.map((p) => p.userId);
  const locs = await PlayerLocation.find({
    roomId: room._id,
    userId: { $in: opponentIds },
  });

  const nearby = [];
  for (const loc of locs) {
    const distKm = calculateDistanceKm(
      latitude,
      longitude,
      loc.latitude,
      loc.longitude
    );
    if (distKm <= NEARBY_POLICE_RADIUS_KM) {
      nearby.push({
        userId: loc.userId.toString(),
        distanceMeters: Math.round(distKm * 1000),
      });
    }
  }
  return nearby;
};

module.exports = {
  HIDE_DURATION_MS,
  LEADER_UPDATE_INTERVAL_MS,
  NEARBY_POLICE_RADIUS_KM,
  ACTIVE_GAME_STATES,
  TERMINAL_GAME_STATES,
  VALID_GAME_STATES,
  isGameActive,
  isGameCompleted,
  startGame,
  updateGameState,
  getAuthorizedLocationsForUser,
  findNearbyOpponents,
};

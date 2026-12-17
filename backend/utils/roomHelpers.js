const Room = require('../models/Room');
const generateRoomCode = require('./generateRoomCode');

const createHttpError = (message, statusCode = 400) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
};

/**
 * Generates a unique 6-character room code not currently in use.
 */
const createUniqueRoomCode = async () => {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const roomCode = generateRoomCode(6);
    const exists = await Room.exists({ roomCode });
    if (!exists) return roomCode;
  }
  throw createHttpError('Unable to generate a unique room code. Please try again.', 500);
};

const isRoomMember = (room, userId) =>
  room.players.some((p) => p.userId.toString() === userId.toString());

const isRoomHost = (room, userId) =>
  room.hostId.toString() === userId.toString();

/**
 * Validates and normalizes room settings for creation or host updates.
 */
const normalizeRoomSettings = (input, currentPlayerCount = 1) => {
  const maxPlayers = Number(input.maxPlayers ?? 10);
  if (!Number.isInteger(maxPlayers) || maxPlayers < 2 || maxPlayers > 20) {
    throw createHttpError('Maximum players must be an integer between 2 and 20');
  }

  if (maxPlayers < currentPlayerCount) {
    throw createHttpError(
      `Maximum players (${maxPlayers}) cannot be less than current players (${currentPlayerCount})`
    );
  }

  const defaultHalf = Math.ceil(maxPlayers / 2);
  const policeMaxSize = Number(input.policeMaxSize ?? defaultHalf);
  const thiefMaxSize = Number(input.thiefMaxSize ?? maxPlayers - policeMaxSize);

  if (
    !Number.isInteger(policeMaxSize) ||
    !Number.isInteger(thiefMaxSize) ||
    policeMaxSize < 1 ||
    thiefMaxSize < 1
  ) {
    throw createHttpError('Police and Thief team sizes must each be at least 1');
  }

  if (policeMaxSize + thiefMaxSize > maxPlayers) {
    throw createHttpError(
      `Combined team sizes (${policeMaxSize + thiefMaxSize}) cannot exceed max players (${maxPlayers})`
    );
  }

  const gameDuration = Number(input.gameDuration ?? 20);
  if (!Number.isInteger(gameDuration) || gameDuration < 5 || gameDuration > 180) {
    throw createHttpError('Game duration must be between 5 and 180 minutes');
  }

  const mapRadius = Number(input.mapRadius ?? 5);
  if (Number.isNaN(mapRadius) || mapRadius < 1 || mapRadius > 25) {
    throw createHttpError('Map radius must be between 1 and 25 KM');
  }

  const captureRadiusMeters = Number(input.captureRadiusMeters ?? 100);
  if (
    Number.isNaN(captureRadiusMeters) ||
    captureRadiusMeters < 10 ||
    captureRadiusMeters > 200
  ) {
    throw createHttpError('Capture radius must be between 10 and 200 meters');
  }

  const visibility = input.visibility === 'private' ? 'private' : 'public';
  const allowTeamSwitch =
    input.allowTeamSwitch !== undefined ? Boolean(input.allowTeamSwitch) : true;

  return {
    maxPlayers,
    policeMaxSize,
    thiefMaxSize,
    gameDuration,
    mapRadius,
    captureRadiusMeters,
    visibility,
    allowTeamSwitch,
  };
};

/**
 * Assigns or switches a player's team with full server-side authorization and balancing checks.
 */
const assignPlayerTeam = async (room, actorId, targetUserId, targetTeam) => {
  if (!['police', 'thief', 'unassigned'].includes(targetTeam)) {
    throw createHttpError('Invalid team selection. Must be police, thief, or unassigned.');
  }

  if (!isRoomMember(room, actorId)) {
    throw createHttpError('Only room members can perform team actions', 403);
  }

  const actorIsHost = isRoomHost(room, actorId);
  const isSelf = actorId.toString() === targetUserId.toString();

  if (!actorIsHost && !isSelf) {
    throw createHttpError('Only the Host can assign other players to teams', 403);
  }

  if (!actorIsHost && isSelf && !room.allowTeamSwitch) {
    throw createHttpError('Host has locked team switching', 403);
  }

  const player = room.players.find(
    (p) => p.userId.toString() === targetUserId.toString()
  );
  if (!player) {
    throw createHttpError('Target player is not in this room', 404);
  }

  if (player.team === targetTeam) {
    return room;
  }

  if (targetTeam === 'police') {
    const policeCount = room.players.filter((p) => p.team === 'police').length;
    if (policeCount >= room.policeMaxSize) {
      throw createHttpError(`Police Team is full (max ${room.policeMaxSize})`);
    }
  } else if (targetTeam === 'thief') {
    const thiefCount = room.players.filter((p) => p.team === 'thief').length;
    if (thiefCount >= room.thiefMaxSize) {
      throw createHttpError(`Thief Team is full (max ${room.thiefMaxSize})`);
    }
  }

  player.team = targetTeam;
  if (room.status === 'ready') {
    room.status = 'waiting';
  }
  await room.save();
  return room;
};

/**
 * Removes a player from a room, transfers host if necessary, and deletes empty rooms.
 */
const removePlayerFromRoom = async (room, userId) => {
  const beforeCount = room.players.length;
  room.players = room.players.filter(
    (p) => p.userId.toString() !== userId.toString()
  );

  if (room.players.length === beforeCount) {
    return { deleted: false, removed: false, room };
  }

  if (room.players.length === 0) {
    await Room.deleteOne({ _id: room._id });
    return { deleted: true, removed: true, room: null };
  }

  // Transfer host if the host left
  if (isRoomHost(room, userId)) {
    const nextOnline = room.players.find((p) => p.connectionStatus === 'online');
    const nextHost = nextOnline || room.players[0];
    room.hostId = nextHost.userId;
  }

  if (room.status === 'ready') {
    room.status = 'waiting';
  }

  await room.save();
  return { deleted: false, removed: true, room };
};

/**
 * Validates whether a lobby is ready to start (Step 2 validation only).
 */
const validateLobbyReady = (room) => {
  if (room.players.length < 2) {
    throw createHttpError('At least 2 players are required to start the game');
  }

  const unassigned = room.players.filter((p) => p.team === 'unassigned');
  if (unassigned.length > 0) {
    throw createHttpError(
      `${unassigned.length} player(s) are still unassigned. Assign all players to Police or Thief Team.`
    );
  }

  const policeCount = room.players.filter((p) => p.team === 'police').length;
  const thiefCount = room.players.filter((p) => p.team === 'thief').length;

  if (policeCount < 1 || thiefCount < 1) {
    throw createHttpError('Both Police Team and Thief Team must have at least 1 player');
  }

  if (policeCount > room.policeMaxSize || thiefCount > room.thiefMaxSize) {
    throw createHttpError('Team player counts exceed configured team limits');
  }

  // Fair team balancing check: if teams have equal capacity, keep difference <= 1
  if (room.policeMaxSize === room.thiefMaxSize && Math.abs(policeCount - thiefCount) > 1) {
    throw createHttpError(
      `Teams are unbalanced (${policeCount} Police vs ${thiefCount} Thief). Balance teams within 1 player.`
    );
  }

  return {
    policeCount,
    thiefCount,
    totalPlayers: room.players.length,
  };
};

module.exports = {
  createHttpError,
  createUniqueRoomCode,
  isRoomMember,
  isRoomHost,
  normalizeRoomSettings,
  assignPlayerTeam,
  removePlayerFromRoom,
  validateLobbyReady,
};

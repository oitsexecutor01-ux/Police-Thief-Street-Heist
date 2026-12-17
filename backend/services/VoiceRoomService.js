const jwt = require('jsonwebtoken');
const Room = require('../models/Room');
const { createHttpError } = require('../utils/roomHelpers');

// Isolated in-memory voice rooms keyed by roomCode -> Map<userId, participant>
const voiceRooms = new Map();

const VOICE_TOKEN_TTL = '15m';

const getVoiceRoomKey = (roomCode) => `voice:${roomCode.toUpperCase()}:thief`;

/**
 * Validates that a user is an authenticated Thief member of the given room.
 */
const assertThiefVoiceAccess = async (roomCode, userId) => {
  const normalizedCode = (roomCode || '').trim().toUpperCase();
  const room = await Room.findOne({ roomCode: normalizedCode });
  if (!room) {
    throw createHttpError(`Room "${normalizedCode}" not found`, 404);
  }

  const member = room.players.find(
    (p) => p.userId.toString() === userId.toString()
  );
  if (!member) {
    throw createHttpError('Access denied: you are not a member of this room', 403);
  }

  if (member.team !== 'thief') {
    throw createHttpError(
      'Access denied: voice chat is restricted to the Thief Team',
      403
    );
  }

  return { room, member, roomCode: normalizedCode };
};

/**
 * Issues a short-lived JWT specifically scoped to a single Thief voice room.
 */
const issueVoiceToken = ({ userId, username, roomCode }) => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }

  return jwt.sign(
    {
      sub: userId.toString(),
      username,
      roomCode: roomCode.toUpperCase(),
      role: 'thief',
      purpose: 'thief_voice',
    },
    secret,
    { expiresIn: VOICE_TOKEN_TTL }
  );
};

/**
 * Verifies a short-lived Thief voice token against expected userId and roomCode.
 */
const verifyVoiceToken = (token, expectedUserId, expectedRoomCode) => {
  if (!token) {
    throw createHttpError('Voice access token is required', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    throw createHttpError('Invalid or expired voice access token', 401);
  }

  if (
    decoded.purpose !== 'thief_voice' ||
    decoded.role !== 'thief' ||
    decoded.sub !== expectedUserId.toString() ||
    decoded.roomCode !== expectedRoomCode.toUpperCase()
  ) {
    throw createHttpError('Voice token does not match session or role', 403);
  }

  return decoded;
};

const getParticipants = (roomCode) => {
  const map = voiceRooms.get(roomCode.toUpperCase());
  return map ? Array.from(map.values()) : [];
};

const addParticipant = (roomCode, { userId, username, socketId }) => {
  const code = roomCode.toUpperCase();
  if (!voiceRooms.has(code)) {
    voiceRooms.set(code, new Map());
  }
  const map = voiceRooms.get(code);
  const participant = {
    userId: userId.toString(),
    username,
    socketId,
    muted: false,
    speaking: false,
    joinedAt: new Date().toISOString(),
  };
  map.set(userId.toString(), participant);
  return participant;
};

const updateParticipantState = (roomCode, userId, patch) => {
  const map = voiceRooms.get(roomCode.toUpperCase());
  if (!map) return null;
  const entry = map.get(userId.toString());
  if (!entry) return null;
  Object.assign(entry, patch);
  return entry;
};

const removeParticipant = (roomCode, userId) => {
  const code = roomCode.toUpperCase();
  const map = voiceRooms.get(code);
  if (!map) return false;
  const deleted = map.delete(userId.toString());
  if (map.size === 0) {
    voiceRooms.delete(code);
  }
  return deleted;
};

const removeParticipantFromAllRooms = (userId) => {
  const uid = userId.toString();
  const affectedRooms = [];
  for (const [code, map] of voiceRooms.entries()) {
    if (map.has(uid)) {
      map.delete(uid);
      affectedRooms.push(code);
      if (map.size === 0) {
        voiceRooms.delete(code);
      }
    }
  }
  return affectedRooms;
};

const isParticipantInRoom = (roomCode, userId) => {
  const map = voiceRooms.get(roomCode.toUpperCase());
  return Boolean(map && map.has(userId.toString()));
};

const getParticipantSocketId = (roomCode, userId) => {
  const map = voiceRooms.get(roomCode.toUpperCase());
  return map?.get(userId.toString())?.socketId || null;
};

module.exports = {
  getVoiceRoomKey,
  assertThiefVoiceAccess,
  issueVoiceToken,
  verifyVoiceToken,
  getParticipants,
  addParticipant,
  updateParticipantState,
  removeParticipant,
  removeParticipantFromAllRooms,
  isParticipantInRoom,
  getParticipantSocketId,
};

const Room = require('../models/Room');
const {
  createUniqueRoomCode,
  isRoomMember,
  isRoomHost,
  normalizeRoomSettings,
  assignPlayerTeam,
  removePlayerFromRoom,
  validateLobbyReady,
} = require('../utils/roomHelpers');
const { assignInitialLeader } = require('../services/LeaderAssignmentService');

const emitRoomUpdate = (req, room) => {
  const io = req.app.get('io');
  if (io && room) {
    io.to(room.roomCode).emit('room:update', { room });
  }
};

/**
 * @desc    Create a new multiplayer game room
 * @route   POST /api/rooms
 * @access  Private
 */
const createRoom = async (req, res, next) => {
  const { name } = req.body;

  if (!name || !name.trim()) {
    res.status(400);
    return next(new Error('Room name is required'));
  }

  let settings;
  try {
    settings = normalizeRoomSettings(req.body, 1);
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }

  const roomCode = await createUniqueRoomCode();

  const room = await Room.create({
    name: name.trim(),
    roomCode,
    hostId: req.user._id,
    ...settings,
    players: [
      {
        userId: req.user._id,
        username: req.user.username,
        team: 'unassigned',
        connectionStatus: 'online',
      },
    ],
  });

  return res.status(201).json({
    success: true,
    room,
  });
};

/**
 * @desc    Join an existing room by roomCode
 * @route   POST /api/rooms/join
 * @access  Private
 */
const joinRoom = async (req, res, next) => {
  const rawCode = req.body.roomCode || req.body.code;

  if (!rawCode || !rawCode.trim()) {
    res.status(400);
    return next(new Error('Room code is required'));
  }

  const normalizedCode = rawCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode: normalizedCode });

  if (!room) {
    res.status(404);
    return next(new Error(`No room found with code "${normalizedCode}"`));
  }

  if (!['waiting', 'ready'].includes(room.status)) {
    res.status(400);
    return next(new Error('This room is no longer accepting new players'));
  }

  if (isRoomMember(room, req.user._id)) {
    res.status(409);
    return next(new Error('You have already joined this room'));
  }

  if (room.players.length >= room.maxPlayers) {
    res.status(400);
    return next(new Error('Room has reached maximum player capacity'));
  }

  const newPlayer = {
    userId: req.user._id,
    username: req.user.username,
    team: 'unassigned',
    connectionStatus: 'online',
    joinedAt: new Date(),
  };

  room.players.push(newPlayer);
  await room.save();

  const io = req.app.get('io');
  if (io) {
    io.to(room.roomCode).emit('player:joined', {
      roomCode: room.roomCode,
      player: newPlayer,
    });
    io.to(room.roomCode).emit('room:update', { room });
  }

  return res.status(200).json({
    success: true,
    room,
  });
};

/**
 * @desc    Leave a room (transfers host if needed, deletes room if empty)
 * @route   POST /api/rooms/:roomCode/leave
 * @access  Private
 */
const leaveRoom = async (req, res, next) => {
  const normalizedCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode: normalizedCode });

  if (!room) {
    res.status(404);
    return next(new Error(`Room "${normalizedCode}" not found`));
  }

  if (!isRoomMember(room, req.user._id)) {
    res.status(403);
    return next(new Error('You are not a member of this room'));
  }

  const { deleted, room: updatedRoom } = await removePlayerFromRoom(
    room,
    req.user._id
  );

  const io = req.app.get('io');
  if (io && !deleted && updatedRoom) {
    io.to(normalizedCode).emit('player:left', {
      roomCode: normalizedCode,
      userId: req.user._id.toString(),
      username: req.user.username,
    });
    io.to(normalizedCode).emit('room:update', { room: updatedRoom });
  }

  return res.status(200).json({
    success: true,
    deleted,
    room: updatedRoom,
  });
};

/**
 * @desc    Get rooms created or joined by the current player
 * @route   GET /api/rooms/my-rooms
 * @access  Private
 */
const getMyRooms = async (req, res) => {
  const rooms = await Room.find({ 'players.userId': req.user._id })
    .sort({ updatedAt: -1 })
    .limit(15);

  return res.status(200).json({
    success: true,
    rooms,
  });
};

/**
 * @desc    Get public waiting rooms for browsing
 * @route   GET /api/rooms/public
 * @access  Private
 */
const getPublicRooms = async (req, res) => {
  const rooms = await Room.find({
    visibility: 'public',
    status: { $in: ['waiting', 'ready'] },
  })
    .sort({ createdAt: -1 })
    .limit(20);

  return res.status(200).json({
    success: true,
    rooms,
  });
};

/**
 * @desc    Get a single room by its roomCode
 * @route   GET /api/rooms/:roomCode
 * @access  Private
 */
const getRoomByCode = async (req, res, next) => {
  const normalizedCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode: normalizedCode });

  if (!room) {
    res.status(404);
    return next(new Error(`Room "${normalizedCode}" not found`));
  }

  if (room.visibility === 'private' && !isRoomMember(room, req.user._id)) {
    res.status(403);
    return next(new Error('Access denied: this is a private lobby'));
  }

  return res.status(200).json({
    success: true,
    room,
  });
};

/**
 * @desc    Update room configuration (Host only)
 * @route   PATCH /api/rooms/:roomCode/settings
 * @access  Private
 */
const updateRoomSettings = async (req, res, next) => {
  const normalizedCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode: normalizedCode });

  if (!room) {
    res.status(404);
    return next(new Error(`Room "${normalizedCode}" not found`));
  }

  if (!isRoomHost(room, req.user._id)) {
    res.status(403);
    return next(new Error('Only the Host can modify room settings'));
  }

  let settings;
  try {
    settings = normalizeRoomSettings(req.body, room.players.length);
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }

  const policeCount = room.players.filter((p) => p.team === 'police').length;
  const thiefCount = room.players.filter((p) => p.team === 'thief').length;

  if (policeCount > settings.policeMaxSize) {
    res.status(400);
    return next(
      new Error(
        `Cannot set Police team size (${settings.policeMaxSize}) below current Police count (${policeCount})`
      )
    );
  }

  if (thiefCount > settings.thiefMaxSize) {
    res.status(400);
    return next(
      new Error(
        `Cannot set Thief team size (${settings.thiefMaxSize}) below current Thief count (${thiefCount})`
      )
    );
  }

  Object.assign(room, settings);
  if (room.status === 'ready') {
    room.status = 'waiting';
  }
  await room.save();

  emitRoomUpdate(req, room);

  return res.status(200).json({
    success: true,
    room,
  });
};

/**
 * @desc    Assign or switch a player's team
 * @route   PATCH /api/rooms/:roomCode/team
 * @access  Private
 */
const updatePlayerTeam = async (req, res, next) => {
  const normalizedCode = req.params.roomCode.trim().toUpperCase();
  const { targetUserId, team } = req.body;

  const room = await Room.findOne({ roomCode: normalizedCode });
  if (!room) {
    res.status(404);
    return next(new Error(`Room "${normalizedCode}" not found`));
  }

  try {
    const updatedRoom = await assignPlayerTeam(
      room,
      req.user._id,
      targetUserId || req.user._id,
      team
    );
    emitRoomUpdate(req, updatedRoom);
    return res.status(200).json({
      success: true,
      room: updatedRoom,
    });
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }
};

/**
 * @desc    Validate lobby readiness (Host only, Step 2 confirmation)
 * @route   POST /api/rooms/:roomCode/ready
 * @access  Private
 */
const validateGameReady = async (req, res, next) => {
  const normalizedCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode: normalizedCode });

  if (!room) {
    res.status(404);
    return next(new Error(`Room "${normalizedCode}" not found`));
  }

  if (!isRoomHost(room, req.user._id)) {
    res.status(403);
    return next(new Error('Only the Host can start the game'));
  }

  try {
    const summary = validateLobbyReady(room);
    room.status = 'ready';
    await room.save();

    const io = req.app.get('io');
    if (io) {
      io.to(room.roomCode).emit('room:update', { room });
      io.to(room.roomCode).emit('game:ready', {
        roomCode: room.roomCode,
        summary,
        message: 'Lobby validated and ready for deployment!',
      });
    }

    return res.status(200).json({
      success: true,
      summary,
      room,
    });
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }
};

/**
 * @desc    Host assigns initial Thief Team Leader before game starts
 * @route   POST /api/rooms/:roomCode/leader
 * @access  Private (Host only)
 */
const assignInitialLeaderHandler = async (req, res, next) => {
  const normalizedCode = req.params.roomCode.trim().toUpperCase();
  const { targetUserId } = req.body;

  const room = await Room.findOne({ roomCode: normalizedCode });
  if (!room) {
    res.status(404);
    return next(new Error(`Room "${normalizedCode}" not found`));
  }

  try {
    const { room: updatedRoom, leader } = await assignInitialLeader(
      room,
      req.user._id,
      targetUserId
    );
    const io = req.app.get('io');
    if (io) {
      io.to(normalizedCode).emit('room:update', { room: updatedRoom });
      io.to(normalizedCode).emit('leader:assigned', {
        roomCode: normalizedCode,
        thiefLeaderId: leader.userId.toString(),
        username: leader.username,
      });
    }
    return res.status(200).json({
      success: true,
      room: updatedRoom,
    });
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }
};

/**
 * @desc    Host randomly assigns all players into Police and Thief teams
 * @route   POST /api/rooms/:roomCode/randomize-teams
 * @access  Private (Host only)
 */
const randomizeTeams = async (req, res, next) => {
  const normalizedCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode: normalizedCode });

  if (!room) {
    res.status(404);
    return next(new Error(`Room "${normalizedCode}" not found`));
  }

  if (!isRoomHost(room, req.user._id)) {
    res.status(403);
    return next(new Error('Only the Host can randomize teams'));
  }

  if (room.players.length < 2) {
    res.status(400);
    return next(new Error('At least 2 players are required to assign teams'));
  }

  const indices = room.players.map((_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  let policeCount = 0;
  let thiefCount = 0;

  indices.forEach((idx, order) => {
    const preferPolice = order % 2 === 0;
    if (preferPolice && policeCount < room.policeMaxSize) {
      room.players[idx].team = 'police';
      policeCount += 1;
    } else if (thiefCount < room.thiefMaxSize) {
      room.players[idx].team = 'thief';
      thiefCount += 1;
    } else if (policeCount < room.policeMaxSize) {
      room.players[idx].team = 'police';
      policeCount += 1;
    } else {
      room.players[idx].team = 'unassigned';
    }
  });

  await room.save();
  emitRoomUpdate(req, room);

  return res.status(200).json({
    success: true,
    room,
  });
};

module.exports = {
  createRoom,
  joinRoom,
  leaveRoom,
  getMyRooms,
  getPublicRooms,
  getRoomByCode,
  updateRoomSettings,
  updatePlayerTeam,
  assignInitialLeaderHandler,
  randomizeTeams,
  validateGameReady,
};

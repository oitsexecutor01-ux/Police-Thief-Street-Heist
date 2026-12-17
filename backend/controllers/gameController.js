const Room = require('../models/Room');
const Game = require('../models/Game');
const PlayerLocation = require('../models/PlayerLocation');
const { isRoomMember } = require('../utils/roomHelpers');
const { isValidCoordinates } = require('../utils/geoUtils');
const {
  HIDE_DURATION_MS,
  startGame,
  updateGameState,
  getAuthorizedLocationsForUser,
} = require('../services/GameService');
const { buildTimerSyncPayload } = require('../services/GameTimerService');
const { evaluateGamePhase } = require('../services/GamePhaseService');
const { broadcastLeaderSnapshot } = require('../services/LeaderTrackingService');

/**
 * @desc    Start a live GPS game session from a validated lobby (Host only)
 * @route   POST /api/games/:roomCode/start
 * @access  Private
 */
const startGameSession = async (req, res, next) => {
  const roomCode = req.params.roomCode.trim().toUpperCase();

  try {
    const { room, game } = await startGame({
      roomCode,
      hostUserId: req.user._id,
      mapCenterInput: req.body?.mapCenter,
      captureRadiusInput: req.body?.captureRadiusMeters,
    });

    const timerSync = buildTimerSyncPayload(room.roomCode, game);
    const leaderPlayer = room.players.find(
      (p) => p.userId.toString() === game.thiefLeaderId.toString()
    );

    const io = req.app.get('io');
    if (io) {
      io.to(room.roomCode).emit('room:update', { room });
      io.to(room.roomCode).emit('game:started', {
        roomCode: room.roomCode,
        game,
        timerSync,
      });
      io.to(room.roomCode).emit('game:hiding:started', {
        roomCode: room.roomCode,
        hidingDuration: game.hidingDuration,
        gameStartedAt: game.gameStartedAt,
      });
      io.to(room.roomCode).emit('leader:assigned', {
        roomCode: room.roomCode,
        thiefLeaderId: game.thiefLeaderId.toString(),
        username: leaderPlayer?.username || 'Thief Leader',
      });
      io.to(room.roomCode).emit('game:timer:sync', timerSync);
      io.to(room.roomCode).emit('game:state:update', {
        roomCode: room.roomCode,
        game,
      });
      io.to(room.roomCode).emit('game:notification', {
        type: 'info',
        message: 'Game started! Hiding phase active for 5 minutes.',
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      success: true,
      room,
      game,
      timerSync,
    });
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }
};

/**
 * @desc    Get active game state, timer sync, and authorized locations
 * @route   GET /api/games/:roomCode
 * @access  Private (Room members only)
 */
const getGameState = async (req, res, next) => {
  const roomCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode });

  if (!room) {
    res.status(404);
    return next(new Error(`Room "${roomCode}" not found`));
  }

  if (!isRoomMember(room, req.user._id)) {
    res.status(403);
    return next(new Error('Access denied: only room members can view game state'));
  }

  const game = await Game.findOne({ roomId: room._id });
  if (!game) {
    res.status(404);
    return next(new Error('Game session has not started yet'));
  }

  const locations = await getAuthorizedLocationsForUser(room, game, req.user._id);
  const timerSync = buildTimerSyncPayload(room.roomCode, game);

  return res.status(200).json({
    success: true,
    room,
    game,
    locations,
    timerSync,
  });
};

/**
 * @desc    Update Game state (ACTIVE / PAUSED / COMPLETED) - Host only
 * @route   PATCH /api/games/:roomCode/state
 * @access  Private
 */
const updateGameStateHandler = async (req, res, next) => {
  const roomCode = req.params.roomCode.trim().toUpperCase();
  const { status } = req.body;

  try {
    const { room, game } = await updateGameState({
      roomCode,
      hostUserId: req.user._id,
      nextState: status,
    });

    const timerSync = buildTimerSyncPayload(roomCode, game);
    const io = req.app.get('io');
    if (io) {
      io.to(roomCode).emit('game:state:update', { roomCode, game });
      io.to(roomCode).emit('game:timer:sync', timerSync);
      io.to(roomCode).emit('room:update', { room });
      io.to(roomCode).emit('game:notification', {
        type: 'info',
        message: `Game status changed to ${game.status}`,
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      success: true,
      room,
      game,
      timerSync,
    });
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }
};

/**
 * @desc    DEV ONLY: Accelerated timer & movement simulation
 * @route   POST /api/games/:roomCode/dev-simulate
 * @access  Private (Development only)
 */
const devSimulatePhase = async (req, res, next) => {
  if (process.env.NODE_ENV !== 'development') {
    res.status(404);
    return next(new Error('Not found'));
  }

  const roomCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode });
  if (!room) {
    res.status(404);
    return next(new Error(`Room "${roomCode}" not found`));
  }

  if (!isRoomMember(room, req.user._id)) {
    res.status(403);
    return next(new Error('Only room members can simulate in dev mode'));
  }

  const game = await Game.findOne({ roomId: room._id });
  if (!game) {
    res.status(404);
    return next(new Error('Game not found'));
  }

  const { action, latitude, longitude, accuracy = 8 } = req.body;
  const io = req.app.get('io');

  if (action === 'advance_1min_warning') {
    const elapsedMs = HIDE_DURATION_MS - 50 * 1000;
    const durationMs = (room.gameDuration || 20) * 60 * 1000;
    game.gameStartedAt = new Date(Date.now() - elapsedMs);
    game.gameEndsAt = new Date(game.gameStartedAt.getTime() + durationMs);
    await game.save();
    await evaluateGamePhase(io, room, game);
  } else if (action === 'advance_5min') {
    const durationMs = (room.gameDuration || 20) * 60 * 1000;
    game.gameStartedAt = new Date(Date.now() - HIDE_DURATION_MS - 5000);
    game.gameEndsAt = new Date(game.gameStartedAt.getTime() + durationMs);
    await game.save();
    await evaluateGamePhase(io, room, game);
  } else if (action === 'trigger_30s_tick') {
    await broadcastLeaderSnapshot(io, room, game);
  } else if (action === 'expire_timer') {
    game.gameEndsAt = new Date(Date.now() - 1000);
    await game.save();
    await evaluateGamePhase(io, room, game);
  } else if (action === 'simulate_move') {
    const lat = Number(latitude);
    const lon = Number(longitude);
    const acc = Number(accuracy);
    if (!isValidCoordinates(lat, lon, acc)) {
      res.status(400);
      return next(new Error('Invalid simulated coordinates'));
    }

    const updatedAt = new Date();
    await PlayerLocation.findOneAndUpdate(
      { roomId: room._id, userId: req.user._id },
      { latitude: lat, longitude: lon, accuracy: acc, updatedAt },
      { upsert: true, new: true }
    );

    const member = room.players.find(
      (p) => p.userId.toString() === req.user._id.toString()
    );
    const payload = {
      userId: req.user._id.toString(),
      username: req.user.username,
      team: member?.team,
      playerStatus: 'ACTIVE',
      isLeader: req.user._id.toString() === game.thiefLeaderId.toString(),
      latitude: lat,
      longitude: lon,
      accuracy: acc,
      updatedAt,
    };

    if (io && member?.team === 'police') {
      io.to(`${roomCode}:police`).emit('location:received', payload);
      io.to(`${roomCode}:thief`).emit('location:received', payload);
    } else if (io && member?.team === 'thief') {
      io.to(`${roomCode}:thief`).emit('location:received', payload);
    }
  }

  const timerSync = buildTimerSyncPayload(roomCode, game);
  if (io) {
    io.to(roomCode).emit('game:timer:sync', timerSync);
  }

  return res.status(200).json({
    success: true,
    game,
    timerSync,
  });
};

/**
 * @desc    Get Police tracking state (strictly Police team members only)
 * @route   GET /api/games/:roomCode/tracking
 * @access  Private (Police only)
 */
const getPoliceTracking = async (req, res, next) => {
  const roomCode = req.params.roomCode.trim().toUpperCase();
  const room = await Room.findOne({ roomCode });
  if (!room) {
    res.status(404);
    return next(new Error(`Room "${roomCode}" not found`));
  }

  const member = room.players.find(
    (p) => p.userId.toString() === req.user._id.toString()
  );
  if (!member) {
    res.status(403);
    return next(new Error('Access denied: not a room member'));
  }
  if (member.team !== 'police') {
    res.status(403);
    return next(new Error('Access denied: only Police can access tracking data'));
  }

  const game = await Game.findOne({ roomId: room._id });
  if (!game) {
    res.status(404);
    return next(new Error('Game session not found'));
  }

  const trackingActive =
    game.status === 'ACTIVE' && game.currentPhase === 'LEADER_TRACKING';
  const leaderLocation =
    trackingActive && game.lastLeaderLocation?.latitude != null
      ? game.lastLeaderLocation
      : null;
  const myDetectionState =
    game.detectionStates?.find(
      (d) => d.policeUserId.toString() === req.user._id.toString()
    ) || null;

  return res.status(200).json({
    success: true,
    trackingActive,
    currentPhase: game.currentPhase,
    leaderLocation,
    lastLeaderLocationUpdateAt: game.lastLeaderLocationUpdateAt,
    nextLeaderUpdateAt: game.nextLeaderUpdateAt,
    detectionState: myDetectionState,
  });
};

module.exports = {
  startGameSession,
  getGameState,
  getPoliceTracking,
  updateGameStateHandler,
  devSimulatePhase,
};

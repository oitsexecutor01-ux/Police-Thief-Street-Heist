const Room = require('../models/Room');
const { attemptCapture } = require('../services/CaptureService');

/**
 * @desc    Attempt to catch the Thief Leader within configured capture radius
 * @route   POST /api/games/:roomCode/capture
 * @access  Private (Police team member only)
 */
const captureThief = async (req, res, next) => {
  const roomCode = req.params.roomCode.trim().toUpperCase();
  const { targetUserId } = req.body;

  const room = await Room.findOne({ roomCode });
  if (!room) {
    res.status(404);
    return next(new Error(`Room "${roomCode}" not found`));
  }

  try {
    const result = await attemptCapture({
      room,
      actorUserId: req.user._id,
      targetUserId,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(roomCode).emit('player:caught', {
        roomCode,
        caughtPlayer: result.caughtPlayer,
        capturedBy: result.capturedBy,
        distanceMeters: result.distanceMeters,
      });
      io.to(roomCode).emit('player:status:update', {
        roomCode,
        userId: result.caughtPlayer.userId.toString(),
        status: 'CAUGHT',
        playerStatuses: result.game.playerStatuses,
      });
      io.to(roomCode).emit('game:ended', {
        roomCode,
        winnerTeam: 'police',
        status: 'POLICE_WIN',
        game: result.game,
      });
      io.to(roomCode).emit('game:state:update', {
        roomCode,
        game: result.game,
      });
      io.to(roomCode).emit('room:update', { room });
      io.to(roomCode).emit('game:notification', {
        type: 'capture',
        message: `${result.caughtPlayer.username} captured by ${result.capturedBy.username}! Police Team wins!`,
        targetUserId: result.caughtPlayer.userId.toString(),
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (err) {
    res.status(err.statusCode || 400);
    return next(err);
  }
};

module.exports = {
  captureThief,
};

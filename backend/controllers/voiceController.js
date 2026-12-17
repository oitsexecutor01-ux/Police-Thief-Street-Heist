const {
  assertThiefVoiceAccess,
  issueVoiceToken,
  getParticipants,
  getVoiceRoomKey,
} = require('../services/VoiceRoomService');

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * @desc    Issue a short-lived Thief-only voice access token
 * @route   POST /api/voice/:roomCode/token
 * @access  Private (Thief team members only)
 */
const getVoiceToken = async (req, res, next) => {
  try {
    const { roomCode } = await assertThiefVoiceAccess(
      req.params.roomCode,
      req.user._id
    );

    const token = issueVoiceToken({
      userId: req.user._id,
      username: req.user.username,
      roomCode,
    });

    return res.status(200).json({
      success: true,
      voiceToken: token,
      voiceRoomId: getVoiceRoomKey(roomCode),
      iceServers: ICE_SERVERS,
    });
  } catch (err) {
    res.status(err.statusCode || 403);
    return next(err);
  }
};

/**
 * @desc    List active Thief voice participants for a room
 * @route   GET /api/voice/:roomCode/participants
 * @access  Private (Thief team members only)
 */
const getVoiceParticipants = async (req, res, next) => {
  try {
    const { roomCode } = await assertThiefVoiceAccess(
      req.params.roomCode,
      req.user._id
    );

    return res.status(200).json({
      success: true,
      participants: getParticipants(roomCode),
    });
  } catch (err) {
    res.status(err.statusCode || 403);
    return next(err);
  }
};

module.exports = {
  getVoiceToken,
  getVoiceParticipants,
};

const {
  getVoiceRoomKey,
  assertThiefVoiceAccess,
  verifyVoiceToken,
  getParticipants,
  addParticipant,
  updateParticipantState,
  removeParticipant,
  isParticipantInRoom,
  getParticipantSocketId,
} = require('../services/VoiceRoomService');

const registerVoiceHandlers = (io, socket, sendAck) => {
  const userId = socket.user._id.toString();
  const username = socket.user.username;

  // voice:join
  socket.on('voice:join', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      verifyVoiceToken(payload.voiceToken, userId, roomCode);
      await assertThiefVoiceAccess(roomCode, userId);

      const voiceRoomKey = getVoiceRoomKey(roomCode);
      const participant = addParticipant(roomCode, {
        userId,
        username,
        socketId: socket.id,
      });

      socket.join(voiceRoomKey);

      const participants = getParticipants(roomCode);
      socket.to(voiceRoomKey).emit('voice:participant:joined', {
        roomCode,
        participant,
      });
      io.to(voiceRoomKey).emit('voice:participants:update', {
        roomCode,
        participants,
      });

      sendAck(ack, { success: true, participant, participants });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // voice:leave
  socket.on('voice:leave', (payload = {}, ack) => {
    const roomCode = (payload.roomCode || '').trim().toUpperCase();
    const voiceRoomKey = getVoiceRoomKey(roomCode);

    const removed = removeParticipant(roomCode, userId);
    socket.leave(voiceRoomKey);

    if (removed) {
      const participants = getParticipants(roomCode);
      io.to(voiceRoomKey).emit('voice:participant:left', {
        roomCode,
        userId,
        username,
      });
      io.to(voiceRoomKey).emit('voice:participants:update', {
        roomCode,
        participants,
      });
    }

    sendAck(ack, { success: true });
  });

  // voice:signal (WebRTC offer / answer / ice-candidate between Thieves in same room)
  socket.on('voice:signal', (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const targetUserId = payload.targetUserId?.toString();

      if (!roomCode || !targetUserId || !payload.signal) {
        throw new Error('Invalid WebRTC signal payload');
      }

      if (!isParticipantInRoom(roomCode, userId)) {
        throw new Error('Sender is not in this voice room');
      }

      if (!isParticipantInRoom(roomCode, targetUserId)) {
        throw new Error('Target is not in this voice room');
      }

      const targetSocketId = getParticipantSocketId(roomCode, targetUserId);
      if (!targetSocketId) {
        throw new Error('Target participant socket unavailable');
      }

      io.to(targetSocketId).emit('voice:signal', {
        roomCode,
        fromUserId: userId,
        fromUsername: username,
        signal: payload.signal,
      });

      sendAck(ack, { success: true });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // voice:mute:update
  socket.on('voice:mute:update', (payload = {}, ack) => {
    const roomCode = (payload.roomCode || '').trim().toUpperCase();
    if (!isParticipantInRoom(roomCode, userId)) {
      sendAck(ack, { success: false, message: 'Not in voice room' });
      return;
    }

    const updated = updateParticipantState(roomCode, userId, {
      muted: Boolean(payload.muted),
    });
    const voiceRoomKey = getVoiceRoomKey(roomCode);
    io.to(voiceRoomKey).emit('voice:participants:update', {
      roomCode,
      participants: getParticipants(roomCode),
    });

    sendAck(ack, { success: true, participant: updated });
  });

  // voice:speaking
  socket.on('voice:speaking', (payload = {}) => {
    const roomCode = (payload.roomCode || '').trim().toUpperCase();
    if (!isParticipantInRoom(roomCode, userId)) return;

    updateParticipantState(roomCode, userId, {
      speaking: Boolean(payload.speaking),
    });
    io.to(getVoiceRoomKey(roomCode)).emit('voice:participants:update', {
      roomCode,
      participants: getParticipants(roomCode),
    });
  });
};

module.exports = {
  registerVoiceHandlers,
};

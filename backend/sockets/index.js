const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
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
const {
  joinTeamSocketRoom,
  registerGameLocationHandlers,
} = require('./gameLocationHandlers');
const { updatePlayerStatus } = require('../services/PlayerStatusService');
const { reassignLeaderIfNeeded } = require('../services/LeaderAssignmentService');
const { registerVoiceHandlers } = require('./voiceHandlers');
const {
  getVoiceRoomKey,
  getParticipants,
  removeParticipantFromAllRooms,
} = require('../services/VoiceRoomService');

// Track active socket IDs per userId to handle duplicate tabs & clean disconnects
const activeUserSockets = new Map();

const addUserSocket = (userId, socketId) => {
  const key = userId.toString();
  if (!activeUserSockets.has(key)) {
    activeUserSockets.set(key, new Set());
  }
  activeUserSockets.get(key).add(socketId);
};

const removeUserSocket = (userId, socketId) => {
  const key = userId.toString();
  const sockets = activeUserSockets.get(key);
  if (!sockets) return 0;
  sockets.delete(socketId);
  if (sockets.size === 0) {
    activeUserSockets.delete(key);
    return 0;
  }
  return sockets.size;
};

const sendAck = (ack, payload) => {
  if (typeof ack === 'function') {
    ack(payload);
  }
};

/**
 * Initializes JWT-authenticated Socket.IO server for Step 2 multiplayer lobby events.
 */
const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      methods: ['GET', 'POST', 'PATCH'],
      credentials: true,
    },
  });

  // Authenticate every socket connection via JWT
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    const username = socket.user.username;
    addUserSocket(userId, socket.id);

    // Sync online status without blocking synchronous event listener registration
    (async () => {
      try {
        const memberRooms = await Room.find({ 'players.userId': socket.user._id });
        for (const room of memberRooms) {
          const player = room.players.find((p) => p.userId.toString() === userId);
          if (player && player.connectionStatus !== 'online') {
            player.connectionStatus = 'online';
            await room.save();
            io.to(room.roomCode).emit('player:online', {
              roomCode: room.roomCode,
              userId,
              username,
            });
            io.to(room.roomCode).emit('room:update', { room });

            if (room.status === 'active') {
              const res = await updatePlayerStatus(room._id, userId, 'ACTIVE');
              if (res?.changed) {
                io.to(room.roomCode).emit('player:status:update', {
                  roomCode: room.roomCode,
                  userId,
                  status: 'ACTIVE',
                  playerStatuses: res.game.playerStatuses,
                });
              }
            }
          }
        }
      } catch (err) {
        console.error('Socket connect sync error:', err.message);
      }
    })();

    // room:create
    socket.on('room:create', async (payload = {}, ack) => {
      try {
        const name = (payload.name || '').trim();
        if (!name || name.length < 3) {
          throw new Error('Room name must be at least 3 characters');
        }
        const settings = normalizeRoomSettings(payload, 1);
        const roomCode = await createUniqueRoomCode();

        const room = await Room.create({
          name,
          roomCode,
          hostId: socket.user._id,
          ...settings,
          players: [
            {
              userId: socket.user._id,
              username,
              team: 'unassigned',
              connectionStatus: 'online',
            },
          ],
        });

        socket.join(room.roomCode);
        sendAck(ack, { success: true, room });
      } catch (err) {
        sendAck(ack, { success: false, message: err.message });
      }
    });

    // room:join (subscribes to room updates or joins room if not yet a member)
    socket.on('room:join', async (payload = {}, ack) => {
      try {
        const roomCode = (payload.roomCode || '').trim().toUpperCase();
        if (!roomCode) {
          throw new Error('Room code is required');
        }

        const room = await Room.findOne({ roomCode });
        if (!room) {
          throw new Error(`Room "${roomCode}" not found`);
        }

        const alreadyMember = isRoomMember(room, socket.user._id);

        if (!alreadyMember) {
          if (!['waiting', 'ready'].includes(room.status)) {
            throw new Error('Room is no longer accepting players');
          }
          if (room.players.length >= room.maxPlayers) {
            throw new Error('Room is full');
          }

          const newPlayer = {
            userId: socket.user._id,
            username,
            team: 'unassigned',
            connectionStatus: 'online',
            joinedAt: new Date(),
          };
          room.players.push(newPlayer);
          await room.save();

          socket.join(room.roomCode);
          io.to(room.roomCode).emit('player:joined', {
            roomCode: room.roomCode,
            player: newPlayer,
          });
          io.to(room.roomCode).emit('room:update', { room });
        } else {
          const player = room.players.find((p) => p.userId.toString() === userId);
          if (player && player.connectionStatus !== 'online') {
            player.connectionStatus = 'online';
            await room.save();
          }
          socket.join(room.roomCode);
          if (player?.team) {
            joinTeamSocketRoom(socket, room.roomCode, player.team);
          }
          io.to(room.roomCode).emit('player:online', {
            roomCode: room.roomCode,
            userId,
            username,
          });
          io.to(room.roomCode).emit('room:update', { room });
        }

        sendAck(ack, { success: true, room });
      } catch (err) {
        sendAck(ack, { success: false, message: err.message });
      }
    });

    registerGameLocationHandlers(io, socket, sendAck);
    registerVoiceHandlers(io, socket, sendAck);

    // room:leave
    socket.on('room:leave', async (payload = {}, ack) => {
      try {
        const roomCode = (payload.roomCode || '').trim().toUpperCase();
        const room = await Room.findOne({ roomCode });
        if (!room) {
          throw new Error(`Room "${roomCode}" not found`);
        }
        if (!isRoomMember(room, socket.user._id)) {
          throw new Error('You are not a member of this room');
        }

        const { deleted, room: updatedRoom } = await removePlayerFromRoom(
          room,
          socket.user._id
        );

        socket.leave(roomCode);

        if (!deleted && updatedRoom) {
          io.to(roomCode).emit('player:left', {
            roomCode,
            userId,
            username,
          });
          io.to(roomCode).emit('room:update', { room: updatedRoom });
        }

        sendAck(ack, { success: true, deleted, room: updatedRoom });
      } catch (err) {
        sendAck(ack, { success: false, message: err.message });
      }
    });

    // team:assign
    socket.on('team:assign', async (payload = {}, ack) => {
      try {
        const roomCode = (payload.roomCode || '').trim().toUpperCase();
        const targetUserId = payload.targetUserId || userId;
        const team = payload.team;

        const room = await Room.findOne({ roomCode });
        if (!room) {
          throw new Error(`Room "${roomCode}" not found`);
        }

        const updatedRoom = await assignPlayerTeam(
          room,
          socket.user._id,
          targetUserId,
          team
        );

        const roomSockets = await io.in(roomCode).fetchSockets();
        for (const s of roomSockets) {
          if (s.user?._id?.toString() === targetUserId.toString()) {
            joinTeamSocketRoom(s, roomCode, team);
          }
        }

        io.to(roomCode).emit('room:update', { room: updatedRoom });
        sendAck(ack, { success: true, room: updatedRoom });
      } catch (err) {
        sendAck(ack, { success: false, message: err.message });
      }
    });

    // room:settings (Host only)
    socket.on('room:settings', async (payload = {}, ack) => {
      try {
        const roomCode = (payload.roomCode || '').trim().toUpperCase();
        const room = await Room.findOne({ roomCode });
        if (!room) {
          throw new Error(`Room "${roomCode}" not found`);
        }
        if (!isRoomHost(room, socket.user._id)) {
          throw new Error('Only the Host can modify room settings');
        }

        const settings = normalizeRoomSettings(payload, room.players.length);
        const policeCount = room.players.filter((p) => p.team === 'police').length;
        const thiefCount = room.players.filter((p) => p.team === 'thief').length;

        if (policeCount > settings.policeMaxSize) {
          throw new Error(
            `Police team size (${settings.policeMaxSize}) cannot be less than current Police count (${policeCount})`
          );
        }
        if (thiefCount > settings.thiefMaxSize) {
          throw new Error(
            `Thief team size (${settings.thiefMaxSize}) cannot be less than current Thief count (${thiefCount})`
          );
        }

        Object.assign(room, settings);
        if (room.status === 'ready') {
          room.status = 'waiting';
        }
        await room.save();

        io.to(roomCode).emit('room:update', { room });
        sendAck(ack, { success: true, room });
      } catch (err) {
        sendAck(ack, { success: false, message: err.message });
      }
    });

    // game:ready (Host only validation)
    socket.on('game:ready', async (payload = {}, ack) => {
      try {
        const roomCode = (payload.roomCode || '').trim().toUpperCase();
        const room = await Room.findOne({ roomCode });
        if (!room) {
          throw new Error(`Room "${roomCode}" not found`);
        }
        if (!isRoomHost(room, socket.user._id)) {
          throw new Error('Only the Host can start the game');
        }

        const summary = validateLobbyReady(room);
        room.status = 'ready';
        await room.save();

        io.to(roomCode).emit('room:update', { room });
        io.to(roomCode).emit('game:ready', {
          roomCode,
          summary,
          message: 'Lobby validated and ready for deployment!',
        });

        sendAck(ack, { success: true, summary, room });
      } catch (err) {
        sendAck(ack, { success: false, message: err.message });
      }
    });

    // Disconnect handling
    socket.on('disconnect', async () => {
      const remaining = removeUserSocket(userId, socket.id);
      if (remaining > 0) return; // User still has another active tab/socket

      const leftVoiceRooms = removeParticipantFromAllRooms(userId);
      for (const code of leftVoiceRooms) {
        const key = getVoiceRoomKey(code);
        io.to(key).emit('voice:participant:left', {
          roomCode: code,
          userId,
          username,
        });
        io.to(key).emit('voice:participants:update', {
          roomCode: code,
          participants: getParticipants(code),
        });
      }

      try {
        const memberRooms = await Room.find({ 'players.userId': socket.user._id });
        for (const room of memberRooms) {
          const player = room.players.find((p) => p.userId.toString() === userId);
          if (player && player.connectionStatus !== 'offline') {
            player.connectionStatus = 'offline';
            await room.save();
            io.to(room.roomCode).emit('player:offline', {
              roomCode: room.roomCode,
              userId,
              username,
            });
            io.to(room.roomCode).emit('room:update', { room });

            if (room.status === 'active') {
              const res = await updatePlayerStatus(
                room._id,
                userId,
                'DISCONNECTED'
              );
              if (res?.changed) {
                io.to(room.roomCode).emit('player:status:update', {
                  roomCode: room.roomCode,
                  userId,
                  status: 'DISCONNECTED',
                  playerStatuses: res.game.playerStatuses,
                });
                io.to(room.roomCode).emit('game:notification', {
                  type: 'disconnect',
                  message: `${username} disconnected.`,
                  timestamp: new Date().toISOString(),
                });
                await reassignLeaderIfNeeded(
                  io,
                  room,
                  res.game,
                  'leader disconnected'
                );
              }
            }
          }
        }
      } catch (err) {
        console.error('Socket disconnect sync error:', err.message);
      }
    });
  });

  return io;
};

module.exports = initSocketServer;

const Room = require('../models/Room');
const Game = require('../models/Game');
const PlayerLocation = require('../models/PlayerLocation');
const { isValidCoordinates, calculateDistanceKm } = require('../utils/geoUtils');
const {
  startGame,
  updateGameState,
  findNearbyOpponents,
} = require('../services/GameService');
const {
  attemptCapture,
  evaluateAutoElimination,
} = require('../services/CaptureService');
const {
  startBankHeist,
  collectBankCash,
  cancelBankHeist,
  evaluateActiveBankHeists,
} = require('../services/BankHeistService');
const {
  isPoliceBoostActive,
  collectPoliceBoost,
  evaluatePoliceBoostPickup,
} = require('../services/PoliceBoostService');
const { activatePoiAbility } = require('../services/PoiAbilityService');
const {
  updatePlayerStatus,
  getPlayerStatus,
} = require('../services/PlayerStatusService');
const {
  assignInitialLeader,
  reassignLeaderIfNeeded,
} = require('../services/LeaderAssignmentService');
const { buildTimerSyncPayload } = require('../services/GameTimerService');
const { evaluateGamePhase } = require('../services/GamePhaseService');
const { checkAndBroadcastLeaderTick } = require('../services/LeaderTrackingService');
const { evaluatePoliceDetection } = require('../services/PoliceDetectionService');

const GPS_MIN_INTERVAL_MS = Number(process.env.GPS_MIN_INTERVAL_MS) || 1500;
const MIN_MOVE_THRESHOLD_KM = 0.003; // ~3 meters
const NEARBY_ALERT_COOLDOWN_MS = 15000;

const lastUpdateTimestamps = new Map();
const lastNearbyAlerts = new Map();

const joinTeamSocketRoom = (socket, roomCode, team) => {
  socket.leave(`${roomCode}:police`);
  socket.leave(`${roomCode}:thief`);
  if (team === 'police' || team === 'thief') {
    socket.join(`${roomCode}:${team}`);
  }
};

const registerGameLocationHandlers = (io, socket, sendAck) => {
  const userId = socket.user._id.toString();
  const username = socket.user.username;

  // tracking:subscribe (Strictly Police team members only)
  socket.on('tracking:subscribe', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const member = room.players.find((p) => p.userId.toString() === userId);
      if (!member) throw new Error('Access denied: not a room member');
      if (member.team !== 'police') {
        throw new Error('Access denied: only Police can subscribe to tracking');
      }

      joinTeamSocketRoom(socket, roomCode, 'police');

      const game = await Game.findOne({ roomId: room._id });
      const trackingActive = game?.currentPhase === 'LEADER_TRACKING';
      const leaderLocation =
        trackingActive && game?.lastLeaderLocation?.latitude != null
          ? game.lastLeaderLocation
          : null;

      sendAck(ack, {
        success: true,
        trackingActive,
        currentPhase: game?.currentPhase || 'HIDING',
        leaderLocation,
      });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // leader:assigned (Host selects initial Thief Team Leader in lobby)
  socket.on('leader:assigned', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const { room: updatedRoom, leader } = await assignInitialLeader(
        room,
        socket.user._id,
        payload.targetUserId
      );

      io.to(roomCode).emit('room:update', { room: updatedRoom });
      io.to(roomCode).emit('leader:assigned', {
        roomCode,
        thiefLeaderId: leader.userId.toString(),
        username: leader.username,
      });

      sendAck(ack, { success: true, room: updatedRoom });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // game:start (Host starts the live GPS game)
  socket.on('game:start', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const { room, game } = await startGame({
        roomCode,
        hostUserId: socket.user._id,
        mapCenterInput: payload.mapCenter,
        captureRadiusInput: payload.captureRadiusMeters,
      });

      const timerSync = buildTimerSyncPayload(roomCode, game);
      const leaderPlayer = room.players.find(
        (p) => p.userId.toString() === game.thiefLeaderId.toString()
      );

      io.to(roomCode).emit('room:update', { room });
      io.to(roomCode).emit('game:started', { roomCode, game, timerSync });
      io.to(roomCode).emit('game:hiding:started', {
        roomCode,
        hidingDuration: game.hidingDuration,
        gameStartedAt: game.gameStartedAt,
      });
      io.to(roomCode).emit('leader:assigned', {
        roomCode,
        thiefLeaderId: game.thiefLeaderId.toString(),
        username: leaderPlayer?.username || 'Thief Leader',
      });
      io.to(roomCode).emit('game:timer:sync', timerSync);
      io.to(roomCode).emit('game:state:update', { roomCode, game });
      io.to(roomCode).emit('game:notification', {
        type: 'info',
        message: 'Game started! Hiding phase active for 5 minutes.',
        timestamp: new Date().toISOString(),
      });
      sendAck(ack, { success: true, room, game, timerSync });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // game:state:update (Host pauses, resumes, or completes game)
  socket.on('game:state:update', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const { room, game } = await updateGameState({
        roomCode,
        hostUserId: socket.user._id,
        nextState: payload.status,
      });

      const timerSync = buildTimerSyncPayload(roomCode, game);
      io.to(roomCode).emit('game:state:update', { roomCode, game });
      io.to(roomCode).emit('game:timer:sync', timerSync);
      io.to(roomCode).emit('room:update', { room });
      io.to(roomCode).emit('game:notification', {
        type: 'info',
        message:
          game.status === 'PAUSED'
            ? 'Game paused by Host.'
            : `Game status changed to ${game.status}.`,
        timestamp: new Date().toISOString(),
      });
      sendAck(ack, { success: true, room, game, timerSync });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // player:caught (Server-authoritative capture via Socket.IO)
  socket.on('player:caught', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const result = await attemptCapture({
        room,
        actorUserId: socket.user._id,
        targetUserId: payload.targetUserId,
      });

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

      sendAck(ack, { success: true, ...result });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // player:escaped
  socket.on('player:escaped', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const game = await Game.findOne({ roomId: room._id });
      if (!game || !['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game.status)) {
        throw new Error('Game must be ACTIVE');
      }

      const member = room.players.find((p) => p.userId.toString() === userId);
      if (!member || member.team !== 'thief') {
        throw new Error('Only Thief team members can mark escape');
      }

      const res = await updatePlayerStatus(room._id, socket.user._id, 'ESCAPED', {
        extraFields: { escapedAt: new Date() },
      });

      if (!res?.changed) {
        throw new Error('Unable to update escape status');
      }

      io.to(roomCode).emit('player:escaped', {
        roomCode,
        userId,
        username,
      });
      io.to(roomCode).emit('player:status:update', {
        roomCode,
        userId,
        status: 'ESCAPED',
        playerStatuses: res.game.playerStatuses,
      });
      io.to(roomCode).emit('game:state:update', {
        roomCode,
        game: res.game,
      });
      io.to(roomCode).emit('game:notification', {
        type: 'escape',
        message: `${username} has escaped!`,
        timestamp: new Date().toISOString(),
      });

      sendAck(ack, { success: true, game: res.game });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // bank:heist:start (Thief starts 2-minute heist countdown at a nearby Bank)
  socket.on('bank:heist:start', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const { game, heist } = await startBankHeist({
        io,
        room,
        userId: socket.user._id,
        poiId: payload.poiId,
      });

      sendAck(ack, { success: true, game, heist });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // bank:heist:collect (Thief collects 500 cash after 2-minute countdown completes)
  socket.on('bank:heist:collect', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const { game, amount, thiefBankCash } = await collectBankCash({
        io,
        room,
        userId: socket.user._id,
        poiId: payload.poiId,
      });

      sendAck(ack, { success: true, game, amount, thiefBankCash });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // bank:heist:cancel (Thief aborts heist to escape police)
  socket.on('bank:heist:cancel', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      await cancelBankHeist({
        io,
        room,
        userId: socket.user._id,
        reason: payload.reason || 'escaped',
      });

      sendAck(ack, { success: true });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // police:boost:collect (Police manually collects a nearby Radar Boost)
  socket.on('police:boost:collect', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const { game } = await collectPoliceBoost({
        io,
        room,
        userId: socket.user._id,
        poiId: payload.poiId,
      });

      sendAck(ack, { success: true, game });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // poi:ability:activate (Petrol Bunk, Food Stall, Hospital, Police Station)
  socket.on('poi:ability:activate', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const room = await Room.findOne({ roomCode });
      if (!room) throw new Error(`Room "${roomCode}" not found`);

      const result = await activatePoiAbility({
        io,
        room,
        userId: socket.user._id,
        poiId: payload.poiId,
      });

      sendAck(ack, { success: true, ...result });
    } catch (err) {
      sendAck(ack, { success: false, message: err.message });
    }
  });

  // location:update
  socket.on('location:update', async (payload = {}, ack) => {
    try {
      const roomCode = (payload.roomCode || '').trim().toUpperCase();
      const latitude = Number(payload.latitude);
      const longitude = Number(payload.longitude);
      const accuracy = Number(payload.accuracy ?? 0);

      if (!roomCode) {
        throw new Error('Room code is required');
      }

      if (!isValidCoordinates(latitude, longitude, accuracy)) {
        socket.emit('location:error', {
          message: 'Invalid GPS coordinates received',
        });
        sendAck(ack, { success: false, message: 'Invalid GPS coordinates' });
        return;
      }

      const now = Date.now();
      const lastTs = lastUpdateTimestamps.get(userId) || 0;
      if (!payload.force && now - lastTs < GPS_MIN_INTERVAL_MS) {
        sendAck(ack, { success: true, throttled: true });
        return;
      }

      const room = await Room.findOne({ roomCode });
      if (!room || room.status !== 'active') {
        throw new Error('Active game room not found');
      }

      const member = room.players.find((p) => p.userId.toString() === userId);
      if (!member || !['police', 'thief'].includes(member.team)) {
        throw new Error('Only assigned room members can send GPS updates');
      }

      joinTeamSocketRoom(socket, roomCode, member.team);

      const game = await Game.findOne({ roomId: room._id });
      if (!game) {
        throw new Error('Game session not initialized');
      }

      if (!['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game.status)) {
        sendAck(ack, { success: false, message: `Game is ${game.status}` });
        return;
      }

      const playerStatus = getPlayerStatus(game, userId) || 'ACTIVE';
      if (playerStatus === 'CAUGHT' || playerStatus === 'ESCAPED') {
        sendAck(ack, {
          success: false,
          message: `Movement locked: player status is ${playerStatus}`,
        });
        return;
      }

      const existing = await PlayerLocation.findOne({
        roomId: room._id,
        userId: socket.user._id,
      });

      if (existing) {
        const movedKm = calculateDistanceKm(
          existing.latitude,
          existing.longitude,
          latitude,
          longitude
        );
        if (
          !payload.force &&
          movedKm < MIN_MOVE_THRESHOLD_KM &&
          Math.abs((existing.accuracy || 0) - accuracy) < 5
        ) {
          lastUpdateTimestamps.set(userId, now);
          const distanceFromCenterKm = calculateDistanceKm(
            latitude,
            longitude,
            game.mapCenter.latitude,
            game.mapCenter.longitude
          );
          sendAck(ack, {
            success: true,
            skipped: true,
            outsideBoundary: distanceFromCenterKm > game.mapRadius,
            distanceFromCenterKm,
          });
          return;
        }
      }

      lastUpdateTimestamps.set(userId, now);

      const updatedAt = new Date();
      await PlayerLocation.findOneAndUpdate(
        { roomId: room._id, userId: socket.user._id },
        { latitude, longitude, accuracy, updatedAt },
        { upsert: true, new: true }
      );

      await evaluateGamePhase(io, room, game);

      const distanceFromCenterKm = calculateDistanceKm(
        latitude,
        longitude,
        game.mapCenter.latitude,
        game.mapCenter.longitude
      );
      const outsideBoundary = distanceFromCenterKm > game.mapRadius;
      const isLeader = userId === game.thiefLeaderId.toString();

      if (outsideBoundary) {
        socket.emit('game:notification', {
          type: 'boundary',
          message: `${username} entered restricted area (${distanceFromCenterKm.toFixed(
            2
          )} KM from center).`,
          timestamp: updatedAt.toISOString(),
        });
      }

      const locationPayload = {
        userId,
        username,
        team: member.team,
        playerStatus,
        isLeader,
        latitude,
        longitude,
        accuracy,
        updatedAt,
        outsideBoundary,
        distanceFromCenterKm,
      };

      if (member.team === 'police') {
        io.to(`${roomCode}:police`).emit('location:received', locationPayload);
        io.to(`${roomCode}:police`).emit(
          'player:location:changed',
          locationPayload
        );
        io.to(`${roomCode}:thief`).emit('location:received', locationPayload);
        io.to(`${roomCode}:thief`).emit(
          'player:location:changed',
          locationPayload
        );
        await evaluatePoliceDetection(io, room, game);
        await evaluatePoliceBoostPickup(
          io,
          room,
          game,
          userId,
          username,
          latitude,
          longitude
        );
      } else {
        io.to(`${roomCode}:thief`).emit('location:received', locationPayload);
        io.to(`${roomCode}:thief`).emit(
          'player:location:changed',
          locationPayload
        );

        if (isPoliceBoostActive(game)) {
          io.to(`${roomCode}:police`).emit('location:received', {
            ...locationPayload,
            boostRevealed: true,
          });
          io.to(`${roomCode}:police`).emit('player:location:changed', {
            ...locationPayload,
            boostRevealed: true,
          });
        }

        if (isLeader && game.currentPhase === 'LEADER_TRACKING') {
          await checkAndBroadcastLeaderTick(io, room, game);
        }
      }

      const nearby = await findNearbyOpponents(
        room,
        game,
        userId,
        member.team,
        latitude,
        longitude
      );

      await evaluateAutoElimination(io, room, game);
      await evaluateActiveBankHeists(io, room, game);

      if (nearby.length > 0) {
        const minDist = Math.min(...nearby.map((n) => n.distanceMeters));
        const alertKey = `${roomCode}:${member.team}`;
        const lastAlert = lastNearbyAlerts.get(alertKey) || 0;
        if (now - lastAlert >= NEARBY_ALERT_COOLDOWN_MS) {
          lastNearbyAlerts.set(alertKey, now);
          io.to(`${roomCode}:thief`).emit('police:nearby', {
            roomCode,
            distanceMeters: minDist,
            message: `Warning: Police is nearby (${minDist}m away)!`,
          });
          io.to(`${roomCode}:thief`).emit('game:notification', {
            type: 'warning',
            message: `Police is nearby (${minDist}m away)!`,
            timestamp: updatedAt.toISOString(),
          });
        }
      }

      sendAck(ack, {
        success: true,
        outsideBoundary,
        distanceFromCenterKm,
        currentPhase: game.currentPhase,
      });
    } catch (err) {
      socket.emit('location:error', { message: err.message });
      sendAck(ack, { success: false, message: err.message });
    }
  });
};

module.exports = {
  joinTeamSocketRoom,
  registerGameLocationHandlers,
};

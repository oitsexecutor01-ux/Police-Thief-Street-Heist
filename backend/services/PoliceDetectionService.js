const PlayerLocation = require('../models/PlayerLocation');
const { calculateDistanceKm } = require('../utils/geoUtils');
const {
  isThiefHiddenInPark,
  getPlayerEffect,
  isEffectActive,
} = require('./PoiAbilityService');

const DETECTION_RADIUS_METERS = 100;
const BOOSTED_DETECTION_RADIUS_METERS = 200;

/**
 * Evaluates 100-meter proximity detection between active Police players
 * and the Thief Team Leader during the LEADER_TRACKING (Hunting) phase.
 * Prevents duplicate alerts while inside the 100m zone and resets when leaving.
 */
const evaluatePoliceDetection = async (io, room, game) => {
  if (
    !game ||
    !['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game.status) ||
    game.currentPhase !== 'LEADER_TRACKING'
  ) {
    return [];
  }

  const leaderId = game.thiefLeaderId?.toString();
  if (!leaderId) return [];

  const leaderStatus = game.playerStatuses.find(
    (p) => p.userId.toString() === leaderId
  );
  if (!leaderStatus || leaderStatus.status !== 'ACTIVE') {
    return [];
  }

  const leaderLoc =
    game.lastLeaderLocation?.latitude != null
      ? game.lastLeaderLocation
      : await PlayerLocation.findOne({
          roomId: room._id,
          userId: game.thiefLeaderId,
        });

  if (!leaderLoc || leaderLoc.latitude == null || leaderLoc.longitude == null) {
    return [];
  }

  const leaderEffect = getPlayerEffect(game, leaderId);
  const leaderStealthed =
    isEffectActive(leaderEffect?.stealthUntil) ||
    isEffectActive(leaderEffect?.safeZoneUntil) ||
    isThiefHiddenInPark(game, leaderLoc.latitude, leaderLoc.longitude);

  if (leaderStealthed) {
    return [];
  }

  const activePolice = game.playerStatuses.filter(
    (p) => p.team === 'police' && p.status === 'ACTIVE'
  );
  if (activePolice.length === 0) return [];

  const policeLocs = await PlayerLocation.find({
    roomId: room._id,
    userId: { $in: activePolice.map((p) => p.userId) },
  });

  const events = [];
  let dirty = false;

  for (const pLoc of policeLocs) {
    const policeId = pLoc.userId.toString();
    const distMeters = Math.round(
      calculateDistanceKm(
        pLoc.latitude,
        pLoc.longitude,
        leaderLoc.latitude,
        leaderLoc.longitude
      ) * 1000
    );

    let state = game.detectionStates.find(
      (d) => d.policeUserId.toString() === policeId
    );
    if (!state) {
      game.detectionStates.push({
        policeUserId: pLoc.userId,
        inDetectionZone: false,
        lastAlertAt: null,
        lastDistanceMeters: distMeters,
      });
      state = game.detectionStates[game.detectionStates.length - 1];
      dirty = true;
    }

    const policeEffect = getPlayerEffect(game, policeId);
    const effectiveRadiusMeters = isEffectActive(policeEffect?.radarBoostUntil)
      ? BOOSTED_DETECTION_RADIUS_METERS
      : DETECTION_RADIUS_METERS;

    if (distMeters <= effectiveRadiusMeters) {
      if (!state.inDetectionZone) {
        state.inDetectionZone = true;
        state.lastAlertAt = new Date();
        state.lastDistanceMeters = distMeters;
        dirty = true;

        const alertPayload = {
          roomCode: room.roomCode,
          policeUserId: policeId,
          thiefLeaderId: leaderId,
          distanceMeters: distMeters,
          radiusMeters: effectiveRadiusMeters,
          message: `Thief Leader detected within ${effectiveRadiusMeters}m (${distMeters}m away)!`,
          timestamp: new Date().toISOString(),
        };
        events.push({ type: 'alert', payload: alertPayload });

        if (io) {
          io.to(`${room.roomCode}:police`).emit('detection:alert', alertPayload);
          io.to(`${room.roomCode}:police`).emit('game:notification', {
            type: 'warning',
            message: alertPayload.message,
            timestamp: alertPayload.timestamp,
          });
        }
      } else if (state.lastDistanceMeters !== distMeters) {
        state.lastDistanceMeters = distMeters;
        dirty = true;
      }
    } else if (state.inDetectionZone) {
      state.inDetectionZone = false;
      state.lastDistanceMeters = distMeters;
      dirty = true;

      const clearedPayload = {
        roomCode: room.roomCode,
        policeUserId: policeId,
        distanceMeters: distMeters,
      };
      events.push({ type: 'cleared', payload: clearedPayload });

      if (io) {
        io.to(`${room.roomCode}:police`).emit(
          'detection:cleared',
          clearedPayload
        );
      }
    }
  }

  if (dirty) {
    await game.save();
  }

  return events;
};

module.exports = {
  DETECTION_RADIUS_METERS,
  evaluatePoliceDetection,
};

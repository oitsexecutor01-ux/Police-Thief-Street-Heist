const PlayerLocation = require('../models/PlayerLocation');
const { isPoliceBoostActive } = require('./PoliceBoostService');

/**
 * Enforces Option C + Step 4/5 server-side location visibility:
 * - Police see Police teammates + (after 5-min HIDING phase) ONLY the 30s-cached Thief Leader location.
 * - Thieves see Thief teammates + active Police locations.
 */
const getAuthorizedLocationsForUser = async (room, game, requestingUserId) => {
  const member = room.players.find(
    (p) => p.userId.toString() === requestingUserId.toString()
  );
  if (!member) return [];

  const allLocations = await PlayerLocation.find({ roomId: room._id });

  const statusMap = new Map(
    (game.playerStatuses || []).map((ps) => [ps.userId.toString(), ps])
  );
  const playerMap = new Map(
    room.players.map((p) => [p.userId.toString(), p])
  );

  const buildDto = (loc, teamOverride) => {
    const uid = loc.userId.toString();
    const ps = statusMap.get(uid);
    const p = playerMap.get(uid);
    return {
      userId: uid,
      username: ps?.username || p?.username || 'Player',
      team: teamOverride || ps?.team || p?.team,
      playerStatus: ps?.status || 'ACTIVE',
      isLeader: uid === game.thiefLeaderId.toString(),
      latitude: loc.latitude,
      longitude: loc.longitude,
      accuracy: loc.accuracy,
      updatedAt: loc.updatedAt,
    };
  };

  if (member.team === 'thief') {
    return allLocations
      .filter((loc) => {
        const uid = loc.userId.toString();
        const team = playerMap.get(uid)?.team;
        const pStatus = statusMap.get(uid)?.status;
        if (team === 'thief') return true;
        if (team === 'police' && pStatus !== 'DISCONNECTED') return true;
        return false;
      })
      .map((loc) => buildDto(loc));
  }

  if (member.team === 'police') {
    const visible = allLocations
      .filter((loc) => playerMap.get(loc.userId.toString())?.team === 'police')
      .map((loc) => buildDto(loc, 'police'));

    if (isPoliceBoostActive(game)) {
      const activeThieves = allLocations.filter((loc) => {
        const uid = loc.userId.toString();
        const team = playerMap.get(uid)?.team;
        const pStatus = statusMap.get(uid)?.status || 'ACTIVE';
        return team === 'thief' && pStatus === 'ACTIVE';
      });
      for (const loc of activeThieves) {
        visible.push(buildDto(loc, 'thief'));
      }
      return visible;
    }

    if (
      game.currentPhase === 'LEADER_TRACKING' &&
      game.lastLeaderLocation?.latitude != null &&
      game.lastLeaderLocation?.longitude != null
    ) {
      const leaderId = game.thiefLeaderId.toString();
      const leaderStatus = statusMap.get(leaderId)?.status || 'ACTIVE';
      if (leaderStatus === 'ACTIVE') {
        visible.push({
          userId: leaderId,
          username: playerMap.get(leaderId)?.username || 'Thief Leader',
          team: 'thief',
          playerStatus: leaderStatus,
          isLeader: true,
          latitude: game.lastLeaderLocation.latitude,
          longitude: game.lastLeaderLocation.longitude,
          accuracy: game.lastLeaderLocation.accuracy || 0,
          updatedAt: game.lastLeaderLocation.updatedAt,
        });
      }
    }

    return visible;
  }

  return [];
};

module.exports = {
  getAuthorizedLocationsForUser,
};

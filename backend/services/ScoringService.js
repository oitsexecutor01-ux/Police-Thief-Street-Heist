const mongoose = require('mongoose');
const Game = require('../models/Game');
const User = require('../models/User');

const SCORE_CONFIG = {
  PARTICIPATION: 25,
  WIN_BONUS: 100,
  POLICE_CAPTURE: 150,
  POLICE_ASSIST: 50,
  THIEF_SURVIVAL: 100,
  LEADER_SURVIVAL_BONUS: 50,
};

/**
 * Computes individual and team scores for a completed game.
 */
const computeScores = (game, winnerTeam, capturedByUserId = null) => {
  const playerScores = [];
  let policeTotal = 0;
  let thiefTotal = 0;

  for (const ps of game.playerStatuses || []) {
    const uid = ps.userId.toString();
    let points = SCORE_CONFIG.PARTICIPATION;
    const reasons = [`+${SCORE_CONFIG.PARTICIPATION} Participation`];

    if (ps.team === winnerTeam) {
      points += SCORE_CONFIG.WIN_BONUS;
      reasons.push(`+${SCORE_CONFIG.WIN_BONUS} Win`);
    }

    if (winnerTeam === 'police' && ps.team === 'police') {
      if (capturedByUserId && uid === capturedByUserId.toString()) {
        points += SCORE_CONFIG.POLICE_CAPTURE;
        reasons.push(`+${SCORE_CONFIG.POLICE_CAPTURE} Leader Capture`);
      } else if (ps.status === 'ACTIVE') {
        points += SCORE_CONFIG.POLICE_ASSIST;
        reasons.push(`+${SCORE_CONFIG.POLICE_ASSIST} Team Assist`);
      }
    }

    if (winnerTeam === 'thief' && ps.team === 'thief' && ps.status !== 'CAUGHT') {
      points += SCORE_CONFIG.THIEF_SURVIVAL;
      reasons.push(`+${SCORE_CONFIG.THIEF_SURVIVAL} Survival`);
      if (uid === game.thiefLeaderId?.toString()) {
        points += SCORE_CONFIG.LEADER_SURVIVAL_BONUS;
        reasons.push(`+${SCORE_CONFIG.LEADER_SURVIVAL_BONUS} Leader Bonus`);
      }
    }

    if (ps.team === 'police') policeTotal += points;
    if (ps.team === 'thief') thiefTotal += points;

    playerScores.push({
      userId: ps.userId,
      username: ps.username,
      team: ps.team,
      status: ps.status,
      points,
      breakdown: reasons.join(', '),
    });
  }

  return {
    playerScores,
    teamScores: { police: policeTotal, thief: thiefTotal },
  };
};

/**
 * Atomically finalizes game result, scores, and persistent User.stats once.
 * Uses a Mongoose transaction when supported, with an atomic conditional update fallback
 * for standalone MongoDB instances.
 */
const finalizeGameResult = async ({
  gameId,
  room,
  winnerTeam,
  terminalStatus,
  captureDetails = null,
}) => {
  const existing = await Game.findById(gameId);
  if (!existing || existing.scoresFinalized) {
    return existing;
  }

  const endedAt = new Date();
  const totalDurationSeconds = Math.max(
    0,
    Math.round((endedAt.getTime() - new Date(existing.gameStartedAt).getTime()) / 1000)
  );

  const { playerScores, teamScores } = computeScores(
    existing,
    winnerTeam,
    captureDetails?.capturedBy
  );

  const updateFields = {
    status: terminalStatus,
    winnerTeam,
    endedAt,
    totalDurationSeconds,
    playerScores,
    teamScores,
    scoresFinalized: true,
    ...(captureDetails ? { captureDetails } : {}),
  };

  const applyUpdates = async (session = null) => {
    const opts = session ? { new: true, session } : { new: true };
    const finalizedGame = await Game.findOneAndUpdate(
      { _id: gameId, scoresFinalized: false },
      { $set: updateFields },
      opts
    );

    if (!finalizedGame) {
      return Game.findById(gameId);
    }

    if (room) {
      room.status = 'finished';
      await room.save(session ? { session } : undefined);
    }

    for (const ps of existing.playerStatuses || []) {
      const inc = {
        'stats.gamesPlayed': 1,
        ...(ps.team === winnerTeam ? { 'stats.wins': 1 } : {}),
        ...(ps.team === 'police'
          ? { 'stats.policeGames': 1 }
          : { 'stats.thiefGames': 1 }),
      };
      await User.updateOne(
        { _id: ps.userId },
        { $inc: inc },
        session ? { session } : undefined
      );
    }

    return finalizedGame;
  };

  const session = await mongoose.startSession();
  try {
    let result = null;
    await session.withTransaction(async () => {
      result = await applyUpdates(session);
    });
    return result;
  } catch (err) {
    // Standalone MongoDB instances without replica set do not support multi-doc transactions
    if (
      err.message?.includes('Transaction numbers') ||
      err.message?.includes('retryable writes') ||
      err.codeName === 'IllegalOperation'
    ) {
      return applyUpdates(null);
    }
    throw err;
  } finally {
    await session.endSession();
  }
};

module.exports = {
  SCORE_CONFIG,
  computeScores,
  finalizeGameResult,
};

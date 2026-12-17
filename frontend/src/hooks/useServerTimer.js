import { useEffect, useState } from 'react';

export const formatCountdown = (ms) => {
  const totalSec = Math.max(0, Math.ceil((ms || 0) / 1000));
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${mins}:${secs}`;
};

/**
 * Computes authoritative countdowns anchored to server timestamps.
 */
export const useServerTimer = (timerSync, gameStatus) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (gameStatus === 'PAUSED' || gameStatus === 'COMPLETED') return undefined;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => clearInterval(id);
  }, [gameStatus]);

  if (!timerSync) {
    return {
      mainRemainingMs: 0,
      hidingRemainingMs: 0,
      nextLeaderUpdateRemainingMs: 0,
    };
  }

  const serverOffset = (timerSync.serverTime || nowMs) - nowMs;
  const approxServerNow = nowMs + serverOffset;

  const gameEndsMs = timerSync.gameEndsAt
    ? new Date(timerSync.gameEndsAt).getTime()
    : approxServerNow;
  const hidingEndMs = timerSync.gameStartedAt
    ? new Date(timerSync.gameStartedAt).getTime() + 5 * 60 * 1000
    : approxServerNow;
  const nextLeaderMs = timerSync.nextLeaderUpdateAt
    ? new Date(timerSync.nextLeaderUpdateAt).getTime()
    : approxServerNow;

  return {
    mainRemainingMs: Math.max(0, gameEndsMs - approxServerNow),
    hidingRemainingMs: Math.max(0, hidingEndMs - approxServerNow),
    nextLeaderUpdateRemainingMs: Math.max(0, nextLeaderMs - approxServerNow),
  };
};

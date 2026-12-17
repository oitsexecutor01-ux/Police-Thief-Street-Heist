import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Crown,
  Lock,
  ShieldAlert,
  Skull,
} from 'lucide-react';
import { formatCountdown } from '../hooks/useServerTimer';
import JailPanel from './JailPanel';
import ThiefVoicePanel from './ThiefVoicePanel';

const ThiefDashboard = ({
  roomCode,
  game,
  currentUserId,
  nearbyWarning,
  timers,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0);

  const myStatusEntry = game?.playerStatuses?.find(
    (p) => p.userId === currentUserId
  );
  const myStatus = myStatusEntry?.status || 'ACTIVE';
  const isCaught = myStatus === 'CAUGHT';
  const isLeader = game?.thiefLeaderId === currentUserId;
  const isHidingPhase = game?.currentPhase === 'HIDING';

  const leaderEntry = game?.playerStatuses?.find(
    (p) => p.userId === game?.thiefLeaderId
  );

  useEffect(() => {
    if (!game?.gameStartedAt || isCaught || game?.status !== 'ACTIVE') return;

    const updateTimer = () => {
      setElapsedMs(Date.now() - new Date(game.gameStartedAt).getTime());
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [game?.gameStartedAt, game?.status, isCaught]);

  const thiefStatuses = (game?.playerStatuses || []).filter(
    (p) => p.team === 'thief'
  );

  return (
    <div className="space-y-3">
      {/* Main Game Countdown & Phase Banner */}
      <div className="rounded-lg border border-red-500/35 bg-red-950/25 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300">
            <Clock className="h-3.5 w-3.5 text-red-400" />
            Match Timer
          </span>
          <span className="font-mono text-lg font-bold text-white">
            {formatCountdown(timers?.mainRemainingMs)}
          </span>
        </div>

        {isHidingPhase ? (
          <div className="rounded-lg border border-emerald-500/30 bg-[#090d14] p-2.5 text-xs">
            <div className="flex items-center justify-between font-semibold text-emerald-300">
              <span>Hiding Phase</span>
              <span className="font-mono">
                {formatCountdown(timers?.hidingRemainingMs)}
              </span>
            </div>
            <p className="mt-1 text-slate-300">
              Stay hidden! Survive the first 5 minutes.
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 p-2.5 text-xs text-amber-200">
            <div className="flex items-center justify-between font-semibold">
              <span>Leader Tracking Phase</span>
              <span className="font-mono">
                Ping: {formatCountdown(timers?.nextLeaderUpdateRemainingMs)}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-amber-300/90">
              {isLeader
                ? 'Your location is revealed to Police every 30s!'
                : `Leader (${leaderEntry?.username || 'Leader'}) is pinged every 30s. You remain hidden.`}
            </p>
          </div>
        )}
      </div>

      {/* Leader Badge */}
      <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-[#090d14] px-3 py-2 text-xs">
        <span className="flex items-center gap-1.5 text-slate-300">
          <Crown className="h-3.5 w-3.5 text-amber-400" />
          Thief Leader
        </span>
        <span className="font-semibold text-amber-300">
          {isLeader ? 'YOU ★' : leaderEntry?.username || '—'}
        </span>
      </div>

      {/* Caught / Survival Status */}
      {isCaught ? (
        <div className="rounded-lg border border-red-500/60 bg-red-950/60 p-3.5 text-xs text-red-100">
          <div className="flex items-center gap-2 font-bold uppercase tracking-wider text-red-300">
            <Lock className="h-4 w-4 text-red-400" />
            You Have Been Caught!
          </div>
          <p className="mt-1 text-red-200">
            You are now in Jail. Active movement has been locked.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-red-500/35 bg-red-950/20 p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300">
              <Skull className="h-4 w-4 text-red-400" />
              Thief Survival
            </span>
            <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
              {myStatus}
            </span>
          </div>

          <div className="mt-2.5 flex items-center justify-between rounded-lg border border-slate-800 bg-[#090d14] px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 text-slate-400">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              Survival Timer
            </span>
            <span className="font-mono text-base font-bold text-white">
              {formatCountdown(elapsedMs)}
            </span>
          </div>
        </div>
      )}

      {nearbyWarning && !isCaught && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/60 bg-amber-950/60 px-3.5 py-2.5 text-xs font-semibold text-amber-200 animate-pulse">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{nearbyWarning}</span>
        </div>
      )}

      <div className="rounded-lg border border-slate-800 bg-[#090d14] p-3.5">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
          <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
          Thief Squad Status
        </p>
        <div className="space-y-1.5">
          {thiefStatuses.map((p) => (
            <div
              key={p.userId}
              className="flex items-center justify-between text-xs"
            >
              <span className="text-slate-200">
                {p.username} {p.userId === game?.thiefLeaderId ? '★' : ''}
              </span>
              <span
                className={`font-semibold uppercase text-[10px] ${
                  p.status === 'ACTIVE'
                    ? 'text-emerald-400'
                    : p.status === 'CAUGHT'
                    ? 'text-red-400'
                    : 'text-slate-400'
                }`}
              >
                {p.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      <ThiefVoicePanel roomCode={roomCode} currentUserId={currentUserId} />

      <JailPanel playerStatuses={game?.playerStatuses} />
    </div>
  );
};

export default ThiefDashboard;

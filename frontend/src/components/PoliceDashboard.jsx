import { Clock, Crosshair, EyeOff, Radio, Shield, Target } from 'lucide-react';
import { calculateDistanceKm } from '../utils/geoUtils';
import { formatCountdown } from '../hooks/useServerTimer';
import TacticalButton from './TacticalButton';
import JailPanel from './JailPanel';

const PoliceDashboard = ({
  game,
  locations,
  myPosition,
  selectedTargetId,
  onSelectTarget,
  onAttemptCapture,
  capturing,
  timers,
  detectionAlert,
  isTracking,
}) => {
  const visibleThieves = locations.filter(
    (loc) => loc.team === 'thief' && loc.playerStatus === 'ACTIVE'
  );

  const selectedTarget = visibleThieves.find(
    (t) => t.userId === selectedTargetId
  );

  const targetDistanceMeters =
    myPosition && selectedTarget
      ? Math.round(
          calculateDistanceKm(
            myPosition.latitude,
            myPosition.longitude,
            selectedTarget.latitude,
            selectedTarget.longitude
          ) * 1000
        )
      : null;

  const captureRadius = game?.captureRadiusMeters || 100;
  const inRange =
    targetDistanceMeters !== null && targetDistanceMeters <= captureRadius;
  const isGameRunning = ['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game?.status);

  const isHidingPhase = game?.currentPhase === 'HIDING';
  const isTrackingPhase = game?.currentPhase === 'LEADER_TRACKING';

  return (
    <div className="space-y-3">
      {/* 100-Meter Proximity Detection Alert */}
      {detectionAlert && (
        <div className="rounded-lg border border-amber-400/70 bg-amber-950/70 p-3 text-xs text-amber-100 animate-pulse">
          <p className="font-bold uppercase tracking-wider text-amber-300">
            100m Detection Alert!
          </p>
          <p className="mt-0.5">{detectionAlert.message}</p>
        </div>
      )}

      {/* Main Game & Phase Countdowns */}
      <div className="rounded-lg border border-blue-500/35 bg-blue-950/25 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-300">
            <Clock className="h-3.5 w-3.5 text-blue-400" />
            Match Timer
          </span>
          <span className="font-mono text-lg font-bold text-white">
            {formatCountdown(timers?.mainRemainingMs)}
          </span>
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-400">GPS &amp; Tracking</span>
          <span
            className={`font-semibold uppercase ${
              isTracking && isTrackingPhase
                ? 'text-emerald-400'
                : isTracking
                ? 'text-blue-300'
                : 'text-red-400'
            }`}
          >
            {!isTracking
              ? 'GPS Inactive'
              : isTrackingPhase
              ? 'Tracking Active'
              : 'Escape Phase (Hidden)'}
          </span>
        </div>

        {isHidingPhase && (
          <div className="rounded-lg border border-blue-400/30 bg-[#090d14] p-2.5 text-xs">
            <div className="flex items-center justify-between text-blue-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <EyeOff className="h-3.5 w-3.5" />
                Hiding Phase
              </span>
              <span className="font-mono">
                {formatCountdown(timers?.hidingRemainingMs)}
              </span>
            </div>
            <p className="mt-1 text-slate-300">
              Thieves are hidden. Search for them!
            </p>
          </div>
        )}

        {isTrackingPhase && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 p-2.5 text-xs space-y-1">
            <div className="flex items-center justify-between text-amber-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Leader Tracking Active
              </span>
              <span className="font-mono">
                Next: {formatCountdown(timers?.nextLeaderUpdateRemainingMs)}
              </span>
            </div>
            {game?.lastLeaderLocationUpdateAt && (
              <p className="text-[11px] text-slate-400">
                Last Leader Ping:{' '}
                {new Date(game.lastLeaderLocationUpdateAt).toLocaleTimeString()}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Target Panel */}
      <div className="rounded-lg border border-blue-500/35 bg-blue-950/20 p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-300">
            <Shield className="h-4 w-4 text-blue-400" />
            Police Target Panel
          </span>
          <span className="text-[11px] font-mono text-blue-300">
            Catch &le; {captureRadius}m
          </span>
        </div>

        {visibleThieves.length === 0 ? (
          <p className="text-xs text-slate-400">
            {isHidingPhase
              ? 'Thief locations are hidden during the first 5 minutes.'
              : 'Waiting for next 30-second Thief Leader ping...'}
          </p>
        ) : (
          <div className="space-y-2">
            {visibleThieves.map((thief) => {
              const distMeters = myPosition
                ? Math.round(
                    calculateDistanceKm(
                      myPosition.latitude,
                      myPosition.longitude,
                      thief.latitude,
                      thief.longitude
                    ) * 1000
                  )
                : null;
              const isSelected = thief.userId === selectedTargetId;

              return (
                <button
                  key={thief.userId}
                  type="button"
                  onClick={() => onSelectTarget(thief.userId)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-blue-400 bg-blue-500/20 text-white'
                      : 'border-slate-800 bg-[#090d14] text-slate-300 hover:border-blue-500/40'
                  }`}
                >
                  <div>
                    <p className="font-semibold">
                      <Target className="mr-1 inline h-3.5 w-3.5 text-red-400" />
                      {thief.username} {thief.isLeader ? '★ (Leader)' : ''}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Updated:{' '}
                      {thief.updatedAt
                        ? new Date(thief.updatedAt).toLocaleTimeString()
                        : '—'}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-blue-300">
                    {distMeters !== null ? `${distMeters}m` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {selectedTarget && (
          <div className="mt-3 space-y-2 border-t border-blue-500/20 pt-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Leader Distance</span>
              <span
                className={`font-mono font-bold ${
                  inRange ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {targetDistanceMeters !== null
                  ? `${targetDistanceMeters}m`
                  : 'Waiting GPS'}
              </span>
            </div>

            <TacticalButton
              size="sm"
              variant={inRange ? 'primary' : 'secondary'}
              loading={capturing}
              disabled={!inRange || !isGameRunning}
              onClick={() => onAttemptCapture(selectedTarget.userId)}
              className="w-full"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {inRange
                ? `Catch ${selectedTarget.username}`
                : `Move within ${captureRadius}m to Catch`}
            </TacticalButton>
          </div>
        )}
      </div>

      <JailPanel playerStatuses={game?.playerStatuses} />
    </div>
  );
};

export default PoliceDashboard;

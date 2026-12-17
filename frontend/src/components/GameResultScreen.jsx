import { Link } from 'react-router-dom';
import {
  Award,
  Clock,
  Crosshair,
  RotateCcw,
  Shield,
  Skull,
  Trophy,
} from 'lucide-react';
import TacticalCard from './TacticalCard';
import TacticalButton from './TacticalButton';
import { formatCountdown } from '../hooks/useServerTimer';

const GameResultScreen = ({ game }) => {
  const isPoliceWin =
    game.status === 'POLICE_WIN' || game.winnerTeam === 'police';

  const policeScores = (game.playerScores || []).filter(
    (p) => p.team === 'police'
  );
  const thiefScores = (game.playerScores || []).filter(
    (p) => p.team === 'thief'
  );

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      {/* Victory Hero Banner */}
      <TacticalCard
        accent={isPoliceWin ? 'blue' : 'none'}
        className={`p-6 sm:p-8 text-center ${
          isPoliceWin
            ? 'border-blue-500/50 bg-gradient-to-b from-blue-950/50 to-[#0e141f]'
            : 'border-red-500/50 bg-gradient-to-b from-red-950/50 to-[#0e141f]'
        }`}
      >
        <div
          className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border ${
            isPoliceWin
              ? 'border-blue-400/50 bg-blue-500/20 text-blue-300'
              : 'border-red-400/50 bg-red-500/20 text-red-300'
          }`}
        >
          {isPoliceWin ? (
            <Shield className="h-8 w-8" />
          ) : (
            <Skull className="h-8 w-8" />
          )}
        </div>

        <p
          className={`text-xs font-bold uppercase tracking-[0.25em] ${
            isPoliceWin ? 'text-blue-300' : 'text-red-300'
          }`}
        >
          Match Completed
        </p>

        <h1 className="font-display mt-1 text-4xl font-bold uppercase text-white sm:text-5xl">
          {isPoliceWin ? 'Police Victory' : 'Thief Victory'}
        </h1>

        <p className="mt-2 text-sm text-slate-300">
          {isPoliceWin
            ? `Thief Leader ${
                game.captureDetails?.targetUsername || ''
              } was captured by ${
                game.captureDetails?.capturedByUsername || 'Police'
              } (${game.captureDetails?.distanceMeters ?? 0}m)!`
            : 'The hunting timer expired and the Thief Leader survived!'}
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#090d14] px-3 py-1.5">
            <Clock className="h-3.5 w-3.5 text-emerald-400" />
            Duration: {formatCountdown((game.totalDurationSeconds || 0) * 1000)}
          </span>
          {isPoliceWin && game.captureDetails?.capturedAt && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#090d14] px-3 py-1.5">
              <Crosshair className="h-3.5 w-3.5 text-blue-400" />
              Captured at{' '}
              {new Date(game.captureDetails.capturedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      </TacticalCard>

      {/* Team Score Summary */}
      <div className="grid gap-6 md:grid-cols-2">
        <TacticalCard className="border-blue-500/40 p-5">
          <div className="mb-4 flex items-center justify-between border-b border-blue-500/20 pb-3">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-blue-400" />
              <h2 className="font-display text-xl font-bold uppercase text-blue-300">
                Police Team
              </h2>
            </div>
            <span className="flex items-center gap-1.5 font-display text-2xl font-bold text-white">
              <Trophy className="h-4 w-4 text-amber-400" />
              {game.teamScores?.police ?? 0} pts
            </span>
          </div>

          <div className="space-y-2">
            {policeScores.map((p) => (
              <div
                key={p.userId}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#090d14] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">{p.username}</p>
                  <p className="text-[10px] text-slate-400">{p.breakdown}</p>
                </div>
                <span className="font-mono text-sm font-bold text-blue-300">
                  +{p.points}
                </span>
              </div>
            ))}
          </div>
        </TacticalCard>

        <TacticalCard className="border-red-500/40 p-5">
          <div className="mb-4 flex items-center justify-between border-b border-red-500/20 pb-3">
            <div className="flex items-center gap-2">
              <Skull className="h-5 w-5 text-red-400" />
              <h2 className="font-display text-xl font-bold uppercase text-red-300">
                Thief Team
              </h2>
            </div>
            <span className="flex items-center gap-1.5 font-display text-2xl font-bold text-white">
              <Award className="h-4 w-4 text-amber-400" />
              {game.teamScores?.thief ?? 0} pts
            </span>
          </div>

          <div className="space-y-2">
            {thiefScores.map((p) => (
              <div
                key={p.userId}
                className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#090d14] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold text-white">
                    {p.username}{' '}
                    <span className="text-[10px] uppercase text-slate-400">
                      ({p.status})
                    </span>
                  </p>
                  <p className="text-[10px] text-slate-400">{p.breakdown}</p>
                </div>
                <span className="font-mono text-sm font-bold text-red-300">
                  +{p.points}
                </span>
              </div>
            ))}
          </div>
        </TacticalCard>
      </div>

      {/* Play Again */}
      <div className="flex flex-wrap justify-center gap-4">
        <Link to="/rooms/create">
          <TacticalButton size="lg">
            <RotateCcw className="h-4 w-4" />
            Play Again
          </TacticalButton>
        </Link>
        <Link to="/dashboard">
          <TacticalButton variant="outline" size="lg">
            Return to Dashboard
          </TacticalButton>
        </Link>
      </div>
    </div>
  );
};

export default GameResultScreen;

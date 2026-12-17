import { Lock } from 'lucide-react';

const JailPanel = ({ playerStatuses = [] }) => {
  const caughtPlayers = playerStatuses.filter((p) => p.status === 'CAUGHT');

  return (
    <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300">
          <Lock className="h-3.5 w-3.5 text-red-400" />
          Jail / Caught
        </span>
        <span className="rounded bg-red-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-red-300">
          {caughtPlayers.length}
        </span>
      </div>

      {caughtPlayers.length === 0 ? (
        <p className="text-xs text-slate-500">No players in jail yet.</p>
      ) : (
        <div className="space-y-1.5">
          {caughtPlayers.map((p) => (
            <div
              key={p.userId}
              className="flex items-center justify-between rounded border border-red-500/20 bg-[#090d14] px-2.5 py-1.5 text-xs"
            >
              <span className="font-semibold text-red-200">{p.username}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-red-400">
                CAUGHT
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default JailPanel;

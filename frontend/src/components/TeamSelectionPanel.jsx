import { Crown, Shield, Skull, UserCheck } from 'lucide-react';
import TacticalCard from './TacticalCard';

const PlayerCard = ({
  player,
  hostId,
  currentUserId,
  isHost,
  allowTeamSwitch,
  onAssignTeam,
  isThiefLeader,
  onSetLeader,
  busy,
}) => {
  const isPlayerHost = player.userId === hostId;
  const isSelf = player.userId === currentUserId;
  const canModify = isHost || (isSelf && allowTeamSwitch);
  const isOnline = player.connectionStatus === 'online';

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800/90 bg-[#090d14]/90 px-3.5 py-2.5 transition-all duration-200 hover:border-slate-700 animate-[fadeIn_0.2s_ease-out]">
      <div className="flex items-center gap-2.5">
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`h-2.5 w-2.5 rounded-full ${
            isOnline
              ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
              : 'bg-slate-600'
          }`}
        />
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-white">
              {player.username}
            </span>
            {isSelf && (
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                You
              </span>
            )}
            {isPlayerHost && (
              <Crown
                className="h-3.5 w-3.5 text-amber-400"
                title="Room Host"
              />
            )}
            {isThiefLeader && (
              <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                ★ Leader
              </span>
            )}
          </div>
          <p className="text-[11px] uppercase tracking-wider text-slate-500">
            {isOnline ? 'Online' : 'Offline'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {isHost && player.team === 'thief' && !isThiefLeader && onSetLeader && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onSetLeader(player.userId)}
            className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300 hover:bg-amber-500/30 disabled:opacity-50 cursor-pointer"
          >
            Set Leader
          </button>
        )}

        {canModify && (
          <>
            {player.team !== 'police' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAssignTeam(player.userId, 'police')}
                className="inline-flex items-center gap-1 rounded border border-blue-500/40 bg-blue-500/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-300 transition-colors hover:bg-blue-500/30 disabled:opacity-50 cursor-pointer"
              >
                <Shield className="h-3 w-3" />
                Police
              </button>
            )}
            {player.team !== 'thief' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAssignTeam(player.userId, 'thief')}
                className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-red-300 transition-colors hover:bg-red-500/30 disabled:opacity-50 cursor-pointer"
              >
                <Skull className="h-3 w-3" />
                Thief
              </button>
            )}
            {isHost && player.team !== 'unassigned' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAssignTeam(player.userId, 'unassigned')}
                className="rounded border border-slate-700 bg-slate-800/70 px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-300 hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
              >
                Bench
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const TeamSelectionPanel = ({
  room,
  currentUserId,
  isHost,
  onAssignTeam,
  onSetLeader,
  busy,
}) => {
  const policePlayers = room.players.filter((p) => p.team === 'police');
  const thiefPlayers = room.players.filter((p) => p.team === 'thief');
  const unassignedPlayers = room.players.filter((p) => p.team === 'unassigned');
  const effectiveLeaderId =
    room.initialThiefLeaderId || thiefPlayers[0]?.userId || null;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {/* POLICE TEAM */}
        <TacticalCard className="border-blue-500/40 bg-gradient-to-b from-blue-950/25 to-[#0e141f]/95 p-5 shadow-[0_0_25px_-8px_rgba(59,130,246,0.35)]">
          <div className="mb-4 flex items-center justify-between border-b border-blue-500/20 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-blue-500/40 bg-blue-500/15 text-blue-400">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold uppercase text-blue-300">
                  Police Team
                </h3>
                <p className="text-xs text-slate-400">Hunters &amp; Pursuit</p>
              </div>
            </div>
            <span className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-1 font-display text-lg font-bold text-blue-300">
              {policePlayers.length} / {room.policeMaxSize}
            </span>
          </div>

          <div className="space-y-2.5">
            {policePlayers.length === 0 ? (
              <p className="rounded-lg border border-dashed border-blue-500/20 py-6 text-center text-xs text-slate-500">
                No operators assigned to Police Team
              </p>
            ) : (
              policePlayers.map((player) => (
                <PlayerCard
                  key={player.userId}
                  player={player}
                  hostId={room.hostId}
                  currentUserId={currentUserId}
                  isHost={isHost}
                  allowTeamSwitch={room.allowTeamSwitch}
                  onAssignTeam={onAssignTeam}
                  busy={busy}
                />
              ))
            )}
          </div>
        </TacticalCard>

        {/* THIEF TEAM */}
        <TacticalCard className="border-red-500/40 bg-gradient-to-b from-red-950/25 to-[#0e141f]/95 p-5 shadow-[0_0_25px_-8px_rgba(239,68,68,0.35)]">
          <div className="mb-4 flex items-center justify-between border-b border-red-500/20 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-red-500/40 bg-red-500/15 text-red-400">
                <Skull className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-xl font-bold uppercase text-red-300">
                  Thief Team
                </h3>
                <p className="text-xs text-slate-400">Evaders &amp; Stealth</p>
              </div>
            </div>
            <span className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1 font-display text-lg font-bold text-red-300">
              {thiefPlayers.length} / {room.thiefMaxSize}
            </span>
          </div>

          <div className="space-y-2.5">
            {thiefPlayers.length === 0 ? (
              <p className="rounded-lg border border-dashed border-red-500/20 py-6 text-center text-xs text-slate-500">
                No operators assigned to Thief Team
              </p>
            ) : (
              thiefPlayers.map((player) => (
                <PlayerCard
                  key={player.userId}
                  player={player}
                  hostId={room.hostId}
                  currentUserId={currentUserId}
                  isHost={isHost}
                  allowTeamSwitch={room.allowTeamSwitch}
                  onAssignTeam={onAssignTeam}
                  isThiefLeader={player.userId === effectiveLeaderId}
                  onSetLeader={onSetLeader}
                  busy={busy}
                />
              ))
            )}
          </div>
        </TacticalCard>
      </div>

      {/* UNASSIGNED BENCH */}
      {unassignedPlayers.length > 0 && (
        <TacticalCard className="p-5">
          <div className="mb-3 flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-lg font-bold uppercase text-white">
              Unassigned Operators ({unassignedPlayers.length})
            </h3>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {unassignedPlayers.map((player) => (
              <PlayerCard
                key={player.userId}
                player={player}
                hostId={room.hostId}
                currentUserId={currentUserId}
                isHost={isHost}
                allowTeamSwitch={room.allowTeamSwitch}
                onAssignTeam={onAssignTeam}
                busy={busy}
              />
            ))}
          </div>
        </TacticalCard>
      )}
    </div>
  );
};

export default TeamSelectionPanel;

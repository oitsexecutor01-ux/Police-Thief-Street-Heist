import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Shield,
  Skull,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useGeolocation } from '../hooks/useGeolocation';
import { useServerTimer } from '../hooks/useServerTimer';
import {
  captureThiefRequest,
  devSimulatePhaseRequest,
  getGameStateRequest,
  updateGameStateRequest,
} from '../services/gameService';
import { getSocket } from '../services/socket';
import { calculateDistanceKm } from '../utils/geoUtils';
import { extractErrorMessage } from '../utils/formatters';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';
import AlertBanner from '../components/AlertBanner';
import TacticalMap from '../components/TacticalMap';
import PoliceDashboard from '../components/PoliceDashboard';
import ThiefDashboard from '../components/ThiefDashboard';
import NotificationFeed from '../components/NotificationFeed';
import GameResultScreen from '../components/GameResultScreen';

const GameMapPage = () => {
  const { roomCode: rawCode } = useParams();
  const roomCode = (rawCode || '').toUpperCase();
  const { user } = useAuth();
  const currentUserId = user?.id || user?._id;

  const {
    position,
    permissionStatus,
    error: gpsError,
    isTracking,
    startTracking,
  } = useGeolocation({ autoStart: true });

  const [room, setRoom] = useState(null);
  const [game, setGame] = useState(null);
  const [timerSync, setTimerSync] = useState(null);
  const [locationsMap, setLocationsMap] = useState({});
  const [selectedTargetId, setSelectedTargetId] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [nearbyWarning, setNearbyWarning] = useState('');
  const [detectionAlert, setDetectionAlert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [simBusy, setSimBusy] = useState(false);

  const socketRef = useRef(null);
  const timers = useServerTimer(timerSync, game?.status);

  const pushNotification = (note) => {
    setNotifications((prev) => [note, ...prev].slice(0, 15));
  };

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      try {
        const data = await getGameStateRequest(roomCode);
        if (!active) return;

        setRoom(data.room);
        setGame(data.game);
        if (data.timerSync) setTimerSync(data.timerSync);

        const initialMap = {};
        for (const loc of data.locations || []) {
          initialMap[loc.userId] = loc;
        }
        setLocationsMap(initialMap);

        const socket = getSocket();
        socketRef.current = socket;

        const handleConnect = () => {
          socket.emit('room:join', { roomCode });
        };

        const handleLocationReceived = (loc) => {
          if (!active || !loc?.userId) return;
          setLocationsMap((prev) => ({
            ...prev,
            [loc.userId]: loc,
          }));
        };

        const handleTimerSync = (sync) => {
          if (active && sync?.roomCode === roomCode) {
            setTimerSync(sync);
          }
        };

        const handlePhaseChanged = ({
          currentPhase,
          visibilityPhase,
          gameStartedAt,
          nextLeaderUpdateAt,
        }) => {
          if (!active) return;
          setGame((prev) =>
            prev
              ? {
                  ...prev,
                  currentPhase: currentPhase || prev.currentPhase,
                  visibilityPhase: visibilityPhase || prev.visibilityPhase,
                  gameStartedAt: gameStartedAt || prev.gameStartedAt,
                  nextLeaderUpdateAt:
                    nextLeaderUpdateAt || prev.nextLeaderUpdateAt,
                }
              : prev
          );
        };

        const handleLeaderChanged = ({ thiefLeaderId }) => {
          if (!active || !thiefLeaderId) return;
          setGame((prev) => (prev ? { ...prev, thiefLeaderId } : prev));
        };

        const handleLeaderNextUpdate = ({
          nextLeaderUpdateAt,
          lastLeaderLocationUpdateAt,
        }) => {
          if (!active) return;
          setGame((prev) =>
            prev
              ? {
                  ...prev,
                  nextLeaderUpdateAt,
                  lastLeaderLocationUpdateAt,
                }
              : prev
          );
          setTimerSync((prev) =>
            prev
              ? {
                  ...prev,
                  nextLeaderUpdateAt,
                  lastLeaderLocationUpdateAt,
                }
              : prev
          );
        };

        const handleTimerExpired = () => {
          if (!active) return;
          setGame((prev) =>
            prev
              ? { ...prev, currentPhase: 'EXPIRED', status: 'COMPLETED' }
              : prev
          );
        };

        const handleGameStateUpdate = ({ game: updatedGame }) => {
          if (active && updatedGame) {
            setGame(updatedGame);
          }
        };

        const handlePlayerStatusUpdate = ({ playerStatuses }) => {
          if (active && playerStatuses) {
            setGame((prev) => (prev ? { ...prev, playerStatuses } : prev));
          }
        };

        const handlePlayerCaught = ({ caughtPlayer }) => {
          if (!active || !caughtPlayer) return;
          setLocationsMap((prev) => {
            const existing = prev[caughtPlayer.userId];
            if (!existing) return prev;
            return {
              ...prev,
              [caughtPlayer.userId]: { ...existing, playerStatus: 'CAUGHT' },
            };
          });
        };

        const handlePoliceNearby = ({ message }) => {
          if (active && message) {
            setNearbyWarning(message);
          }
        };

        const handleDetectionAlert = (payload) => {
          if (active && payload?.policeUserId === currentUserId) {
            setDetectionAlert(payload);
          }
        };

        const handleDetectionCleared = (payload) => {
          if (active && payload?.policeUserId === currentUserId) {
            setDetectionAlert(null);
          }
        };

        const handleNotification = (note) => {
          if (active && note?.message) {
            pushNotification(note);
          }
        };

        const handleLocationError = ({ message }) => {
          if (active && message) setError(message);
        };

        const handleRoomUpdate = ({ room: updatedRoom }) => {
          if (active && updatedRoom?.roomCode === roomCode) {
            setRoom(updatedRoom);
          }
        };

        const handlePlayerEliminated = (payload) => {
          if (!active || !payload) return;
          pushNotification({
            type: 'warning',
            message: `🚨 ${payload.thiefUsername} eliminated by ${payload.policeUsername} (${payload.distanceMeters}m)! ${payload.remainingThievesCount} thief(s) left.`,
            timestamp: payload.timestamp || new Date().toISOString(),
          });
        };

        socket.on('connect', handleConnect);
        socket.on('location:received', handleLocationReceived);
        socket.on('game:timer:sync', handleTimerSync);
        socket.on('game:phase:changed', handlePhaseChanged);
        socket.on('leader:changed', handleLeaderChanged);
        socket.on('leader:location:next-update', handleLeaderNextUpdate);
        socket.on('game:timer:expired', handleTimerExpired);
        socket.on('game:state:update', handleGameStateUpdate);
        socket.on('player:status:update', handlePlayerStatusUpdate);
        socket.on('player:caught', handlePlayerCaught);
        socket.on('player:eliminated', handlePlayerEliminated);
        socket.on('police:nearby', handlePoliceNearby);
        socket.on('detection:alert', handleDetectionAlert);
        socket.on('detection:cleared', handleDetectionCleared);
        socket.on('game:notification', handleNotification);
        socket.on('location:error', handleLocationError);
        socket.on('room:update', handleRoomUpdate);

        if (socket.connected) {
          handleConnect();
        } else {
          socket.connect();
        }

        return () => {
          socket.off('connect', handleConnect);
          socket.off('location:received', handleLocationReceived);
          socket.off('game:timer:sync', handleTimerSync);
          socket.off('game:phase:changed', handlePhaseChanged);
          socket.off('leader:changed', handleLeaderChanged);
          socket.off('leader:location:next-update', handleLeaderNextUpdate);
          socket.off('game:timer:expired', handleTimerExpired);
          socket.off('game:state:update', handleGameStateUpdate);
          socket.off('player:status:update', handlePlayerStatusUpdate);
          socket.off('player:caught', handlePlayerCaught);
          socket.off('player:eliminated', handlePlayerEliminated);
          socket.off('police:nearby', handlePoliceNearby);
          socket.off('detection:alert', handleDetectionAlert);
          socket.off('detection:cleared', handleDetectionCleared);
          socket.off('game:notification', handleNotification);
          socket.off('location:error', handleLocationError);
          socket.off('room:update', handleRoomUpdate);
        };
      } catch (err) {
        if (active) {
          setError(extractErrorMessage(err, 'Unable to load live game map.'));
        }
      } finally {
        if (active) setLoading(false);
      }
      return undefined;
    };

    const cleanupPromise = loadInitial();
    return () => {
      active = false;
      Promise.resolve(cleanupPromise).then((cleanup) => {
        if (typeof cleanup === 'function') cleanup();
      });
    };
  }, [roomCode]);

  useEffect(() => {
    if (!position || !game || !socketRef.current?.connected) return;
    if (!['ESCAPE', 'HUNTING', 'ACTIVE'].includes(game.status)) return;

    const myStatus = game.playerStatuses?.find(
      (p) => p.userId === currentUserId
    )?.status;
    if (myStatus === 'CAUGHT' || myStatus === 'ESCAPED') return;

    socketRef.current.emit('location:update', {
      roomCode,
      latitude: position.latitude,
      longitude: position.longitude,
      accuracy: position.accuracy,
    });
  }, [position, game, roomCode, currentUserId]);

  const boundaryStatus = useMemo(() => {
    if (!position || !game?.mapCenter) {
      return { outside: false, distanceKm: null };
    }
    const distanceKm = calculateDistanceKm(
      position.latitude,
      position.longitude,
      game.mapCenter.latitude,
      game.mapCenter.longitude
    );
    return {
      outside: distanceKm > (game.mapRadius || 5),
      distanceKm,
    };
  }, [position, game]);

  const handleAttemptCapture = async (targetUserId) => {
    setError('');
    setCapturing(true);
    try {
      await captureThiefRequest(roomCode, targetUserId);
      setSelectedTargetId(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Capture failed.'));
    } finally {
      setCapturing(false);
    }
  };

  const handleTogglePause = async () => {
    if (!game) return;
    const nextState = game.status === 'PAUSED' ? 'ACTIVE' : 'PAUSED';
    try {
      const data = await updateGameStateRequest(roomCode, nextState);
      if (data.game) setGame(data.game);
      if (data.timerSync) setTimerSync(data.timerSync);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to update game state.'));
    }
  };

  const handleDevSimulate = async (action, extra = {}) => {
    setSimBusy(true);
    try {
      const data = await devSimulatePhaseRequest(roomCode, action, extra);
      if (data.game) setGame(data.game);
      if (data.timerSync) setTimerSync(data.timerSync);
    } catch (err) {
      setError(extractErrorMessage(err, 'Simulation failed.'));
    } finally {
      setSimBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm uppercase tracking-widest text-emerald-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          Initializing Tactical GPS Map...
        </div>
      </div>
    );
  }

  if (!room || !game) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Link
          to={`/rooms/${roomCode}`}
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Lobby
        </Link>
        <AlertBanner type="error" message={error || 'Game session not found.'} />
      </div>
    );
  }

  const isHost = room.hostId === currentUserId;
  const myPlayer = room.players.find((p) => p.userId === currentUserId);
  const myTeam = myPlayer?.team;
  const policePlayers = room.players.filter((p) => p.team === 'police');
  const thiefPlayers = room.players.filter((p) => p.team === 'thief');
  const locationsList = Object.values(locationsMap);
  const isLeaderReveal = game.currentPhase === 'LEADER_TRACKING';

  const getStatusLabel = (uid) =>
    game.playerStatuses?.find((ps) => ps.userId === uid)?.status || 'ACTIVE';

  if (['POLICE_WIN', 'THIEF_WIN', 'COMPLETED'].includes(game.status)) {
    return <GameResultScreen game={game} />;
  }

  return (
    <div className="mx-auto flex h-[calc(100vh-4.5rem)] max-w-[1600px] flex-col gap-3 p-3 sm:p-4">
      {game.status === 'COMPLETED' && (
        <AlertBanner
          type="info"
          message="GAME TIMER EXPIRED — Match session completed."
        />
      )}

      {game.status === 'PAUSED' && (
        <AlertBanner
          type="info"
          message="GAME PAUSED BY HOST — Gameplay actions and timers are suspended."
        />
      )}

      {boundaryStatus.outside && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/50 bg-amber-950/70 px-4 py-2.5 text-xs font-semibold text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 animate-pulse" />
            <span>
              OUTSIDE PERMITTED {game.mapRadius} KM ARENA BOUNDARY (
              {boundaryStatus.distanceKm?.toFixed(2)} KM from center).
            </span>
          </div>
        </div>
      )}

      {(error || gpsError) && (
        <AlertBanner type="error" message={error || gpsError} />
      )}

      <div className="relative grid min-h-0 flex-1 gap-3 lg:grid-cols-12">
        {/* Left Panel: Role Dashboard & Squads (Desktop) */}
        <TacticalCard className="hidden flex-col gap-4 overflow-y-auto p-4 lg:col-span-3 lg:flex">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" />
              <h2 className="font-display text-lg font-bold uppercase text-white">
                Squads ({room.players.length})
              </h2>
            </div>
            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
              {game.status}
            </span>
          </div>

          {myTeam === 'police' ? (
            <PoliceDashboard
              game={game}
              locations={locationsList}
              myPosition={position}
              selectedTargetId={selectedTargetId}
              onSelectTarget={setSelectedTargetId}
              onAttemptCapture={handleAttemptCapture}
              capturing={capturing}
              timers={timers}
              detectionAlert={detectionAlert}
              isTracking={isTracking}
            />
          ) : (
            <ThiefDashboard
              roomCode={roomCode}
              game={game}
              currentUserId={currentUserId}
              nearbyWarning={nearbyWarning}
              timers={timers}
            />
          )}

          <div className="space-y-1.5 border-t border-slate-800 pt-3">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-blue-400">
              <span className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5" />
                Police ({policePlayers.length})
              </span>
            </div>
            {policePlayers.map((p) => (
              <div
                key={p.userId}
                className="flex items-center justify-between rounded border border-blue-500/20 bg-blue-950/20 px-2.5 py-1.5 text-xs"
              >
                <span className="font-semibold text-slate-100">
                  {p.username}
                </span>
                <span className="text-[10px] uppercase text-slate-400">
                  {getStatusLabel(p.userId)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-red-400">
              <span className="flex items-center gap-1.5">
                <Skull className="h-3.5 w-3.5" />
                Thieves ({thiefPlayers.length})
              </span>
            </div>
            {thiefPlayers.map((p) => (
              <div
                key={p.userId}
                className="flex items-center justify-between rounded border border-red-500/20 bg-red-950/20 px-2.5 py-1.5 text-xs"
              >
                <span className="font-semibold text-slate-100">
                  {p.username} {p.userId === game.thiefLeaderId ? '★' : ''}
                </span>
                <span className="text-[10px] uppercase text-slate-400">
                  {getStatusLabel(p.userId)}
                </span>
              </div>
            ))}
          </div>
        </TacticalCard>

        {/* Center: Live OpenStreetMap */}
        <div className="relative min-h-[420px] lg:col-span-6">
          <TacticalMap
            game={game}
            locations={locationsList}
            myPosition={position}
            currentUserId={currentUserId}
            myTeam={myTeam}
            selectedTargetId={selectedTargetId}
            onStartHeist={(poiId) => {
              socketRef.current?.emit(
                'bank:heist:start',
                { roomCode, poiId },
                (res) => {
                  if (res && !res.success) {
                    setError(res.message || 'Unable to start heist');
                  } else if (res?.game) {
                    setGame(res.game);
                  }
                }
              );
            }}
            onCollectHeist={(poiId) => {
              socketRef.current?.emit(
                'bank:heist:collect',
                { roomCode, poiId },
                (res) => {
                  if (res && !res.success) {
                    setError(res.message || 'Unable to collect cash');
                  } else if (res?.game) {
                    setGame(res.game);
                  }
                }
              );
            }}
            onCancelHeist={() => {
              socketRef.current?.emit(
                'bank:heist:cancel',
                { roomCode, reason: 'escaped' },
                (res) => {
                  if (res && !res.success) {
                    setError(res.message || 'Unable to cancel heist');
                  }
                }
              );
            }}
            onCollectPoliceBoost={(poiId) => {
              socketRef.current?.emit(
                'police:boost:collect',
                { roomCode, poiId },
                (res) => {
                  if (res && !res.success) {
                    setError(res.message || 'Unable to collect boost');
                  } else if (res?.game) {
                    setGame(res.game);
                  }
                }
              );
            }}
            onActivatePoiAbility={(poiId) => {
              socketRef.current?.emit(
                'poi:ability:activate',
                { roomCode, poiId },
                (res) => {
                  if (res && !res.success) {
                    setError(res.message || 'Unable to activate location ability');
                  } else if (res?.game) {
                    setGame(res.game);
                  }
                }
              );
            }}
          />

          <div className="pointer-events-none absolute left-3 right-3 top-3 z-[900] flex items-center justify-between gap-2 lg:hidden">
            <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-slate-700 bg-[#07090d]/90 px-3 py-1.5 text-xs backdrop-blur">
              <Radio
                className={`h-3.5 w-3.5 ${
                  isTracking ? 'text-emerald-400 animate-pulse' : 'text-red-400'
                }`}
              />
              <span className="font-semibold uppercase text-white">
                {myTeam}
              </span>
              <span className="text-slate-400">&middot; {game.currentPhase}</span>
            </div>

            <button
              type="button"
              onClick={() => setMobilePanelOpen((v) => !v)}
              className="pointer-events-auto rounded-lg border border-slate-700 bg-[#07090d]/90 px-3 py-1.5 text-xs font-semibold uppercase text-emerald-300"
            >
              {mobilePanelOpen ? 'Hide Ops' : 'Ops & GPS'}
            </button>
          </div>
        </div>

        {/* Right Panel */}
        <TacticalCard
          className={`${
            mobilePanelOpen ? 'flex' : 'hidden'
          } flex-col gap-4 overflow-y-auto p-4 lg:col-span-3 lg:flex`}
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-blue-400" />
              <h2 className="font-display text-lg font-bold uppercase text-white">
                Tactical Intel
              </h2>
            </div>
            <span className="font-mono text-xs text-emerald-400">
              {roomCode}
            </span>
          </div>

          <div className="lg:hidden">
            {myTeam === 'police' ? (
              <PoliceDashboard
                game={game}
                locations={locationsList}
                myPosition={position}
                selectedTargetId={selectedTargetId}
                onSelectTarget={setSelectedTargetId}
                onAttemptCapture={handleAttemptCapture}
                capturing={capturing}
                timers={timers}
                detectionAlert={detectionAlert}
                isTracking={isTracking}
              />
            ) : (
              <ThiefDashboard
                roomCode={roomCode}
                game={game}
                currentUserId={currentUserId}
                nearbyWarning={nearbyWarning}
                timers={timers}
              />
            )}
          </div>

          <NotificationFeed notifications={notifications} />

          <div
            className={`rounded-lg border p-3 ${
              isLeaderReveal
                ? 'border-amber-500/40 bg-amber-950/25'
                : 'border-blue-500/30 bg-blue-950/20'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
              {isLeaderReveal ? (
                <Eye className="h-4 w-4 text-amber-400" />
              ) : (
                <EyeOff className="h-4 w-4 text-blue-400" />
              )}
              <span
                className={isLeaderReveal ? 'text-amber-300' : 'text-blue-300'}
              >
                {game.currentPhase === 'EXPIRED'
                  ? 'Match Expired'
                  : isLeaderReveal
                  ? 'Leader Tracking Phase'
                  : 'Hiding Phase (00:00–05:00)'}
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-800 bg-[#090d14] p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">GPS Permission</span>
              <span
                className={`font-semibold uppercase ${
                  permissionStatus === 'granted'
                    ? 'text-emerald-400'
                    : permissionStatus === 'denied'
                    ? 'text-red-400'
                    : 'text-amber-400'
                }`}
              >
                {permissionStatus}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-400">Coordinates</span>
              <span className="font-mono text-slate-200">
                {position
                  ? `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`
                  : 'Acquiring...'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-400">Accuracy</span>
              <span className="font-mono text-slate-200">
                {position ? `±${position.accuracy} m` : '—'}
              </span>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                Boundary
              </span>
              <span
                className={
                  boundaryStatus.outside
                    ? 'font-semibold text-amber-400'
                    : 'font-semibold text-emerald-400'
                }
              >
                {boundaryStatus.distanceKm !== null
                  ? `${boundaryStatus.distanceKm.toFixed(2)} / ${game.mapRadius} KM`
                  : `${game.mapRadius} KM`}
              </span>
            </div>

            {!isTracking && (
              <TacticalButton
                size="sm"
                onClick={startTracking}
                className="mt-2 w-full"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry GPS
              </TacticalButton>
            )}
          </div>

          {isHost && game.status !== 'COMPLETED' && (
            <TacticalButton
              size="sm"
              variant="secondary"
              onClick={handleTogglePause}
              className="w-full"
            >
              {game.status === 'PAUSED' ? (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Resume Game
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause Game
                </>
              )}
            </TacticalButton>
          )}

          {import.meta.env.DEV && (
            <div className="space-y-2 rounded-lg border border-dashed border-emerald-500/40 bg-emerald-950/15 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Dev Simulation (Non-Prod Only)
              </p>
              <div className="flex flex-col gap-1.5">
                <TacticalButton
                  size="sm"
                  variant="outline"
                  disabled={simBusy}
                  onClick={() => handleDevSimulate('advance_1min_warning')}
                >
                  Simulate 1-Min Hiding Warning
                </TacticalButton>
                <TacticalButton
                  size="sm"
                  variant="outline"
                  disabled={simBusy}
                  onClick={() => handleDevSimulate('advance_5min')}
                >
                  Simulate 5-Min Transition
                </TacticalButton>
                <TacticalButton
                  size="sm"
                  variant="outline"
                  disabled={simBusy}
                  onClick={() => handleDevSimulate('trigger_30s_tick')}
                >
                  Simulate 30s Leader Update
                </TacticalButton>
                <TacticalButton
                  size="sm"
                  variant="outline"
                  disabled={simBusy}
                  onClick={() => handleDevSimulate('expire_timer')}
                >
                  Simulate Timer Expired
                </TacticalButton>
                <TacticalButton
                  size="sm"
                  variant="outline"
                  disabled={simBusy}
                  onClick={() =>
                    handleDevSimulate('simulate_move', {
                      latitude: game.mapCenter.latitude,
                      longitude: game.mapCenter.longitude,
                      accuracy: 5,
                    })
                  }
                >
                  Move Self to Center
                </TacticalButton>
              </div>
            </div>
          )}

          <Link to={`/rooms/${roomCode}`} className="mt-auto">
            <TacticalButton variant="outline" className="w-full">
              <ArrowLeft className="h-4 w-4" />
              Return to Lobby
            </TacticalButton>
          </Link>
        </TacticalCard>
      </div>
    </div>
  );
};

export default GameMapPage;

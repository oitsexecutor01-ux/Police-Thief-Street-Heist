import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Eye,
  Loader2,
  LogOut,
  MapPin,
  Play,
  Radio,
  Settings,
  Shield,
  Shuffle,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  getRoomByCodeRequest,
  leaveRoomRequest,
  randomizeTeamsRequest,
} from '../services/roomService';
import { getSocket } from '../services/socket';
import { extractErrorMessage } from '../utils/formatters';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';
import AlertBanner from '../components/AlertBanner';
import TeamSelectionPanel from '../components/TeamSelectionPanel';
import RoomSettingsModal from '../components/RoomSettingsModal';

const RoomLobbyPage = () => {
  const { code } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const roomCode = (code || '').toUpperCase();

  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [readyInfo, setReadyInfo] = useState(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);

  const socketRef = useRef(null);

  useEffect(() => {
    let active = true;

    const initLobby = async () => {
      try {
        const data = await getRoomByCodeRequest(roomCode);
        if (!active) return;
        setRoom(data.room);

        const socket = getSocket();
        socketRef.current = socket;

        const handleConnect = () => {
          setSocketConnected(true);
          socket.emit('room:join', { roomCode }, (ack) => {
            if (!active) return;
            if (ack?.success && ack.room) {
              setRoom(ack.room);
            } else if (ack?.message) {
              setError(ack.message);
            }
          });
        };

        const handleDisconnect = () => {
          if (active) setSocketConnected(false);
        };

        const handleRoomUpdate = ({ room: updated }) => {
          if (active && updated?.roomCode === roomCode) {
            setRoom(updated);
          }
        };

        const handlePlayerJoined = ({ player }) => {
          if (active && player?.username) {
            setNotice(`${player.username} joined the lobby.`);
          }
        };

        const handlePlayerLeft = ({ username }) => {
          if (active && username) {
            setNotice(`${username} left the lobby.`);
          }
        };

        const handleGameReady = (payload) => {
          if (active && payload?.roomCode === roomCode) {
            setReadyInfo(payload);
            setError('');
          }
        };

        const handleGameStarted = (payload) => {
          if (active && payload?.roomCode === roomCode) {
            navigate(`/game/${roomCode}`);
          }
        };

        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);
        socket.on('room:update', handleRoomUpdate);
        socket.on('player:joined', handlePlayerJoined);
        socket.on('player:left', handlePlayerLeft);
        socket.on('game:ready', handleGameReady);
        socket.on('game:started', handleGameStarted);

        if (socket.connected) {
          handleConnect();
        } else {
          socket.connect();
        }

        return () => {
          socket.off('connect', handleConnect);
          socket.off('disconnect', handleDisconnect);
          socket.off('room:update', handleRoomUpdate);
          socket.off('player:joined', handlePlayerJoined);
          socket.off('player:left', handlePlayerLeft);
          socket.off('game:ready', handleGameReady);
          socket.off('game:started', handleGameStarted);
        };
      } catch (err) {
        if (active) {
          setError(extractErrorMessage(err, 'Unable to load lobby.'));
        }
      } finally {
        if (active) setLoading(false);
      }
      return undefined;
    };

    const cleanupPromise = initLobby();

    return () => {
      active = false;
      Promise.resolve(cleanupPromise).then((cleanup) => {
        if (typeof cleanup === 'function') cleanup();
      });
    };
  }, [roomCode]);

  const handleCopyCode = async () => {
    if (!room?.roomCode) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors in non-HTTPS contexts
    }
  };

  const emitWithAck = (event, payload) =>
    new Promise((resolve, reject) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        reject(new Error('Real-time connection lost. Reconnecting...'));
        return;
      }
      socket.emit(event, payload, (ack) => {
        if (ack?.success) {
          resolve(ack);
        } else {
          reject(new Error(ack?.message || 'Action failed'));
        }
      });
    });

  const handleAssignTeam = async (targetUserId, team) => {
    setError('');
    setBusy(true);
    try {
      await emitWithAck('team:assign', { roomCode, targetUserId, team });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (settings) => {
    const ack = await emitWithAck('room:settings', { roomCode, ...settings });
    if (ack.room) setRoom(ack.room);
  };

  const handleSetLeader = async (targetUserId) => {
    setError('');
    setBusy(true);
    try {
      await emitWithAck('leader:assigned', { roomCode, targetUserId });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRandomizeTeams = async () => {
    setError('');
    setBusy(true);
    try {
      const data = await randomizeTeamsRequest(roomCode);
      if (data.room) setRoom(data.room);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to randomize teams.'));
    } finally {
      setBusy(false);
    }
  };

  const getQuickPosition = () =>
    new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 2500 }
      );
    });

  const handleStartGame = async () => {
    setError('');
    setBusy(true);
    try {
      const mapCenter = await getQuickPosition();
      await emitWithAck('game:start', { roomCode, mapCenter });
      navigate(`/game/${roomCode}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveRoom = async () => {
    setBusy(true);
    try {
      if (socketRef.current?.connected) {
        await emitWithAck('room:leave', { roomCode });
      } else {
        await leaveRoomRequest(roomCode);
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm uppercase tracking-widest text-emerald-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          Connecting to Tactical Lobby...
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <Link
          to="/dashboard"
          className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <AlertBanner type="error" message={error || 'Room not found.'} />
      </div>
    );
  }

  const currentUserId = user?.id || user?._id;
  const isHost = room.hostId === currentUserId;
  const hostPlayer = room.players.find((p) => p.userId === room.hostId);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider">
          <span
            className={`h-2 w-2 rounded-full ${
              socketConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
            }`}
          />
          <span className={socketConnected ? 'text-emerald-400' : 'text-amber-400'}>
            {socketConnected ? 'Live Sync Active' : 'Connecting...'}
          </span>
        </div>
      </div>

      {/* Lobby Header Card */}
      <TacticalCard accent="green" className="p-6">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                <Radio className="h-3.5 w-3.5" />
                {room.status}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Eye className="h-3.5 w-3.5 text-blue-400" />
                {room.visibility}
              </span>
            </div>

            <h1 className="font-display mt-3 text-3xl font-bold uppercase text-white">
              {room.name}
            </h1>

            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-amber-400" />
                Host:{' '}
                <strong className="text-slate-200">
                  {hostPlayer?.username || 'Host'}
                </strong>
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-emerald-400" />
                Players:{' '}
                <strong className="text-white">
                  {room.players.length}/{room.maxPlayers}
                </strong>
              </span>
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-blue-400" />
                {room.gameDuration} min
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                {room.mapRadius} KM Radius
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-[#090d14] px-4 py-2.5">
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  Room Code
                </span>
                <span className="font-mono text-xl font-bold tracking-[0.22em] text-emerald-400">
                  {room.roomCode}
                </span>
              </div>
              <TacticalButton
                variant="outline"
                size="sm"
                onClick={handleCopyCode}
              >
                {copied ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                {copied ? 'Copied' : 'Copy'}
              </TacticalButton>
            </div>

            {isHost && (
              <>
                <TacticalButton
                  variant="outline"
                  disabled={busy}
                  onClick={handleRandomizeTeams}
                >
                  <Shuffle className="h-4 w-4" />
                  Randomize
                </TacticalButton>
                <TacticalButton
                  variant="outline"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Settings className="h-4 w-4" />
                  Settings
                </TacticalButton>
              </>
            )}

            <TacticalButton
              variant="danger"
              disabled={busy}
              onClick={handleLeaveRoom}
            >
              <LogOut className="h-4 w-4" />
              Leave
            </TacticalButton>
          </div>
        </div>
      </TacticalCard>

      <AlertBanner type="error" message={error} />
      {notice && !error && <AlertBanner type="info" message={notice} />}

      {readyInfo && (
        <TacticalCard accent="green" className="p-5">
          <AlertBanner
            type="success"
            message={`${readyInfo.message} (${readyInfo.summary.policeCount} Police vs ${readyInfo.summary.thiefCount} Thief — ${readyInfo.summary.totalPlayers} total players ready). GPS deployment & match timer will begin in Step 3.`}
          />
        </TacticalCard>
      )}

      {/* Team Selection & Live Player Roster */}
      <TeamSelectionPanel
        room={room}
        currentUserId={currentUserId}
        isHost={isHost}
        onAssignTeam={handleAssignTeam}
        onSetLeader={handleSetLeader}
        busy={busy}
      />

      {/* Host Start Game Bar */}
      <TacticalCard className="flex flex-col items-center justify-between gap-4 p-5 sm:flex-row">
        <div className="text-sm text-slate-300">
          {isHost ? (
            <span>
              Assign all players to{' '}
              <strong className="text-blue-400">Police</strong> or{' '}
              <strong className="text-red-400">Thief</strong> teams with
              balanced numbers, then click <strong>Start Game</strong> to
              validate the lobby.
            </span>
          ) : (
            <span>
              Waiting for the Host (
              <strong className="text-white">{hostPlayer?.username}</strong>) to
              finalize teams and start the match.
            </span>
          )}
        </div>

        {room.status === 'active' ? (
          <Link to={`/game/${roomCode}`} className="w-full sm:w-auto">
            <TacticalButton size="lg" className="w-full sm:w-auto">
              <Play className="h-4 w-4 fill-current" />
              Enter Live Map
            </TacticalButton>
          </Link>
        ) : (
          isHost && (
            <TacticalButton
              size="lg"
              disabled={busy}
              onClick={handleStartGame}
              className="w-full sm:w-auto"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Game
            </TacticalButton>
          )
        )}
      </TacticalCard>

      {settingsOpen && (
        <RoomSettingsModal
          room={room}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
        />
      )}
    </div>
  );
};

export default RoomLobbyPage;

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Globe,
  KeyRound,
  LogIn,
  MapPin,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  getPublicRoomsRequest,
  joinRoomRequest,
} from '../services/roomService';
import { extractErrorMessage } from '../utils/formatters';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';
import FormInput from '../components/FormInput';
import AlertBanner from '../components/AlertBanner';

const JoinRoomPage = () => {
  const navigate = useNavigate();

  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [publicRooms, setPublicRooms] = useState([]);
  const [loadingPublic, setLoadingPublic] = useState(true);

  const loadPublicRooms = async () => {
    setLoadingPublic(true);
    try {
      const data = await getPublicRoomsRequest();
      setPublicRooms(data.rooms || []);
    } catch {
      // Non-blocking if public list fails
    } finally {
      setLoadingPublic(false);
    }
  };

  useEffect(() => {
    loadPublicRooms();
  }, []);

  const handleJoin = async (codeToJoin) => {
    setError('');
    setSubmitting(true);
    try {
      const normalized = codeToJoin.trim().toUpperCase();
      const data = await joinRoomRequest({ roomCode: normalized });
      navigate(`/rooms/${data.room.roomCode}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to join room.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleJoin(roomCode);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Join by Code */}
        <TacticalCard accent="blue" className="p-6 sm:p-7 lg:col-span-2">
          <div className="mb-6">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400">
              <KeyRound className="h-6 w-6" />
            </div>
            <h1 className="font-display text-2xl font-bold uppercase text-white">
              Join by Code
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Enter the 6-character code from your squad host.
            </p>
          </div>

          <AlertBanner type="error" message={error} className="mb-5" />

          <form onSubmit={handleSubmit} className="space-y-5">
            <FormInput
              id="roomCode"
              name="roomCode"
              type="text"
              label="Room Code"
              icon={KeyRound}
              placeholder="A7K9P2"
              maxLength={6}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              className="font-mono uppercase tracking-[0.25em]"
              required
            />

            <TacticalButton
              type="submit"
              variant="secondary"
              loading={submitting}
              className="w-full"
            >
              <LogIn className="h-4 w-4" />
              Join Room
            </TacticalButton>
          </form>
        </TacticalCard>

        {/* Public Rooms Browser */}
        <TacticalCard className="p-6 sm:p-7 lg:col-span-3">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Globe className="h-5 w-5 text-emerald-400" />
              <div>
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Public Lobbies
                </h2>
                <p className="text-xs text-slate-400">
                  Open rooms ready for deployment
                </p>
              </div>
            </div>
            <TacticalButton
              variant="outline"
              size="sm"
              onClick={loadPublicRooms}
              disabled={loadingPublic}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingPublic ? 'animate-spin' : ''}`}
              />
              Refresh
            </TacticalButton>
          </div>

          {loadingPublic ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Scanning active public lobbies...
            </p>
          ) : publicRooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#090d14]/60 p-8 text-center">
              <p className="text-sm font-medium text-slate-300">
                No public rooms available
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create a new room or enter a private invite code.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {publicRooms.map((room) => {
                const isFull = room.players.length >= room.maxPlayers;
                return (
                  <div
                    key={room._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#090d14] px-4 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">
                          {room.name}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-emerald-400">
                          {room.roomCode}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {room.players.length}/{room.maxPlayers}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {room.gameDuration}m
                        </span>
                        <span className="flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {room.mapRadius} KM
                        </span>
                      </div>
                    </div>

                    <TacticalButton
                      size="sm"
                      variant={isFull ? 'outline' : 'primary'}
                      disabled={isFull || submitting}
                      onClick={() => handleJoin(room.roomCode)}
                    >
                      {isFull ? 'Full' : 'Join'}
                    </TacticalButton>
                  </div>
                );
              })}
            </div>
          )}
        </TacticalCard>
      </div>
    </div>
  );
};

export default JoinRoomPage;

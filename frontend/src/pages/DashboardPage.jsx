import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Calendar,
  History,
  PlusCircle,
  Radio,
  Shield,
  User,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getMyRoomsRequest } from '../services/roomService';
import { extractErrorMessage, formatShortDate } from '../utils/formatters';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';
import AlertBanner from '../components/AlertBanner';

const DashboardPage = () => {
  const { user } = useAuth();
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState('');

  useEffect(() => {
    let active = true;

    const loadRooms = async () => {
      try {
        const data = await getMyRoomsRequest();
        if (active) {
          setRooms(data.rooms || []);
        }
      } catch (err) {
        if (active) {
          setRoomsError(extractErrorMessage(err, 'Failed to load your rooms.'));
        }
      } finally {
        if (active) setLoadingRooms(false);
      }
    };

    loadRooms();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* Welcome Banner */}
      <TacticalCard accent="green" className="p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-emerald-300">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              Command Center Active
            </div>
            <h1 className="font-display text-3xl font-bold uppercase text-white sm:text-4xl">
              Welcome, <span className="text-emerald-400">{user?.username}</span>
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Deploy a new tactical lobby or enter an existing squad room code.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/rooms/create">
              <TacticalButton>
                <PlusCircle className="h-4 w-4" />
                Create Game Room
              </TacticalButton>
            </Link>
            <Link to="/rooms/join">
              <TacticalButton variant="secondary">
                <Users className="h-4 w-4" />
                Join Game Room
              </TacticalButton>
            </Link>
          </div>
        </div>
      </TacticalCard>

      {/* Primary Action Cards */}
      <div className="grid gap-6 md:grid-cols-2">
        <TacticalCard accent="green" className="flex flex-col justify-between p-6">
          <div>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <PlusCircle className="h-6 w-6" />
            </div>
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              Create Game Room
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Host a new Thief vs Police match. Set your room name, player
              capacity, and share the generated tactical code.
            </p>
          </div>
          <Link to="/rooms/create" className="mt-6">
            <TacticalButton className="w-full justify-between">
              Launch Room Setup
              <ArrowRight className="h-4 w-4" />
            </TacticalButton>
          </Link>
        </TacticalCard>

        <TacticalCard accent="blue" className="flex flex-col justify-between p-6">
          <div>
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-400">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="font-display text-2xl font-bold uppercase text-white">
              Join Game Room
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Got a 6-character squad code from your host? Enter it to lock
              into the lobby roster.
            </p>
          </div>
          <Link to="/rooms/join" className="mt-6">
            <TacticalButton variant="secondary" className="w-full justify-between">
              Enter Room Code
              <ArrowRight className="h-4 w-4" />
            </TacticalButton>
          </Link>
        </TacticalCard>
      </div>

      {/* Player Profile & Game History */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Player Profile */}
        <TacticalCard className="p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-emerald-400">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold uppercase text-white">
                Player Profile
              </h2>
              <p className="text-xs text-slate-400">Operator Dossier</p>
            </div>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-lg bg-[#090d14] px-3.5 py-2.5 border border-slate-800/80">
              <span className="text-slate-400">Callsign</span>
              <span className="font-semibold text-white">{user?.username}</span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[#090d14] px-3.5 py-2.5 border border-slate-800/80">
              <span className="text-slate-400">Email</span>
              <span className="truncate max-w-[180px] text-slate-200">
                {user?.email}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-[#090d14] px-3.5 py-2.5 border border-slate-800/80">
              <span className="flex items-center gap-1.5 text-slate-400">
                <Calendar className="h-3.5 w-3.5" />
                Enlisted
              </span>
              <span className="text-slate-200">
                {formatShortDate(user?.createdAt)}
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-slate-800 bg-[#090d14] p-3 text-center">
              <Shield className="mx-auto mb-1 h-4 w-4 text-blue-400" />
              <p className="font-display text-2xl font-bold text-white">
                {user?.stats?.gamesPlayed ?? 0}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Matches
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#090d14] p-3 text-center">
              <Award className="mx-auto mb-1 h-4 w-4 text-emerald-400" />
              <p className="font-display text-2xl font-bold text-white">
                {user?.stats?.wins ?? 0}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Victories
              </p>
            </div>
          </div>
        </TacticalCard>

        {/* Active Lobbies & Game History Placeholder */}
        <TacticalCard className="p-6 lg:col-span-2">
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-blue-400">
                <History className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold uppercase text-white">
                  Your Lobbies &amp; Game History
                </h2>
                <p className="text-xs text-slate-400">
                  Recent rooms and upcoming match log
                </p>
              </div>
            </div>
          </div>

          <AlertBanner type="error" message={roomsError} className="mb-4" />

          {loadingRooms ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Loading tactical rooms...
            </p>
          ) : rooms.length > 0 ? (
            <div className="space-y-3">
              {rooms.map((room) => (
                <Link
                  key={room._id}
                  to={`/rooms/${room.roomCode}`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#090d14] px-4 py-3 transition-colors hover:border-emerald-500/40"
                >
                  <div>
                    <p className="font-semibold text-white">{room.name}</p>
                    <p className="text-xs text-slate-400">
                      Code:{' '}
                      <span className="font-mono font-semibold text-emerald-400">
                        {room.roomCode}
                      </span>{' '}
                      &middot; {room.players?.length || 0}/{room.maxPlayers}{' '}
                      Players
                    </p>
                  </div>
                  <span className="rounded-md border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-blue-300">
                    {room.status}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#090d14]/60 p-8 text-center">
              <History className="mx-auto mb-2 h-8 w-8 text-slate-600" />
              <p className="text-sm font-medium text-slate-300">
                No match history yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create or join a game room to start building your tactical
                record. Live match logs will appear here in upcoming steps.
              </p>
            </div>
          )}
        </TacticalCard>
      </div>
    </div>
  );
};

export default DashboardPage;

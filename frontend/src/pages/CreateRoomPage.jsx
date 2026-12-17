import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Eye,
  Hash,
  MapPin,
  PlusCircle,
  Shield,
  Skull,
  Users,
} from 'lucide-react';
import { createRoomRequest } from '../services/roomService';
import { extractErrorMessage } from '../utils/formatters';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';
import FormInput from '../components/FormInput';
import AlertBanner from '../components/AlertBanner';

const CreateRoomPage = () => {
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(10);
  const [policeMaxSize, setPoliceMaxSize] = useState(5);
  const [thiefMaxSize, setThiefMaxSize] = useState(5);
  const [gameDuration, setGameDuration] = useState(20);
  const [mapRadius, setMapRadius] = useState(5);
  const [captureRadiusMeters, setCaptureRadiusMeters] = useState(5);
  const [visibility, setVisibility] = useState('public');
  const [allowTeamSwitch, setAllowTeamSwitch] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleMaxPlayersChange = (value) => {
    const num = Math.max(2, Math.min(20, Number(value) || 2));
    setMaxPlayers(num);
    const half = Math.ceil(num / 2);
    setPoliceMaxSize(half);
    setThiefMaxSize(num - half);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await createRoomRequest({
        name,
        maxPlayers,
        policeMaxSize,
        thiefMaxSize,
        gameDuration,
        mapRadius,
        captureRadiusMeters,
        visibility,
        allowTeamSwitch,
      });
      navigate(`/rooms/${data.room.roomCode}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to create room.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <Link
        to="/dashboard"
        className="mb-5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Dashboard
      </Link>

      <TacticalCard accent="green" className="p-6 sm:p-8">
        <div className="mb-6">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <PlusCircle className="h-6 w-6" />
          </div>
          <h1 className="font-display text-2xl font-bold uppercase text-white">
            Create Game Room
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Configure your squad lobby, team sizes, and match parameters.
          </p>
        </div>

        <AlertBanner type="error" message={error} className="mb-5" />

        <form onSubmit={handleSubmit} className="space-y-5">
          <FormInput
            id="roomName"
            name="roomName"
            type="text"
            label="Room Name"
            icon={Hash}
            placeholder="Downtown Night Raid"
            minLength={3}
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput
              id="maxPlayers"
              name="maxPlayers"
              type="number"
              label="Max Players (2-20)"
              icon={Users}
              min={2}
              max={20}
              value={maxPlayers}
              onChange={(e) => handleMaxPlayersChange(e.target.value)}
              required
            />

            <FormInput
              id="policeMaxSize"
              name="policeMaxSize"
              type="number"
              label="Police Team Size"
              icon={Shield}
              min={1}
              max={19}
              value={policeMaxSize}
              onChange={(e) => setPoliceMaxSize(Number(e.target.value))}
              required
            />

            <FormInput
              id="thiefMaxSize"
              name="thiefMaxSize"
              type="number"
              label="Thief Team Size"
              icon={Skull}
              min={1}
              max={19}
              value={thiefMaxSize}
              onChange={(e) => setThiefMaxSize(Number(e.target.value))}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput
              id="gameDuration"
              name="gameDuration"
              type="number"
              label="Duration (Min)"
              icon={Clock}
              min={5}
              max={180}
              value={gameDuration}
              onChange={(e) => setGameDuration(Number(e.target.value))}
              required
            />

            <FormInput
              id="mapRadius"
              name="mapRadius"
              type="number"
              label="Map Radius (KM)"
              icon={MapPin}
              min={1}
              max={25}
              value={mapRadius}
              onChange={(e) => setMapRadius(Number(e.target.value))}
              required
            />

            <FormInput
              id="captureRadiusMeters"
              name="captureRadiusMeters"
              type="number"
              label="Elimination / Catch Radius (m)"
              icon={Shield}
              min={1}
              max={200}
              value={captureRadiusMeters}
              onChange={(e) => setCaptureRadiusMeters(Number(e.target.value))}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="visibility"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
              >
                Game Visibility
              </label>
              <div className="relative">
                <Eye className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  id="visibility"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-[#090d14] pl-10 pr-4 py-2.5 text-sm text-slate-100 outline-none focus:border-emerald-500/70"
                >
                  <option value="public">Public (Listed in Lobby Browser)</option>
                  <option value="private">Private (Invite Code Only)</option>
                </select>
              </div>
            </div>

            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#090d14] px-4 py-2.5 text-sm text-slate-200">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Allow Team Switching
                </span>
                <input
                  type="checkbox"
                  checked={allowTeamSwitch}
                  onChange={(e) => setAllowTeamSwitch(e.target.checked)}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
            </div>
          </div>

          <TacticalButton
            type="submit"
            loading={submitting}
            className="w-full"
          >
            <PlusCircle className="h-4 w-4" />
            Create Room
          </TacticalButton>
        </form>
      </TacticalCard>
    </div>
  );
};

export default CreateRoomPage;

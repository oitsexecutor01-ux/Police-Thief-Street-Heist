import { useState } from 'react';
import {
  Clock,
  Eye,
  MapPin,
  Save,
  Settings,
  Shield,
  Skull,
  Users,
  X,
} from 'lucide-react';
import TacticalCard from './TacticalCard';
import TacticalButton from './TacticalButton';
import FormInput from './FormInput';
import AlertBanner from './AlertBanner';

const RoomSettingsModal = ({ room, onClose, onSave }) => {
  const [maxPlayers, setMaxPlayers] = useState(room.maxPlayers);
  const [policeMaxSize, setPoliceMaxSize] = useState(room.policeMaxSize);
  const [thiefMaxSize, setThiefMaxSize] = useState(room.thiefMaxSize);
  const [gameDuration, setGameDuration] = useState(room.gameDuration);
  const [mapRadius, setMapRadius] = useState(room.mapRadius);
  const [captureRadiusMeters, setCaptureRadiusMeters] = useState(
    room.captureRadiusMeters ?? 30
  );
  const [visibility, setVisibility] = useState(room.visibility);
  const [allowTeamSwitch, setAllowTeamSwitch] = useState(room.allowTeamSwitch);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await onSave({
        maxPlayers: Number(maxPlayers),
        policeMaxSize: Number(policeMaxSize),
        thiefMaxSize: Number(thiefMaxSize),
        gameDuration: Number(gameDuration),
        mapRadius: Number(mapRadius),
        captureRadiusMeters: Number(captureRadiusMeters),
        visibility,
        allowTeamSwitch,
      });
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to update settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <TacticalCard accent="blue" className="w-full max-w-lg p-6">
        <div className="mb-5 flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Settings className="h-5 w-5 text-blue-400" />
            <h2 className="font-display text-xl font-bold uppercase text-white">
              Room Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <AlertBanner type="error" message={error} className="mb-4" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput
              id="editMaxPlayers"
              type="number"
              label="Max Players"
              icon={Users}
              min={Math.max(2, room.players.length)}
              max={20}
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(e.target.value)}
              required
            />
            <FormInput
              id="editPoliceSize"
              type="number"
              label="Police Size"
              icon={Shield}
              min={1}
              max={19}
              value={policeMaxSize}
              onChange={(e) => setPoliceMaxSize(e.target.value)}
              required
            />
            <FormInput
              id="editThiefSize"
              type="number"
              label="Thief Size"
              icon={Skull}
              min={1}
              max={19}
              value={thiefMaxSize}
              onChange={(e) => setThiefMaxSize(e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormInput
              id="editDuration"
              type="number"
              label="Duration (Min)"
              icon={Clock}
              min={5}
              max={180}
              value={gameDuration}
              onChange={(e) => setGameDuration(e.target.value)}
              required
            />
            <FormInput
              id="editRadius"
              type="number"
              label="Map Radius (KM)"
              icon={MapPin}
              min={1}
              max={25}
              value={mapRadius}
              onChange={(e) => setMapRadius(e.target.value)}
              required
            />
            <FormInput
              id="editCaptureRadius"
              type="number"
              label="Elimination / Catch Radius (m)"
              icon={Shield}
              min={1}
              max={200}
              value={captureRadiusMeters}
              onChange={(e) => setCaptureRadiusMeters(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="editVisibility"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              Visibility
            </label>
            <div className="relative">
              <Eye className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                id="editVisibility"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#090d14] pl-10 pr-4 py-2.5 text-sm text-slate-100 outline-none focus:border-blue-500/70"
              >
                <option value="public">Public</option>
                <option value="private">Private</option>
              </select>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#090d14] px-4 py-2.5 text-sm text-slate-200">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Allow Players to Switch Teams
            </span>
            <input
              type="checkbox"
              checked={allowTeamSwitch}
              onChange={(e) => setAllowTeamSwitch(e.target.checked)}
              className="h-4 w-4 accent-emerald-500"
            />
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <TacticalButton variant="outline" onClick={onClose}>
              Cancel
            </TacticalButton>
            <TacticalButton type="submit" loading={saving}>
              <Save className="h-4 w-4" />
              Save Settings
            </TacticalButton>
          </div>
        </form>
      </TacticalCard>
    </div>
  );
};

export default RoomSettingsModal;

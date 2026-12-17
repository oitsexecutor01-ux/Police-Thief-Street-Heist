import {
  Headphones,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useThiefVoiceChat } from '../hooks/useThiefVoiceChat';
import TacticalButton from './TacticalButton';
import AlertBanner from './AlertBanner';

const ThiefVoicePanel = ({ roomCode, currentUserId }) => {
  const {
    status,
    error,
    micMuted,
    speakerEnabled,
    participants,
    joinVoice,
    leaveVoice,
    toggleMic,
    toggleSpeaker,
  } = useThiefVoiceChat({ roomCode, currentUserId });

  const isConnected = status === 'connected';
  const isConnecting = status === 'connecting';

  return (
    <div className="rounded-lg border border-red-500/35 bg-red-950/20 p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-300">
          <Headphones className="h-4 w-4 text-red-400" />
          Thief Voice Comms
        </span>
        <span
          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
            isConnected
              ? 'bg-emerald-500/20 text-emerald-300'
              : isConnecting
              ? 'bg-amber-500/20 text-amber-300'
              : 'bg-slate-800 text-slate-400'
          }`}
        >
          {status}
        </span>
      </div>

      {error && <AlertBanner type="error" message={error} />}

      {!isConnected ? (
        <TacticalButton
          size="sm"
          loading={isConnecting}
          onClick={joinVoice}
          className="w-full"
        >
          <PhoneCall className="h-3.5 w-3.5" />
          Join Voice Chat
        </TacticalButton>
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-1.5">
            <TacticalButton
              size="sm"
              variant={micMuted ? 'danger' : 'primary'}
              onClick={toggleMic}
            >
              {micMuted ? (
                <MicOff className="h-3.5 w-3.5" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
              {micMuted ? 'Muted' : 'Mic On'}
            </TacticalButton>

            <TacticalButton
              size="sm"
              variant={speakerEnabled ? 'outline' : 'danger'}
              onClick={toggleSpeaker}
            >
              {speakerEnabled ? (
                <Volume2 className="h-3.5 w-3.5" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              {speakerEnabled ? 'Audio' : 'Spkr Off'}
            </TacticalButton>

            <TacticalButton
              size="sm"
              variant="danger"
              onClick={leaveVoice}
            >
              <PhoneOff className="h-3.5 w-3.5" />
              Leave
            </TacticalButton>
          </div>

          <div className="space-y-1.5 border-t border-red-500/20 pt-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Connected Thieves ({participants.length})
            </p>
            {participants.map((p) => (
              <div
                key={p.userId}
                className="flex items-center justify-between rounded border border-slate-800 bg-[#090d14] px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      p.speaking
                        ? 'bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse'
                        : 'bg-slate-600'
                    }`}
                  />
                  <span className="text-slate-200">{p.username}</span>
                </div>
                <span className="text-[10px] uppercase text-slate-400">
                  {p.muted ? 'Muted' : p.speaking ? 'Speaking' : 'Live'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ThiefVoicePanel;

import { Link } from 'react-router-dom';
import {
  Compass,
  Crosshair,
  MapPin,
  Play,
  Radio,
  Shield,
  Smartphone,
  Users,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import TacticalButton from '../components/TacticalButton';
import TacticalCard from '../components/TacticalCard';

const HOW_TO_PLAY_STEPS = [
  {
    step: '01',
    title: 'Create or Join a Room',
    description:
      'Spin up a private tactical lobby with a unique 6-character code and invite your squad.',
    icon: Users,
    accent: 'text-emerald-400',
  },
  {
    step: '02',
    title: 'Receive Your Team Role',
    description:
      'Players are divided into the Police Team (hunters) and the Thief Team (evaders).',
    icon: Shield,
    accent: 'text-blue-400',
  },
  {
    step: '03',
    title: 'Play in the Real World',
    description:
      'Step outside with your phone. Your real-world GPS coordinates power the tactical map.',
    icon: MapPin,
    accent: 'text-emerald-400',
  },
];

const FEATURES = [
  {
    title: 'Real-World GPS Arena',
    description:
      'Turns any park, campus, or neighborhood into a live outdoor tactical battlefield using OpenStreetMap.',
    icon: Compass,
    accent: 'green',
  },
  {
    title: 'Police vs Thief Teams',
    description:
      'Asymmetric team roles built for high-intensity outdoor pursuit, stealth, and coordination.',
    icon: Shield,
    accent: 'blue',
  },
  {
    title: 'Instant Squad Lobbies',
    description:
      'Create custom rooms for 2 to 20 players with instant join codes and persistent player profiles.',
    icon: Radio,
    accent: 'green',
  },
  {
    title: 'Mobile-First Tactical UI',
    description:
      'High-contrast dark interface designed for outdoor visibility and rapid one-handed operation.',
    icon: Smartphone,
    accent: 'blue',
  },
];

const LandingPage = () => {
  const { isAuthenticated } = useAuth();

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:py-20">
      {/* Hero Section */}
      <section className="relative flex flex-col items-center text-center">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-emerald-300">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          Outdoor GPS Multiplayer
        </div>

        <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/20 to-blue-600/20 border border-emerald-500/40 tactical-glow-green">
          <Crosshair className="h-10 w-10 text-emerald-400" />
        </div>

        <h1 className="font-display text-4xl font-bold uppercase tracking-wider text-white sm:text-6xl">
          THIEF <span className="text-emerald-400">VS</span>{' '}
          <span className="text-blue-400">POLICE</span>
        </h1>

        <p className="mt-4 max-w-2xl text-base text-slate-300 sm:text-lg">
          The real-world GPS tactical chase game. Form your squad, deploy
          outdoors, and outmaneuver the opposing team using live coordinates.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <Link to={isAuthenticated ? '/dashboard' : '/register'}>
            <TacticalButton size="lg">
              <Play className="h-4 w-4 fill-current" />
              {isAuthenticated ? 'Enter Command Center' : 'Play Now'}
            </TacticalButton>
          </Link>

          {!isAuthenticated && (
            <Link to="/login">
              <TacticalButton variant="outline" size="lg">
                Operator Login
              </TacticalButton>
            </Link>
          )}
        </div>
      </section>

      {/* How to Play Section */}
      <section className="mt-20">
        <div className="mb-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-emerald-400">
            Mission Briefing
          </p>
          <h2 className="font-display mt-1 text-3xl font-bold uppercase text-white">
            How To Play
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {HOW_TO_PLAY_STEPS.map(({ step, title, description, icon: Icon, accent }) => (
            <TacticalCard key={step} className="p-6 hover:border-slate-700">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-900 border border-slate-800">
                  <Icon className={`h-5 w-5 ${accent}`} />
                </div>
                <span className="font-display text-2xl font-bold text-slate-700">
                  {step}
                </span>
              </div>
              <h3 className="font-display text-xl font-bold uppercase text-white">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                {description}
              </p>
            </TacticalCard>
          ))}
        </div>
      </section>

      {/* Game Features Section */}
      <section className="mt-20">
        <div className="mb-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-blue-400">
            Tactical Capabilities
          </p>
          <h2 className="font-display mt-1 text-3xl font-bold uppercase text-white">
            Game Features
          </h2>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          {FEATURES.map(({ title, description, icon: Icon, accent }) => (
            <TacticalCard key={title} accent={accent} className="p-6">
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                    accent === 'green'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                      : 'border-blue-500/30 bg-blue-500/10 text-blue-400'
                  }`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-display text-xl font-bold uppercase text-white">
                    {title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                    {description}
                  </p>
                </div>
              </div>
            </TacticalCard>
          ))}
        </div>
      </section>
    </div>
  );
};

export default LandingPage;

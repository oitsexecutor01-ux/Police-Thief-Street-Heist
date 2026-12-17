import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Crosshair,
  Languages,
  MapPin,
  Shield,
  Skull,
  Zap,
} from 'lucide-react';
import TacticalCard from '../components/TacticalCard';
import TacticalButton from '../components/TacticalButton';

const CONTENT = {
  en: {
    badge: 'Field Manual',
    title: 'Game Rules & How to Play',
    subtitle:
      'Complete tactical guide for Thief vs Police — match phases, configurable elimination distance (1m/5m/10m/Custom), Bank Heist, Radar Boost, and map location abilities.',
    backBtn: 'Back to Home',
    sections: [
      {
        icon: Clock,
        color: 'text-emerald-400',
        title: '1. Match Setup & Game Phases',
        items: [
          'Join a room and pick your team: Police or Thief. One Thief is assigned as the Thief Team Leader.',
          'Hiding Phase (5 minutes): Match starts with 5 minutes for Thieves to spread out and hide. Police cannot see Thief locations yet.',
          'Leader Tracking Phase: After 5 minutes, the Thief Leader’s location is periodically shared with Police (every 30s by default).',
          'Win Conditions: Police win if all active Thieves are eliminated. Thieves win if at least one Thief survives until the match timer ends.',
        ],
      },
      {
        icon: Skull,
        color: 'text-red-400',
        title: '2. Auto-Elimination & Team Alerts (1m / 5m / 10m / Custom)',
        items: [
          'Before starting the match, the Host chooses the elimination distance: 1m, 5m (default), 10m, or a custom value (1–200m).',
          'If any active Police player comes within that chosen distance of an active Thief, that Thief is automatically eliminated (CAUGHT).',
          'All remaining Thieves immediately receive an alert showing who was eliminated and how many Thieves are left.',
          'If the Thief Leader is eliminated, leadership automatically transfers to another active Thief.',
        ],
      },
      {
        icon: MapPin,
        color: 'text-amber-400',
        title: '3. Smart Map Analysis & Minimum POIs',
        items: [
          'When a match starts, the server analyzes real-world OpenStreetMap places inside the arena radius.',
          'If fewer places exist nearby, random markers are automatically generated to guarantee minimums (e.g., for 1 km: 2 Banks, 3 Petrol Bunks, 3 Food Stalls, 1 Hospital, 1 Police Station, 1 Park; scaled up for 2 km+).',
          'You can toggle POI visibility anytime using the POIs ON/OFF button at the bottom-left of the map.',
        ],
      },
      {
        icon: Crosshair,
        color: 'text-yellow-400',
        title: '4. Bank Heist ($500 & 2-Minute Countdown)',
        items: [
          'Every Bank on the map holds $500 cash.',
          'A Thief must move within 50 meters of a Bank and tap "Start Heist (2:00)" in the Bank popup.',
          'Stay within 50m until the 2:00 countdown finishes, then tap "Collect $500" to add it to your team cash.',
          'If Police approach, tap "Escape" or move away (>50m) — the heist aborts automatically so you can run.',
        ],
      },
      {
        icon: Zap,
        color: 'text-sky-400',
        title: '5. Police Radar Boost (2-Minute Reveal)',
        items: [
          'Random ⚡ Police Boost pickups spawn on the map (1 boost for 1 km, 2 boosts for 2 km, etc.).',
          'Police auto-collect a boost within 30m (or tap Collect within 50m).',
          'Once activated, ALL active Thieves’ live GPS locations are revealed to Police for 2 minutes.',
        ],
      },
      {
        icon: Shield,
        color: 'text-indigo-400',
        title: '6. Special Location Abilities (Within 50m)',
        items: [
          '⛽ Petrol Bunk (Police & Thief): Police get a 200m Radar Range Boost for 2:00; Thieves get a 2:00 Speed Boost.',
          '🍔 Food Stall (Thief only): Activates 1:00 Stealth Mode, hiding the Thief from Police 100m proximity alerts.',
          '🏥 Hospital (Thief only): Revives 1 eliminated (CAUGHT) teammate once per match, or grants a 30s Safe Zone shield.',
          '🚓 Police Station (Police only): Activates Fast Tracking — Thief Leader updates speed up to every 15 seconds.',
          '🌳 Park (Passive for Thieves): Staying within 50m of a Park acts as a Hiding Spot and shields from 100m alerts.',
        ],
      },
    ],
  },
  ta: {
    badge: 'விளையாட்டு கையேடு',
    title: 'கேம் விதிமுறைகள் & விளையாடும் முறை',
    subtitle:
      'Thief vs Police விளையாட்டின் முழு விவரங்கள் — மேட்ச் கட்டங்கள், தேர்வு செய்யக்கூடிய எலிமினேஷன் தூரம் (1m/5m/10m/Custom), Bank Heist, Radar Boost மற்றும் மேப் இடங்களின் சிறப்புத் திறன்கள்.',
    backBtn: 'முகப்புக்குச் செல்ல',
    sections: [
      {
        icon: Clock,
        color: 'text-emerald-400',
        title: '1. மேட்ச் அமைப்பு & கட்டங்கள்',
        items: [
          'ரூமில் சேர்ந்து Police அல்லது Thief அணியைத் தேர்ந்தெடுக்கவும். திருடர்களில் ஒருவர் Thief Leader ஆக நியமிக்கப்படுவார்.',
          'Hiding Phase (5 நிமிடம்): மேட்ச் தொடங்கிய முதல் 5 நிமிடம் திருடர்கள் ஒளிந்துகொள்ளலாம்; போலீஸுக்கு இடம் தெரியாது.',
          'Leader Tracking Phase: 5 நிமிடத்திற்குப் பிறகு Thief Leader-இன் இடம் குறிப்பிட்ட இடைவெளியில் (இயல்பாக 30 வினாடி) போலீஸுக்குத் தெரியும்.',
          'வெற்றி விதி: எல்லாத் திருடர்களும் பிடிபட்டால் போலீஸ் வெற்றி; நேரம் முடியும் வரை குறைந்தது ஒரு திருடன் தப்பித்தாலும் திருடர்கள் வெற்றி.',
        ],
      },
      {
        icon: Skull,
        color: 'text-red-400',
        title: '2. தானியங்கி எலிமினேஷன் & அலர்ட் (1m / 5m / 10m / Custom)',
        items: [
          'மேட்ச் தொடங்கும் முன் Host எலிமினேஷன் தூரத்தைத் தேர்வு செய்யலாம்: 1 மீட்டர், 5 மீட்டர் (இயல்பு), 10 மீட்டர், அல்லது Custom (1–200m).',
          'எந்த ஒரு போலீஸும் அந்தத் தூரத்திற்குள் ஆக்டிவ் தீஃப் பக்கத்தில் வந்தால், அந்த தீஃப் தானாகவே எலிமினேட் (CAUGHT) ஆகிவிடுவார்.',
          'யார் எலிமினேட் ஆனார்கள், எத்தனை திருடர்கள் மீதமுள்ளார்கள் என்ற தகவல் மற்ற திருடர்களுக்கு உடனே செல்லும்.',
          'Thief Leader எலிமினேட் ஆனால், மீதமுள்ள ஆக்டிவ் திருடர்களில் ஒருவருக்குத் தானாகவே Leader பொறுப்பு மாறும்.',
        ],
      },
      {
        icon: MapPin,
        color: 'text-amber-400',
        title: '3. மேப் அனாலிசிஸ் & குறைந்தபட்ச இடங்கள் (POIs)',
        items: [
          'மேட்ச் தொடங்கும் போது OpenStreetMap மூலம் சுற்றியுள்ள உண்மையான இடங்கள் அனலைஸ் செய்யப்படும்.',
          'இடங்கள் குறைவாக இருந்தால் ரேண்டமாக மார்க்கர்கள் சேர்க்கப்படும் (1 km: 2 Bank, 3 Petrol Bunk, 3 Food Stall, 1 Hospital, 1 Police Station, 1 Park; 2 km-க்கு இரட்டிப்பாகும்).',
          'மேப்பின் கீழ் இடதுபுறத்தில் உள்ள POIs ON/OFF பட்டன் மூலம் மார்க்கர்களை மறைக்கவோ காட்டவோ முடியும்.',
        ],
      },
      {
        icon: Crosshair,
        color: 'text-yellow-400',
        title: '4. வங்கி கொள்ளை – Bank Heist ($500 & 2 நிமிட கவுண்ட்டவுன்)',
        items: [
          'மேப்பில் உள்ள ஒவ்வொரு Bank-லும் $500 பணம் இருக்கும்.',
          'தீஃப் அந்த பேங்கிற்கு 50 மீட்டருக்குள் சென்று Popup-ல் "Start Heist (2:00)" பட்டனை அழுத்த வேண்டும்.',
          '2 நிமிட கவுண்ட்டவுன் முடியும் வரை 50 மீட்டருக்குள் இருந்த பிறகு "Collect $500" மூலம் பணத்தைச் சேகரிக்கலாம்.',
          'அதற்குள் போலீஸ் வந்தால் "Escape" அழுத்தி அல்லது 50 மீட்டருக்கு வெளியே ஓடி தப்பிக்கலாம் (கொள்ளை தானாக ரத்தாகும்).',
        ],
      },
      {
        icon: Zap,
        color: 'text-sky-400',
        title: '5. போலீஸ் Radar Boost (2 நிமிட Thief Reveal)',
        items: [
          'மேப்பில் ரேண்டமாக ⚡ Police Boost மார்க்கர்கள் இருக்கும் (1 km-க்கு 1 பூஸ்ட், 2 km-க்கு 2 பூஸ்ட்).',
          'போலீஸ் 30 மீட்டருக்குள் சென்றால் தானாகவே கலெக்ட் ஆகும் (அல்லது 50 மீட்டருக்குள் பட்டனை அழுத்தலாம்).',
          'ஆக்டிவேட் ஆனதும் 2 நிமிடங்களுக்கு எல்லா ஆக்டிவ் திருடர்களின் லைவ் லொகேஷனும் போலீஸுக்குத் தெரியும்.',
        ],
      },
      {
        icon: Shield,
        color: 'text-indigo-400',
        title: '6. சிறப்பு இடங்களின் திறன்கள் (50 மீட்டருக்குள்)',
        items: [
          '⛽ Petrol Bunk (Police & Thief): போலீஸுக்கு 2 நிமிட Radar Boost (200m); திருடர்களுக்கு 2 நிமிட Speed Boost.',
          '🍔 Food Stall (Thief மட்டும்): 1 நிமிட Stealth Mode — போலீஸ் 100m எச்சரிக்கை அலர்ட்டிலிருந்து மறையலாம்.',
          '🏥 Hospital (Thief மட்டும்): மேட்சில் 1 முறை எலிமினேட் ஆன சக தீஃபை Revive செய்யலாம், அல்லது 30 வினாடி Safe Zone Shield பெறலாம்.',
          '🚓 Police Station (Police மட்டும்): Fast Tracking — Thief Leader லொகேஷன் அப்டேட் 15 வினாடிக்கு ஒருமுறை வேகமாகக் கிடைக்கும்.',
          '🌳 Park (Thief-க்கு Hiding Spot): பார்க்கிற்கு 50 மீட்டருக்குள் இருந்தால் போலீஸ் 100m டிடெக்‌ஷன் அலர்ட்டிலிருந்து பாதுகாப்பு கிடைக்கும்.',
        ],
      },
    ],
  },
};

const RulesPage = () => {
  const [lang, setLang] = useState('en');
  const t = CONTENT[lang];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-emerald-300">
            <BookOpen className="h-3.5 w-3.5" />
            {t.badge}
          </span>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {t.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-400">{t.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <div className="inline-flex rounded-xl border border-slate-700 bg-[#0b0f17] p-1">
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                lang === 'en'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Languages className="h-3.5 w-3.5" />
              English
            </button>
            <button
              type="button"
              onClick={() => setLang('ta')}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                lang === 'ta'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              தமிழ்
            </button>
          </div>

          <Link to="/">
            <TacticalButton variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.backBtn}
            </TacticalButton>
          </Link>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {t.sections.map((section) => {
          const Icon = section.icon;
          return (
            <TacticalCard key={section.title} className="p-5">
              <div className="mb-3 flex items-center gap-2.5 border-b border-slate-800 pb-3">
                <Icon className={`h-5 w-5 shrink-0 ${section.color}`} />
                <h2 className="font-display text-lg font-bold text-white">
                  {section.title}
                </h2>
              </div>
              <ul className="space-y-2.5 text-sm leading-relaxed text-slate-300">
                {section.items.map((item, idx) => (
                  <li key={idx} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </TacticalCard>
          );
        })}
      </div>
    </div>
  );
};

export default RulesPage;

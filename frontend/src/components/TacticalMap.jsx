import { useEffect, useState } from 'react';
import {
  Circle,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin } from 'lucide-react';
import { calculateDistanceKm } from '../utils/geoUtils';

const BANK_HEIST_RADIUS_METERS = 50;
const POLICE_BOOST_RADIUS_METERS = 50;
const POI_ABILITY_RADIUS_METERS = 50;

const POI_STYLES = {
  bank: { label: 'Bank', short: 'B', emoji: '🏦', color: '#eab308' },
  petrol_bunk: { label: 'Petrol Bunk', short: 'P', emoji: '⛽', color: '#f97316' },
  food_stall: { label: 'Food Stall', short: 'F', emoji: '🍔', color: '#06b6d4' },
  hospital: { label: 'Hospital', short: '+', emoji: '🏥', color: '#f43f5e' },
  police_station: { label: 'Police Station', short: 'PS', emoji: '🚓', color: '#3b82f6' },
  park: { label: 'Park', short: 'PK', emoji: '🌳', color: '#22c55e' },
  police_boost: { label: 'Police Boost', short: 'PB', emoji: '⚡', color: '#38bdf8' },
};

const poiIconCache = {};

const getPoiMarkerIcon = (type) => {
  if (poiIconCache[type]) return poiIconCache[type];
  const cfg = POI_STYLES[type] || { emoji: '📍', color: '#94a3b8' };
  const icon = L.divIcon({
    className: 'custom-poi-marker',
    html: `
      <div style="transform:translate(-50%,-50%);display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:9999px;background:rgba(7,9,13,0.92);border:2px solid ${cfg.color};box-shadow:0 0 8px ${cfg.color}66;font-size:12px;">
        ${cfg.emoji}
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
  poiIconCache[type] = icon;
  return icon;
};

const createPlayerMarkerIcon = ({ username, team, isLeader, isSelf }) => {
  const isPolice = team === 'police';
  const bg = isPolice ? '#2563eb' : '#dc2626';
  const border = isSelf ? '#10b981' : isLeader ? '#f59e0b' : '#ffffff';
  const size = isLeader ? 24 : 18;
  const glow = isLeader ? '0 0 18px #f59e0b, 0 0 10px #dc2626' : `0 0 12px ${bg}`;
  const label = isLeader ? `★ LEADER: ${username}` : username;

  return L.divIcon({
    className: 'custom-tactical-marker',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-50%);">
        <div style="background:${bg};border:3px solid ${border};width:${size}px;height:${size}px;border-radius:9999px;box-shadow:${glow};"></div>
        <span style="margin-top:3px;background:rgba(7,9,13,0.92);color:#f8fafc;border:1px solid ${isLeader ? '#f59e0b' : bg};padding:1px 6px;border-radius:4px;font-size:11px;font-weight:700;white-space:nowrap;">
          ${label}
        </span>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
};

const createCenterIcon = () =>
  L.divIcon({
    className: 'custom-center-marker',
    html: `
      <div style="transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;">
        <div style="width:12px;height:12px;border-radius:9999px;background:#10b981;border:2px solid #07090d;box-shadow:0 0 10px #10b981;"></div>
        <span style="margin-top:2px;background:rgba(7,9,13,0.85);color:#34d399;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:700;white-space:nowrap;">ARENA CENTER</span>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

const RecenterControl = ({ myPosition }) => {
  const map = useMap();

  const handleRecenter = () => {
    if (myPosition) {
      map.flyTo([myPosition.latitude, myPosition.longitude], 16, {
        duration: 0.75,
      });
    }
  };

  if (!myPosition) return null;

  return (
    <button
      type="button"
      onClick={handleRecenter}
      title="Center on my GPS location"
      className="absolute bottom-5 right-4 z-[1000] flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-[#0b0f17]/95 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-emerald-300 shadow-lg hover:bg-emerald-500/20 cursor-pointer"
    >
      <LocateFixed className="h-4 w-4" />
      My Location
    </button>
  );
};

const InitialCenterSync = ({ center }) => {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView([center.latitude, center.longitude], map.getZoom());
    }
  }, [center?.latitude, center?.longitude, map]);
  return null;
};

const TacticalMap = ({
  game,
  locations,
  myPosition,
  currentUserId,
  myTeam,
  selectedTargetId,
  onStartHeist,
  onCollectHeist,
  onCancelHeist,
  onCollectPoliceBoost,
  onActivatePoiAbility,
}) => {
  const center = game?.mapCenter || { latitude: 28.6139, longitude: 77.209 };
  const radiusMeters = (game?.mapRadius || 5) * 1000;
  const captureRadiusMeters = game?.captureRadiusMeters || 30;
  const selectedTarget = locations.find((l) => l.userId === selectedTargetId);
  const mapPois = Array.isArray(game?.mapPois) ? game.mapPois : [];
  const [showPois, setShowPois] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const myActiveHeist = (game?.activeBankHeists || []).find(
    (h) => h.thiefUserId === currentUserId || h.thiefUserId?.toString() === currentUserId
  );

  const boostExpiresAtMs = game?.policeBoostActiveUntil
    ? new Date(game.policeBoostActiveUntil).getTime()
    : 0;
  const boostRemainingSec = Math.max(0, Math.ceil((boostExpiresAtMs - nowMs) / 1000));
  const isBoostActive = boostRemainingSec > 0;

  const myEffect = (game?.playerEffects || []).find(
    (e) => e.userId === currentUserId || e.userId?.toString() === currentUserId
  );
  const activeEffectBadges = [
    myEffect?.stealthUntil && new Date(myEffect.stealthUntil).getTime() > nowMs
      ? { label: 'Stealth', color: 'text-cyan-300 border-cyan-500/50', sec: Math.ceil((new Date(myEffect.stealthUntil).getTime() - nowMs) / 1000) }
      : null,
    myEffect?.speedBoostUntil && new Date(myEffect.speedBoostUntil).getTime() > nowMs
      ? { label: 'Speed Boost', color: 'text-orange-300 border-orange-500/50', sec: Math.ceil((new Date(myEffect.speedBoostUntil).getTime() - nowMs) / 1000) }
      : null,
    myEffect?.radarBoostUntil && new Date(myEffect.radarBoostUntil).getTime() > nowMs
      ? { label: 'Radar 200m', color: 'text-sky-300 border-sky-500/50', sec: Math.ceil((new Date(myEffect.radarBoostUntil).getTime() - nowMs) / 1000) }
      : null,
    myEffect?.safeZoneUntil && new Date(myEffect.safeZoneUntil).getTime() > nowMs
      ? { label: 'Safe Zone', color: 'text-rose-300 border-rose-500/50', sec: Math.ceil((new Date(myEffect.safeZoneUntil).getTime() - nowMs) / 1000) }
      : null,
  ].filter(Boolean);

  useEffect(() => {
    if (!myActiveHeist && !isBoostActive && activeEffectBadges.length === 0) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [myActiveHeist, isBoostActive, activeEffectBadges.length]);

  const remainingHeistSec = myActiveHeist
    ? Math.max(0, Math.ceil((new Date(myActiveHeist.completesAt).getTime() - nowMs) / 1000))
    : 0;
  const heistReady = Boolean(myActiveHeist && remainingHeistSec === 0);
  const formatSec = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-xl border border-slate-800 bg-[#090d14]">
      <MapContainer
        center={[center.latitude, center.longitude]}
        zoom={14}
        className="h-full w-full z-0"
        zoomControl={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <InitialCenterSync center={center} />

        {/* 5 KM Boundary Circle */}
        <Circle
          center={[center.latitude, center.longitude]}
          radius={radiusMeters}
          pathOptions={{
            color: '#10b981',
            fillColor: '#10b981',
            fillOpacity: 0.05,
            weight: 2,
            dashArray: '8 6',
          }}
        />

        {/* Arena Center Marker */}
        <Marker
          position={[center.latitude, center.longitude]}
          icon={createCenterIcon()}
        >
          <Popup>
            Arena Center ({game?.mapRadius || 5} KM Radius)
          </Popup>
        </Marker>

        {/* Current Player Accuracy Circle */}
        {myPosition && (
          <Circle
            center={[myPosition.latitude, myPosition.longitude]}
            radius={Math.max(10, myPosition.accuracy || 15)}
            pathOptions={{
              color: '#38bdf8',
              fillColor: '#38bdf8',
              fillOpacity: 0.15,
              weight: 1,
            }}
          />
        )}

        {/* Police Capture Radius Visualization */}
        {myTeam === 'police' && myPosition && (
          <Circle
            center={[myPosition.latitude, myPosition.longitude]}
            radius={captureRadiusMeters}
            pathOptions={{
              color: '#3b82f6',
              fillColor: '#3b82f6',
              fillOpacity: 0.12,
              weight: 2,
              dashArray: '4 4',
            }}
          />
        )}

        {/* Selected Target Highlight Ring */}
        {selectedTarget && (
          <Circle
            center={[selectedTarget.latitude, selectedTarget.longitude]}
            radius={captureRadiusMeters}
            pathOptions={{
              color: '#f59e0b',
              fillColor: '#f59e0b',
              fillOpacity: 0.1,
              weight: 2,
            }}
          />
        )}

        {/* Map POI Markers (Banks, Petrol Bunks, Food Stalls, etc.) */}
        {showPois &&
          mapPois.map((poi) => {
            const style = POI_STYLES[poi.type] || { label: poi.type, emoji: '📍' };
            const isBank = poi.type === 'bank';
            const isPoliceBoost = poi.type === 'police_boost';
            const isPark = poi.type === 'park';
            const isAbilityPoi = ['petrol_bunk', 'food_stall', 'hospital', 'police_station'].includes(poi.type);
            const distToPoiMeters =
              myPosition
                ? Math.round(
                    calculateDistanceKm(
                      myPosition.latitude,
                      myPosition.longitude,
                      poi.latitude,
                      poi.longitude
                    ) * 1000
                  )
                : null;
            const inRange =
              distToPoiMeters !== null && distToPoiMeters <= BANK_HEIST_RADIUS_METERS;
            const inBoostRange =
              distToPoiMeters !== null && distToPoiMeters <= POLICE_BOOST_RADIUS_METERS;
            const inAbilityRange =
              distToPoiMeters !== null && distToPoiMeters <= POI_ABILITY_RADIUS_METERS;
            const isThisHeistActive = myActiveHeist?.poiId === poi.id;

            return (
              <Marker
                key={poi.id}
                position={[poi.latitude, poi.longitude]}
                icon={getPoiMarkerIcon(poi.type)}
              >
                <Popup>
                  <div className="min-w-[160px] text-xs text-slate-900">
                    <p className="font-bold">
                      {style.emoji} {poi.name}
                    </p>
                    <p className="uppercase text-[11px] text-slate-600">
                      {style.label} • {poi.source === 'osm' ? 'Map Analyzed' : 'Random'}
                    </p>
                    {isPark && (
                      <div className="mt-1.5 border-t border-slate-200 pt-1.5">
                        <p className="font-semibold text-emerald-700">
                          🌳 Hiding Spot (within 50m shields from 100m alerts)
                        </p>
                      </div>
                    )}
                    {isAbilityPoi && (
                      <div className="mt-1.5 border-t border-slate-200 pt-1.5">
                        {poi.collected ? (
                          <p className="font-semibold text-slate-500">Used</p>
                        ) : (
                          <>
                            <p className="text-[11px] font-semibold text-slate-700">
                              {poi.type === 'petrol_bunk' &&
                                (myTeam === 'police'
                                  ? '⚡ Radar Boost (200m for 2:00)'
                                  : '🏃 Speed Boost (2:00)')}
                              {poi.type === 'food_stall' && '🥷 Thief Stealth (1:00)'}
                              {poi.type === 'hospital' && '❤️ Revive Teammate / 30s Safe Zone'}
                              {poi.type === 'police_station' && '📡 Fast Tracking (15s updates)'}
                            </p>
                            {((poi.type === 'petrol_bunk') ||
                              (poi.type === 'food_stall' && myTeam === 'thief') ||
                              (poi.type === 'hospital' && myTeam === 'thief') ||
                              (poi.type === 'police_station' && myTeam === 'police')) && (
                              <button
                                type="button"
                                disabled={!inAbilityRange}
                                onClick={() => onActivatePoiAbility?.(poi.id)}
                                className="mt-1.5 w-full rounded bg-indigo-600 px-2 py-1 font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                              >
                                {inAbilityRange
                                  ? 'Activate Ability'
                                  : `Move within ${POI_ABILITY_RADIUS_METERS}m (${distToPoiMeters ?? '?'}m)`}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    {isPoliceBoost && (
                      <div className="mt-1.5 border-t border-slate-200 pt-1.5">
                        {poi.collected ? (
                          <p className="font-semibold text-slate-500">Collected</p>
                        ) : (
                          <>
                            <p className="font-semibold text-sky-700">
                              Reveals all thieves for 2:00
                            </p>
                            {myTeam === 'police' && (
                              <button
                                type="button"
                                disabled={!inBoostRange}
                                onClick={() => onCollectPoliceBoost?.(poi.id)}
                                className="mt-1.5 w-full rounded bg-sky-600 px-2 py-1 font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                              >
                                {inBoostRange
                                  ? 'Collect Boost (2:00)'
                                  : `Move within ${POLICE_BOOST_RADIUS_METERS}m (${distToPoiMeters ?? '?'}m)`}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    {isBank && (
                      <div className="mt-1.5 border-t border-slate-200 pt-1.5">
                        {poi.robbed ? (
                          <p className="font-semibold text-red-600">
                            Robbed (${poi.cashAmount || 500})
                          </p>
                        ) : (
                          <>
                            <p className="font-semibold text-amber-700">
                              Cash: ${poi.cashAmount || 500}
                            </p>
                            {myTeam === 'thief' && (
                              <div className="mt-1.5 flex flex-col gap-1">
                                {isThisHeistActive ? (
                                  heistReady ? (
                                    <button
                                      type="button"
                                      onClick={() => onCollectHeist?.(poi.id)}
                                      className="rounded bg-emerald-600 px-2 py-1 font-bold text-white hover:bg-emerald-700 cursor-pointer"
                                    >
                                      Collect ${poi.cashAmount || 500}
                                    </button>
                                  ) : (
                                    <>
                                      <span className="font-mono font-bold text-amber-700">
                                        Countdown: {formatSec(remainingHeistSec)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => onCancelHeist?.()}
                                        className="rounded bg-red-600 px-2 py-1 font-semibold text-white hover:bg-red-700 cursor-pointer"
                                      >
                                        Escape / Cancel
                                      </button>
                                    </>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!inRange || Boolean(myActiveHeist)}
                                    onClick={() => onStartHeist?.(poi.id)}
                                    className="rounded bg-amber-600 px-2 py-1 font-bold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                                  >
                                    {inRange
                                      ? 'Start Heist (2:00)'
                                      : `Move within ${BANK_HEIST_RADIUS_METERS}m (${distToPoiMeters ?? '?'}m)`}
                                  </button>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </Popup>
              </Marker>
            );
          })}

        {/* Authorized Team / Leader Markers */}
        {locations
          .filter((loc) => loc.playerStatus !== 'CAUGHT')
          .map((loc) => (
            <Marker
              key={loc.userId}
              position={[loc.latitude, loc.longitude]}
              icon={createPlayerMarkerIcon({
                username: loc.username,
                team: loc.team,
                isLeader: loc.isLeader,
                isSelf: loc.userId === currentUserId,
              })}
            >
              <Popup>
                <div className="text-xs text-slate-900">
                  <p className="font-bold">
                    {loc.username} {loc.isLeader ? '(Thief Leader)' : ''}
                  </p>
                  <p className="uppercase">{loc.team} Team</p>
                  <p>Accuracy: ±{loc.accuracy || 0}m</p>
                </div>
              </Popup>
            </Marker>
          ))}

        <RecenterControl myPosition={myPosition} />
      </MapContainer>

      {/* Active Player Effect Badges */}
      {activeEffectBadges.length > 0 && (
        <div className="absolute left-4 top-14 z-[1000] flex flex-wrap gap-1.5">
          {activeEffectBadges.map((b) => (
            <div
              key={b.label}
              className={`rounded-lg border bg-[#0b0f17]/95 px-2.5 py-1 text-xs font-bold shadow-lg backdrop-blur ${b.color}`}
            >
              {b.label} ({formatSec(b.sec)})
            </div>
          ))}
        </div>
      )}

      {/* Active Police Radar Boost HUD */}
      {isBoostActive && (
        <div className="absolute right-4 top-3 z-[1000] flex items-center gap-2.5 rounded-xl border border-sky-400/60 bg-[#0b0f17]/95 px-3.5 py-2 text-xs text-white shadow-xl backdrop-blur">
          <span className="text-base">⚡</span>
          <div>
            <p className="font-bold text-sky-400">RADAR BOOST ACTIVE</p>
            <p className="font-mono text-sm font-bold">
              All Thieves Visible: {formatSec(boostRemainingSec)}
            </p>
          </div>
        </div>
      )}

      {/* Active Bank Heist HUD for Thief */}
      {myTeam === 'thief' && myActiveHeist && (
        <div className="absolute right-4 top-14 z-[1000] flex items-center gap-3 rounded-xl border border-amber-500/60 bg-[#0b0f17]/95 px-3.5 py-2 text-xs text-white shadow-xl backdrop-blur">
          <div>
            <p className="font-bold text-amber-400">🏦 {myActiveHeist.poiName}</p>
            <p className="font-mono text-sm font-bold">
              {heistReady ? 'READY TO COLLECT!' : `Heist: ${formatSec(remainingHeistSec)}`}
            </p>
          </div>
          {heistReady ? (
            <button
              type="button"
              onClick={() => onCollectHeist?.(myActiveHeist.poiId)}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-500 cursor-pointer"
            >
              Collect $500
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onCancelHeist?.()}
              className="rounded-lg border border-red-500/50 bg-red-500/20 px-2.5 py-1.5 font-semibold text-red-300 hover:bg-red-500/30 cursor-pointer"
            >
              Escape
            </button>
          )}
        </div>
      )}

      {/* POI Toggle & Compact Legend */}
      {mapPois.length > 0 && (
        <div className="absolute bottom-5 left-4 z-[1000] flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setShowPois((prev) => !prev)}
            className="flex items-center gap-1.5 self-start rounded-lg border border-slate-700 bg-[#0b0f17]/95 px-2.5 py-1.5 text-xs font-semibold text-slate-200 shadow-lg hover:bg-slate-800 cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5 text-amber-400" />
            POIs ({mapPois.length}) {showPois ? 'ON' : 'OFF'}
          </button>
          {showPois && (
            <div className="hidden sm:flex flex-wrap gap-2 rounded-lg border border-slate-800 bg-[#0b0f17]/90 px-2.5 py-1.5 text-[11px] text-slate-300 shadow-lg">
              {Object.entries(POI_STYLES).map(([type, cfg]) => (
                <span key={type} className="inline-flex items-center gap-1">
                  <span>{cfg.emoji}</span>
                  <span>{cfg.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TacticalMap;

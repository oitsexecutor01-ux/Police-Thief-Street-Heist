const { calculateDistanceKm, isValidCoordinates } = require('../utils/geoUtils');

const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';
const OVERPASS_TIMEOUT_MS = 4500;
const KM_PER_DEGREE_LAT = 111.32;

const POI_CONFIG = {
  bank: { perKm: 2, maxCap: 24, label: 'Bank' },
  petrol_bunk: { perKm: 3, maxCap: 30, label: 'Petrol Bunk' },
  food_stall: { perKm: 3, maxCap: 30, label: 'Food Stall' },
  hospital: { perKm: 1, maxCap: 12, label: 'Hospital' },
  police_station: { perKm: 1, maxCap: 12, label: 'Police Station' },
  park: { perKm: 1, maxCap: 12, label: 'Park' },
  police_boost: { perKm: 1, maxCap: 10, label: 'Police Boost', randomOnly: true },
};

const getRequiredCount = (type, radiusKm) => {
  const cfg = POI_CONFIG[type];
  if (!cfg) return 0;
  return Math.min(cfg.maxCap, Math.max(1, Math.round(cfg.perKm * radiusKm)));
};

const classifyOsmTags = (tags = {}) => {
  const amenity = tags.amenity || '';
  const leisure = tags.leisure || '';

  if (amenity === 'bank') return 'bank';
  if (amenity === 'fuel') return 'petrol_bunk';
  if (['fast_food', 'restaurant', 'cafe', 'food_court'].includes(amenity)) {
    return 'food_stall';
  }
  if (['hospital', 'clinic'].includes(amenity)) return 'hospital';
  if (amenity === 'police') return 'police_station';
  if (leisure === 'park') return 'park';
  return null;
};

const generateRandomPointInRadius = (center, radiusKm) => {
  // Uniform area sampling inside 92% of the arena radius so markers stay inside the boundary
  const effectiveRadius = Math.max(0.2, radiusKm * 0.92);
  const rKm = effectiveRadius * Math.sqrt(Math.random());
  const theta = Math.random() * 2 * Math.PI;

  const dLat = (rKm * Math.cos(theta)) / KM_PER_DEGREE_LAT;
  const cosLat = Math.max(0.1, Math.cos((center.latitude * Math.PI) / 180));
  const dLon = (rKm * Math.sin(theta)) / (KM_PER_DEGREE_LAT * cosLat);

  return {
    latitude: Number((center.latitude + dLat).toFixed(6)),
    longitude: Number((center.longitude + dLon).toFixed(6)),
  };
};

const fetchOsmPois = async (center, radiusKm) => {
  const radiusMeters = Math.round(radiusKm * 1000);
  const { latitude: lat, longitude: lon } = center;

  const query = `
[out:json][timeout:4];
(
  nwr["amenity"="bank"](around:${radiusMeters},${lat},${lon});
  nwr["amenity"="fuel"](around:${radiusMeters},${lat},${lon});
  nwr["amenity"~"^(fast_food|restaurant|cafe|food_court)$"](around:${radiusMeters},${lat},${lon});
  nwr["amenity"~"^(hospital|clinic)$"](around:${radiusMeters},${lat},${lon});
  nwr["amenity"="police"](around:${radiusMeters},${lat},${lon});
  nwr["leisure"="park"](around:${radiusMeters},${lat},${lon});
);
out center 150;
`.trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OVERPASS_TIMEOUT_MS);

  try {
    const response = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });

    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    const elements = Array.isArray(data?.elements) ? data.elements : [];
    const results = [];

    for (const el of elements) {
      const poiLat = Number(el.lat ?? el.center?.lat);
      const poiLon = Number(el.lon ?? el.center?.lon);
      if (!isValidCoordinates(poiLat, poiLon)) continue;

      const type = classifyOsmTags(el.tags);
      if (!type) continue;

      const distKm = calculateDistanceKm(lat, lon, poiLat, poiLon);
      if (distKm > radiusKm) continue;

      results.push({
        id: `osm-${el.type}-${el.id}`,
        type,
        name: el.tags?.name || POI_CONFIG[type].label,
        latitude: poiLat,
        longitude: poiLon,
        source: 'osm',
        cashAmount: type === 'bank' ? 500 : 0,
        robbed: false,
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Analyzes real-world POIs around mapCenter within mapRadius via OpenStreetMap Overpass
 * and fills any shortfall with uniformly distributed random markers.
 */
const generateMapPois = async (mapCenter, mapRadiusKm = 5) => {
  if (!mapCenter || !isValidCoordinates(mapCenter.latitude, mapCenter.longitude)) {
    return [];
  }

  const radiusKm = Math.max(1, Number(mapRadiusKm) || 5);
  const osmPois = await fetchOsmPois(mapCenter, radiusKm);

  const grouped = Object.keys(POI_CONFIG).reduce((acc, type) => {
    acc[type] = [];
    return acc;
  }, {});

  for (const poi of osmPois) {
    if (grouped[poi.type]) {
      grouped[poi.type].push(poi);
    }
  }

  const finalPois = [];

  for (const [type, cfg] of Object.entries(POI_CONFIG)) {
    const required = getRequiredCount(type, radiusKm);
    const realList = cfg.randomOnly ? [] : grouped[type].slice(0, cfg.maxCap);
    finalPois.push(...realList);

    const deficit = Math.max(0, required - realList.length);
    for (let i = 1; i <= deficit; i += 1) {
      const coords = generateRandomPointInRadius(mapCenter, radiusKm);
      finalPois.push({
        id: `rnd-${type}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        name: `${cfg.label} #${realList.length + i}`,
        latitude: coords.latitude,
        longitude: coords.longitude,
        source: 'random',
        cashAmount: type === 'bank' ? 500 : 0,
        robbed: false,
        collected: false,
      });
    }
  }

  return finalPois;
};

module.exports = {
  POI_CONFIG,
  getRequiredCount,
  generateMapPois,
};

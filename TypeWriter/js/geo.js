// Time zones, city-level location and distance. No external services:
// device location is rounded and matched to the nearest city below.

export const CITIES = [
  ['London', 'UK', 'Europe/London', 51.51, -0.13],
  ['Paris', 'France', 'Europe/Paris', 48.86, 2.35],
  ['Berlin', 'Germany', 'Europe/Berlin', 52.52, 13.4],
  ['Amsterdam', 'Netherlands', 'Europe/Amsterdam', 52.37, 4.9],
  ['Madrid', 'Spain', 'Europe/Madrid', 40.42, -3.7],
  ['Granada', 'Spain', 'Europe/Madrid', 37.18, -3.6],
  ['Rome', 'Italy', 'Europe/Rome', 41.9, 12.5],
  ['Stockholm', 'Sweden', 'Europe/Stockholm', 59.33, 18.07],
  ['Istanbul', 'Türkiye', 'Europe/Istanbul', 41.01, 28.98],
  ['Moscow', 'Russia', 'Europe/Moscow', 55.76, 37.62],
  ['Cairo', 'Egypt', 'Africa/Cairo', 30.04, 31.24],
  ['Lagos', 'Nigeria', 'Africa/Lagos', 6.52, 3.38],
  ['Nairobi', 'Kenya', 'Africa/Nairobi', -1.29, 36.82],
  ['Johannesburg', 'South Africa', 'Africa/Johannesburg', -26.2, 28.05],
  ['Dubai', 'UAE', 'Asia/Dubai', 25.2, 55.27],
  ['Mumbai', 'India', 'Asia/Kolkata', 19.08, 72.88],
  ['Delhi', 'India', 'Asia/Kolkata', 28.61, 77.21],
  ['Bangkok', 'Thailand', 'Asia/Bangkok', 13.76, 100.5],
  ['Singapore', 'Singapore', 'Asia/Singapore', 1.35, 103.82],
  ['Hong Kong', 'China', 'Asia/Hong_Kong', 22.32, 114.17],
  ['Shanghai', 'China', 'Asia/Shanghai', 31.23, 121.47],
  ['Beijing', 'China', 'Asia/Shanghai', 39.9, 116.4],
  ['Taipei', 'Taiwan', 'Asia/Taipei', 25.03, 121.57],
  ['Seoul', 'South Korea', 'Asia/Seoul', 37.57, 126.98],
  ['Tokyo', 'Japan', 'Asia/Tokyo', 35.68, 139.69],
  ['Sydney', 'Australia', 'Australia/Sydney', -33.87, 151.21],
  ['Melbourne', 'Australia', 'Australia/Melbourne', -37.81, 144.96],
  ['Auckland', 'New Zealand', 'Pacific/Auckland', -36.85, 174.76],
  ['Honolulu', 'USA', 'Pacific/Honolulu', 21.31, -157.86],
  ['Los Angeles', 'USA', 'America/Los_Angeles', 34.05, -118.24],
  ['San Francisco', 'USA', 'America/Los_Angeles', 37.77, -122.42],
  ['Seattle', 'USA', 'America/Los_Angeles', 47.61, -122.33],
  ['Vancouver', 'Canada', 'America/Vancouver', 49.28, -123.12],
  ['Denver', 'USA', 'America/Denver', 39.74, -104.99],
  ['Chicago', 'USA', 'America/Chicago', 41.88, -87.63],
  ['Mexico City', 'Mexico', 'America/Mexico_City', 19.43, -99.13],
  ['Toronto', 'Canada', 'America/Toronto', 43.65, -79.38],
  ['New York', 'USA', 'America/New_York', 40.71, -74.01],
  ['Boston', 'USA', 'America/New_York', 42.36, -71.06],
  ['São Paulo', 'Brazil', 'America/Sao_Paulo', -23.55, -46.63],
  ['Buenos Aires', 'Argentina', 'America/Argentina/Buenos_Aires', -34.6, -58.38],
].map(([name, country, tz, lat, lng]) => ({ name, country, tz, lat, lng }));

const pad = n => String(n).padStart(2, '0');

export function validTz(tz) {
  if (!tz) return undefined;
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return undefined; }
}
export function deviceTz() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}
export function localParts(ms, tz) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: validTz(tz), hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return { h: +p.hour % 24, m: +p.minute, s: +p.second };
}
export const fmtTime = (ms, tz) => { const { h, m } = localParts(ms, tz); return `${pad(h)}:${pad(m)}`; };
export const fmtDate = (ms, tz) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: validTz(tz), day: '2-digit', month: '2-digit', year: '2-digit' }).format(new Date(ms)).replace(/\//g, '.');
export const fmtLong = (ms, tz) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: validTz(tz), weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(ms));
export const fmtMonth = (ms, tz) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: validTz(tz), month: 'long', year: 'numeric' }).format(new Date(ms));
export const monthKey = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: validTz(tz), month: '2-digit', year: 'numeric' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}`;
};
export function tzAbbr(ms, tz) {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: validTz(tz), timeZoneName: 'short' }).formatToParts(new Date(ms)).find(x => x.type === 'timeZoneName');
    return p ? p.value : '';
  } catch { return ''; }
}

export function haversine(a, b) {
  if (a?.lat == null || b?.lat == null) return null;
  const R = 6371, r = x => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function nearestCity(lat, lng) {
  let best = null, bd = Infinity;
  for (const c of CITIES) { const d = haversine({ lat, lng }, c); if (d < bd) { bd = d; best = c; } }
  return { city: best, km: bd };
}
export function cityForTz(tz) {
  const c = CITIES.find(x => x.tz === tz);
  if (c) return { ...c };
  const name = (tz.split('/').pop() || 'Somewhere').replace(/_/g, ' ');
  return { name, country: '', tz, lat: null, lng: null };
}

function getPosition() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(res, rej, { timeout: 8000, maximumAge: 10 * 60 * 1000, enableHighAccuracy: false });
  });
}

// settings: { locMode: 'auto'|'manual', city, useGeo }
export async function resolveLocation(settings) {
  if (settings.locMode === 'manual' && settings.city) {
    const c = CITIES.find(x => x.name === settings.city);
    if (c) return { ...c, source: 'manual' };
  }
  const tz = deviceTz();
  if (settings.useGeo) {
    try {
      const pos = await getPosition();
      // City-level only: round to ~10 km before it leaves this function.
      const lat = Math.round(pos.coords.latitude * 10) / 10;
      const lng = Math.round(pos.coords.longitude * 10) / 10;
      const { city, km } = nearestCity(lat, lng);
      const name = km < 120 ? city.name : `near ${city.name}`;
      return { name, country: city.country, tz, lat, lng, source: 'device' };
    } catch { /* fall through to time zone */ }
  }
  return { ...cityForTz(tz), tz, source: 'timezone' };
}

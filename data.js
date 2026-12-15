// ---------- Data layer ----------
// Normalised hourly record used everywhere in the app:
// { t(ms), temp, temp10, temp90, dew (°C), wind (m/s), dir (deg from), rain, rain75, rain90 (mm/h),
//   cloud, low, high (0..1), solar (W/m²) }

export const CITIES = [
  { name: "Boise", lat: 43.62, lon: -116.2, tz: "America/Boise" },
  { name: "New York", lat: 40.71, lon: -74.0, tz: "America/New_York" },
  { name: "Mexico City", lat: 19.43, lon: -99.13, tz: "America/Mexico_City" },
  { name: "Honolulu", lat: 21.31, lon: -157.86, tz: "Pacific/Honolulu" },
  { name: "Reykjavík", lat: 64.15, lon: -21.94, tz: "Atlantic/Reykjavik" },
  { name: "Rio", lat: -22.9, lon: -43.2, tz: "America/Sao_Paulo" },
  { name: "London", lat: 51.5, lon: -0.12, tz: "Europe/London" },
  { name: "Moscow", lat: 55.75, lon: 37.62, tz: "Europe/Moscow" },
  { name: "Cape Town", lat: -33.92, lon: 18.42, tz: "Africa/Johannesburg" },
  { name: "Dubai", lat: 25.2, lon: 55.27, tz: "Asia/Dubai" },
  { name: "Mumbai", lat: 19.07, lon: 72.88, tz: "Asia/Kolkata" },
  { name: "Singapore", lat: 1.35, lon: 103.82, tz: "Asia/Singapore" },
  { name: "Tokyo", lat: 35.68, lon: 139.69, tz: "Asia/Tokyo" },
  { name: "Sydney", lat: -33.87, lon: 151.21, tz: "Australia/Sydney" }
];

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = Math.PI / 180;

// ---------- time zones ----------
export function tzOffsetMin(place, date) {
  if (place.tz) {
    try {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
        timeZone: place.tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
      }).formatToParts(date).map(x => [x.type, x.value]));
      return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - date.getTime()) / 60000);
    } catch {}
  }
  return Math.round(place.lon / 15) * 60;
}
export const local = (place, t) => new Date(t + tzOffsetMin(place, new Date(t)) * 60000); // read with getUTC*

// ---------- sun (real astronomy, ~0.5° accuracy) ----------
export function subsolar(date) {
  const d = date.getTime() / 864e5 - 10957.5;
  const g = (357.529 + 0.98560028 * d) * rad;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)) / rad;
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  let lon = ra - gmst * 15;
  lon = ((lon + 540) % 360) - 180;
  return { lat: dec, lon };
}
export function sunAltitude(date, lat, lon) {
  const s = subsolar(date);
  const H = (lon - s.lon) * rad;
  return Math.asin(Math.sin(lat * rad) * Math.sin(s.lat * rad) + Math.cos(lat * rad) * Math.cos(s.lat * rad) * Math.cos(H)) / rad;
}
export function sunTimes(place, dayStartUTC) {
  // scan local day in 10 min steps for crossings of -0.833°
  let rise = null, set = null, prev = sunAltitude(new Date(dayStartUTC), place.lat, place.lon);
  for (let m = 10; m <= 1440; m += 10) {
    const t = dayStartUTC + m * 60000, a = sunAltitude(new Date(t), place.lat, place.lon);
    const f = (-0.833 - prev) / (a - prev);
    if (prev < -0.833 && a >= -0.833) rise = t - 600000 + f * 600000;
    if (prev >= -0.833 && a < -0.833) set = t - 600000 + f * 600000;
    prev = a;
  }
  return { rise, set };
}

// ---------- real WeatherNext 3 via your server ----------
// the saved server address may carry the family key, e.g. https://glass-weather-api-xyz.run.app?key=sunny-otter-42
export function apiUrl(base, path, q) {
  const [b, s = ""] = base.trim().split("?"), key = new URLSearchParams(s).get("key"), p = new URLSearchParams(q);
  if (key) p.set("key", key);
  return `${b.replace(/\/+$/, "")}${path}?${p}`;
}
export async function fetchReal(apiBase, place) {
  const url = apiUrl(apiBase, "/forecast", { lat: place.lat.toFixed(3), lon: place.lon.toFixed(3) });
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 20000); // runs in the background now, so a slow wake-up can still finish
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (r.status === 401) throw new Error("key");
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    const all = j.hourly.map(h => ({ ...h, t: Date.parse(h.time) })), cut = Date.now() - 36e5;
    const hourly = all.filter(h => h.t >= cut);
    const seen = new Set(), past = [...(j.past || []).map(h => ({ ...h, t: Date.parse(h.time) })), ...all.filter(h => h.t < cut)]
      .filter(h => h.t < cut && !seen.has(h.t) && seen.add(h.t)).sort((a, b) => a.t - b.t);
    if (hourly.length < 24) throw new Error("Too little data");
    return { source: "real", init: j.init_time, hourly, past };
  } finally { clearTimeout(to); }
}

// ---------- sample data (same shape) ----------
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function sample(place) {
  const t0 = Math.floor(Date.now() / 36e5) * 36e5;
  const r = rng(Math.round(place.lat * 100) * 7919 + Math.round(place.lon * 100) * 104729 + Math.floor(t0 / 864e5));
  const ph = Array.from({ length: 8 }, () => r() * 6.283);
  const alat = Math.abs(place.lat);
  const month = new Date().getUTCMonth();
  const north = Math.cos((month - 6.5) / 12 * 6.283); // +1 Jul, -1 Jan
  const season = (place.lat >= 0 ? 1 : -1) * north * 11 * Math.min(1, alat / 40);
  const base = 25 - 0.4 * alat + season;
  const wet = alat < 15 ? 1.4 : (place.lon > 40 && place.lon < 60 && place.lat > 15 && place.lat < 30) ? 0.15 : 1;
  const amp = 10 - 0.05 * alat;
  const hourly = [], past = [];
  for (let i = -48; i < 360; i++) {
    const t = t0 + i * 36e5;
    const altSun = sunAltitude(new Date(t), place.lat, place.lon);
    const lh = local(place, t).getUTCHours();
    const c = clamp(0.5 + 0.36 * Math.sin(i / 19 + ph[0]) + 0.2 * Math.sin(i / 6.5 + ph[1]) + (wet - 1) * 0.15, 0, 1);
    const anom = 3.6 * Math.sin(i / 60 + ph[2]) + 2 * Math.sin(i / 31 + ph[3]);
    const temp = base + anom + 0.5 * amp * (1 - 0.5 * c) * Math.cos(6.283 * (lh - 15) / 24);
    const spread = i < 0 ? 0.3 : 0.6 + i / 24 * 0.42; // past hours: what happened, so a narrow band
    const rain = c > 0.8 ? (c - 0.8) * 8 * wet : 0;
    const u = 2.5 * Math.sin(i / 23 + ph[4]) + 1.5, v = 2.5 * Math.cos(i / 29 + ph[5]);
    (i < 0 ? past : hourly).push({
      t, time: new Date(t).toISOString(), temp, temp10: temp - spread * 1.4, temp90: temp + spread * 1.4,
      dew: temp - (2.5 + 9 * (1 - c)) + (wet - 1) * 3,
      wind: Math.max(0.4, Math.hypot(u, v) + 1.6 * c), dir: (Math.atan2(-u, -v) / rad + 360) % 360,
      rain, rain75: c > 0.68 ? (c - 0.68) * 6 * wet + rain : 0, rain90: c > 0.55 ? (c - 0.55) * 7 * wet + rain : 0,
      cloud: c, low: clamp(c * 0.7 + 0.12 * Math.sin(i / 4 + ph[6]), 0, 1), high: clamp(c * 0.5 + 0.2 * Math.sin(i / 9 + ph[7]), 0, 1),
      solar: Math.max(0, Math.sin(altSun * rad)) * 1000 * (1 - 0.72 * c)
    });
  }
  return { source: "sample", hourly, past };
}

// ---------- derived ----------
export function condition(h) {
  if (h.rain > 0.2) return h.temp < 0.5 ? "snow" : h.rain > 2 ? "rain" : "drizzle";
  if (h.low > 0.85 && h.dew > h.temp - 1) return "fog";
  return h.cloud > 0.78 ? "cloud" : h.cloud > 0.4 ? "partly" : "clear";
}
export const LABEL = { clear: ["Sunny", "Clear"], partly: ["Partly Cloudy", "Partly Cloudy"], cloud: ["Overcast", "Overcast"], fog: ["Foggy", "Foggy"], drizzle: ["Drizzle", "Drizzle"], rain: ["Rain", "Rain"], snow: ["Snow", "Snow"] };
// the title on the main card is always two short lines, so the big number next to it is always the same size
export const LINES = { clear: [["Clear", "Sky"], ["Starry", "Sky"]], partly: [["Partly", "Cloudy"], ["Partly", "Cloudy"]], cloud: [["Grey", "Sky"], ["Dark", "Sky"]],
  fog: [["Foggy", "Haze"], ["Foggy", "Haze"]], drizzle: [["Light", "Drizzle"], ["Light", "Drizzle"]], rain: [["Light", "Rain"], ["Light", "Rain"]], snow: [["Light", "Snow"], ["Light", "Snow"]] };
// stronger rain / snow get their own title (mm per hour, water equivalent for snow)
export const HEAVY = { rain: [4, ["Heavy", "Rain"]], snow: [1, ["Heavy", "Snow"]] };
export const titleFor = (k, night, h) => HEAVY[k] && h && h.rain >= HEAVY[k][0] ? HEAVY[k][1] : LINES[k][night ? 1 : 0];

export function humidity(h) {
  const a = 17.625, b = 243.04;
  return clamp(Math.round(100 * Math.exp(a * h.dew / (b + h.dew) - a * h.temp / (b + h.temp))), 3, 100);
}

// group hourly into local calendar days
export function daily(place, hourly, days = 15) {
  const map = new Map();
  for (const h of hourly) {
    const ld = local(place, h.t); const key = ld.toISOString().slice(0, 10);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(h);
  }
  return [...map.entries()].slice(0, days).map(([key, H]) => {
    const lo = Math.min(...H.map(h => h.temp)), hi = Math.max(...H.map(h => h.temp));
    const sum = k => H.reduce((s, h) => s + h[k], 0);
    const wet50 = H.some(h => h.rain > 0.1), wet75 = H.some(h => h.rain75 > 0.1), wet90 = H.some(h => h.rain90 > 0.1);
    const pop = wet50 ? clamp(Math.round(55 + sum("rain") * 6), 50, 95) : wet75 ? 30 : wet90 ? 15 : 0;
    const mid = H.filter(h => { const x = local(place, h.t).getUTCHours(); return x >= 9 && x <= 17; });
    const repr = (mid.length ? mid : H);
    const cloud = repr.reduce((s, h) => s + h.cloud, 0) / repr.length;
    const rain = sum("rain"), meanT = repr.reduce((s, h) => s + h.temp, 0) / repr.length;
    return {
      key, date: Date.parse(key + "T12:00:00Z"), lo, hi,
      lo10: Math.min(...H.map(h => h.temp10)), hi90: Math.max(...H.map(h => h.temp90)),
      pop, rain, partial: H.length < 20,
      cond: rain > 1 ? (meanT < 0.5 ? "snow" : rain > 8 ? "rain" : "drizzle") : cloud > 0.78 ? "cloud" : cloud > 0.4 ? "partly" : "clear"
    };
  });
}

// ---------- world city list (built-in search + labels when zoomed in) ----------
// name|lat|lon|timezone|tier (1 = shows when zoomed out a bit, 2 = shows when zoomed in)
const RAW = `Seattle|47.61|-122.33|America/Los_Angeles|1;San Francisco|37.77|-122.42|America/Los_Angeles|1;Los Angeles|34.05|-118.24|America/Los_Angeles|1;San Diego|32.72|-117.16|America/Los_Angeles|2;Las Vegas|36.17|-115.14|America/Los_Angeles|2;Portland|45.52|-122.68|America/Los_Angeles|2;Salt Lake City|40.76|-111.89|America/Denver|2;Phoenix|33.45|-112.07|America/Phoenix|2;Denver|39.74|-104.99|America/Denver|1;Dallas|32.78|-96.8|America/Chicago|2;Houston|29.76|-95.37|America/Chicago|1;Chicago|41.88|-87.63|America/Chicago|1;Minneapolis|44.98|-93.27|America/Chicago|2;New Orleans|29.95|-90.07|America/Chicago|2;Atlanta|33.75|-84.39|America/New_York|2;Miami|25.76|-80.19|America/New_York|1;Washington|38.9|-77.04|America/New_York|1;Boston|42.36|-71.06|America/New_York|2;Toronto|43.65|-79.38|America/Toronto|1;Montreal|45.5|-73.57|America/Toronto|2;Vancouver|49.28|-123.12|America/Vancouver|1;Calgary|51.05|-114.07|America/Edmonton|2;Anchorage|61.22|-149.9|America/Anchorage|1;Havana|23.11|-82.37|America/Havana|2;Guatemala City|14.63|-90.51|America/Guatemala|2;Panama City|8.98|-79.52|America/Panama|2;Bogotá|4.71|-74.07|America/Bogota|1;Caracas|10.48|-66.9|America/Caracas|2;Lima|-12.05|-77.04|America/Lima|1;Quito|-0.18|-78.47|America/Guayaquil|2;Santiago|-33.45|-70.67|America/Santiago|1;Buenos Aires|-34.6|-58.38|America/Argentina/Buenos_Aires|1;Montevideo|-34.9|-56.16|America/Montevideo|2;São Paulo|-23.55|-46.63|America/Sao_Paulo|1;Brasília|-15.79|-47.88|America/Sao_Paulo|2;Manaus|-3.12|-60.02|America/Manaus|2;Nuuk|64.18|-51.69|America/Nuuk|2;Dublin|53.35|-6.26|Europe/Dublin|2;Edinburgh|55.95|-3.19|Europe/London|2;Lisbon|38.72|-9.14|Europe/Lisbon|2;Madrid|40.42|-3.7|Europe/Madrid|1;Barcelona|41.39|2.17|Europe/Madrid|2;Amsterdam|52.37|4.9|Europe/Amsterdam|2;Brussels|50.85|4.35|Europe/Brussels|2;Berlin|52.52|13.4|Europe/Berlin|1;Munich|48.14|11.58|Europe/Berlin|2;Zurich|47.38|8.54|Europe/Zurich|2;Vienna|48.21|16.37|Europe/Vienna|2;Prague|50.08|14.44|Europe/Prague|2;Warsaw|52.23|21.01|Europe/Warsaw|2;Rome|41.9|12.5|Europe/Rome|1;Milan|45.46|9.19|Europe/Rome|2;Athens|37.98|23.73|Europe/Athens|2;Istanbul|41.01|28.98|Europe/Istanbul|1;Oslo|59.91|10.75|Europe/Oslo|2;Stockholm|59.33|18.07|Europe/Stockholm|1;Copenhagen|55.68|12.57|Europe/Copenhagen|2;Helsinki|60.17|24.94|Europe/Helsinki|2;Saint Petersburg|59.93|30.36|Europe/Moscow|1;Kyiv|50.45|30.52|Europe/Kyiv|2;Murmansk|68.97|33.08|Europe/Moscow|2;Kazan|55.79|49.12|Europe/Moscow|2;Yekaterinburg|56.84|60.6|Asia/Yekaterinburg|2;Novosibirsk|55.03|82.92|Asia/Novosibirsk|1;Irkutsk|52.29|104.28|Asia/Irkutsk|2;Yakutsk|62.03|129.73|Asia/Yakutsk|2;Vladivostok|43.12|131.89|Asia/Vladivostok|2;Norilsk|69.35|88.2|Asia/Krasnoyarsk|2;Cairo|30.04|31.24|Africa/Cairo|1;Casablanca|33.57|-7.59|Africa/Casablanca|2;Algiers|36.75|3.06|Africa/Algiers|2;Tunis|36.81|10.18|Africa/Tunis|2;Dakar|14.72|-17.47|Africa/Dakar|2;Lagos|6.52|3.38|Africa/Lagos|1;Accra|5.6|-0.19|Africa/Accra|2;Kinshasa|-4.44|15.27|Africa/Kinshasa|2;Addis Ababa|9.03|38.74|Africa/Addis_Ababa|2;Nairobi|-1.29|36.82|Africa/Nairobi|1;Dar es Salaam|-6.79|39.21|Africa/Dar_es_Salaam|2;Johannesburg|-26.2|28.05|Africa/Johannesburg|2;Antananarivo|-18.88|47.51|Indian/Antananarivo|2;Jerusalem|31.77|35.21|Asia/Jerusalem|2;Riyadh|24.71|46.68|Asia/Riyadh|1;Tehran|35.69|51.39|Asia/Tehran|1;Baghdad|33.31|44.37|Asia/Baghdad|2;Doha|25.29|51.53|Asia/Qatar|2;Karachi|24.86|67.01|Asia/Karachi|2;Tashkent|41.3|69.24|Asia/Tashkent|2;Almaty|43.24|76.89|Asia/Almaty|2;Delhi|28.61|77.21|Asia/Kolkata|1;Bangalore|12.97|77.59|Asia/Kolkata|2;Kolkata|22.57|88.36|Asia/Kolkata|2;Kathmandu|27.72|85.32|Asia/Kathmandu|2;Dhaka|23.81|90.41|Asia/Dhaka|2;Colombo|6.93|79.86|Asia/Colombo|2;Bangkok|13.76|100.5|Asia/Bangkok|1;Hanoi|21.03|105.85|Asia/Bangkok|2;Ho Chi Minh City|10.82|106.63|Asia/Ho_Chi_Minh|2;Kuala Lumpur|3.14|101.69|Asia/Kuala_Lumpur|2;Jakarta|-6.21|106.85|Asia/Jakarta|1;Bali|-8.34|115.09|Asia/Makassar|2;Manila|14.6|120.98|Asia/Manila|1;Hong Kong|22.32|114.17|Asia/Hong_Kong|1;Shanghai|31.23|121.47|Asia/Shanghai|1;Beijing|39.9|116.41|Asia/Shanghai|1;Chengdu|30.57|104.07|Asia/Shanghai|2;Taipei|25.03|121.57|Asia/Taipei|2;Seoul|37.57|126.98|Asia/Seoul|1;Osaka|34.69|135.5|Asia/Tokyo|2;Sapporo|43.06|141.35|Asia/Tokyo|2;Ulaanbaatar|47.89|106.91|Asia/Ulaanbaatar|2;Perth|-31.95|115.86|Australia/Perth|1;Darwin|-12.46|130.84|Australia/Darwin|2;Brisbane|-27.47|153.03|Australia/Brisbane|2;Melbourne|-37.81|144.96|Australia/Melbourne|1;Auckland|-36.85|174.76|Pacific/Auckland|1;Wellington|-41.29|174.78|Pacific/Auckland|2;Fiji|-18.14|178.44|Pacific/Fiji|2;Tahiti|-17.65|-149.43|Pacific/Tahiti|2;Svalbard|78.22|15.65|Arctic/Longyearbyen|2`;
export const WORLD = RAW.split(";").map(s => { const [name, lat, lon, tz, tier] = s.split("|"); return { name, lat: +lat, lon: +lon, tz, tier: +tier }; });

const norm = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function searchLocal(q) {
  const n = norm(q); if (!n) return [];
  const all = [...CITIES.map(c => ({ ...c, tier: 0 })), ...WORLD];
  return all.filter(c => norm(c.name).startsWith(n)).concat(all.filter(c => !norm(c.name).startsWith(n) && norm(c.name).includes(n))).slice(0, 6);
}
// Free worldwide search (no key). Google search runs through your server when it's connected.
export async function searchOnline(q, apiBase) {
  const ctl = new AbortController(); setTimeout(() => ctl.abort(), 5000);
  if (apiBase) {
    try {
      const r = await fetch(apiUrl(apiBase, "/geocode", { q }), { signal: ctl.signal });
      if (r.ok) { const j = await r.json(); if (j.results?.length) return { source: "Google", results: j.results }; }
    } catch {}
  }
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`, { signal: ctl.signal });
  const j = await r.json();
  return { source: "Open-Meteo", results: (j.results || []).map(x => ({ name: x.name, sub: [x.admin1, x.country].filter(Boolean).join(", "), lat: x.latitude, lon: x.longitude, tz: x.timezone })) };
}

// WeatherNext 3 forecast API for Glass Weather.
// GET /forecast?lat=43.62&lon=-116.2  ->  { init_time, hourly: [...] } in the app's format.
// Runs on Google Cloud Run. Needs env DATASET = "your-project.your_linked_dataset".
import http from "node:http";
import { BigQuery } from "@google-cloud/bigquery";

const bq = new BigQuery();
const DATASET = process.env.DATASET;           // e.g. my-weather-app.weathernext_3
const ORIGIN = process.env.ALLOW_ORIGIN || "*"; // set to your site's URL in production
const PAST_H = Math.max(0, Math.min(72, +(process.env.PAST_HOURS ?? 48))); // hours of past weather for the day page (0 = off, saves BigQuery reads)
const FAMILY_KEY = process.env.FAMILY_KEY || ""; // only people whose app has this key get forecasts (the terms only allow sharing with people you know)
const T01 = `\`${DATASET}.weathernext_3_0_0_0p1deg\``;
const T005 = `\`${DATASET}.weathernext_3_0_0_0p05deg\``;
const cache = new Map(); // key -> { at, body }

async function latestInit(lat, lon) {
  // newest 6-hourly run (00/06/12/18 UTC) – these go out to 15 days
  const [rows] = await bq.query({
    query: `SELECT MAX(init_time) AS it FROM ${T01}
            WHERE init_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 HOUR)
              AND EXTRACT(HOUR FROM init_time) IN (0, 6, 12, 18)
              AND ST_DWITHIN(geography, ST_GEOGPOINT(@lon, @lat), 8000)`,
    params: { lat, lon }
  });
  return rows[0]?.it?.value;
}

async function gridded(it, lat, lon) {
  const [rows] = await bq.query({
    query: `SELECT f.time,
        f.temperature_2m_p50 AS t50, f.temperature_2m_p10 AS t10, f.temperature_2m_p90 AS t90,
        f.dewpoint_temperature_2m_p50 AS dew,
        f.wind_speed_10m_p50 AS wind, f.u_component_of_wind_10m_mean AS u, f.v_component_of_wind_10m_mean AS v,
        f.total_precipitation_1hr_p50 AS r50, f.total_precipitation_1hr_p75 AS r75, f.total_precipitation_1hr_p90 AS r90,
        f.total_cloud_cover_p50 AS cloud, f.low_cloud_cover_p50 AS low, f.high_cloud_cover_p50 AS high,
        f.surface_solar_radiation_downwards_1hr_mean AS ssrd
      FROM ${T01} AS t, t.forecast AS f
      WHERE t.init_time = TIMESTAMP(@it) AND ST_DWITHIN(t.geography, ST_GEOGPOINT(@lon, @lat), 8000)
      QUALIFY ROW_NUMBER() OVER (PARTITION BY f.time ORDER BY ST_DISTANCE(t.geography, ST_GEOGPOINT(@lon, @lat))) = 1
      ORDER BY f.time`,
    params: { it, lat, lon }
  });
  return rows;
}

async function station(it, lat, lon) {
  // 5 km station-trained temperature and dew point (closer to what thermometers measure)
  const [rows] = await bq.query({
    query: `SELECT f.time,
        f.station_head_temperature_2m_p50 AS t50, f.station_head_temperature_2m_p10 AS t10, f.station_head_temperature_2m_p90 AS t90,
        f.station_head_dewpoint_temperature_2m_p50 AS dew
      FROM ${T005} AS t, t.forecast AS f
      WHERE t.init_time = TIMESTAMP(@it) AND ST_DWITHIN(t.geography, ST_GEOGPOINT(@lon, @lat), 5000)
      QUALIFY ROW_NUMBER() OVER (PARTITION BY f.time ORDER BY ST_DISTANCE(t.geography, ST_GEOGPOINT(@lon, @lat))) = 1`,
    params: { it, lat, lon }
  });
  return new Map(rows.map(r => [r.time.value, r]));
}

async function pastHours(it, lat, lon) {
  // the last ~2 days before the newest run, each hour taken from the most recent run that had already started
  // (the shortest-range forecast for that hour, so it is close to what actually happened)
  const [rows] = await bq.query({
    query: `SELECT f.time,
        f.temperature_2m_p50 AS t50, f.temperature_2m_p10 AS t10, f.temperature_2m_p90 AS t90,
        f.dewpoint_temperature_2m_p50 AS dew,
        f.wind_speed_10m_p50 AS wind, f.u_component_of_wind_10m_mean AS u, f.v_component_of_wind_10m_mean AS v,
        f.total_precipitation_1hr_p50 AS r50, f.total_precipitation_1hr_p75 AS r75, f.total_precipitation_1hr_p90 AS r90,
        f.total_cloud_cover_p50 AS cloud, f.low_cloud_cover_p50 AS low, f.high_cloud_cover_p50 AS high,
        f.surface_solar_radiation_downwards_1hr_mean AS ssrd
      FROM ${T01} AS t, t.forecast AS f
      WHERE t.init_time BETWEEN TIMESTAMP_SUB(TIMESTAMP(@it), INTERVAL ${PAST_H + 6} HOUR) AND TIMESTAMP_SUB(TIMESTAMP(@it), INTERVAL 1 HOUR)
        AND f.time >= TIMESTAMP_SUB(TIMESTAMP(@it), INTERVAL ${PAST_H} HOUR) AND f.time < TIMESTAMP(@it) AND f.time > t.init_time
        AND ST_DWITHIN(t.geography, ST_GEOGPOINT(@lon, @lat), 8000)
      QUALIFY ROW_NUMBER() OVER (PARTITION BY f.time ORDER BY t.init_time DESC, ST_DISTANCE(t.geography, ST_GEOGPOINT(@lon, @lat))) = 1
      ORDER BY f.time`,
    params: { it, lat, lon }
  });
  return rows;
}

const K = k => (k == null ? null : k - 273.15);
const n = (v, d = 0) => (v == null || Number.isNaN(v) ? d : v);

async function forecast(lat, lon) {
  const it = await latestInit(lat, lon);
  if (!it) throw new Error("No recent WeatherNext 3 run found for this location");
  const [grid, st, old] = await Promise.all([gridded(it, lat, lon), station(it, lat, lon).catch(() => new Map()), PAST_H ? pastHours(it, lat, lon).catch(() => []) : []]);
  const row = (g, st) => {
    const s = (st && st.get(g.time.value)) || {};
    const temp = K(s.t50 ?? g.t50);
    return {
      time: g.time.value,
      temp, temp10: K(s.t10 ?? g.t10), temp90: K(s.t90 ?? g.t90), dew: K(s.dew ?? g.dew) ?? temp - 5,
      wind: n(g.wind), dir: (Math.atan2(-n(g.u), -n(g.v)) * 180 / Math.PI + 360) % 360,
      rain: n(g.r50) * 1000, rain75: n(g.r75) * 1000, rain90: n(g.r90) * 1000,
      cloud: n(g.cloud), low: n(g.low), high: n(g.high), solar: n(g.ssrd) / 3600
    };
  };
  const hourly = grid.map(g => row(g, st)), past = old.map(g => row(g, null));
  return { model: "WeatherNext 3", init_time: it, lat, lon, hourly, past };
}

// City search through Google's Geocoding API. The key stays on the server, never in the app.
// GET /geocode?q=Boise  ->  { results: [{ name, sub, lat, lon }] }
const GKEY = process.env.GOOGLE_MAPS_KEY;
async function geocode(url, res) {
  const q = (url.searchParams.get("q") || "").trim().slice(0, 80);
  if (!GKEY || q.length < 2) { res.writeHead(GKEY ? 400 : 501); return res.end('{"results":[]}'); }
  const key = "g:" + q.toLowerCase(), hit = cache.get(key);
  if (hit && Date.now() - hit.at < 24 * 3600e3) return res.end(hit.body);
  try {
    const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&key=${GKEY}`);
    const j = await r.json();
    const results = (j.results || []).slice(0, 6).map(x => {
      const comp = t => x.address_components.find(c => c.types.includes(t))?.long_name;
      const name = comp("locality") || comp("administrative_area_level_1") || comp("country") || x.formatted_address.split(",")[0];
      return { name, sub: x.formatted_address, lat: x.geometry.location.lat, lon: x.geometry.location.lng };
    });
    const body = JSON.stringify({ results });
    cache.set(key, { at: Date.now(), body });
    res.end(body);
  } catch (e) { res.writeHead(502); res.end('{"results":[]}'); }
}

// Air quality + UV pass-through (Open-Meteo, free, no key). WeatherNext 3 has neither field.
async function air(url, res) {
  const lat = +url.searchParams.get("lat"), lon = +url.searchParams.get("lon");
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { res.writeHead(400); return res.end('{"error":"bad lat/lon"}'); }
  const key = `a:${lat.toFixed(2)},${lon.toFixed(2)}`, hit = cache.get(key);
  if (hit && Date.now() - hit.at < 3600e3) return res.end(hit.body);
  try {
    const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,uv_index&timeformat=unixtime&past_days=2&forecast_days=7`);
    if (!r.ok) throw new Error(r.status);
    const body = await r.text();
    cache.set(key, { at: Date.now(), body });
    res.end(body);
  } catch (e) { res.writeHead(502); res.end('{"error":"air quality unavailable"}'); }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  res.setHeader("Access-Control-Allow-Origin", ORIGIN);
  res.setHeader("Content-Type", "application/json");
  if (FAMILY_KEY && url.searchParams.get("key") !== FAMILY_KEY) { res.writeHead(401); return res.end('{"error":"family key needed"}'); }
  if (url.pathname === "/geocode") return geocode(url, res);
  if (url.pathname === "/air") return air(url, res);
  if (url.pathname !== "/forecast") { res.writeHead(404); return res.end('{"error":"not found"}'); }
  const lat = +url.searchParams.get("lat"), lon = +url.searchParams.get("lon");
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { res.writeHead(400); return res.end('{"error":"bad lat/lon"}'); }
  const key = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60000) return res.end(hit.body);
  try {
    const body = JSON.stringify(await forecast(+lat.toFixed(2), +lon.toFixed(2)));
    cache.set(key, { at: Date.now(), body });
    res.setHeader("Cache-Control", "public, max-age=900");
    res.end(body);
  } catch (e) {
    console.error(e);
    res.writeHead(502); res.end(JSON.stringify({ error: String(e.message || e) }));
  }
}).listen(process.env.PORT || 8080);

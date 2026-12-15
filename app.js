import { CITIES, WORLD, searchLocal, searchOnline, clamp, local, tzOffsetMin, sunAltitude, sunTimes, fetchReal, apiUrl, sample, condition, LABEL, LINES, HEAVY, titleFor, humidity, daily } from "./data.js";
// the 3D Earth (three.js + NASA photos) is the heaviest part of the page, so it loads lazily: when you scroll
// near the bottom globe, open the picker, or once the page has been idle for a few seconds
let createEarth = null, imagery = null;
function lazyGlobe(make) { // stands in for a globe until earth.js arrives; calls made before then are replayed
  let real = null; const q = [];
  return new Proxy({}, { get: (_, k) => k === "_make" ? () => { if (!real) { real = make(); q.forEach(([m, a]) => real[m](...a)); q.length = 0; } }
    : (...a) => real ? real[k](...a) : (q.push([k, a]), undefined) });
}
import { createScene } from "./scene.js";


const $ = id => document.getElementById(id);
const DEV = { on: false, kind: null, time: null, label: null }; // developer preview of every sky (not saved, resets on reload)
const DOME_MQ = matchMedia("(max-width: 759px)");
const DEV_ALT = { day: 35, dusk: 2, night: -20 };
const DEV_SKY = {
  clear: { cloud: 0.05, rain: 0, fog: 0.1, snow: false }, partly: { cloud: 0.45, rain: 0, fog: 0.15, snow: false }, cloud: { cloud: 0.95, rain: 0, fog: 0.3, snow: false },
  fog: { cloud: 0.75, rain: 0, fog: 0.97, snow: false }, drizzle: { cloud: 0.88, rain: 0.4, fog: 0.45, snow: false }, rain: { cloud: 0.98, rain: 3, fog: 0.5, snow: false },
  snow: { cloud: 0.92, rain: 1, fog: 0.4, snow: true, snowGround: true }
};
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const state = {
  user: store.get("gw_user", CITIES[0]),
  place: store.get("gw_place", null),
  unit: store.get("gw_unit", "C"),
  api: store.get("gw_api", ""),
  hr: store.get("gw_hr", "normal"), day: 0, fc: null, note: ""
};
if (!state.place) state.place = state.user;
const same = (a, b) => Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;

// ---------- formatting ----------
const T = c => Math.round(state.unit === "C" ? c : c * 9 / 5 + 32);
const windFmt = ms => state.unit === "C" ? [Math.round(ms * 3.6), "km/h"] : [Math.round(ms * 2.237), "mph"];
const compass = d => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(d / 45) % 8];
const hourLbl = (place, t) => { const x = local(place, t).getUTCHours(); return (x % 12 || 12) + (x < 12 ? "AM" : "PM"); };
const clock = (place, t) => { const d = local(place, t); const h = d.getUTCHours(), m = d.getUTCMinutes(); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const placeName = p => p.name || `${Math.abs(p.lat).toFixed(1)}°${p.lat >= 0 ? "N" : "S"}, ${Math.abs(p.lon).toFixed(1)}°${p.lon >= 0 ? "E" : "W"}`;
// temperature colours: pale on dark glass (night), deeper on white glass (day)
const isLight = () => document.documentElement.classList.contains("light");
// Apple-Weather-style scale for the 15-day bars (light mode): blue → cyan → icy → cream → gold, blended smoothly by temperature
const APPLE = [[-10, [29, 113, 242]], [0, [28, 156, 246]], [7, [25, 195, 251]], [13, [227, 244, 254]], [19, [255, 240, 214]], [27, [255, 176, 74]]];
// light mode graph: the pale middle of the palette vanishes on white glass, so mild temps go yellow-orange
const APPLE_L = [[-10, [29, 113, 242]], [0, [28, 156, 246]], [7, [25, 178, 238]], [12, [255, 200, 90]], [19, [255, 160, 52]], [27, [240, 108, 36]]];
const chartAt = c => document.documentElement.classList.contains("light") ? stopsAt(APPLE_L, c) : appleAt(c);
function stopsAt(S, c) {
  if (c <= S[0][0]) return S[0][1];
  for (let i = 1; i < S.length; i++) if (c <= S[i][0]) { const [t0, a] = S[i - 1], [t1, b] = S[i], k = (c - t0) / (t1 - t0); return a.map((v, j) => Math.round(v + (b[j] - v) * k)); }
  return S[S.length - 1][1];
}
function appleAt(c) {
  if (c <= APPLE[0][0]) return APPLE[0][1];
  for (let i = 1; i < APPLE.length; i++) if (c <= APPLE[i][0]) { const [t0, a] = APPLE[i - 1], [t1, b] = APPLE[i], k = (c - t0) / (t1 - t0); return a.map((v, j) => Math.round(v + (b[j] - v) * k)); }
  return APPLE[APPLE.length - 1][1];
}
function barGradient(lo, hi) {
  const stops = [0, 0.25, 0.5, 0.75, 1].map(f => { const [r, g, b] = appleAt(lo + (hi - lo) * f); return `rgb(${r},${g},${b}) ${f * 100}%`; });
  return `linear-gradient(90deg,${stops.join(",")})`;
}
function tempColors(c) {
  if (isLight() && !document.documentElement.matches(".bright, .greyday")) { if (c < 0) return ["#5aa0d8", "#004e98"]; if (c < 10) return ["#5fa9bd", "#1f6fa8"]; if (c < 20) return ["#e2ad5a", "#b9772c"]; return ["#f2a85a", "#cf5f22"]; }
  if (c < 0) return ["#b8dcff", "#5aa8f0"];
  if (c < 10) return ["#cdeef4", "#75b8c8"];
  if (c < 20) return ["#f8dca6", "#e8aa55"];
  return ["#f7d08c", "#f08a3c"];
}
function season(lat) {
  if (Math.abs(lat) < 15) return "summer";
  let m = new Date().getUTCMonth(); if (lat < 0) m = (m + 6) % 12;
  return m <= 1 || m === 11 ? "winter" : m <= 4 ? "spring" : m <= 7 ? "summer" : "autumn";
}

// ---------- icons ----------
function icon(k, night) {
  // flat, outline-free shapes; colours come from the theme so they read on dark and light glass
  const sun = night
    ? `<path d="M21 6a9 9 0 1 0 6 13A8 8 0 0 1 21 6z" style="fill:var(--ic-mn)"/>`
    : `<circle cx="15" cy="15" r="11" fill="#FFB04A" opacity=".26"/><circle cx="15" cy="15" r="7" fill="#FFB04A"/>`;
  const cloud = (dx = 0, dy = 0, f = "--ic-cl") => `<path transform="translate(${dx} ${dy})" d="M10 27h15a6 6 0 0 0 .6-12A8 8 0 0 0 10.4 17 5 5 0 0 0 10 27z" style="fill:var(${f})"/>`;
  const drops = n => Array.from({ length: n }, (_, i) => `<line x1="${13 + i * 5}" y1="30" x2="${11 + i * 5}" y2="35" style="stroke:var(--ic-rn)" stroke-width="2.4" stroke-linecap="round"/>`).join("");
  const body = {
    clear: sun, partly: `<g transform="translate(-3 -4) scale(.85)">${sun}</g>${cloud(2, 2)}`,
    cloud: cloud(-4, -3, "--ic-cl2") + cloud(2, 1), drizzle: cloud(0, -3) + drops(2), rain: cloud(0, -3, "--ic-cl2") + drops(3),
    snow: `<g style="stroke:var(--ic-cl2)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" fill="none">${[0, 60, 120, 180, 240, 300].map(a => `<g transform="rotate(${a} 18 19)"><line x1="18" y1="19" x2="18" y2="7.5"/><path d="M14.6 10.2 18 13l3.4-2.8"/></g>`).join("")}</g>`, // just a flake, so it never looks like rain
    fog: `<g style="stroke:var(--ic-cl2)" stroke-width="2.6" stroke-linecap="round"><line x1="6" y1="14" x2="30" y2="14"/><line x1="9" y1="20" x2="27" y2="20"/><line x1="6" y1="26" x2="30" y2="26"/></g>`
  }[k];
  return `<svg viewBox="0 0 36 38" aria-hidden="true">${body}</svg>`;
}
const sunIcon = up => `<svg viewBox="0 0 36 38" aria-hidden="true"><defs><clipPath id="sky${up ? "U" : "D"}"><rect x="0" y="0" width="36" height="25"/></clipPath></defs><circle cx="18" cy="26" r="8.5" fill="#FFB04A" clip-path="url(#sky${up ? "U" : "D"})"/><rect x="5" y="25" width="26" height="2.4" rx="1.2" style="fill:var(--ic-line)" opacity=".9"/></svg>`; // same for rise and set: a sun half under the horizon

// ---------- data loading ----------
// The last live forecast for each place is saved on the device, so the app opens straight to it
// and updates in the background instead of waiting for the server.
const fcKey = p => `gw_fc:${p.lat.toFixed(2)},${p.lon.toFixed(2)}`;
const liveNote = fc => `Live · WeatherNext 3${fc.init ? " · run " + new Date(fc.init).toISOString().slice(11, 16) + " UTC" : ""}`;
function savedFc(place) {
  const s = store.get(fcKey(place), null);
  if (!s || !Array.isArray(s.hourly)) return null;
  const cut = Date.now() - 36e5, all = [...(s.past || []), ...s.hourly];
  const hourly = all.filter(h => h.t >= cut);
  if (hourly.length < 24) return null; // too old to be useful
  return { ...s, hourly, past: all.filter(h => h.t < cut).slice(-72) };
}
function saveFc(place, fc) {
  const key = fcKey(place), keys = store.get("gw_fc_keys", []).filter(k => k !== key);
  keys.unshift(key);
  for (const old of keys.splice(6)) { try { localStorage.removeItem(old); } catch {} } // keep the 6 most recent places
  store.set("gw_fc_keys", keys);
  store.set(key, { source: fc.source, init: fc.init, hourly: fc.hourly, past: fc.past, savedAt: Date.now() });
}
let lastLoad = 0;
// the dot next to the place name shows the server: green = got a forecast in the last 3 hours,
// yellow = the newest one we have is 3+ hours old, red = no server connected, or it can't be reached
function srvDot() {
  const b = $("locBtn").querySelector("b"), age = Date.now() - (state.okAt || 0);
  const s = !state.api || state.srvFail ? "off" : age >= 3 * 36e5 ? "warn" : "ok";
  b.className = s === "ok" ? "" : s;
  const mins = Math.round(age / 60000), ago = mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`;
  $("locBtn").title = s === "off" ? (state.api ? "Server unreachable" : "No server connected") : `Forecast updated ${ago} ago`;
}
setInterval(srvDot, 60000);
// iPhone app only: hand the home and lock screen widgets your server link, units, your own place
// and the latest live forecast for it. Only sends when something changed. Does nothing in a normal browser.
let widgetSig = "";
function syncWidget() {
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.widget;
  if (!h) return;
  const p = state.user, fc = state.fc && state.fc.source === "real" && same(state.place, p) ? state.fc : null;
  const sig = [state.api, state.unit, p.name, p.lat, p.lon, fc ? fc.init + ":" + fc.hourly[0].t : ""].join("|");
  if (sig === widgetSig) return;
  widgetSig = sig;
  const pick = x => ({ t: x.t, temp: x.temp, rain: x.rain || 0, cloud: x.cloud || 0, low: x.low || 0, dew: x.dew ?? x.temp - 5 });
  try {
    h.postMessage({
      api: state.api || "", unit: state.unit,
      place: { name: p.name || "My location", lat: p.lat, lon: p.lon, tz: p.tz || null },
      hours: fc ? [...(fc.past || []).slice(-24), ...fc.hourly.slice(0, 48)].map(pick) : null
    });
  } catch (e) {}
}
async function load() {
  const place = state.place, key = fcKey(place);
  lastLoad = Date.now();
  // 1. draw right away: saved live forecast if we have one, otherwise sample data
  if (!state.fc || state.fcKey !== key) {
    const saved = state.api && savedFc(place);
    state.fc = saved || sample(place); state.fcKey = key; state.okAt = saved ? saved.savedAt : 0;
    state.note = !state.api ? "Sample data · Connect" : saved ? liveNote(saved) + " · updating…" : "Loading live forecast…";
    render();
  }
  if (!state.api) return;
  // 2. then fetch the newest forecast quietly
  try {
    const fc = await fetchReal(state.api, place);
    if (fcKey(state.place) !== key) return; // the user picked another place meanwhile
    saveFc(place, fc);
    state.fc = fc; state.note = liveNote(fc); state.okAt = Date.now(); state.srvFail = false;
  } catch (e) {
    if (fcKey(state.place) !== key) return;
    const saved = state.fc.source === "real"; state.srvFail = true;
    state.note = e.message === "key" ? "Wrong family key · tap to fix" : saved ? "Offline · showing saved forecast" : "Server unreachable, showing sample data";
  }
  render();
}

let lastPlace = "";

// ---------- render ----------
function render() {
  const place = state.place, H = state.fc.hourly, now = H[0];
  const nowT = Date.now();
  const alt = h => sunAltitude(new Date(h.t), place.lat, place.lon);
  const night = h => alt(h) < -0.8;
  // light mode while the sun is up at the chosen place, dark mode after sunset
  const kNow = DEV.kind || condition(now);
  const light = (DEV.time ? DEV_ALT[DEV.time] : sunAltitude(new Date(nowT), place.lat, place.lon)) > -0.8 && !["rain", "drizzle", "fog", "snow"].includes(kNow); // dark skies get the dark glass, so tiles match the weather
  document.documentElement.classList.toggle("light", light);
  document.documentElement.classList.toggle("bright", light && ["clear", "partly"].includes(kNow));
  document.documentElement.classList.toggle("greyday", light && kNow === "cloud"); // overcast by day: grey glass, white text // blue daytime sky: white text on slightly deeper glass
  // (no theme-color tag: on phones the page runs under the status bar with a soft blur instead of a solid band)
  const k0 = condition(now);
  const D = daily(place, H);

  // header
  const [t1, t2] = tempColors(now.temp);
  $("temp").style.setProperty("--t1", t1); $("temp").style.setProperty("--t2", t2);
  $("locName").textContent = placeName(place) + (same(place, state.user) ? " · You" : "");
  { const [a, b] = DEV.label || titleFor(k0, night(now), now); $("cond").innerHTML = `<span>${a}</span><span>${b}</span>`; $("cond").setAttribute("aria-label", LABEL[k0][night(now) ? 1 : 0]); }
  const pk = place.lat.toFixed(2) + "," + place.lon.toFixed(2), moved = pk !== lastPlace; lastPlace = pk;
  if (moved) state.day = 0; // a new place starts on today
  $("temp").innerHTML = `${T(now.temp)}<sup>°</sup>`;
  $("hilo").textContent = `H ${T(D[0].hi)}°  ·  L ${T(D[0].lo)}°`;
  document.querySelectorAll("#units button").forEach(b => { const on = b.dataset.u === state.unit; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });


  // sunrise / sunset for today and the next two days (used by the Sunrise tile)
  const ld = local(place, nowT);
  const mid = Date.UTC(ld.getUTCFullYear(), ld.getUTCMonth(), ld.getUTCDate()) - tzOffsetMin(place, new Date(nowT)) * 60000;
  const suns = [0, 1, 2].map(i => sunTimes(place, mid + i * 864e5));

  // minis
  const r24 = H.slice(0, 24).reduce((s, h) => s + h.rain, 0), r24w = H.slice(0, 24).reduce((s, h) => s + h.rain90, 0);
  const rv = state.unit === "C" ? r24.toFixed(1) : (r24 / 25.4).toFixed(2); // no unit: the label says it
  const rw = state.unit === "C" ? `${r24w.toFixed(1)} mm` : `${(r24w / 25.4).toFixed(2)} in`;
  const today = suns[0];
  const nextSun = [suns[0].rise, suns[0].set, suns[1].rise, suns[1].set].filter(t => t && t > nowT)[0];
  const isRise = nextSun === suns[0].rise || nextSun === suns[1].rise;
  const dayLen = today.rise && today.set ? (today.set - today.rise) / 36e5 : null;
  const [mRain, mSun] = `
    <span class="label">Rain · 24 h</span><div class="v">${rv}<small>${state.unit === "C" ? "mm" : "in"}</small></div>
      <div class="s">${r24 > 0.2 ? "Most likely total." : "Dry most likely."}${r24w > 0.5 ? ` Wetter case: ${rw}.` : ""}</div>|||
    <span class="label">${isRise ? "Sunrise" : "Sunset"}</span><div class="v">${nextSun ? clock(place, nextSun).replace(/ (AM|PM)/, "<small>$1</small>") : "--"}</div>
      <div class="s">${dayLen ? `${Math.floor(dayLen)}h ${Math.round(dayLen % 1 * 60)}m of daylight. ${isRise ? "Sunset" : "Sunrise"} ${clock(place, isRise ? today.set : suns[1].rise)}.` : "Polar day or night."}</div>`.split("|||");
  $("miniRain").innerHTML = mRain; $("miniSun").innerHTML = mSun;
  requestAnimationFrame(() => { typeof fitTemp === "function" && fitTemp(); });

  // 15 days
  const gMin = Math.min(...D.map(d => d.lo10)), gMax = Math.max(...D.map(d => d.hi90));
  const pos = v => ((v - gMin) / (gMax - gMin || 1) * 100).toFixed(2) + "%";
  const wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
  $("days").innerHTML = D.map((d, i) => {
    const [c1] = tempColors(d.lo), [, c2] = tempColors(d.hi);

    return `<button class="day" aria-pressed="false" aria-label="Open ${i === 0 ? "today" : full.format(new Date(d.date))}">
      <span class="d">${i === 0 ? "Today" : wd.format(new Date(d.date))}</span>${icon(d.cond, false)}
      <span class="pp">${d.pop >= 15 ? d.pop + "%" : ""}</span><span class="lo">${T(d.lo)}°</span>
      <span class="range"><span class="sp" style="left:${pos(d.lo10)};right:calc(100% - ${pos(d.hi90)})"></span><span class="co" style="left:${pos(d.lo)};right:calc(100% - ${pos(d.hi)});background:${barGradient(d.lo, d.hi)}"></span>${i === 0 ? `<span class="dot" style="left:${pos(clamp(now.temp, d.lo, d.hi))}"></span>` : ""}</span>
      <span class="hi">${T(d.hi)}°</span>
    </button>`;
  }).join("");
  document.querySelectorAll(".day").forEach((b, i) => b.onclick = () => openDay(i)); // the day page replaces switching the timeline
  if (window.dsOpen) renderDay(); // keep an open day page in sync after refreshes / unit changes
  renderHours(); // after the day list exists, so the selected day is highlighted
  if (BLOB && BLOB.on) renderBlob(); // (var: safe to read before the blob code below has run)

  $("srcBtn").textContent = state.note;
  srvDot();
  syncWidget();

  // background scene follows the real sun + weather
  const sAlt = DEV.time ? DEV_ALT[DEV.time] : sunAltitude(new Date(), place.lat, place.lon), rh = humidity(now);
  const snowing = k0 === "snow", recentSnow = H.slice(0, 6).some(h => condition(h) === "snow");
  scene.set({
    alt: sAlt, cloud: now.cloud, rain: now.rain, snow: snowing, wind: now.wind, temp: now.temp,
    fog: clamp(k0 === "fog" ? 0.95 : (rh - 70) / 30 * 0.6 + (now.rain > 0 ? 0.3 : 0) + (sAlt > -6 && sAlt < 8 ? 0.15 : 0), 0.1, 1),
    season: season(place.lat), snowGround: now.temp < -1 || snowing || recentSnow || (season(place.lat) === "winter" && now.temp < 1),
    seed: Math.round(place.lat * 10 + place.lon * 3),
    ...(DEV.kind ? { snowGround: false, ...DEV_SKY[DEV.kind] } : {})
  });

  // earth
  mini.setUser(state.user.lat, state.user.lon);
  mini.setSelected(same(place, state.user) ? null : place);
  if (moved) eeHome(); // only when the place changes (a periodic refresh used to yank the spinning globe back)
  $("eeName").textContent = placeName(place); $("eeTag").querySelector("b").classList.toggle("sel", !same(place, state.user));
}

// hourly timetable for ONE day: today = the next 24 hours; tap a day in the 15-day list to see that day (midnight to midnight)
// views: Normal (sky + temp), Rain (chance + amount), Wind (speed, direction + humidity)
const drop = `<svg class="ic-s" viewBox="0 0 10 12" aria-hidden="true"><path d="M5 1C3.6 3.4 2 5.3 2 7.4A3 3 0 0 0 8 7.4C8 5.3 6.4 3.4 5 1z" fill="currentColor"/></svg>`;
const dayKey = (place, t) => local(place, t).toISOString().slice(0, 10);
const chanceOf = h => h.rain > 0.1 ? clamp(Math.round(50 + h.rain * 15), 50, 95) : h.rain75 > 0.1 ? 30 : h.rain90 > 0.1 ? 10 : 0;
const fullDate = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
function dayText(d, i, n) {
  const unc = Math.round((d.hi90 - d.hi) * (state.unit === "C" ? 1 : 1.8));
  return `${fullDate.format(new Date(d.date))}: ${LABEL[d.cond][0].toLowerCase()}${d.pop ? `, about ${d.pop}% chance of rain` : ""}. High ${T(d.hi)}°, low ${T(d.lo)}° (outer range ${T(d.lo10)}° to ${T(d.hi90)}°, ±${unc}°).${i >= 10 ? " Long range, so treat it as a trend." : ""}${d.partial && i === n - 1 ? " Partial day at the end of the forecast." : ""}`;
}
function renderHours() {
  const place = state.place, H = state.fc.hourly, mode = state.hr, D = daily(place, H);
  if (state.day >= D.length) state.day = 0;
  const di = state.day, night = h => sunAltitude(new Date(h.t), place.lat, place.lon) < -0.8;
  document.querySelectorAll("#hrSeg button").forEach(b => { const on = b.dataset.m === mode; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  const R = di === 0 ? H.slice(0, 24) : H.filter(h => dayKey(place, h.t) === D[di].key);
  const items = [], start = R[0].t, end = R[R.length - 1].t + 36e5;
  const lbl = (h, i) => `<span class="h">${i === 0 && di === 0 ? "Now" : hourLbl(place, h.t)}</span>`;

  // summary line: what's coming (today) or that day's overview
  if (di === 0) {
    const now = H[0], k0 = condition(now), group = k => ["clear", "partly"].includes(k) ? "dry" : k;
    const next = H.slice(1, 13).find(h => group(condition(h)) !== group(k0));
    const [wv, wu] = windFmt(Math.max(...H.slice(0, 12).map(h => h.wind)));
    $("summary").textContent = next
      ? `${LABEL[condition(next)][0]} expected around ${hourLbl(place, next.t).replace("AM", " AM").replace("PM", " PM")}. Wind up to ${wv} ${wu}.`
      : `${LABEL[k0][night(now) ? 1 : 0]} for the next 12 hours. Wind up to ${wv} ${wu}.`;
  } else $("summary").textContent = dayText(D[di], di, D.length);
  const when = di === 0 ? "Next 24 h" : shortDate.format(new Date(D[di].date));
  $("hrsNote").innerHTML = di === 0 ? when : `${when}<button class="back" id="hrBack" aria-label="Back to today">Today</button>`;
  if (di) $("hrBack").onclick = () => selectDay(0);

  if (mode === "rain") {
    const max = Math.max(1, ...R.map(h => h.rain)); // best guess only: bars scale to the most likely amount
    const amt = mm => state.unit === "C" ? (mm < 0.05 ? "0" : mm.toFixed(1)) : (mm / 25.4 < 0.005 ? "0" : (mm / 25.4).toFixed(2));
    R.forEach((h, i) => {
      const c = chanceOf(h);
      items.push(`<div class="hr ${i === 0 && di === 0 ? "now" : ""}">${lbl(h, i)}
        <span class="col"><i style="height:${(c ? Math.max(4, h.rain / max * 100) : 0).toFixed(1)}%;opacity:${(0.45 + c / 180).toFixed(2)}"></i></span>
        <span class="p">${c}%</span><span class="t sm">${amt(h.rain)}</span></div>`);
    });
  } else if (mode === "wind") {
    R.forEach((h, i) => {
      const [v] = windFmt(h.wind);
      items.push(`<div class="hr ${i === 0 && di === 0 ? "now" : ""}">${lbl(h, i)}
        <svg class="arw" viewBox="0 0 24 24" style="transform:rotate(${(h.dir + 180) % 360}deg)" aria-label="from the ${compass(h.dir)}"><path d="M12 3v17M6 14l6 6 6-6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <span class="p hum">${drop}${humidity(h)}%</span><span class="t">${v}</span></div>`);
    });
  } else {
    const ld = local(place, start);
    const mid = Date.UTC(ld.getUTCFullYear(), ld.getUTCMonth(), ld.getUTCDate()) - tzOffsetMin(place, new Date(start)) * 60000;
    const marks = [-1, 0, 1].map(i => sunTimes(place, mid + i * 864e5)).flatMap(s => [s.rise && { t: s.rise, up: true }, s.set && { t: s.set, up: false }]).filter(Boolean);
    R.forEach((h, i) => {
      const pp = chanceOf(h) >= 30 ? chanceOf(h) : 0;
      items.push(`<div class="hr ${i === 0 && di === 0 ? "now" : ""}">${lbl(h, i)}${icon(condition(h), night(h))}<span class="p">${pp ? pp + "%" : ""}</span><span class="t">${T(h.temp)}°</span></div>`);
      marks.filter(m => m.t > h.t && m.t <= h.t + 36e5 && m.t < end).forEach(m =>
        items.push(`<div class="hr sun ${m.up ? "up" : "down"}"><span class="h">${clock(place, m.t).replace(" ", "")}</span>${sunIcon(m.up)}<span class="p"></span><span class="t">${m.up ? "Rise" : "Set"}</span></div>`));
    });
  }
  if (mode !== "normal") $("hrsNote").insertAdjacentHTML("afterbegin", `<span class="unit">${mode === "rain" ? (state.unit === "C" ? "mm" : "in") : windFmt(0)[1]} · </span>`);
  $("hours").innerHTML = items.join("");
}
function selectDay(i) {
  state.day = i; renderHours();
  $("hours").parentElement.scrollTo({ left: 0, behavior: "smooth" });
  if (i) document.querySelector(".head-hours").scrollIntoView({ behavior: "smooth", block: "center" });
}

// ---------- boot ----------
const scene = createScene($("scene"));
const glass = { disable() {} }; // refraction off: tiles use a plain, reliable blur
const picker = $("picker");
const isOpen = () => picker.classList.contains("on");
let touched = false;

// page-end globe: turns slowly; first tap glides back to your place and the tag glows, a second tap opens Explore Earth
let eeAtHome = true, eeArmed = false, eeTimer = 0;
function eeHome() {
  mini.flyTo(clamp(state.place.lat - 34, -70, 50), state.place.lon, 1400); // tilted so the place rides in the visible top of the globe
  eeAtHome = true; clearTimeout(eeTimer);
  eeTimer = setTimeout(() => { eeAtHome = false; eeArmed = false; $("earthBtn").classList.remove("armed"); }, 7000); // then it starts turning again
}
const mini = lazyGlobe(() => createEarth($("miniEarth"), { mini: true, dotSize: 0.022, isActive: () => !isOpen() && !window.dsOpen, autoSpin: () => !eeAtHome, spinSpeed: 3, dof: document.querySelector("#earthBtn .dof") }));
const labels = $("labels");
const ALL = [...CITIES.map(c => ({ ...c, tier: 0 })), ...WORLD];
labels.innerHTML = ALL.map((c, i) => `<button data-i="${i}" class="t${c.tier}">${c.name}</button>`).join("");
const labelEls = [...labels.children];
// the picked place gets its name in blue right next to the blue dot
const selName = document.createElement("div"); selName.className = "sel-name"; labels.appendChild(selName);
let selPlace = null;
const setSel = p => { selPlace = p; big.setSelected(p); selName.textContent = p ? placeName(p) : ""; selName._x = null; };
const big = lazyGlobe(() => createEarth($("bigEarth"), {
  interactive: true, fit: true, isActive: isOpen, autoSpin: () => !touched, spinSpeed: 3, dof: document.querySelector("#bigWrap .dof"),
  onPick: p => {
    touched = true;
    const near = ALL.find(c => Math.hypot(c.lat - p.lat, (c.lon - p.lon) * Math.cos(p.lat * Math.PI / 180)) < 1.8);
    choose(near || p);
  },
  // more city names appear as you zoom in; names that would overlap are hidden (bigger cities win)
  onFrame: project => {
    const placed = [];
    const zk = project(0, 0).zoom;
    picker.classList.toggle("zoomed", zk < 0.82); // zoomed in: hide title + city buttons, keep search, zoom and close
    const ls = Math.min(1.7, 1 + (1 - zk) * 0.85).toFixed(2); // names grow as you zoom in so they stay easy to tap
    if (ls !== labels._ls) { labels._ls = ls; labels.style.setProperty("--ls", ls); }
    // hide any name sitting under the green (you) or blue (picked) dot
    const dots = [state.user, selPlace].filter(Boolean).map(p => project(p.lat, p.lon)).filter(p => p.front);
    ALL.forEach((c, i) => {
      const q = project(c.lat, c.lon), el = labelEls[i];
      const showTier = c.tier === 0 || (c.tier === 1 && q.zoom < 0.72) || (c.tier === 2 && q.zoom < 0.42);
      let ok = q.front && showTier && !dots.some(p => Math.hypot(p.x - q.x, p.y - q.y) < 20 * ls);
      if (ok) {
        const w = c.name.length * 6.2 * ls + 16;
        ok = !placed.some(b => Math.abs(b.x - q.x) < (b.w + w) / 2 && Math.abs(b.y - q.y) < 18 * ls);
        if (ok) placed.push({ x: q.x, y: q.y, w });
      }
      if (el._ok !== ok) { el._ok = ok; el.style.display = ok ? "" : "none"; } // only touch the page when something changed
      if (ok && (Math.abs((el._x || 0) - q.x) > 0.4 || Math.abs((el._y || 0) - q.y) > 0.4)) { el._x = q.x; el._y = q.y; el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-50%)`; }
    });
    const s = selPlace && project(selPlace.lat, selPlace.lon), sOk = !!(s && s.front);
    if (selName._ok !== sOk) { selName._ok = sOk; selName.style.display = sOk ? "" : "none"; }
    if (sOk && (selName._x == null || Math.abs(selName._x - s.x) > 0.4 || Math.abs(selName._y - s.y) > 0.4)) { selName._x = s.x; selName._y = s.y; selName.style.transform = `translate(${(s.x + 20 * ls).toFixed(1)}px,${s.y.toFixed(1)}px) translateY(-50%)`; }
  }
}));
labels.onclick = e => { const b = e.target.closest("button"); if (b) choose(ALL[+b.dataset.i]); };
$("zIn").onclick = () => { touched = true; big.zoomBy(0.6); };
$("zOut").onclick = () => { touched = true; big.zoomBy(1.6); };

$("bigEarth").addEventListener("pointerdown", () => { touched = true; });

// picking a place no longer jumps to the main page: the globe glides there and a small preview card appears
let pending = null;
function choose(p) {
  const pl = p.name ? p : { name: null, lat: +p.lat.toFixed(2), lon: +p.lon.toFixed(2) };
  pending = pl;
  setSel(same(pl, state.user) ? null : pl); big.flyTo(pl.lat, pl.lon, 750);
  preview(pl);
}
async function preview(pl) {
  const show = fc => {
    if (pending !== pl) return;
    const h = fc.hourly[0], k = condition(h), night = sunAltitude(new Date(h.t), pl.lat, pl.lon) < -0.8;
    $("pcIc").innerHTML = icon(k, night);
    $("pcName").textContent = placeName(pl) + (same(pl, state.user) ? " · You" : "");
    $("pcMeta").textContent = `${LABEL[k][night ? 1 : 0]} · ${clock(pl, Date.now())} local`;
    $("pcTemp").textContent = T(h.temp) + "°"; $("pcTemp").style.color = tempColors(h.temp)[1];
    $("pkCard").classList.add("on");
  };
  show((state.api && savedFc(pl)) || sample(pl));
  if (state.api) { try { show(await fetchReal(state.api, pl)); } catch (e) {} }
}
const hideCard = () => { pending = null; $("pkCard").classList.remove("on"); };
const dismissCard = () => { hideCard(); setSel(same(state.place, state.user) ? null : state.place); };
$("pcX").onclick = dismissCard;
{ let y0 = null; const card = $("pkCard");
  card.addEventListener("pointerdown", e => { if (!e.target.closest("button")) { y0 = e.clientY; card.setPointerCapture(e.pointerId); card.style.transition = "none"; } });
  card.addEventListener("pointermove", e => { if (y0 != null && e.clientY - y0 > 0) card.style.transform = `translateY(${e.clientY - y0}px)`; });
  const end = e => { if (y0 == null) return; const dy = e.clientY - y0; y0 = null; card.style.transition = ""; card.style.transform = ""; if (dy > 50) dismissCard(); };
  card.addEventListener("pointerup", end); card.addEventListener("pointercancel", end); }
$("pcGo").onclick = () => {
  if (!pending) return;
  state.place = pending; store.set("gw_place", state.place);
  closePicker(); load();
};
function openPicker() {
  loadEarth();
  scene.pause(true, true); // the page behind is frozen under the blur, so only the Earth is drawing
  touched = false; picker.classList.add("on"); picker.setAttribute("aria-hidden", "false");
  big.setUser(state.user.lat, state.user.lon); setSel(same(state.place, state.user) ? null : state.place);
  big.resetZoom(); big.flyTo(state.place.lat, state.place.lon, 0);
}
function closePicker() { hideCard(); picker.classList.remove("on"); picker.setAttribute("aria-hidden", "true"); scene.pause(false); }

$("earthBtn").onclick = () => {
  if (eeArmed) { eeArmed = false; $("earthBtn").classList.remove("armed"); return openPicker(); }
  eeHome(); eeArmed = true; $("earthBtn").classList.add("armed");
};
$("locBtn").onclick = openPicker;
$("closePk").onclick = closePicker;
// (tapping the globe picks a place, so closing is via × or Escape)
addEventListener("keydown", e => { if (e.key === "Escape") closePicker(); });
$("units").onclick = e => { const b = e.target.closest("button"); if (b && b.dataset.u !== state.unit) { state.unit = b.dataset.u; store.set("gw_unit", state.unit); render(); } };
$("hrSeg").onclick = e => { const b = e.target.closest("button"); if (b && b.dataset.m !== state.hr) { state.hr = b.dataset.m; store.set("gw_hr", state.hr); renderHours(); $("hours").parentElement.scrollLeft = 0; } };
$("srcBtn").onclick = () => {
  const [b0, s0 = ""] = (state.api || "").split("?"), k0 = new URLSearchParams(s0).get("key") || "";
  const v = prompt("Paste your WeatherNext 3 server URL (leave empty for sample data):", b0 || "https://");
  if (v === null) return;
  const base = v.trim() === "https://" ? "" : v.trim().split("?")[0];
  let key = new URLSearchParams(v.split("?")[1] || "").get("key") || "";
  if (base && !key) { const k = prompt("Family key (leave empty if your server has none):", k0); if (k === null) return; key = k.trim(); }
  state.api = base ? base + (key ? "?key=" + encodeURIComponent(key) : "") : "";
  store.set("gw_api", state.api); AIR.clear(); state.fc = null; load();
};
// family link: opening the site as …/?server=URL&key=KEY saves both, so family members just tap a link once
{
  const q = new URLSearchParams(location.search), sv = q.get("server");
  if (sv) {
    state.api = sv.split("?")[0] + (q.get("key") ? "?key=" + encodeURIComponent(q.get("key")) : "");
    store.set("gw_api", state.api);
    history.replaceState(null, "", location.pathname); // hide the key from the address bar
  }
}

$("chips").innerHTML = `<button class="chip glass me" data-me>● My location</button>` +
  ["New York", "London", "Moscow", "Tokyo"].map((n, i) => `<button class="chip glass city${i > 1 ? " extra" : ""}" data-n="${n}">${n}</button>`).join("") +
  `<span class="search-slot" aria-hidden="true"></span>` +
  `<div class="search glass" id="searchBox"><button class="mag" id="mag" aria-label="Search for a city"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.6" cy="6.6" r="4.7" fill="none" stroke="#423e37" stroke-width="1.8"/><path d="M10.1 10.1l4.1 4.1" stroke="#423e37" stroke-width="1.8" stroke-linecap="round"/></svg></button>
    <input id="q" type="search" placeholder="Search any city" autocomplete="off" spellcheck="false" aria-label="City name" tabindex="-1"></div>
  <div class="sugg glass" id="sugg" role="listbox"></div>`;
$("chips").onclick = e => {
  const b = e.target.closest("button"); if (!b || b.closest("#sugg") || b.closest("#searchBox")) return;
  if (!b.hasAttribute("data-me")) return choose(CITIES.find(c => c.name === b.dataset.n));
  const done = () => choose(state.user);
  if (!navigator.geolocation) return done();
  navigator.geolocation.getCurrentPosition(pos => {
    state.user = { name: "My location", lat: +pos.coords.latitude.toFixed(2), lon: +pos.coords.longitude.toFixed(2), tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
    store.set("gw_user", state.user); choose(state.user);
  }, done, { timeout: 6000 });
};

// ---------- city search: instant built-in results, then worldwide (Google via your server, else Open-Meteo) ----------
(() => {
  const q = $("q"), box = $("sugg");
  let items = [], act = 0, seq = 0, timer;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const show = (list, note) => {
    items = list; act = 0;
    box.innerHTML = list.map((c, i) => `<button data-i="${i}" class="${i === 0 ? "act" : ""}" role="option"><b>${esc(c.name)}</b><span>${esc(c.sub || `${Math.abs(c.lat).toFixed(1)}°${c.lat >= 0 ? "N" : "S"}, ${Math.abs(c.lon).toFixed(1)}°${c.lon >= 0 ? "E" : "W"}`)}</span></button>`).join("")
      + (note ? `<span class="src">${esc(note)}</span>` : "");
    box.classList.toggle("on", list.length > 0 || !!note);
  };
  const chips = $("chips");
  // stagger: the buttons nearest the search fade first as the box stretches over them, and come back in reverse
  const stagger = opening => { const cs = [...chips.querySelectorAll(".chip")]; cs.forEach((c, i) => c.style.setProperty("--d", (opening ? cs.length - 1 - i : i) * 0.06 + "s")); };
  const open = () => { hideCard(); stagger(true); chips.classList.add("searching"); q.tabIndex = 0; setTimeout(() => q.focus(), 120); };
  const close = () => { stagger(false); chips.classList.remove("searching"); q.value = ""; q.tabIndex = -1; show([]); q.blur(); };
  $("mag").addEventListener("click", e => { e.stopPropagation(); chips.classList.contains("searching") && !q.value ? close() : open(); });
  const pick = c => { if (!c) return; close(); touched = true; choose({ name: c.name, lat: c.lat, lon: c.lon, tz: c.tz }); };
  q.addEventListener("input", () => {
    const v = q.value.trim(); clearTimeout(timer);
    if (v.length < 2) return show([]);
    const loc = searchLocal(v); show(loc, "Searching worldwide…");
    const my = ++seq;
    timer = setTimeout(async () => {
      try {
        const r = await searchOnline(v, state.api);
        if (my !== seq) return;
        const seen = new Set(loc.map(c => c.name + Math.round(c.lat)));
        const merged = [...loc, ...r.results.filter(c => !seen.has(c.name + Math.round(c.lat)))].slice(0, 7);
        show(merged, merged.length ? `Results from ${r.source}${loc.length ? " + built-in list" : ""}` : "No places found");
      } catch { if (my === seq) show(loc, loc.length ? "Built-in list (worldwide search unavailable here)" : "Worldwide search unavailable here"); }
    }, 320);
  });
  q.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); pick(items[act]); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); if (!items.length) return;
      act = (act + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length;
      [...box.querySelectorAll("button")].forEach((b, i) => b.classList.toggle("act", i === act));
    } else if (e.key === "Escape") { e.stopPropagation(); close(); }
  });
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (b) pick(items[+b.dataset.i]); });
  q.addEventListener("blur", () => setTimeout(() => { box.classList.remove("on"); if (!q.value.trim()) close(); }, 180));
  q.addEventListener("focus", () => { if (!chips.classList.contains("searching")) { stagger(true); chips.classList.add("searching"); q.tabIndex = 0; } if (items.length) box.classList.add("on"); });
})();


// performance guard: if frames get slow with refraction on, fall back to frosted glass
(() => {
  let n = 0, t0 = 0, prev = 0;
  const tick = now => { if (prev) { n++; if (!t0) t0 = now; } prev = now; if (now - t0 < 3000 || !t0) return requestAnimationFrame(tick); if ((now - t0) / n > 30) glass.disable(); };
  setTimeout(() => requestAnimationFrame(tick), 1500);
})();

load();
setInterval(load, 10 * 60000);   // refresh forecast
// timers pause while the phone is locked or the app is in the background, so catch up on return
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - lastLoad > 5 * 60000) { load(); render(); } });
setInterval(render, 5 * 60000);  // keep sun / sky in step with real time

let earthLoading = null;
function loadEarth() {
  return earthLoading ||= import("./earth.js").then(m => {
    createEarth = m.createEarth; imagery = m.imagery;
    mini._make(); big._make();
    setTimeout(() => $("earthBtn").classList.add("ready"), 400); // give the globe a few frames, then fade it in over the stand-in
    // show which Earth imagery is in use
  const credits = { loading: "Loading NASA imagery…", nasa: "Imagery: NASA Blue Marble (this month) · Black Marble 2016", fallback: "NASA photos could not load here · showing generated Earth" };
  imagery.onChange = s => { $("imgCredit").textContent = credits[s]; };
  imagery.onChange(imagery.status);
  });
}
new IntersectionObserver((es, ob) => { if (es[0].isIntersecting) { loadEarth(); ob.disconnect(); } }, { rootMargin: "2000px 0px" }).observe($("earthBtn"));
setTimeout(() => (window.requestIdleCallback || setTimeout)(() => loadEarth()), 1500); // otherwise warm it up once the page has settled

// once a tile has slid in, drop the entrance animation so nothing lingers on top of the glass blur
document.querySelectorAll(".rise").forEach(el => el.addEventListener("animationend", () => el.classList.remove("rise"), { once: true }));



// big temperature fills the full height of the weather name beside it (both lines), capped so the name keeps room
function fitTemp() {
  const t = $("temp"), c = $("cond"), row = t.closest(".head-top");
  if (!t || !c || !row) return;
  for (let k = 0; k < 2; k++) { // twice: the name may re-wrap once the number changes width
    const h = c.getBoundingClientRect().height;
    let size = h / 1.12;                                    // the number's box is ~1.12em tall (line + padding)
    t.style.fontSize = size.toFixed(1) + "px";
    const maxW = row.clientWidth * 0.5;                     // never more than half the row
    const w = t.getBoundingClientRect().width;
    if (w > maxW) t.style.fontSize = (size * maxW / w).toFixed(1) + "px";
  }
}
document.fonts && document.fonts.ready.then(fitTemp);
addEventListener("resize", () => requestAnimationFrame(fitTemp));


// ===================== day page (bottom sheet) =====================
// Opens from the 15-day list. Day strip on top (tap or swipe the header to change day), a Temp / Rain / Wind chart
// you can scrub with a finger, and four key numbers. No prose: only what's useful.
const DS = { day: 0, mode: store.get("gw_ds", "temp"), open: false, scrub: null };
const rgb = a => `rgb(${a[0]},${a[1]},${a[2]})`;
const rainAmt = mm => state.unit === "C" ? (mm < 0.05 ? "0" : mm.toFixed(1)) : (mm / 25.4 < 0.005 ? "0" : (mm / 25.4).toFixed(2));
const rainU = () => state.unit === "C" ? "mm" : "in";
const smoothPath = pts => { // gentle curve through points
  if (pts.length < 2) return "";
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], mx = (x0 + x1) / 2;
    d += ` C${mx.toFixed(1)},${y0.toFixed(1)} ${mx.toFixed(1)},${y1.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
};
function dsHours() {
  // past hours + forecast, so every day (today too) runs 12AM to 12AM; yesterday gets its own tab when there is enough of it
  const place = state.place, H = state.fc.hourly, P = state.fc.past || [];
  const all = P.length ? [...P.filter(h => h.t < H[0].t), ...H] : H;
  const tk = dayKey(place, H[0].t);
  let L = daily(place, all, 18), base = L.findIndex(x => x.key === tk);
  if (base < 0) { L = daily(place, H); base = 0; }
  else if (base > 0) {
    const yk = L[base - 1].key, n = all.filter(h => dayKey(place, h.t) === yk).length;
    L = L.slice(n >= 18 ? base - 1 : base); base = n >= 18 ? 1 : 0;
  }
  L = L.slice(0, base + 15);
  if (DS.day < -base || DS.day >= L.length - base) DS.day = 0;
  const d = L[base + DS.day];
  return { place, D: L, base, d, R: all.filter(h => dayKey(place, h.t) === d.key) };
}
function openDay(i) {
  DS.day = i; DS.open = true; window.dsOpen = true; DS.scrub = null; scene.pause(true); // clouds freeze in place behind the blur (nothing redraws, so the heavy blur stays cheap)
  slAbort(); // clear any half-finished day slide
  const sh = $("dsheet"); sh.classList.add("on"); sh.setAttribute("aria-hidden", "false");
  document.documentElement.style.overflow = "hidden";
  renderDay(true);
}
function closeDay() {
  DS.open = false; window.dsOpen = false; if (!isOpen()) scene.pause(false); const sh = $("dsheet"); sh.classList.remove("on"); sh.setAttribute("aria-hidden", "true");
  $("dsPanel").style.transform = ""; document.documentElement.style.overflow = "";
}
function renderDay(scrollStrip) {
  if (!state.fc) return;
  const { place, D, base, d, R } = dsHours();
  // strip: built only when the list of days changes; otherwise just the highlight moves (fast, and the bar never blinks)
  const sig = D.map(x => x.date).join(",") + "|" + base;
  if (!SL.building) {
    if ($("dsStrip")._sig !== sig) {
      $("dsStrip").innerHTML = D.map((x, j) => { const i = j - base; return `<button role="tab" class="${i < 0 ? "past" : ""}" data-i="${i}"><span>${i === 0 ? "Now" : i === -1 ? "Pre" : wdShort.format(new Date(x.date))}</span><b>${new Date(x.date).getUTCDate()}</b></button>`; }).join("");
      $("dsStrip")._sig = sig;
    }
    stripMark(DS.day, scrollStrip ? "auto" : null);
  }
  // head
  $("dsIc").innerHTML = icon(d.cond, false); $("dsIc").title = LABEL[d.cond][0];
  // same two lines every day: the day's name, then the date
  $("dsTitle").textContent = DS.day === 0 ? "Today" : DS.day === -1 ? "Yesterday" : wdLong.format(new Date(d.date));
  $("dsCond").textContent = monthDay.format(new Date(d.date));
  $("dsHL").innerHTML = `${T(d.hi)}°<small>${T(d.lo)}°</small>`;
  document.querySelectorAll("#dsSeg button").forEach(b => { const on = b.dataset.m === DS.mode; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  drawDayChart(R, place);
  // key numbers
  const sum = k => R.reduce((s, h) => s + h[k], 0), at = h => hourLbl(place, h.t);
  let stats;
  if (DS.mode === "temp") {
    const hiH = R.reduce((a, b) => b.temp > a.temp ? b : a), loH = R.reduce((a, b) => b.temp < a.temp ? b : a);
    const unc = Math.round(Math.max(...R.map(h => h.temp90 - h.temp10)) / 2 * (state.unit === "C" ? 1 : 1.8));
    stats = [["High", `${T(hiH.temp)}°`, at(hiH)], ["Low", `${T(loH.temp)}°`, at(loH)], ["Range", `${T(d.lo10)}–${T(d.hi90)}°`, "outer"], ["Certainty", `±${unc}°`, DS.day < 0 ? "past day" : DS.day >= 10 ? "long range" : "spread"]];
  } else if (DS.mode === "rain") {
    const pk = R.reduce((a, b) => chanceOf(b) > chanceOf(a) ? b : a), wet = R.filter(h => chanceOf(h) >= 30).length;
    stats = [["Total", `${rainAmt(sum("rain"))}<small>${rainU()}</small>`, "most likely"], ["Wetter case", `${rainAmt(sum("rain90"))}<small>${rainU()}</small>`, "1 in 10"],
      ["Peak chance", `${chanceOf(pk)}%`, chanceOf(pk) ? at(pk) : "—"], ["Wet hours", `${wet}`, "≥30% chance"]];
  } else {
    const mx = R.reduce((a, b) => b.wind > a.wind ? b : a), mn = R.reduce((a, b) => b.wind < a.wind ? b : a);
    const vx = R.reduce((s, h) => s + Math.sin(h.dir * Math.PI / 180) * h.wind, 0), vy = R.reduce((s, h) => s + Math.cos(h.dir * Math.PI / 180) * h.wind, 0);
    const prev = compass((Math.atan2(vx, vy) * 180 / Math.PI + 360) % 360), [u] = [windFmt(0)[1]];
    stats = [["Strongest", `${windFmt(mx.wind)[0]}<small>${u}</small>`, at(mx)], ["Average", `${windFmt(sum("wind") / R.length)[0]}<small>${u}</small>`, "over the day"],
      ["Mostly from", prev, "prevailing"], ["Calmest", `${windFmt(mn.wind)[0]}<small>${u}</small>`, at(mn)]];
  }
  $("dsStats").innerHTML = stats.map(([l, v, s]) => `<div><span>${l}</span><b>${v}</b><i>${s}</i></div>`).join("");
  readOut(R, place, DS.scrub);
  renderMore(R, place);
  slSchedule(); // get the day before and after ready for a swipe
}
// ---------- UV + air quality ----------
// WeatherNext 3 has no UV or air-quality fields, so UV is worked out from sun height + cloud cover,
// and air quality (plus a real UV forecast when available) comes from Open-Meteo's free air-quality service.
const AIR = new Map();
function airFor(place) {
  const k = place.lat.toFixed(2) + "," + place.lon.toFixed(2);
  if (AIR.has(k)) return AIR.get(k);
  const rec = { data: undefined };
  rec.p = (async () => {
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 9000);
      const direct = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${place.lat}&longitude=${place.lon}&hourly=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,uv_index&timeformat=unixtime&past_days=2&forecast_days=7`;
      const via = state.api ? apiUrl(state.api, "/air", { lat: place.lat, lon: place.lon }) : null; // your server passes it through (works even where the page may not call outside sites)
      let r = null;
      if (via) { try { r = await fetch(via, { signal: ctl.signal }); } catch { r = null; } }
      if (!r || !r.ok) r = await fetch(direct, { signal: ctl.signal });
      if (!r.ok) throw new Error(r.status);
      const h = (await r.json()).hourly, m = new Map();
      h.time.forEach((t, i) => m.set(t * 1000, { aqi: h.us_aqi[i], pm25: h.pm2_5[i], pm10: h.pm10[i], o3: h.ozone[i], no2: h.nitrogen_dioxide[i], uv: h.uv_index[i] }));
      rec.data = m;
    } catch { rec.data = null; }
    return rec.data;
  })();
  AIR.set(k, rec); return rec;
}
const uvEst = (h, place) => {
  const mu = Math.sin(sunAltitude(new Date(h.t), place.lat, place.lon) * Math.PI / 180);
  if (mu <= 0) return 0;
  const c = h.cloud == null ? 0.3 : h.cloud;
  return 12.5 * Math.pow(mu, 2.42) * (1 - 0.7 * Math.pow(c, 3));
};
const UVL = [[3, "Low", "#4CD07D"], [6, "Moderate", "#FFB04A"], [8, "High", "#FF8A3D"], [11, "Very high", "#FF5A5F"], [99, "Extreme", "#A66BFF"]];
const AQL = [[51, "Good", "#4CD07D"], [101, "Moderate", "#FFB04A"], [151, "Sensitive groups", "#FF8A3D"], [201, "Unhealthy", "#FF5A5F"], [301, "Very unhealthy", "#A66BFF"], [1e9, "Hazardous", "#B5446E"]];
const lvl = (L, v) => L.find(x => v < x[0]);
const meter = (L, pos) => `<div class="mtr" style="background:linear-gradient(90deg,${L.map((x, i) => `${x[2]} ${(i / (L.length - 1) * 100).toFixed(0)}%`).join(",")})"><i style="left:${(Math.max(0, Math.min(1, pos)) * 100).toFixed(1)}%"></i></div>`;
const spark = (vals, mx, L) => `<div class="spk" aria-hidden="true">${vals.map(v => v == null ? `<s style="height:2px;background:var(--soft-2)"></s>` : `<s style="height:${Math.max(6, Math.min(1, v / mx) * 100).toFixed(0)}%;background:${lvl(L, v)[2]}"></s>`).join("")}</div>`;
function renderMore(R, place) {
  const rec = airFor(place), A = rec.data;
  if (A === undefined) rec.p.then(() => { if (DS.open && state.place === place) renderMore(dsHours().R, place); });
  const at = h => hourLbl(place, h.t);
  // UV
  const real = A && R.every(h => A.get(h.t) && A.get(h.t).uv != null);
  const uv = R.map(h => real ? A.get(h.t).uv : uvEst(h, place));
  const pk = uv.reduce((a, v, i) => v > uv[a] ? i : a, 0), uvMax = Math.round(uv[pk]), uvl = lvl(UVL, uvMax);
  const strong = R.filter((h, i) => uv[i] >= 3);
  const uvSub = uvMax < 1 ? "No sun to worry about" : strong.length ? `Cover up ${at(strong[0])}–${at({ t: strong[strong.length - 1].t + 36e5 })}` : `Peak ${at(R[pk])}`;
  const uvCard = `<div><div class="lb">UV index${real ? "" : "<em>est.</em>"}</div><div class="big"><b>${uvMax}</b><span>${uvl[1]}</span></div>${meter(UVL, uvMax / 11)}${spark(uv, 11, UVL)}<div class="sub">${uvSub}</div></div>`;
  // air quality
  let aqCard;
  const aq = A ? R.map(h => { const x = A.get(h.t); return x && x.aqi != null ? x : null; }) : [];
  if (A && aq.some(Boolean)) {
    const vals = aq.map(x => x && x.aqi), ok = R.map((h, i) => [h, vals[i]]).filter(x => x[1] != null);
    const top = ok.reduce((a, b) => b[1] > a[1] ? b : a), best = ok.reduce((a, b) => b[1] < a[1] ? b : a);
    const s = aq.filter(Boolean), avg = k => s.reduce((t, x) => t + (x[k] || 0), 0) / s.length;
    const main = [["PM2.5", avg("pm25") / 35], ["PM10", avg("pm10") / 150], ["Ozone", avg("o3") / 137], ["NO₂", avg("no2") / 188]].reduce((a, b) => b[1] > a[1] ? b : a)[0];
    const v = Math.round(top[1]), al = lvl(AQL, v), seg = [0, 50, 100, 150, 200, 300], j = seg.findIndex(x => v <= x);
    const pos = j <= 0 ? 0 : j < 0 ? 1 : ((j - 1) + (v - seg[j - 1]) / (seg[j] - seg[j - 1])) / (seg.length - 1);
    aqCard = `<div><div class="lb">Air quality<em>US AQI</em></div><div class="big"><b>${v}</b><span>${al[1]}</span></div>${meter(AQL.slice(0, 5), v > 300 ? 1 : pos)}${spark(vals, Math.max(100, v), AQL)}<div class="sub">Mostly ${main} · cleanest ${at(best[0])}</div></div>`;
  } else {
    const why = A === undefined ? "Loading…" : A === null ? "Couldn't reach air data" : "Air forecast only covers about 4 days";
    aqCard = `<div><div class="lb">Air quality<em>US AQI</em></div><div class="big"><b>—</b><span>${A === undefined ? "" : "No forecast"}</span></div>${meter(AQL.slice(0, 5), 0).replace(/<i[^>]*><\/i>/, "")}${spark(R.map(() => null), 1, AQL)}<div class="sub">${why}</div></div>`;
  }
  $("dsMore").innerHTML = uvCard + aqCard;
}
const wdShort = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const wdLong = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
const monthDay = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
function readOut(R, place, i) {
  const h = i == null ? null : R[i];
  if (!h) { $("dsRead").innerHTML = ""; return; }
  const t = `<b>${hourLbl(place, h.t)}</b> · `;
  $("dsRead").innerHTML = DS.mode === "temp" ? `${t}${T(h.temp)}° <span style="opacity:.7">(${T(h.temp10)}–${T(h.temp90)}°)</span>`
    : DS.mode === "rain" ? `${t}${chanceOf(h)}% · ${rainAmt(h.rain)} ${rainU()}`
    : `${t}${windFmt(h.wind).join(" ")} from ${compass(h.dir)}`;
}
// the cursor layer on its own: moving the finger only redraws this, not the whole graph
const lift = (c, k) => c.map(v => Math.round(v + (255 - v) * k));
function curSVG(g, j) {
  const { R, xOf, yOf, Tp, ch, W, place } = g, h = R[j];
  if (j == null || !h) return "";
  const x = xOf(j), v = DS.mode === "temp" ? h.temp : DS.mode === "rain" ? chanceOf(h) : h.wind;
  const base = DS.mode === "temp" ? chartAt(h.temp) : null;
  const col = base ? rgb(base) : DS.mode === "rain" ? "var(--rain)" : rgb(APPLE[1][1]);
  const y = yOf(v);
  return `<line x1="${x}" x2="${x}" y1="${Tp - 4}" y2="${Tp + ch}" stroke="var(--fg)" stroke-width="1.5" opacity=".55"/><circle cx="${x}" cy="${y}" r="5.5" style="fill:var(--fg)"/><circle cx="${x}" cy="${y}" r="3" fill="${col}"/>`;
}
// the value next to the dot sits on a small glass tile; it is one element made once per graph,
// moved with a GPU transform and only re-filled when the hour changes (no layout, no SVG rebuild)
function placeTip(box, g, j) {
  const tip = box.querySelector(".cur-tip"); if (!tip) return;
  const h = j == null ? null : g.R[j];
  if (!h) { tip.classList.remove("on"); return; }
  const v = DS.mode === "temp" ? h.temp : DS.mode === "rain" ? chanceOf(h) : h.wind;
  const dark = !document.documentElement.classList.contains("light"), base = DS.mode === "temp" ? chartAt(h.temp) : null;
  const txt = base ? rgb(dark ? lift(base, h.temp < 10 ? 0.5 : 0.15) : base) : DS.mode === "rain" ? "var(--rain)" : rgb(dark ? lift(APPLE[1][1], 0.5) : APPLE[1][1]); // night: cold blues brightened so the number stands off the graph
  const val = DS.mode === "temp" ? `${T(h.temp)}°` : DS.mode === "rain" ? `${chanceOf(h)}%` : windFmt(h.wind).join(" ");
  const k = box.clientWidth / g.W, x = g.xOf(j) * k, y = Math.max(g.Tp + 26, Math.min(g.Tp + g.ch - 26, g.yOf(v))) * k;
  const left = x > box.clientWidth - 110;
  if (tip._j !== j || tip._m !== DS.mode) { tip._j = j; tip._m = DS.mode; tip.innerHTML = `<b style="color:${txt}">${val}</b><span>${hourLbl(g.place, h.t)}</span>`; }
  tip.style.transform = `translate3d(${(left ? x - 14 : x + 14).toFixed(1)}px,${y.toFixed(1)}px,0) translate(${left ? "-100%" : "0"},-50%)`;
  tip.classList.add("on");
}
function moveCursor(j) {
  const box = $("dsChart"), g = box._geo, layer = box.querySelector("#dsCur");
  if (!g || !layer) return;
  layer.innerHTML = curSVG(g, j);
  placeTip(box, g, j);
  for (const el of box.querySelectorAll(".ex")) el.classList.toggle("off", j != null && Math.abs(+el.dataset.i - j) <= 3); // H / L fade while the cursor is within 3 hours of them
  readOut(g.R, g.place, j);
}
function drawDayChart(R, place) {
  const box = $("dsChart"), W = Math.max(280, box.clientWidth), Hh = box.clientHeight || 230;
  // left margin fits the widest axis label (e.g. "100%" or "-12°"), so labels never poke out of the chart
  const axisW = s => s.length * 6.6;
  const widest = DS.mode === "rain" ? axisW("100%") : DS.mode === "temp" ? Math.max(...[...R.map(h => h.temp10), ...R.map(h => h.temp90)].map(v => axisW(`${T(v)}°`))) : axisW(String(windFmt(Math.max(...R.map(h => h.wind)) * 1.25 + 0.5)[0]));
  const L = Math.max(30, Math.ceil(widest) + 12), Rr = 10, Tp = DS.mode === "rain" ? 14 : 50, B = 38, cw = W - L - Rr, ch = Hh - Tp - B, n = R.length;
  // x comes from the hour of the day, not the point's position in the list, so every day has the same spacing
  // (a short day, like the last one in the forecast, no longer stretches across the whole width)
  const ld0 = local(place, R[0].t), dayStart = Date.UTC(ld0.getUTCFullYear(), ld0.getUTCMonth(), ld0.getUTCDate()) - tzOffsetMin(place, new Date(R[0].t)) * 60000;
  const hrs = R.map(h => (h.t - dayStart) / 36e5), span = Math.max(23, ...hrs);
  const xOf = i => L + Math.max(0, Math.min(1, hrs[i] / span)) * cw;
  let grid = "", body = "", top = "", yOf, ticks;
  const xl = R.map((h, i) => [h, i]).filter(([h]) => local(place, h.t).getUTCHours() % 6 === 0).map(([h, i]) => `<text x="${xOf(i)}" y="${Hh - 12}" text-anchor="middle">${hourLbl(place, h.t)}</text>`).join("");
  if (DS.mode === "temp") {
    const lo = Math.min(...R.map(h => h.temp10)), hi = Math.max(...R.map(h => h.temp90)), pad = Math.max(1, (hi - lo) * 0.12);
    const y0 = lo - pad, y1 = hi + pad; yOf = v => Tp + (1 - (v - y0) / (y1 - y0)) * ch;
    ticks = [0, 0.5, 1].map(f => y0 + pad + (y1 - y0 - 2 * pad) * f);
    const band = smoothPath(R.map((h, i) => [xOf(i), yOf(h.temp90)])) + " L" + smoothPath(R.map((h, i) => [xOf(i), yOf(h.temp10)]).reverse()).slice(1) + " Z";
    const line = smoothPath(R.map((h, i) => [xOf(i), yOf(h.temp)]));
    const gs = [0, 0.25, 0.5, 0.75, 1].map(f => `<stop offset="${f}" stop-color="${rgb(chartAt(y1 - (y1 - y0) * f))}"/>`).join("");
    body = `<defs><linearGradient id="dsg" gradientUnits="userSpaceOnUse" x1="0" y1="${Tp}" x2="0" y2="${Tp + ch}">${gs}</linearGradient></defs>
      <path d="${band}" fill="url(#dsg)" opacity=".22"/><path d="${line}" fill="none" stroke="url(#dsg)" stroke-width="3.2" stroke-linecap="round"/>`;
    const hiI = R.reduce((a, h, i) => h.temp > R[a].temp ? i : a, 0), loI = R.reduce((a, h, i) => h.temp < R[a].temp ? i : a, 0);
    for (const [i, lab, dy] of [[hiI, "H", -10], [loI, "L", 18]]) { // labels near the start or end of the day are pulled in, so they keep clear of the edge
      const x = xOf(i), txt = `${lab} ${T(R[i].temp)}°`, half = txt.length * 3.9 + 2;
      const tx = Math.max(L + half + 6, Math.min(W - Rr - 3 - half, x)); // a bit more room on the left, a bit less on the right
      body += `<g data-i="${i}" class="ex${DS.scrub != null && Math.abs(i - DS.scrub) <= 3 ? " off" : ""}"><circle cx="${x}" cy="${yOf(R[i].temp)}" r="4" fill="${rgb(appleAt(R[i].temp))}" stroke="var(--fg)" stroke-width="1.5"/><text x="${tx.toFixed(1)}" y="${yOf(R[i].temp) + dy}" text-anchor="middle" style="fill:var(--fg);font-weight:800">${txt}</text></g>`;
    }
    // one icon every 3 hours, all the same size; the sun is drawn left of centre in its icon, so nudge it to line up with the others
    R.forEach((h, i) => { if (local(place, h.t).getUTCHours() % 3 === 0) { const k = condition(h), nt = sunAltitude(new Date(h.t), place.lat, place.lon) < -0.8, s = 26, dx = k === "clear" && !nt ? s * 3 / 36 : 0; top += icon(k, nt).replace("<svg ", `<svg x="${(xOf(i) - s / 2 + dx).toFixed(1)}" y="${(24 - s * 0.53).toFixed(1)}" width="${s}" height="${(s * 38 / 36).toFixed(1)}" `); } });
    grid = ticks.map(v => `<line class="gl" x1="${L}" x2="${W - Rr}" y1="${yOf(v)}" y2="${yOf(v)}"/><text x="${L - 6}" y="${yOf(v) + 4}" text-anchor="end">${T(v)}°</text>`).join("");
  } else if (DS.mode === "rain") {
    yOf = v => Tp + (1 - v / 100) * ch; ticks = [0, 50, 100];
    const bw = Math.max(3, cw / Math.max(24, n) * 0.62), mx = Math.max(0.5, ...R.map(h => h.rain90));
    R.forEach((h, i) => {
      const c = chanceOf(h), x = xOf(i) - bw / 2;
      body += `<rect x="${x}" y="${yOf(100)}" width="${bw}" height="${ch}" rx="${bw / 2}" style="fill:var(--soft)"/>`;
      if (c) body += `<rect x="${x}" y="${yOf(c)}" width="${bw}" height="${ch - (yOf(c) - Tp)}" rx="${bw / 2}" style="fill:var(--rain)" opacity="${(0.45 + 0.55 * Math.min(1, h.rain / mx)).toFixed(2)}"/>`;
    });
    grid = ticks.map(v => `<line class="gl" x1="${L}" x2="${W - Rr}" y1="${yOf(v)}" y2="${yOf(v)}"/><text x="${L - 6}" y="${yOf(v) + 4}" text-anchor="end">${v}%</text>`).join("");
  } else {
    const mxw = Math.max(...R.map(h => h.wind)) * 1.25 + 0.5; yOf = v => Tp + (1 - v / mxw) * ch;
    ticks = [0, mxw / 2.5, mxw / 1.25];
    const pts = R.map((h, i) => [xOf(i), yOf(h.wind)]), line = smoothPath(pts);
    body = `<defs><linearGradient id="dsw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(APPLE[2][1])}" stop-opacity=".35"/><stop offset="1" stop-color="${rgb(APPLE[2][1])}" stop-opacity="0"/></linearGradient></defs>
      <path d="${line} L${xOf(n - 1)},${Tp + ch} L${xOf(0)},${Tp + ch} Z" fill="url(#dsw)"/><path d="${line}" fill="none" stroke="${rgb(APPLE[1][1])}" stroke-width="3" stroke-linecap="round"/>`;
    R.forEach((h, i) => { if (local(place, h.t).getUTCHours() % 3 === 0) top += `<g transform="translate(${xOf(i)} 24) rotate(${(h.dir + 180) % 360})"><path d="M0 -8v15M-5 2l5 5 5-5" stroke="var(--fg-2)" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`; });
    grid = ticks.map(v => `<line class="gl" x1="${L}" x2="${W - Rr}" y1="${yOf(v)}" y2="${yOf(v)}"/><text x="${L - 6}" y="${yOf(v) + 4}" text-anchor="end">${windFmt(v)[0]}</text>`).join("");
  }
  // a vertical line for every hour = exactly the spots the pointer snaps to; a touch stronger every 6 h
  grid = R.map((h, i) => { const hr = local(place, h.t).getUTCHours(); return `<line class="gl" x1="${xOf(i)}" x2="${xOf(i)}" y1="${Tp}" y2="${Tp + ch}" opacity="${hr % 6 ? .35 : .9}"/>`; }).join("") + grid;
  // "now" marker on today
  let now = "";
  if (DS.day === 0) { const i = R.findIndex(h => h.t > Date.now()) - 1; if (i >= 0) now = (i > 0 ? (() => { const r = parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0, x = xOf(i).toFixed(1); return `<path class="past" d="M${x} 0H${r}A${r} ${r} 0 0 0 0 ${r}V${Hh - r}A${r} ${r} 0 0 0 ${r} ${Hh}H${x}Z"/>`; })() + (xOf(i) - L > 54 ? `<text class="past-t" x="${L + 6}" y="${Tp + 12}">Earlier</text>` : "") : "") + `<line x1="${xOf(i)}" x2="${xOf(i)}" y1="${Tp}" y2="${Tp + ch}" stroke="var(--fg-3)" stroke-dasharray="2 3"/>`; } // hours that already happened get a soft shade
  const geo = { L, cw, n, xOf, yOf, Tp, ch, W, R, place, hrs, span }; box._geo = geo;
  const cur = curSVG(geo, DS.scrub);
  box.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="${DS.mode} chart">${grid}${now.split("<line")[0]}${body}${now.includes("<line") ? "<line" + now.split("<line").slice(1).join("<line") : ""}${top}${xl}<g id="dsCur">${cur}</g></svg><div class="cur-tip" aria-hidden="true"></div>`;
  placeTip(box, geo, DS.scrub);
}
// interactions

$("dsBack").onclick = closeDay;
// changing day works like a slider: the days sit side by side and move together with your finger.
// The day before and the day after are drawn in advance (a moment after the sheet settles) and wait just off
// the side, so a swipe only moves things; nothing is drawn while your finger is down.
const DS_GAP = 28; // space between two days while they slide
const SL = { pre: new Map(), from: 0, to: null, x: 0, anim: 0, busy: false, building: false, dirty: true, timer: 0, pending: null };
const dsCan = n => { const { D, base } = dsHours(); return n >= -base && n < D.length - base; };
const dsW = () => $("dsPage").offsetWidth + DS_GAP;
// moves the highlight in the date bar and slides the bar sideways to it. Only the bar scrolls (never the page),
// so it works even when the bar is scrolled out of sight.
function stripMark(n, behavior) {
  const strip = $("dsStrip");
  for (const b of strip.children) { const on = +b.dataset.i === n; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); }
  const b = strip.querySelector("button.on");
  if (b && behavior) strip.scrollTo({ left: Math.max(0, b.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2), behavior });
}
function slSchedule() { // called after every redraw of the sheet: neighbours are out of date, redraw them when things are calm
  if (SL.building) return;
  SL.dirty = true; clearTimeout(SL.timer);
  SL.timer = setTimeout(() => { if (!DS.open) return; if (SL.busy) return slSchedule(); slBuild(); }, 60);
}
function slBuild(only) { // only = draw just that one day (a tap or a very quick swipe); otherwise both neighbours. Draws into the real page one at a time and keeps a copy of each; all in one go, so nothing flashes
  const page = $("dsPage"), panel = $("dsPanel"), cur = DS.day, scrub = DS.scrub, top = panel.scrollTop;
  for (const g of SL.pre.values()) g.remove();
  SL.pre.clear(); SL.building = true;
  try {
    for (const n of only != null ? [only] : [cur - 1, cur + 1]) {
      if (!dsCan(n)) continue;
      DS.day = n; DS.scrub = null; renderDay(false);
      const g = page.cloneNode(true);
      g.removeAttribute("id"); g.classList.add("ds-ghost"); g.setAttribute("aria-hidden", "true"); g.inert = true;
      g.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
      SL.pre.set(n, g);
    }
    DS.day = cur; DS.scrub = scrub; renderDay(false);
  } finally { SL.building = false; }
  const box = { left: page.offsetLeft + "px", top: page.offsetTop + "px", width: page.offsetWidth + "px", height: page.offsetHeight + "px" };
  for (const g of SL.pre.values()) { Object.assign(g.style, box); panel.appendChild(g); }
  panel.scrollTop = top; if (only == null) SL.dirty = false; // after a one-day draw the other side still needs drawing
}
function slPlace(tr) { // real page at x, the waiting day one page-width beside it
  const page = $("dsPage"), w = dsW(), g = SL.to == null ? null : SL.pre.get(SL.to), s = SL.to > SL.from ? 1 : -1;
  page.style.transition = tr || "none"; page.style.transform = `translate3d(${SL.x.toFixed(1)}px,0,0)`;
  if (g) { g.style.transition = tr || "none"; g.style.transform = `translate3d(${(SL.x + s * w).toFixed(1)}px,0,0)`; }
}
function slTarget(n) { // which day shows beside the current one (null = none, just stretch)
  if (n === SL.to) return;
  if (n != null && (SL.dirty || !SL.pre.has(n))) slBuild(n); // not ready yet (a tap, or a very quick second swipe): draw just that day
  for (const [k, g] of SL.pre) g.style.visibility = k === n ? "visible" : "hidden";
  SL.to = n != null && SL.pre.has(n) ? n : null;
  slPlace(); // put it beside the page before it shows, so it never flashes on top
}
function slAbort() { // stop any slide at once and put everything back, no animation
  SL.anim++; SL.pending = null; SL.busy = false; SL.to = null; SL.x = 0;
  const page = $("dsPage"); page.style.transition = ""; page.style.transform = "";
  for (const g of SL.pre.values()) { g.style.transition = "none"; g.style.visibility = "hidden"; }
}
function slStart() {
  if (SL.pending) SL.pending(); // a slide was still finishing: finish it right now
  SL.anim++; SL.busy = true; SL.from = DS.day; SL.to = null; SL.x = 0;
}
function slFinish(commit, speed) { // speed in px/ms, so the slide carries on at the finger's pace
  const id = ++SL.anim, w = dsW(), s = SL.to > SL.from ? 1 : -1;
  commit = commit && SL.to != null;
  const end = commit ? -s * w : 0, dist = Math.abs(end - SL.x);
  const dur = Math.max(0.16, Math.min(0.3, dist / Math.max(1.6, Math.abs(speed || 0)) / 1000 * 1.4));
  if (commit && SL.to != null) stripMark(SL.to, "smooth"); // the date bar moves together with the slide, not after it
  SL.x = end; slPlace(`transform ${dur.toFixed(3)}s cubic-bezier(.22,.8,.3,1)`);
  const to = SL.to;
  SL.pending = () => {
    SL.pending = null;
    // the copy now fills the screen; swap the real page to that day underneath it (looks identical), then put it back in place
    if (commit) { DS.day = to; DS.scrub = null; renderDay(false); }
    slAbort();

  };
  setTimeout(() => { if (id === SL.anim && SL.pending) SL.pending(); }, dur * 1000 + 20);
}
function goDay(n) { // tap on the date bar or arrow keys: the bar highlight moves at once and the slide starts right away
  if (n === DS.day || !dsCan(n)) return false;
  slStart();
  stripMark(n, "smooth");
  const page = $("dsPage"), panel = $("dsPanel"), s = n > DS.day ? 1 : -1, w = dsW();
  // a picture of the day you're leaving (copying is instant), then the real page draws the new day once
  const out = page.cloneNode(true);
  out.removeAttribute("id"); out.classList.add("ds-ghost"); out.setAttribute("aria-hidden", "true"); out.inert = true;
  out.querySelectorAll("[id]").forEach(el => el.removeAttribute("id"));
  Object.assign(out.style, { left: page.offsetLeft + "px", top: page.offsetTop + "px", width: page.offsetWidth + "px", height: page.offsetHeight + "px", visibility: "visible", transition: "none", transform: "translate3d(0,0,0)" });
  panel.appendChild(out);
  DS.day = n; DS.scrub = null; renderDay(false);
  page.style.transition = "none"; page.style.transform = `translate3d(${s * w}px,0,0)`;
  page.getBoundingClientRect(); // lock in the start positions before animating
  const tr = "transform .26s cubic-bezier(.22,.8,.3,1)", id = SL.anim;
  out.style.transition = tr; out.style.transform = `translate3d(${-s * w}px,0,0)`;
  page.style.transition = tr; page.style.transform = "translate3d(0,0,0)";
  SL.pending = () => { SL.pending = null; out.remove(); slAbort(); };
  setTimeout(() => { if (id === SL.anim && SL.pending) SL.pending(); }, 280);
  return true;
}
addEventListener("keydown", e => {
  if (!DS.open) return;
  if (e.key === "Escape") closeDay();
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") goDay(DS.day + (e.key === "ArrowRight" ? 1 : -1));
});
$("dsStrip").onclick = e => { const b = e.target.closest("button"); if (b) goDay(+b.dataset.i); };
$("dsSeg").onclick = e => { const b = e.target.closest("button"); if (b && b.dataset.m !== DS.mode) { DS.mode = b.dataset.m; store.set("gw_ds", DS.mode); DS.scrub = null; renderDay(); } };
const DS_EDGE = 28; // a touch that starts this close to the left or right screen edge swipes days, even on the graph
{ // scrub the chart: reads the box size once per drag and moves only the cursor layer, at most once per frame
  const box = $("dsChart");
  let rect = null, want = null, raf = 0, on = false;
  const flush = () => { raf = 0; if (want !== DS.scrub) { DS.scrub = want; moveCursor(want); } };
  const pick = e => { const g = box._geo; if (!g) return; const r = rect || box.getBoundingClientRect();
    const x = (e.clientX - r.left) * (g.W / r.width), hr = (x - g.L) / g.cw * g.span;
    let best = 0; for (let i = 1; i < g.n; i++) if (Math.abs(g.hrs[i] - hr) < Math.abs(g.hrs[best] - hr)) best = i; // nearest hour on the chart
    want = best;
    if (!raf) raf = requestAnimationFrame(flush); };
  const stop = () => { on = false; rect = null; want = null; if (!raf) raf = requestAnimationFrame(flush); };
  DS.stopScrub = stop; // the sheet gestures call this once a swipe takes over
  box.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" && (e.clientX < DS_EDGE || e.clientX > innerWidth - DS_EDGE)) return; on = true; box.setPointerCapture(e.pointerId); rect = box.getBoundingClientRect(); pick(e); });
  box.addEventListener("pointermove", e => { if (e.pointerType === "mouse" || (on && e.buttons)) pick(e); });
  const up = e => { if (e.pointerType !== "mouse") stop(); else { on = false; rect = null; } }; // touch / pen: the cursor lives only while the finger is on the graph
  box.addEventListener("pointerup", up); box.addEventListener("pointercancel", up);
  box.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") stop(); });
}
{ // sheet gestures. Down (once scrolled to the top) moves the whole sheet as one solid piece and fades the blur with it;
  // sideways changes day from anywhere except the graph (that reads values) and the day strip (it scrolls). From the screen edges it works on the graph too.
  const panel = $("dsPanel"), head = $("dsHead"), grab = $("dsGrab"), back = $("dsBack");
  let sx = 0, sy = 0, act = null, edge = false, inChart = false, lx = 0, ly = 0, lt = 0, vx = 0, vy = 0;
  const begin = (x, y, t) => { sx = lx = x; sy = ly = y; lt = performance.now(); vx = vy = 0; act = "?";
    edge = x < DS_EDGE || x > innerWidth - DS_EDGE; inChart = !!t.closest(".ds-chart"); };
  const decide = (dx, dy) => {
    if (Math.hypot(dx, dy) < 6) return "?";
    if (Math.abs(dy) > Math.abs(dx)) return dy > 0 && panel.scrollTop <= 0 && (!inChart || Math.abs(dy) > 1.4 * Math.abs(dx)) ? "down" : null; // otherwise: normal scrolling
    return !inChart || edge ? "side" : null;
  };
  const follow = (x, y) => {
    const dx = x - sx, dy = y - sy, now = performance.now(), dt = Math.max(1, now - lt);
    vx = 0.5 * vx + 0.5 * (x - lx) / dt; vy = 0.5 * vy + 0.5 * (y - ly) / dt; lx = x; ly = y; lt = now;
    if (act === "?") { act = decide(dx, dy); if (act === "down" || act === "side") { DS.stopScrub && DS.stopScrub(); } if (act === "side") slStart(); }
    if (act === "down") {
      const y2 = Math.max(0, dy);
      panel.classList.add("drag"); panel.style.transform = `translate(-50%,${y2}px)`;
      back.style.transition = "none"; back.style.opacity = String(Math.max(0, 1 - y2 / panel.clientHeight * 1.2));
      return true;
    }
    if (act === "side") {
      const n = SL.from + (dx < 0 ? 1 : -1), ok = dsCan(n);
      SL.x = ok ? dx : dx * 0.28;       // no day that way: it only stretches a little
      slTarget(ok ? n : null);          // the neighbour day appears right next to this one
      if (!SL.raf) SL.raf = requestAnimationFrame(() => { SL.raf = 0; if (SL.busy && !SL.pending) slPlace(); }); // move at most once per screen frame
      return true;
    }
    return false;
  };
  const settle = (el, tr, ms) => { el.style.transition = tr; setTimeout(() => { el.style.transition = ""; }, ms); };
  const finish = (x, y) => {
    const dx = x - sx, dy = y - sy;
    if (act === "down") {
      panel.classList.remove("drag");
      if (dy > 110 || (dy > 30 && vy > 0.5)) { // carry on at the speed of the finger
        const dur = Math.max(0.2, Math.min(0.38, (panel.clientHeight - dy) / Math.max(1.4, vy * 1.2) / 1000));
        settle(panel, `transform ${dur}s cubic-bezier(.25,.7,.4,1),visibility 0s linear ${dur}s`, dur * 1000 + 60);
        settle(back, `opacity ${dur}s ease-out`, dur * 1000 + 60); back.style.opacity = "";
        closeDay();
      } else {
        settle(panel, "transform .38s cubic-bezier(.2,.9,.25,1)", 400); panel.style.transform = "";
        settle(back, "opacity .3s ease-out", 320); back.style.opacity = "";
      }
    }
    if (act === "side") {
      const w = dsW(), flick = Math.abs(dx) > 24 && Math.abs(vx) > 0.35 && Math.sign(vx) === Math.sign(dx);
      slFinish(SL.to != null && (Math.abs(dx) > w * 0.22 || flick), vx);
    }
    act = null;
  };
  // touch: one listener on the whole sheet; we only take over (preventDefault) once it is clearly a close-drag or a day swipe
  panel.addEventListener("touchstart", e => { if (e.touches.length !== 1 || e.target.closest(".ds-strip, .seg")) { act = null; return; } const p = e.touches[0]; begin(p.clientX, p.clientY, e.target); }, { passive: true });
  panel.addEventListener("touchmove", e => { if (!act) return; const p = e.touches[0]; if (follow(p.clientX, p.clientY)) e.preventDefault(); }, { passive: false });
  const tEnd = e => { if (!act) return; const p = e.changedTouches[0]; finish(p.clientX, p.clientY); };
  panel.addEventListener("touchend", tEnd); panel.addEventListener("touchcancel", tEnd);
  // mouse / pen: drag the handle or header
  for (const el of [grab, head]) {
    el.addEventListener("pointerdown", e => { if (e.pointerType === "touch") return; el.setPointerCapture(e.pointerId); begin(e.clientX, e.clientY, e.target); });
    el.addEventListener("pointermove", e => { if (e.pointerType !== "touch" && act) follow(e.clientX, e.clientY); });
    const pEnd = e => { if (e.pointerType !== "touch" && act) finish(e.clientX, e.clientY); };
    el.addEventListener("pointerup", pEnd); el.addEventListener("pointercancel", pEnd);
  }
}
addEventListener("resize", () => { if (DS.open) renderDay(); });

{ // the footer stays folded under the Earth; tap the empty strip below the Earth to open it, tap empty space again to fold it
  const foot = document.querySelector(".foot");
  const set = open => {
    foot.style.maxHeight = open ? foot.scrollHeight + "px" : "";
    foot.classList.toggle("fold", !open); foot.setAttribute("aria-expanded", open);
    if (open) { // follow the footer down while it opens, then land exactly at the very bottom
      const end = () => document.documentElement.scrollHeight - innerHeight, t0 = performance.now();
      const follow = () => { scrollTo({ top: end(), behavior: "instant" }); if (performance.now() - t0 < 460) requestAnimationFrame(follow); else scrollTo({ top: end(), behavior: "smooth" }); };
      requestAnimationFrame(follow);
    }
  };
  foot.addEventListener("click", e => {
    if (e.target.closest("a, button") && !foot.classList.contains("fold")) return; // links and the server button work as usual
    e.preventDefault(); set(foot.classList.contains("fold"));
  });
  foot.tabIndex = 0; foot.setAttribute("role", "button"); foot.setAttribute("aria-label", "Show sources and info");
  foot.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); set(foot.classList.contains("fold")); } });
  set(false);
}

{ // developer sky preview: swap the background (and light/dark) to any weather and time of day
  const panel = $("dev"), mark = () => {
    for (const b of $("devKind").children) b.classList.toggle("on", (b.dataset.k || null) === DEV.kind);
    for (const b of $("devTime").querySelectorAll("[data-t]")) b.classList.toggle("on", (b.dataset.t || null) === DEV.time);
  };
  const show = on => { DEV.on = on; panel.hidden = !on; if (!on) { DEV.kind = null; DEV.time = null; DEV.label = null; render(); } mark(); };
  $("devBtn").addEventListener("click", e => { e.stopPropagation(); show(true); scrollTo({ top: 0, behavior: "smooth" }); });
  $("devX").onclick = () => show(false);
  $("devKind").addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (!b) return; DEV.kind = b.dataset.k || null; mark(); render(); });
  $("devTime").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (!b) return; DEV.time = b.dataset.t || null; mark(); render(); });
  if (new URLSearchParams(location.search).has("dev")) show(true); // or open the site with ?dev
}

{ // developer: pick any title-card label (all day and night pairs)
  const row = $("devLabel"), all = [];
  for (const pair of [...Object.values(LINES).flat(), ...Object.values(HEAVY).map(x => x[1])]) if (!all.some(p => p[0] === pair[0] && p[1] === pair[1])) all.push(pair);
  row.innerHTML = `<button data-l="">Auto label</button>` + all.map((p, i) => `<button data-l="${i}">${p[0]} ${p[1]}</button>`).join("");
  const mark = () => { for (const b of row.children) b.classList.toggle("on", b.dataset.l === "" ? !DEV.label : DEV.label === all[+b.dataset.l]); };
  row.addEventListener("click", e => { const b = e.target.closest("[data-l]"); if (!b) return; DEV.label = b.dataset.l === "" ? null : all[+b.dataset.l]; mark(); render(); });
  $("devX").addEventListener("click", () => { DEV.label = null; mark(); });
  mark();
}

// ---------- blob test: the next 24 hours as one breathing blob ----------
// The outline goes clockwise from the top (now) around the circle, one bump per hour: warmer hours push out, colder hours pull in.
// Soft glow layers (blurred on the GPU) give the "My Wave" look; a crisp line on top carries the actual temperature shape.
var BLOB = { on: false, hrs: [], scrub: null, raf: 0, t0: performance.now() };
function blobOn(on) {
  BLOB.on = on; document.documentElement.classList.toggle("blob", on); $("blobView").hidden = !on;
  store.set("gw_blob", on);
  if (on) { renderBlob(); scrollTo({ top: 0 }); blobLoop(); } else { cancelAnimationFrame(BLOB.raf); BLOB.raf = 0; render(); }
  const b = $("devBlob"); if (b) b.classList.toggle("on", on);
}
const arcA = F => { const m = BLOB.arcM ?? 0.16; return Math.PI + m + F * (Math.PI - 2 * m); }; // dial angle: evenly spaced, mirror-symmetric, and always inside the screen
function syncWin() { const b = $("bvWin"); if (b) b.querySelectorAll("span").forEach(x => x.classList.toggle("on", x.dataset.w === BLOB.win)); b.setAttribute("aria-pressed", BLOB.win === "night"); BLOB.lblKey = null; }
function renderBlob() {
  if (!BLOB.on || !state.fc) return;
  const R = state.fc.hourly.slice(0, 25);
  BLOB.hrs = R; BLOB.lo = Math.min(...R.map(h => h.temp)); BLOB.hi = Math.max(...R.map(h => h.temp));
  // amplification: how hard the day's temperature swing pushes the shape and colours.
  // A flat winter day (2-3° swing) gets pushed a lot so the change is visible; a summer day with cold nights (15°+) is calmed down.
  const range = Math.max(0.3, BLOB.hi - BLOB.lo);
  BLOB.shapeK = clamp(2 - range / 12, 0.95, 1.85);             // 2° → 1.85, 10° → 1.15, 15°+ → 0.95
  // the warm half / cold half of a day makes the shape look like a circle pushed off-centre;
  // take out most of that one-sided lean so the dips and bulges themselves get the depth
  { let c = 0, s = 0; for (let j = 0; j < 96; j++) { const f = j / 96, v = rawK(f) - 0.5; c += v * Math.cos(ang(f)); s += v * Math.sin(ang(f)); } BLOB.h1 = [c * 2 / 96, s * 2 / 96]; }
  BLOB.colK = clamp(8 / range, 1, 3.5);                         // colours: small swings stretched up to 3.5× around the day's middle
  BLOB.mid = (BLOB.hi + BLOB.lo) / 2;
  BLOB.h0 = local(state.place, R[0].t).getUTCHours(); /* clock hour of "now" */ BLOB.tones = null; BLOB.sk = null; BLOB.pat = null; grainOnce(); blobMid(); drawBlob(performance.now());
  { const isDay = c => { const hh = R[(c - BLOB.h0 + 24) % 24]; return hh && sunAltitude(new Date(hh.t), state.place.lat, state.place.lon) > -0.8; }; /* phone dial windows: Day = sunrise-1 to sunset+1, Night = the evening and night hours after it */
    let rise = -1, set = -1; for (let c = 0; c < 24; c++) { const a = isDay(c), b = isDay((c + 23) % 24); if (a && !b) rise = c; if (!a && b) set = c; }
    if (rise < 0 || set < 0) { rise = 6; set = 20; } /* polar day or night: sensible fallback */
    const dS = 4, dLen = 16, nS = 21, nLen = 6; /* all 24 hours: Day 4 AM-8 PM (17 hours), Night 9 PM-3 AM (7 hours); odd counts so noon and midnight sit dead centre */
    BLOB.wins = { day: [dS, dLen], night: [nS, nLen] }; if (!BLOB.win) BLOB.win = (BLOB.h0 >= 4 && BLOB.h0 < 21) ? "day" : "night"; syncWin(); }
}
function placeRing() {}
// grain: one small noise tile drawn once, used as a pattern inside the blob (bigger grains, clipped to the shape)
function grainOnce() {
  if (BLOB.grainCv) return;
  const c = document.createElement("canvas"); c.width = c.height = 96; const x = c.getContext("2d"), d = x.createImageData(96, 96);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() < 0.5 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22 + Math.random() * 58 | 0; }
  x.putImageData(d, 0, 0); BLOB.grainCv = c;
}
// temperature at fraction f (0..1) of the next 24 hours, smoothly interpolated
function tempAt(f) {
  f = ((f % 1) + 1) % 1; const R = BLOB.hrs, x = f * 24, i = Math.min(23, Math.floor(x)), k = x - i, a = R[i].temp, b = R[Math.min(R.length - 1, i + 1)].temp;
  const v = a + (b - a) * (k * k * (3 - 2 * k));
  if (f < 0.86) return v; const m = (f - 0.86) / 0.14, s = m * m * (3 - 2 * m); return v + (R[0].temp - v) * s; // close the loop smoothly back to now
}
// colour temperature after amplification (small swings stretched so the colours actually change)
const colTemp = c => BLOB.mid + (c - BLOB.mid) * BLOB.colK;
// the shape: a soft pebble whose bumps come from the temperature (warmer = out), scaled by the amplification
function rawK(f) { return BLOB.hi - BLOB.lo < 0.3 ? 0.5 : (tempAt(f) - BLOB.lo) / (BLOB.hi - BLOB.lo); }
function rAt(f, base, amp) {
  const a = ang(f), h = BLOB.h1 || [0, 0];
  let v = rawK(f) - 0.5 - 0.7 * (h[0] * Math.cos(a) + h[1] * Math.sin(a));          // day's shape with the one-sided lean mostly removed
  v = Math.sign(v) * Math.pow(Math.min(1, Math.abs(v) * 2), 0.75) / 2;               // lift small dips and bumps so they read
  const pebble = 1 + 0.035 * Math.cos(2 * a + 0.6) + 0.015 * Math.cos(3 * a - 1.1);  // gentle oval, never a perfect circle
  return (base + amp * BLOB.shapeK * v) * pebble;
}
const ang = f => -Math.PI / 2 + f * Math.PI * 2;
function sizeCv(c, k) { const w = c.clientWidth || c.parentElement.clientWidth, h = c.clientHeight || w, d = Math.min(1.5, devicePixelRatio || 1) * k, pw = Math.max(1, Math.round(w * d)), ph = Math.max(1, Math.round(h * d)); if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; } return d; }
function shapeGlass() {} // (the blob is a soft glow, nothing to cut)
function blobMid() {
  const place = state.place, R = BLOB.hrs, i = BLOB.scrub ?? 0, h = R[i]; if (!h) return;
  const nt = sunAltitude(new Date(h.t), place.lat, place.lon) < -0.8, k = DEV.kind || condition(h), [a, b] = (i === 0 && DEV.label) || titleFor(k, nt, h);
  $("bvTemp").innerHTML = `${T(h.temp)}<sup>°</sup>`;
  $("bvTime").textContent = BLOB.scrub ? hourLbl(place, h.t) : "Now";
  $("bvCond").textContent = `${a} ${b}`;
  const ch = chanceOf(h), wet = BLOB.scrub && ch >= 30; $("bvHL").classList.toggle("wet", wet); /* rain or snow likely: the chance glows purple */
  const hl = $("bvHL"); if (!hl.firstElementChild) hl.innerHTML = `<span class="bv-ch"></span><span class="bv-rest"></span>`; /* kept in place so the purple can fade smoothly */
  hl.firstElementChild.textContent = BLOB.scrub ? `${ch}% ${h.temp <= 0.5 ? "snow" : "rain"}` : ""; hl.lastElementChild.textContent = BLOB.scrub ? ` · ${windFmt(h.wind).join(" ")}` : `H ${T(BLOB.hi)}° · L ${T(BLOB.lo)}°`;
  { // when rain / snow starts and stops, across the whole next 24 h: every wet spell, with 1-hour breaks merged so a short pause doesn't count as "stopped"
    const el = $("bvRain"), N = Math.min(25, R.length), wet = R.slice(0, N).map(x => chanceOf(x) >= 30);
    for (let j = 1; j < N - 1; j++) if (!wet[j] && wet[j - 1] && wet[j + 1]) wet[j] = true;
    const sp = []; for (let j = 0; j < N; j++) if (wet[j]) { if (sp.length && sp[sp.length - 1][1] === j - 1) sp[sp.length - 1][1] = j; else sp.push([j, j]); }
    if (!sp.length) el.hidden = true;
    else {
      const snowy = sp.every(([s, e2]) => R.slice(s, e2 + 1).every(x => x.temp <= 0.5)), mixed = !snowy && sp.some(([s, e2]) => R.slice(s, e2 + 1).some(x => x.temp <= 0.5));
      const kind = snowy ? "Snow" : mixed ? "Rain and snow" : "Rain", at = j => hourLbl(place, R[j].t), stop = e2 => e2 + 1 < N ? at(e2 + 1) : null;
      const one = ([s, e2]) => s === 0 ? (stop(e2) ? `until ${stop(e2)}` : "all day") : (stop(e2) ? `${at(s)}–${stop(e2)}` : `from ${at(s)}`);
      el.textContent = sp.length === 1 ? `${kind} ${one(sp[0])}`
        : sp.length === 2 ? `${kind} ${one(sp[0])}, again ${one(sp[1]).replace(/^until /, "until ")}`
        : `${kind} on and off ${sp[0][0] === 0 ? "now" : "from " + at(sp[0][0])}${stop(sp[sp.length - 1][1]) ? " until " + stop(sp[sp.length - 1][1]) : ""}`; /* 3+ spells: describe it as showers coming and going */
      el.hidden = false;
    }
  }
}
// glow tones: the tile colours, lifted a little lighter so the blob glows above the tiles' look
function blobTones() {
  const root = document.documentElement, sky = (getComputedStyle(root).getPropertyValue("--sky-top").match(/\d+/g) || [60, 110, 180]).slice(0, 3).map(Number);
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), up = c => mix(c, [255, 255, 255], 0.18);
  let t;
  if (root.classList.contains("greyday")) t = [[116, 122, 132], [150, 156, 164], [92, 98, 108]];
  else if (root.classList.contains("bright")) t = [mix(sky, [255, 255, 255], 0.4), mix(sky, [255, 255, 255], 0.65), mix(sky, [52, 68, 92], 0.3)];
  else if (isLight()) t = [[255, 255, 255], [226, 238, 250], [204, 220, 238]];
  else t = [mix([44, 54, 74], sky, 0.25), mix([74, 88, 114], sky, 0.25), [30, 38, 54]];
  return t; // the tile colours as they are (the lift made it too bright)
}
// shared living edge: very small breathing only, so the temperature shape stays readable
function edge(f, t, base, amp, ph = 0, s = 1) {
  return rAt(f, base * s, amp * s) * (1 + 0.022 * Math.sin(t * 0.0008 + ph + f * 12.6) + 0.013 * Math.sin(t * 0.0012 - ph + f * 25));
}
function edgePath(x, cx, cy, t, base, amp, ph, s, ox = 0, oy = 0, grow = 0) {
  x.beginPath();
  for (let j = 0; j <= 96; j++) { const f = j / 96, r = edge(f, t, base, amp, ph, s) + grow, px = cx + ox + Math.cos(ang(f)) * r, py = cy + oy + Math.sin(ang(f)) * r; j ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.closePath();
}
function ringAdd(x, cx, cy, t, base, amp, grow) { // adds one blob outline to the current path (no beginPath), used for the grain fade rings
  for (let j = 0; j <= 72; j++) { const f = j / 72, r = Math.max(0, edge(f, t, base, amp) + grow), px = cx + Math.cos(ang(f)) * r, py = cy + Math.sin(ang(f)) * r; j ? x.lineTo(px, py) : x.moveTo(px, py); }
  x.closePath();
}
function lineCol(f, tones, light) {
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const baseC = light ? mix(tones[0], [24, 36, 56], 0.45) : mix(tones[0], [255, 255, 255], 0.55);
  const k = rawK(f), e = Math.pow(Math.min(1, Math.abs(k - 0.5) * 2), 1.4) * Math.min(1, BLOB.colK / 2 + 0.4);   // only the extremes take colour
  const tint = k < 0.5 ? (light ? [58, 140, 230] : [130, 196, 255]) : (light ? [236, 104, 46] : [255, 146, 92]);  // soft blue / red-orange
  return rgb(mix(baseC, tint, e * 0.55));
}
function drawBlob(now) {
  const R = BLOB.hrs; if (!R.length) return;
  const g = $("bvGlow"), l = $("bvLine"), gx = g.getContext("2d"), lx = l.getContext("2d");
  const dome = BLOB.dome = DOME_MQ.matches; document.documentElement.classList.toggle("dome", dome); /* phones: half circle rising from the bottom */
  const gd = sizeCv(g, 0.4), ld = sizeCv(l, 1), w = l.clientWidth, h = l.clientHeight || w;
  const base = w * 0.25, amp = w * 0.12, t = now - BLOB.t0, light = isLight(), tones = BLOB.tones || (BLOB.tones = blobTones());
  const cx = w / 2, cy = dome ? h : h / 2; // stationary; on phones the centre sits on the bottom edge
  // glow body: reaches past the line tips (outer halo), then the main body, then a lighter core that drifts a little inside
  const off = (g.clientWidth - w) / 2, offY = (g.clientHeight - h) / 2; gx.setTransform(gd, 0, 0, gd, off * gd, offY * gd); gx.clearRect(-off, -offY, w + off * 2, h + offY * 2); // glow canvas is larger than the stage so the halo is never cut off
  // layered colour, Apple style: one calm body in the theme colour, with dull cold and warm light pooling in from opposite sides
  const mx = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k)), rg = (c, a) => `rgba(${c.join(",")},${a})`;
  const grey = document.documentElement.classList.contains("greyday"), q = grey ? 0.45 : 1;
  const sk = BLOB.sk || (BLOB.sk = (() => { const st = getComputedStyle(document.documentElement), v = n => (st.getPropertyValue(n).match(/\d+(\.\d+)?/g) || [60, 110, 180]).slice(0, 3).map(Number); return [v("--sky-top"), v("--sky-hor"), v("--cloud-lit"), v("--cloud-shade")]; })());
  const sunA = DEV.time ? DEV_ALT[DEV.time] : sunAltitude(new Date(), state.place.lat, state.place.lon), nK = clamp((-sunA - 2) / 8, 0, 1), dK = clamp(1 - Math.abs(sunA - 1) / 7, 0, 1); /* night depth and dusk closeness from the sun itself, so overcast skies get them too */
  const [sTop, sHor, cLit, cSh] = sk, body = mx(light ? mx(mx(cSh, cLit, 0.2), mx(sTop, [0, 0, 0], 0.45), 0.3) : mx(mx(cSh, cLit, 0.3), [255, 255, 255], 0.06), [4, 6, 12], nK * 0.45), /* darker at night; darker than a bright sky, a touch lighter than a dark one */ deep = (v => [Math.max(0, v - 8), Math.max(0, v - 3), Math.min(255, v + 8)])(Math.min(245, Math.round((body[0] * 0.3 + body[1] * 0.59 + body[2] * 0.11) + 55))); /* lines: a lighter, cool grey than the circle */ // the cloud colour, so the circle belongs to the sky; lines sit in a darker shade of it
  let iw = 0, ic = 0; for (let i = 1; i < 24; i++) { if (R[i].temp > R[iw].temp) iw = i; if (R[i].temp < R[ic].temp) ic = i; }
  const sway = 0.08 * Math.sin(t * 0.00018), aw = ang(iw / 24) + sway, ac = ang(ic / 24) - sway;
  const cold = mx(body, [100, 140, 200], 0.3 * q), warm = mx(body, [206, 144, 112], 0.3 * q); // dull, not neon
  const RB = dome ? Math.min(w * 0.62, h * 0.4) : w * 0.375, RC = RB - w * 0.05;
  if (dome) { const RS = RB * 0.9; BLOB.domeRS = RS; BLOB.arcM = Math.acos(clamp((w / 2 - 30) / (RS + 16), 0, 0.999)); } /* phones: the dome is a fixed share of the width, and the dial ends where the labels still fit */
  if (BLOB.rbPx !== RB) { BLOB.rbPx = RB; $("bvStage").style.setProperty("--rb", RB + "px"); } // the CSS blur behind follows the size // still circle: line ring radius, and the body that reaches a little past it
  const circ = r => { gx.beginPath(); gx.arc(cx, cy, r, 0, Math.PI * 2); };
  const ck = g.width + "x" + g.height + "|" + sk.join() + light + dome + body.join(); /* includes the blob colour itself, so day / dusk / night changes always refresh the tile tint */ /* still layers are painted once into a cache, then copied each frame */
  if (BLOB.ckey !== ck) { BLOB.ckey = ck; { const rs = document.documentElement.style, dk = mx(body, [0, 0, 0], 0.35); rs.setProperty("--blob-c", body.join(",")); rs.setProperty("--blob-d", dk.join(",")); } /* the 15-day tile takes the blob colours */ const hc0 = BLOB.cache || (BLOB.cache = document.createElement("canvas")); hc0.width = g.width; hc0.height = g.height; const hx = hc0.getContext("2d"); hx.setTransform(gd, 0, 0, gd, off * gd, offY * gd);
  { const hr = RB * 1.8, hg = hx.createRadialGradient(cx, cy, RB * 0.9, cx, cy, hr), hc = light ? mx(sTop, [0, 0, 0], 0.55) : [0, 2, 8]; /* dims the sky all around the blob so it sits in its own pocket */
    for (let s = 0; s <= 8; s++) { const u = s / 8, e = Math.pow(1 - u, 1.5); hg.addColorStop(u, rg(hc, (light ? 0.26 : 0.36) * e)); }
    hx.fillStyle = hg; hx.fillRect(cx - hr, cy - hr, hr * 2, hr * 2); }
  }
  gx.save(); gx.setTransform(1, 0, 0, 1, 0, 0); gx.drawImage(BLOB.cache, 0, 0); gx.restore();
  gx.save(); circ(RB); gx.fillStyle = rg(body, 1); gx.fill(); gx.clip();
  const pool = (c, a, d, k) => { // a wide, soft wash of colour from one side, drifting very slowly
    const r = RC * (0.7 + 0.03 * Math.sin(t * 0.0002 + d)), px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r, rad = w * 0.46;
    const rgd = gx.createRadialGradient(px, py, 0, px, py, rad); for (let s = 0; s <= 6; s++) { const u = s / 6, e = 1 - u * u * (3 - 2 * u); rgd.addColorStop(u, rg(c, k * e)); }
    gx.fillStyle = rgd; gx.fillRect(cx - w, cy - w, w * 2, w * 2);
  };
  { // warped inside: long, squiggly bands in greys, white and near-black that slowly bend and slide, like the clouds stretched through it
    gx.save(); circ(RB); gx.clip();
    const L = c => Math.round(c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11), bl = L(body);
    const wK = Math.max(clamp((sHor[0] - sHor[2]) / 70, 0, 1) * (grey ? 0.3 : 1), dK * 0.85); /* how golden it should be: from the horizon, and from the sun being near the horizon (works when overcast) */
    const kT = Math.max(clamp((L(sTop) - 45) / 70, 0, 1), wK * 0.9) * (grey ? Math.max(0.3, dK * 0.6) : 0.7); /* overcast dusk still gets its warmth */ /* day and dusk: shades borrow the sky colours, night stays cool grey */
    const g = v => { const cool = [Math.max(0, v - 10), Math.max(0, v - 4), Math.min(255, v + 10)]; if (!kT) return cool;
      const src = v > bl ? mx(mx(sHor, sTop, 0.35 * (1 - wK)), [255, 196, 104], wK * 0.6) : mx(mx(sTop, [20, 30, 60], 0.15), mx(sHor, [150, 92, 60], 0.5), wK * 0.7), /* dusk: lights go golden, darks go warm amber-brown instead of blue */ ls = Math.max(1, L(src)), sc = src.map(x => Math.max(0, Math.min(255, Math.round(x * v / ls)))); /* same brightness, sky hue: lights lean to the horizon, darks to the deep sky */
      return mx(cool, sc, kT); };
    gx.fillStyle = rg(g(bl), 1); gx.fillRect(cx - RB, cy - RB, RB * 2, RB * 2); // neutral grey base, no blue
    const cols = [g(Math.min(215, bl + 62)), g(Math.max(8, bl - 70)), g(Math.min(200, bl + 30)), g(Math.max(4, bl - 100)), g(Math.min(225, bl + 78)), g(Math.max(20, bl - 40))]; /* brights pulled down so they do not pop */
    gx.lineCap = "round"; gx.lineJoin = "round";
    const TS = dome ? 0.55 : 1, bands = dome ? cols.concat(cols.slice().reverse()) : cols; /* phones: finer texture, so more of the lines show */
    bands.forEach((c, k) => {
      const tt = t * 0.00009 * (1 + k * 0.17) + k * 1.9, rot = k * 0.52 + Math.sin(tt * 0.6) * 0.5, off = Math.sin(tt * 0.8 + k) * RB * (dome ? 0.85 : 0.55);
      const A = RB * TS * (0.14 + 0.06 * Math.sin(tt * 1.3)), fq = (2.2 + (k % 3) * 0.7) / (RB * TS);
      gx.save(); gx.translate(cx, cy); gx.rotate(rot); gx.beginPath();
      for (let s = 0, S = dome ? 64 : 40; s <= S; s++) { const x = -RB * 1.3 + (RB * 2.6) * s / S, y = off + A * Math.sin(x * fq + tt * 2.2) + A * 0.45 * Math.sin(x * fq * 2.3 - tt * 1.6 + k); s ? gx.lineTo(x, y) : gx.moveTo(x, y); }
      gx.strokeStyle = rg(c, 0.9); gx.lineWidth = RB * TS * (0.16 + 0.07 * ((k * 7) % 3)); gx.stroke(); gx.restore();
    });
    gx.restore();
  }
  { const vg = gx.createLinearGradient(cx, cy - RB, cx, cy + RB); /* stronger top-to-bottom shading: lit from above, deeper below */
    vg.addColorStop(0, rg([255, 255, 255], light ? 0.16 : 0.12)); vg.addColorStop(0.45, rg([255, 255, 255], 0)); vg.addColorStop(0.6, rg([0, 0, 0], 0)); vg.addColorStop(1, rg([0, 0, 0], light ? 0.32 : 0.42));
    gx.fillStyle = vg; gx.fillRect(cx - RB, cy - RB, RB * 2, RB * 2); }
  gx.restore();
  { // time spot: a soft glow that follows the pointer anywhere over the blob (and a little past it), coloured by that hour's temperature
    let tx, ty; const lim = RB * 1.06;
    if (BLOB.ptr && dome) { const tg = arcA(BLOB.ptrF); if (BLOB.spTh == null) BLOB.spTh = tg; BLOB.spTh += (tg - BLOB.spTh) * 0.45; tx = BLOB.spX = Math.cos(BLOB.spTh) * RB; ty = BLOB.spY = Math.sin(BLOB.spTh) * RB; } /* glides along the arc itself, so fast moves never cut across */ /* phones: finger slides anywhere below, the glow rides the curved edge */
    else if (BLOB.ptr) { tx = BLOB.ptr[0]; ty = BLOB.ptr[1]; const dd = Math.hypot(tx, ty); if (dd > lim) { tx *= lim / dd; ty *= lim / dd; } }
    else { tx = BLOB.spX || 0; ty = BLOB.spY || 0; } /* not in use: stays where it was and fades out */
    if (BLOB.spX == null) { BLOB.spX = tx; BLOB.spY = ty; }
    if (!dome) { BLOB.spX += (tx - BLOB.spX) * 0.35; BLOB.spY += (ty - BLOB.spY) * 0.35; } // quick, smooth follow (phones already glide along the arc)
    const sa = Math.atan2(BLOB.spY, BLOB.spX), cf = dome ? (() => { const [ws, wl] = (BLOB.wins || { day: [4, 16] })[BLOB.win || "day"] || [4, 16]; const m = BLOB.arcM ?? 0.16, Fg = BLOB.spTh != null ? clamp((BLOB.spTh - Math.PI - m) / (Math.PI - 2 * m), 0, 1) : (BLOB.ptrF || 0); return ((ws + Fg * wl) % 24) / 24; })() : /* continuous, so the colour glides between hours */ (((sa + Math.PI / 2) / (2 * Math.PI)) % 1 + 1) % 1, f = BLOB.ptr ? (BLOB.lastF = ((((cf * 24 - (BLOB.h0 || 0)) % 24) + 24) % 24) / 24) : (BLOB.lastF || 0), k = rawK(f), /* clock face to forecast hour */ d = Math.min(1, Math.abs(k - 0.5) * 2), e = Math.pow(d, 1.2) * Math.min(1, BLOB.colK / 2 + 0.5);
    const hh = R[Math.min(R.length - 1, Math.round(f * 24))], wetT = BLOB.ptr && hh ? clamp((chanceOf(hh) - 20) / 45, 0, 1) : (BLOB.wet || 0); /* holds its colour while fading */ BLOB.wet = (BLOB.wet || 0) + (wetT - (BLOB.wet || 0)) * 0.12; /* eases in and out */
    BLOB.spV = (BLOB.spV || 0) + ((BLOB.ptr ? 1 : 0) - (BLOB.spV || 0)) * 0.16; /* only visible while in use */
    const ce = Math.min(1, Math.pow(d, 0.7) * 1.25); /* colour shows from mild temps up, not only at the extremes */
    const Ls = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, dayK = clamp((Ls(sTop) - 45) / 70, 0, 1) * (grey ? 0.3 : 1), goldK = clamp((sHor[0] - sHor[2]) / 70, 0, 1) * (grey ? 0.3 : 1);
    const blueK = clamp((sTop[2] - (sTop[0] + sTop[1]) / 2) / 80, 0, 1) * dayK; /* how blue the blob already is (clear day) */
    const coldC = mx([92, 136, 206], [244, 248, 255], blueK), warmC = mx([255, 150, 16], [240, 84, 52], goldK); /* cold turns icy white on a blue blob; warm turns coral on a golden dusk blob, so both always stand out */
    const neutral = mx([214, 222, 236], mx(sHor, [255, 255, 255], 0.5), dayK * 0.4);
    const tint = mx(mx(neutral, k < 0.5 ? coldC : warmC, ce), light ? [112, 72, 184] : [124, 86, 204], BLOB.wet); /* calmer blue, richer amber and violet */ /* darker violet, a touch deeper on light themes */ /* deep, saturated blue / orange; full purple when rain or snow is likely */
    const px = cx + BLOB.spX, py = cy + BLOB.spY, pr = RB * (dome ? 0.42 : BLOB.ptr ? 0.56 : 0.42), br = 0.9 + 0.1 * Math.sin(t * 0.002);
    gx.save(); circ(RB * 1.14); gx.clip(); // may spill just past the blob's edge
    const sg = gx.createRadialGradient(px, py, 0, px, py, pr);
    for (let s = 0; s <= 6; s++) { const u = s / 6, a = Math.pow(1 - u, 1.6) * br; sg.addColorStop(u, rg(tint, a * 0.95 * BLOB.spV)); }
    gx.fillStyle = sg; gx.fillRect(px - pr, py - pr, pr * 2, pr * 2); gx.restore();
    if (dome) { const dot = $("bvDot"), v = BLOB.spV > 0.02; if (v) { dot.style.transform = `translate(${px}px,${py}px)`; dot.style.setProperty("--dc", `rgb(${tint.join(",")})`); } if (dot._v !== v) { dot._v = v; dot.classList.toggle("on", v); } } /* the cursor dot: same as the 15-day chart, filled with the highlight colour */
  }
  if (dome) { // phones: a crisp rim of light along the dome and a few hour labels, so it reads as a dial you slide along (drawn only when something changes)
    const [ws, wl] = (BLOB.wins || { day: [4, 16] })[BLOB.win || "day"] || [4, 16], RS = RB * 0.9, lk = w + "x" + h + "|" + RB + ws + "-" + wl + light + BLOB.h0;
    if (BLOB.lblKey !== lk) { BLOB.lblKey = lk; BLOB.lxw = l.width;
      lx.setTransform(ld, 0, 0, ld, 0, 0); lx.clearRect(0, 0, w, h);
      const ex = RS * 0.97, a0 = Math.PI + Math.acos(ex / RS) * 0, rimG = lx.createLinearGradient(cx - RS, 0, cx + RS, 0), rc = light ? "255,255,255" : "220,232,255";
      rimG.addColorStop(0, `rgba(${rc},0)`); rimG.addColorStop(0.18, `rgba(${rc},.55)`); rimG.addColorStop(0.5, `rgba(${rc},.8)`); rimG.addColorStop(0.82, `rgba(${rc},.55)`); rimG.addColorStop(1, `rgba(${rc},0)`);
      lx.beginPath(); lx.arc(cx, cy, RS, arcA(0) - 0.1, arcA(1) + 0.1); lx.strokeStyle = rimG; lx.lineWidth = 1.5; lx.stroke(); // thin rim: the edge the glow travels on
      lx.beginPath(); lx.arc(cx, cy, RB * 1.0, Math.PI, Math.PI * 2); lx.strokeStyle = light ? "rgba(255,255,255,.14)" : "rgba(200,220,255,.10)"; lx.lineWidth = 6; lx.stroke(); // soft outer edge so the dome lifts off the sky
      lx.font = "700 10px " + getComputedStyle(document.body).fontFamily; lx.textAlign = "center"; lx.textBaseline = "middle"; lx.fillStyle = light ? "rgba(255,255,255,.85)" : "rgba(226,236,255,.72)";
      const step = 1; /* a tick for every hour, a label on every other one */
      for (let j = 0; j <= wl; j += step) {
        const th = arcA(j / wl), x = Math.cos(th) * RS, y = Math.sin(th) * RS, d = RS, hc = (ws + j) % 24;
        const lbl = (hc % 12 || 12) + (hc < 12 ? "AM" : "PM"), lxp = cx + x / d * (RS + 16), lyp = cy + y / d * (RS + 16);
        if (lyp > h - 14) continue; if (j % 2 === 0) lx.fillText(lbl, lxp, lyp);
        lx.beginPath(); lx.arc(cx + x, cy + y, j % 2 ? 1.3 : 2, 0, Math.PI * 2); lx.fill(); // tiny tick on the rim (smaller on the unlabelled hours)
      }
    }
  } else
  if (BLOB.lxw !== l.width || BLOB.lblKey) { BLOB.lxw = l.width; BLOB.lblKey = null; lx.setTransform(ld, 0, 0, ld, 0, 0); lx.clearRect(0, 0, w, h); } // (no lines any more: clear once, not every frame)
}
function blobLoop() {
  cancelAnimationFrame(BLOB.raf);
  let last = 0;
  const step = now => {
    if (!BLOB.on) return;
    const idle = document.hidden || window.dsOpen || scrollY > innerHeight;
    if (idle) { BLOB.raf = setTimeout(() => requestAnimationFrame(step), 300); return; } // rests when not visible
    BLOB.raf = requestAnimationFrame(step);
    const busy = BLOB.ptr || (BLOB.spV || 0) > 0.01; if (now - last < (busy ? 33 : 60)) return; last = now; // 30 fps while you touch it, ~16 fps when it is just drifting
    drawBlob(now);
  };
  BLOB.raf = requestAnimationFrame(step);
}
{ // drag around the blob to read any hour; let go to return to now. Tap the number to switch °F / °C.
  const st = $("bvStage");
  const pick = e => {
    const r = st.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    if (BLOB.dome) { if (e.clientY - r.top < r.height * 0.45) { if (BLOB.ptr) end(); return false; } /* phones: only the lower part, under the dome */
      const RS = BLOB.domeRS || r.width * 0.56, m = BLOB.arcM ?? 0.16, th = 2 * Math.PI - Math.acos(clamp(x / RS, -1, 1)); BLOB.ptrF = clamp((th - Math.PI - m) / (Math.PI - 2 * m), 0, 0.9999); /* the point on the arc straight above your finger */ BLOB.ptr = [x, y]; const [ws, wl] = (BLOB.wins || { day: [4, 16] })[BLOB.win || "day"] || [4, 16], hc = (ws + Math.round(BLOB.ptrF * wl)) % 24, i = (hc - (BLOB.h0 || 0) + 24) % 24; /* left to right across the Day or Night window */
      if (i !== BLOB.scrub) { BLOB.scrub = i; blobMid(); placeRing(); } return; }
    if (Math.hypot(x, y) > r.width * 0.45) { if (BLOB.ptr) end(); return false; } // only reacts just around the blob
    BLOB.ptr = [x, y]; // the glow follows the pointer itself
    let a = Math.atan2(y, x) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
    const hc = Math.round(a / (Math.PI * 2) * 24) % 24, i = (hc - (BLOB.h0 || 0) + 24) % 24; // 24-hour clock face: midnight on top, noon at the bottom
    if (i !== BLOB.scrub) { BLOB.scrub = i; blobMid(); placeRing(); }
  };
  st.addEventListener("pointerdown", e => { if (e.target.closest("button,.bv-temp")) return; if (pick(e) !== false) st.setPointerCapture(e.pointerId); });
  st.addEventListener("pointermove", e => { if (e.buttons || e.pointerType === "mouse") pick(e); });
  const end = () => { BLOB.scrub = null; BLOB.ptr = null; blobMid(); placeRing(); };
  st.addEventListener("pointerup", e => { if (e.pointerType !== "mouse") end(); });
  st.addEventListener("pointercancel", end); st.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") end(); });
  $("bvTemp").addEventListener("click", () => { state.unit = state.unit === "C" ? "F" : "C"; store.set("gw_unit", state.unit); render(); });
  $("bvLoc").onclick = () => openPicker();
  // (no separate back button: the Developer menu switches views)
  $("bvWin").addEventListener("click", () => { BLOB.win = BLOB.win === "night" ? "day" : "night"; syncWin(); }); // swap the dial between day and night hours
  $("bvWin").addEventListener("pointerdown", e => e.stopPropagation()); // tapping the switch does not pick an hour
  $("devBlob").onclick = () => blobOn(!BLOB.on);
  addEventListener("resize", () => { if (BLOB.on) { shapeGlass(); drawBlob(performance.now()); } });
  addEventListener("skychange", () => { BLOB.sk = null; BLOB.tones = null; }); // sky colours changed: the blob picks them up on the next frame
  if (new URLSearchParams(location.search).has("blob") || store.get("gw_blob", false)) requestAnimationFrame(() => blobOn(true));
}

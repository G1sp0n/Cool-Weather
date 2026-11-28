import { CITIES, WORLD, searchLocal, searchOnline, clamp, local, tzOffsetMin, sunAltitude, sunTimes, fetchReal, sample, condition, LABEL, humidity, daily } from "./data.js";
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
function tempColors(c) {
  if (isLight()) { if (c < 0) return ["#5aa0d8", "#004e98"]; if (c < 10) return ["#5fa9bd", "#1f6fa8"]; if (c < 20) return ["#e2ad5a", "#b9772c"]; return ["#f2a85a", "#cf5f22"]; }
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
  const sun = night
    ? `<path d="M21 6a9 9 0 1 0 6 13A8 8 0 0 1 21 6z" fill="#cfe3ea" style="stroke:var(--ic-moon)" stroke-width="1.4"/>`
    : `<circle cx="15" cy="15" r="6.5" fill="#f2c57d"/><g stroke="#e0a64c" stroke-width="2.2" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = a * Math.PI / 180; return `<line x1="${15 + Math.cos(r) * 9.5}" y1="${15 + Math.sin(r) * 9.5}" x2="${15 + Math.cos(r) * 12.5}" y2="${15 + Math.sin(r) * 12.5}"/>`; }).join("")}</g>`;
  const cloud = (dx = 0, dy = 0, f = "#fff") => `<path transform="translate(${dx} ${dy})" d="M10 27h15a6 6 0 0 0 .6-12A8 8 0 0 0 10.4 17 5 5 0 0 0 10 27z" fill="${f}" stroke="#75b8c8" stroke-width="1.6" stroke-linejoin="round"/>`;
  const drops = n => Array.from({ length: n }, (_, i) => `<line x1="${13 + i * 5}" y1="30" x2="${11 + i * 5}" y2="35" style="stroke:var(--ic-drop)" stroke-width="2.2" stroke-linecap="round"/>`).join("");
  const body = {
    clear: sun, partly: `<g transform="translate(-3 -4) scale(.85)">${sun}</g>${cloud(2, 2)}`,
    cloud: cloud(-4, -3, "#eef6f8") + cloud(2, 1), drizzle: cloud(0, -3) + drops(2), rain: cloud(0, -3, "#e6f1f4") + drops(3),
    snow: cloud(0, -3) + `<g fill="#75b8c8"><circle cx="13" cy="32" r="1.8"/><circle cx="18" cy="34" r="1.8"/><circle cx="23" cy="32" r="1.8"/></g>`,
    fog: `<g stroke="#75b8c8" stroke-width="2.4" stroke-linecap="round"><line x1="6" y1="14" x2="30" y2="14"/><line x1="9" y1="20" x2="27" y2="20"/><line x1="6" y1="26" x2="30" y2="26"/></g>`
  }[k];
  return `<svg viewBox="0 0 36 38" aria-hidden="true">${body}</svg>`;
}
const sunIcon = up => `<svg viewBox="0 0 36 38" aria-hidden="true"><path d="M6 26h24" style="stroke:var(--ic-line)" stroke-width="2" stroke-linecap="round"/><path d="M11 26a7 7 0 0 1 14 0" fill="#f2c57d"/><path d="M18 ${up ? "15l-3 3M18 15l3 3M18 15v-6" : "9l-3-3M18 9l3-3M18 9v6"}" stroke="#d39a3e" stroke-width="2" stroke-linecap="round" fill="none"/></svg>`;

// ---------- data loading ----------
async function load() {
  const place = state.place;
  let fc = null;
  if (state.api) {
    try { fc = await fetchReal(state.api, place); state.note = `Live · WeatherNext 3${fc.init ? " · run " + new Date(fc.init).toISOString().slice(11, 16) + " UTC" : ""}`; }
    catch (e) { state.note = "Server unreachable, showing sample data"; }
  }
  if (!fc) { fc = sample(place); if (!state.api) state.note = "Sample data · Connect server"; }
  state.fc = fc;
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
  const light = sunAltitude(new Date(nowT), place.lat, place.lon) > -0.8;
  document.documentElement.classList.toggle("light", light);
  document.querySelector("meta[name=theme-color]").setAttribute("content", light ? "#b9cbd4" : "#1b2330");
  const k0 = condition(now);
  const D = daily(place, H);

  // header
  const [t1, t2] = tempColors(now.temp);
  $("temp").style.setProperty("--t1", t1); $("temp").style.setProperty("--t2", t2);
  $("locName").textContent = placeName(place) + (same(place, state.user) ? " · You" : "");
  $("cond").textContent = LABEL[k0][night(now) ? 1 : 0];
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

  // 15 days
  const gMin = Math.min(...D.map(d => d.lo10)), gMax = Math.max(...D.map(d => d.hi90));
  const pos = v => ((v - gMin) / (gMax - gMin || 1) * 100).toFixed(2) + "%";
  const wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
  $("days").innerHTML = D.map((d, i) => {
    const [c1] = tempColors(d.lo), [, c2] = tempColors(d.hi);

    return `<button class="day" aria-pressed="false" aria-label="Show hours for ${i === 0 ? "today" : full.format(new Date(d.date))}">
      <span class="d">${i === 0 ? "Today" : wd.format(new Date(d.date))}</span>${icon(d.cond, false)}
      <span class="pp">${d.pop >= 15 ? d.pop + "%" : ""}</span><span class="lo">${T(d.lo)}°</span>
      <span class="range"><span class="sp" style="left:${pos(d.lo10)};right:calc(100% - ${pos(d.hi90)})"></span><span class="co" style="left:${pos(d.lo)};right:calc(100% - ${pos(d.hi)});background:linear-gradient(90deg,${c1},${c2})"></span>${i === 0 ? `<span class="dot" style="left:${pos(clamp(now.temp, d.lo, d.hi))}"></span>` : ""}</span>
      <span class="hi">${T(d.hi)}°</span>
    </button>`;
  }).join("");
  document.querySelectorAll(".day").forEach((b, i) => b.onclick = () => selectDay(state.day === i ? 0 : i));
  renderHours(); // after the day list exists, so the selected day is highlighted

  $("srcBtn").textContent = state.note;

  // background scene follows the real sun + weather
  const sAlt = sunAltitude(new Date(), place.lat, place.lon), rh = humidity(now);
  const snowing = k0 === "snow", recentSnow = H.slice(0, 6).some(h => condition(h) === "snow");
  scene.set({
    alt: sAlt, cloud: now.cloud, rain: now.rain, snow: snowing, wind: now.wind, temp: now.temp,
    fog: clamp(k0 === "fog" ? 0.95 : (rh - 70) / 30 * 0.6 + (now.rain > 0 ? 0.3 : 0) + (sAlt > -6 && sAlt < 8 ? 0.15 : 0), 0.1, 1),
    season: season(place.lat), snowGround: now.temp < -1 || snowing || recentSnow || (season(place.lat) === "winter" && now.temp < 1),
    seed: Math.round(place.lat * 10 + place.lon * 3)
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
  document.querySelectorAll(".day").forEach((b, i) => { b.classList.toggle("sel", i === di); b.setAttribute("aria-pressed", i === di); });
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
    const max = Math.max(1, ...R.map(h => h.rain90));
    const amt = mm => state.unit === "C" ? (mm < 0.05 ? "0" : mm.toFixed(1)) : (mm / 25.4 < 0.005 ? "0" : (mm / 25.4).toFixed(2));
    R.forEach((h, i) => {
      const c = chanceOf(h);
      items.push(`<div class="hr ${i === 0 && di === 0 ? "now" : ""}">${lbl(h, i)}
        <span class="col"><i class="wet" style="height:${Math.max(2, h.rain90 / max * 100).toFixed(1)}%"></i><i style="height:${(c ? Math.max(4, h.rain / max * 100) : 0).toFixed(1)}%;opacity:${(0.45 + c / 180).toFixed(2)}"></i></span>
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
const mini = lazyGlobe(() => createEarth($("miniEarth"), { mini: true, dotSize: 0.022, isActive: () => !isOpen(), autoSpin: () => !eeAtHome, spinSpeed: 3, dof: document.querySelector("#earthBtn .dof") }));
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
    if (sOk && (selName._x == null || Math.abs(selName._x - s.x) > 0.4 || Math.abs(selName._y - s.y) > 0.4)) { selName._x = s.x; selName._y = s.y; selName.style.transform = `translate(${(s.x + 10 * ls).toFixed(1)}px,${s.y.toFixed(1)}px) translateY(-50%)`; }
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
  show(sample(pl));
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
  scene.pause(true); // the page behind is frozen under the blur, so only the Earth is drawing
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
  const v = prompt("Paste your WeatherNext 3 server URL (leave empty for sample data):", state.api || "https://");
  if (v === null) return;
  state.api = v.trim() === "https://" ? "" : v.trim(); store.set("gw_api", state.api); load();
};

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

// film grain texture
(() => {
  const c = document.createElement("canvas"); c.width = c.height = 160; const x = c.getContext("2d"), d = x.createImageData(160, 160);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); $("grain").style.backgroundImage = `url(${c.toDataURL()})`;
})();

// performance guard: if frames get slow with refraction on, fall back to frosted glass
(() => {
  let n = 0, t0 = 0, prev = 0;
  const tick = now => { if (prev) { n++; if (!t0) t0 = now; } prev = now; if (now - t0 < 3000 || !t0) return requestAnimationFrame(tick); if ((now - t0) / n > 30) glass.disable(); };
  setTimeout(() => requestAnimationFrame(tick), 1500);
})();

load();
setInterval(load, 10 * 60000);   // refresh forecast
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



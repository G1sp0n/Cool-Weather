// Cinematic landscape that follows the real sun and weather: sky, clouds, forest, plain,
// an abandoned wooden house, fog, rain/snow. Static layers are pre-rendered; only
// clouds, fog and precipitation move, so it stays smooth on phones.
const mix = (a, b, t) => a + (b - a) * t;
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const cl01 = v => Math.max(0, Math.min(1, v));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const SKY = [ // sun altitude → [zenith, horizon]
  [-18, [6, 10, 22], [16, 24, 42]],
  [-9, [16, 28, 56], [58, 70, 100]],
  [-3, [40, 62, 104], [206, 132, 98]],
  [2, [84, 118, 164], [240, 178, 122]],
  [10, [56, 122, 204], [156, 198, 236]],   // clear day: deep saturated blue, paler toward the horizon
  [40, [34, 102, 196], [124, 180, 232]]
];
function skyAt(alt) {
  if (alt <= SKY[0][0]) return [SKY[0][1], SKY[0][2]];
  for (let i = 1; i < SKY.length; i++) if (alt <= SKY[i][0]) {
    const t = (alt - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
    return [mixc(SKY[i - 1][1], SKY[i][1], t), mixc(SKY[i - 1][2], SKY[i][2], t)];
  }
  return [SKY[SKY.length - 1][1], SKY[SKY.length - 1][2]];
}

const SKY_ONLY = true; // landscape (forest, plain, house, ground fog) switched off for now; the sky still follows the real sun and weather
export function createScene(canvas) {
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, dpr = 1, P = null;
  let st = { alt: 10, cloud: 0.5, rain: 0, snow: false, fog: 0.2, wind: 3, temp: 5, season: "autumn", snowGround: false, seed: 7 };
  const L = {}; // layers
  let parts = [], cloudX = 0, farX = 0, fogX = 0, last = 0;

  const layer = (w, h) => { const c = document.createElement("canvas"); c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr); const x = c.getContext("2d"); x.scale(dpr, dpr); return [c, x]; };

  function palette() {
    const { alt, cloud, rain } = st;
    let [top, hor] = skyAt(alt);
    const light = cl01((alt + 12) / 22) * 0.92 + 0.08;
    const oc = cl01((cloud - 0.35) / 0.55) * 0.92;
    const grey = mul([148, 156, 162], light * (rain > 0 ? 0.82 : 1)), greyH = mul([196, 198, 196], light * (rain > 0 ? 0.85 : 1));
    top = mixc(top, grey, oc); hor = mixc(hor, greyH, oc);
    const wet = cl01(rain / 2.5) * oc;                                   // rain: lower, darker, slightly blue-grey deck
    top = mixc(top, mul([92, 104, 118], light), wet * 0.6); hor = mixc(hor, mul([150, 160, 170], light), wet * 0.45);
    const fogK = cl01((st.fog - 0.6) / 0.35);                            // fog: the whole sky goes milky and flat
    const milk = mul([146, 150, 154], 0.3 + 0.7 * light);                // dark grey, not white
    top = mixc(top, mixc(milk, top, 0.25), fogK * 0.85); hor = mixc(hor, milk, fogK * 0.95);
    const warm = cl01(1 - Math.abs(alt - 3) / 9) * (1 - oc);
    const ground = st.snowGround ? [222, 228, 234]
      : { winter: [112, 104, 88], spring: [104, 126, 70], summer: [92, 118, 58], autumn: [140, 118, 80] }[st.season];
    const spruce = st.snowGround ? [52, 66, 64] : [30, 44, 38];
    const lightK = 0.18 + 0.82 * light;
    return { top, hor, light, oc: Math.max(oc, fogK * 0.8), warm: warm * (1 - fogK), lightK, fogK, wet,
      ground: mixc(mul(ground, lightK), [235, 170, 110], warm * 0.18),
      spruce: mul(spruce, 0.55 + 0.45 * lightK), wood: mul([66, 52, 42], lightK) };
  }

  function ridge(r, base, amp) {
    const ph = [r() * 9, r() * 9, r() * 9];
    return x => base + amp * (0.5 * Math.sin(x / W * 5 + ph[0]) + 0.3 * Math.sin(x / W * 13 + ph[1]) + 0.2 * Math.sin(x / W * 31 + ph[2]));
  }

  function spruce(c, x, yb, h, r) {
    const w = h * 0.27, tiers = 8, pts = [];
    for (let i = 1; i <= tiers; i++) {
      const ty = yb - h + h * (i / tiers) * 0.94, tw = w * Math.pow(i / tiers, 0.9) * (0.85 + r() * 0.3);
      pts.push([tw, ty]);
    }
    c.beginPath(); c.moveTo(x, yb - h);
    pts.forEach(([tw, ty]) => { c.lineTo(x + tw, ty); c.lineTo(x + tw * 0.4, ty - h * 0.025); });
    c.lineTo(x + w * 0.07, yb); c.lineTo(x - w * 0.07, yb);
    for (let i = pts.length - 1; i >= 0; i--) { const [tw, ty] = pts[i]; c.lineTo(x - tw * 0.4, ty - h * 0.025); c.lineTo(x - tw, ty); }
    c.closePath(); c.fill();
  }

  function forest(c, r, f, minH, maxH, color, hazeCol, haze, density) {
    c.fillStyle = css(mixc(color, hazeCol, haze));
    c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 6) c.lineTo(x, f(x)); c.lineTo(W, H); c.fill();
    for (let x = -10; x < W + 10;) {
      const h = mix(minH, maxH, Math.pow(r(), 1.4));
      spruce(c, x, f(x) + h * 0.06, h, r);
      x += h * (0.1 + r() * density);
    }
  }

  function buildBack() {
    const [c, x] = L.back = layer(W, H);
    const g = x.createLinearGradient(0, 0, 0, H * (SKY_ONLY ? 1 : 0.7));
    g.addColorStop(0, css(P.top)); g.addColorStop(1, css(P.hor));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const r = rng(st.seed + 1);
    if (st.alt < -6 && st.cloud < 0.7) {
      const a = cl01((-st.alt - 6) / 8) * (1 - st.cloud / 0.7);
      for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${a * (0.25 + r() * 0.75)})`; const s = r() < 0.08 ? 1.6 : 0.9; x.fillRect(r() * W, r() * H * 0.55, s, s); }
      const mx = W * 0.24, my = H * 0.17, mr = Math.max(10, H * 0.018);
      const mg = x.createRadialGradient(mx, my, 0, mx, my, mr * 16); mg.addColorStop(0, `rgba(220,230,255,${0.3 * a})`); mg.addColorStop(0.35, `rgba(200,214,250,${0.1 * a})`); mg.addColorStop(1, "rgba(220,230,255,0)");
      x.fillStyle = mg; x.fillRect(0, 0, W, H); // moonlight glow only, no disc
    }
    if (st.alt > -5) {
      const sx = W * 0.7, sy = H * 0.6 - Math.max(-4, st.alt) / 55 * H * 0.5;
      const vis = 1 - P.oc * 0.85, rad = H * (0.5 + P.warm * 0.3);
      const sg = x.createRadialGradient(sx, sy, 0, sx, sy, rad);
      const sc = mixc([255, 244, 220], [255, 190, 120], P.warm);
      sg.addColorStop(0, css(sc, 0.55 * vis)); sg.addColorStop(0.12, css(sc, 0.26 * vis)); sg.addColorStop(1, css(sc, 0));
      x.fillStyle = sg; x.fillRect(0, 0, W, H);
      // (no sun disc: the sun is only a source of light, its glow and the lit clouds show where it is)
    }
  }

  // ---------- realistic clouds, cheap to run ----------
  // Rendered ONCE per weather/time change at low resolution: a periodic fractal-noise density field shaped into
  // cumulus decks (flat-ish bases, billowing tops), lit by marching a few steps toward the sun (self-shadowing),
  // with bright thin edges (silver lining) and sky-tinted undersides. The browser upscales the small texture
  // smoothly, which softens it like real vapour. Drifting is a CSS transform on the compositor: zero JS per frame.
  const TEX = 3; // 1 texture pixel = 3 CSS pixels
  const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function vnoise(x, y, per, s) { // value noise, periodic in x with period `per` lattice cells
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % per) + per) % per, x1 = (x0 + 1) % per;
    const a = hash(x0, yi, s), b = hash(x1, yi, s), c = hash(x0, yi + 1, s), d = hash(x1, yi + 1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(x, y, per, s, oct) {
    let v = 0, amp = 0.5, f = 1, n = 0;
    for (let o = 0; o < oct; o++) { v += amp * vnoise(x * f, y * f, per * f, s + o * 17); n += amp; amp *= 0.5; f *= 2; }
    return v / n;
  }
  const smooth = (a, b, v) => { const t = cl01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const h3 = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function vnoise3(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf), l = (a, b, t) => a + (b - a) * t;
    return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v),
             l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v), w);
  }
  const fbm3 = (x, y, z, o = 4) => { let a = 0, f = 1, amp = 0.5; for (let i = 0; i < o; i++) { a += vnoise3(x * f, y * f, z * f) * amp; f *= 2.03; amp *= 0.5; } return a; };
  function cloudTexture(seed, pw, ph, o) {
    // Same recipe as the Earth's clouds: seamless 3D value noise, warped by another noise so shapes swirl and
    // tear naturally, then a coverage threshold (a quantile, so there are always real gaps of clear sky) and a
    // thickness ramp from faint veil at the edge to a dense core. The strip is sampled around a cylinder,
    // so it loops left-right with no seam.
    const R = o.scale, step = (2 * Math.PI * R) / pw, off = [];
    for (let i = 0; i < 6; i++) off.push(hash(seed, i, 7) * 300 + 20);
    const N = new Float32Array(pw * ph);
    for (let y = 0; y < ph; y++) {
      const yn = y / ph, py = y * step * o.squash;
      const row = y * pw;
      for (let x = 0; x < pw; x++) {
        const th = x / pw * 2 * Math.PI, cx = Math.cos(th) * R, cz = Math.sin(th) * R;
        const qx = fbm3(cx * 0.55 + off[0], py * 0.55 + off[1], cz * 0.55 + off[2], 3), qy = fbm3(cx * 0.55 + off[3], py * 0.55 + off[4], cz * 0.55 + off[5], 3);
        const n = fbm3(cx + qx * 1.7 + off[1], py + qy * 1.7 + off[2], cz + qx * 0.8 + off[3], 5) + 0.1 * vnoise3(cx * 6 + off[4], py * 6 + qy * 2, cz * 6 + off[5]);
        // grouping: a very large, slow noise decides where clouds gather; the detailed noise only shapes them there
        const G = fbm3(cx * 0.2 + off[5], py * 0.2 + off[0], cz * 0.2 + off[4], 2); // lower frequency = bigger groups
        N[row + x] = n * 0.5 + G * 1.0;
      }
    }
    // shape: the Earth-cloud rule. Each row keeps only its densest share of the noise (a quantile), and that share
    // swells from nothing at the top of the layer to a peak and back to nothing at the bottom, so clouds taper
    // into natural rounded shapes with real gaps of sky (no straight edges, no endless band)
    const THR = new Float32Array(ph), SPAN = new Float32Array(ph), tmp = new Float32Array(pw), mid = o.top + (o.bottom - o.top) * 0.55;
    for (let y = 0; y < ph; y++) {
      const yn = y / ph, bell = smooth(o.top, mid, yn) * (1 - smooth(mid, o.bottom, yn)), cv = o.cov * Math.pow(bell, 0.7);
      if (cv < 0.004) { THR[y] = 9; SPAN[y] = 1; continue; }
      for (let x = 0; x < pw; x++) tmp[x] = N[y * pw + x];
      tmp.sort(); THR[y] = tmp[Math.floor((1 - cv) * (pw - 1))]; SPAN[y] = Math.max(0.05, tmp[pw - 1] - THR[y]);
    }
    const dens = new Float32Array(pw * ph), A = new Float32Array(pw * ph);
    for (let i = 0; i < N.length; i++) {
      const y = (i / pw) | 0, v = N[i] - THR[y], edge = cl01((v + 0.02) / 0.05), core = cl01(v / (SPAN[y] * 0.7));
      A[i] = edge * edge * (0.2 + 0.8 * Math.pow(core, 0.8)); dens[i] = core;
    }
    const c = document.createElement("canvas"); c.width = pw * 2; c.height = ph;
    const x2 = c.getContext("2d"), img = x2.createImageData(pw, ph), px = img.data;
    const at = (x, y) => y < 0 || y >= ph ? 0 : dens[y * pw + (((x % pw) + pw) % pw)];
    const [lx, ly] = o.sunDir, steps = 5, stepLen = Math.max(1, ph / 60);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const i = y * pw + x, a = A[i], j = i * 4;
      if (a <= 0.003) { px[j + 3] = 0; continue; }
      let tau = 0; for (let s = 1; s <= steps; s++) tau += at(Math.round(x + lx * s * stepLen), Math.round(y + ly * s * stepLen));
      const sunT = Math.exp(-tau * o.absorb);                                   // self-shadowing toward the sun
      let depth = 0; for (let s = 1; s <= 3; s++) depth += at(x, y - s * Math.round(stepLen * 3));
      const k = cl01(Math.pow(sunT, 0.65) * 0.78 + (1 - depth / 3) * 0.3);      // lit tops, blue-grey bellies
      const rim = (1 - dens[i]) * sunT * 0.18;                                    // bright thin veil at the edges
      for (let ch = 0; ch < 3; ch++) px[j + ch] = Math.min(255, o.shade[ch] + (o.lit[ch] - o.shade[ch]) * k + 255 * rim);
      px[j + 3] = 255 * o.alpha * a;
    }
    x2.putImageData(img, 0, 0); x2.drawImage(c, 0, 0, pw, ph, pw, 0, pw, ph); // second copy so the CSS loop is seamless
    return c;
  }
  // DOM layers above the sky canvas; they scroll away with the top of the page
  const host = document.createElement("div"); host.className = "sky-clouds"; host.setAttribute("aria-hidden", "true");
  canvas.after(host);
  // rain / snow get their own see-through canvas ABOVE the clouds (they used to be drawn under them, so day rain vanished)
  const pc = document.createElement("canvas"); pc.className = "sky-parts"; pc.style.cssText = "position:absolute;left:0;top:0;width:100%;pointer-events:none;filter:blur(.6px);will-change:transform"; let pdpr = 1; pc.setAttribute("aria-hidden", "true"); host.after(pc);
  const px = pc.getContext("2d");
  const styleEl = document.createElement("style");
  styleEl.textContent = `.sky-clouds{position:absolute;left:0;top:0;width:100%;overflow:hidden;pointer-events:none;z-index:0;
    -webkit-mask:linear-gradient(180deg,#000 72%,transparent);mask:linear-gradient(180deg,#000 72%,transparent)}
    .sky-clouds canvas{position:absolute;left:0;top:0;will-change:transform;animation:skydrift linear infinite}
    .sky-clouds.paused canvas{animation-play-state:paused}
    .sky-parts{position:absolute;left:0;top:0;width:100%;pointer-events:none;z-index:0;-webkit-mask:linear-gradient(180deg,#000 60%,transparent);mask:linear-gradient(180deg,#000 60%,transparent)}
    @keyframes skydrift{to{transform:translate3d(-50%,0,0)}}
    @media(prefers-reduced-motion:reduce){.sky-clouds canvas{animation:none}}`;
  document.head.appendChild(styleEl);
  // the drift only runs while the sky is on screen (and nothing covers it), so scrolling the rest of the page is free
  let skyVisible = true;
  const applyPlay = () => { host.classList.toggle("paused", !skyVisible || paused); };
  new IntersectionObserver(es => { skyVisible = es[0].isIntersecting; applyPlay(); }).observe(host);

  let cloudGen = 0;
  function buildClouds() {
    host.innerHTML = "";
    const hh = Math.round(H * 0.78); host.style.height = hh + "px";
    const k = st.cloud, night = cl01((-st.alt - 2) / 8), dayL = P.light, day = 1 - night;
    // the light source: the sun by day, the moon at night (same spots the sky glow uses). Clouds are shaded
    // toward it, and a soft screen-blended glow brightens whatever drifts close to it.
    const lightX = night > 0.5 ? 0.24 : 0.7, lightY = night > 0.5 ? 0.17 : (0.6 - Math.max(-4, st.alt) / 55 * 0.5);
    const sunDir = (() => { const dx = (lightX - 0.5) * 0.9, dy = Math.min(-0.35, (lightY - 0.55) * 1.4); const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; })();
    // sunny day: pure white tops, cool blue-grey undersides picked up from the sky.  night: dim, moonlit slate.
    const litDay = mixc([255, 255, 255], [255, 214, 172], P.warm * 0.7), shadeDay = mixc(mixc([170, 188, 212], P.top, 0.25), [190, 150, 140], P.warm * 0.4);
    const litNight = [118, 130, 156], shadeNight = mixc([36, 44, 62], P.top, 0.3);
    const grey = cl01((k - 0.7) / 0.25); // overcast turns everything greyer
    let lit = mixc(mixc(litNight, litDay, day), [214, 218, 224], grey * 0.6).map(v => v * (0.55 + 0.45 * Math.max(dayL, night)));
    let shade = mixc(mixc(shadeNight, shadeDay, day), [120, 128, 140], grey * 0.7);
    if (P.wet > 0) { shade = mixc(shade, mul([70, 78, 92], 0.4 + 0.6 * dayL), P.wet * 0.75); lit = mixc(lit, mul([178, 184, 192], 0.4 + 0.6 * dayL), P.wet * 0.5); } // rain: dark, heavy undersides
    if (P.fogK > 0) { const m = mul([168, 172, 176], 0.3 + 0.7 * dayL); lit = mixc(lit, m, P.fogK); shade = mixc(shade, mul(m, 0.72), P.fogK); } // fog: soft grey grain
    document.documentElement.style.setProperty("--cloud-lit", css(lit)); document.documentElement.style.setProperty("--cloud-shade", css(shade)); dispatchEvent(new Event("skychange")); // shared with the blob so it matches the clouds
    const W2 = Math.max(W, 360), kWide = Math.max(1, W2 / 1300); // wide screens: coarser texture pixels (same cost), never stretched
    const nightA = 1 - night * 0.35;
    const fogL = P.fogK, wetL = P.wet;
    const layers = fogL > 0.5 ? [ // fog: no clouds, one even sheet of fine grey noise drifting very slowly
      { scale: 2.2, squash: 1.1, top: 0.0, bottom: 1.0, cov: 0.98, absorb: 0.2, alpha: 0.6, speed: 0.15, haze: 0.55, res: 2 }
    ] : [ // far → near; each is a band of the sky. Higher = smaller, flatter, hazier, slower (perspective)
      { scale: 9, squash: 1.9, top: 0.0, bottom: 0.36, cov: 0.22 + k * 0.5, absorb: 0.9, alpha: 0.85 * nightA, speed: 0.35, haze: 0.22, res: 2 },
      { scale: 5.5, squash: 1.6, top: 0.12, bottom: 0.64, cov: 0.24 + k * 0.5, absorb: 1.0, alpha: 0.95 * nightA, speed: 0.6, haze: 0.08, res: 2 },
      { scale: 3.2, squash: 1.4, top: 0.38, bottom: 1.0, cov: 0.26 + k * 0.5, absorb: 1.1 + wetL * 0.6, alpha: 1 * nightA, speed: 1 + wetL * 0.4, haze: 0, res: 2 }
    ];
    const gen = ++cloudGen; // a newer weather update cancels layers still being built
    layers.forEach((o, i) => setTimeout(() => { // one layer per task, so building never freezes the page
      if (gen !== cloudGen) return;
      const res = o.res * kWide, pw = Math.ceil(W2 * 1.6 / res), ph = Math.ceil(hh / res);
      const tex = cloudTexture(st.seed * 7 + i * 31, pw, ph, { ...o, sunDir, lit: mixc(lit, P.top, o.haze), shade: mixc(shade, P.top, o.haze) });
      tex.style.width = (pw * 2 * res) + "px"; tex.style.height = (ph * res) + "px"; // same scale both ways = no stretching
      { const dur = (pw * res) / ((4 + st.wind * 1.6) * o.speed); tex.style.animationDuration = dur.toFixed(1) + "s"; const fps = Math.max(8, Math.min(30, (pw * res) / dur / 0.6)); tex.style.animationTimingFunction = `steps(${Math.max(1, Math.round(dur * fps))})`; } /* clouds move in 30 steps a second */
      tex.style.animationDelay = (-Math.random() * 300).toFixed(1) + "s";
      tex.style.opacity = "0"; tex.style.transition = "opacity .8s"; host.appendChild(tex); requestAnimationFrame(() => { tex.style.opacity = ""; });
    }, 40 + i * 60));
    // glow from the light source over the clouds (screen blend: lifts the clouds near it, barely touches empty sky)
    const glowEl = document.createElement("div"), lx = (lightX * 100).toFixed(1), ly = (lightY * H / hh * 100).toFixed(1);
    const gc = night > 0.5 ? [190, 205, 240] : mixc([255, 246, 228], [255, 196, 130], P.warm);
    const ga = (night > 0.5 ? 0.22 : 0.42) * (1 - P.oc * 0.7) * (st.alt > -5 || night > 0.5 ? 1 : 0.2) * (1 - P.fogK * 0.2) * (1 - P.wet * 0.6); // rain hides the light source; in fog it glows through as a soft patch
    glowEl.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:2;` + // plain transparency (blend modes were costly over the drifting clouds)
      `background:radial-gradient(ellipse 55% 60% at ${lx}% ${ly}%,${css(gc, ga)},${css(gc, ga * 0.35)} 35%,transparent 72%)`;
    setTimeout(() => { if (gen === cloudGen) host.appendChild(glowEl); }, 40 + layers.length * 60);
    host.style.background = grey > 0 ? `linear-gradient(180deg,${css(shade, grey * 0.8)},transparent)` : "none"; // overcast deck
    if (P.fogK > 0.05) { // fog: a milky veil that thickens toward the ground, plus a low bank that drifts across
      const mc = mul(P.hor, 0.92), f = P.fogK * 0.6; // a light grey haze toward the ground, kept subtle
      const veil = document.createElement("div");
      veil.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:3;background:linear-gradient(180deg,${css(mc, (0.18 * f).toFixed(2))} 0%,${css(mc, (0.5 * f).toFixed(2))} 55%,${css(mc, (0.78 * f).toFixed(2))} 100%)`;
      setTimeout(() => { if (gen === cloudGen) host.appendChild(veil); }, 40 + layers.length * 60);
    }
    if (P.wet > 0.05) { // rain: a grey curtain hanging under the cloud base
      const c = mul(shade, 0.9), rgbS = `${c.map(Math.round).join(",")}`;
      const curtain = document.createElement("div");
      curtain.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:3;background:linear-gradient(180deg,transparent 18%,rgba(${rgbS},${(0.34 * P.wet).toFixed(2)}) 52%,rgba(${rgbS},${(0.2 * P.wet).toFixed(2)}) 100%)`;
      setTimeout(() => { if (gen === cloudGen) host.appendChild(curtain); }, 40 + layers.length * 60);
    }
  }

  function buildFront() {
    const [c, x] = L.front = layer(W, H);
    const r = rng(st.seed + 3), sc = Math.max(0.6, H / 900);
    const haze = P.hor, fogK = st.fog * 0.25;
    // far smooth hills
    const f0 = ridge(r, H * 0.585, H * 0.035);
    x.fillStyle = css(mixc(P.spruce, haze, 0.8 + fogK * 0.5));
    x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 6) x.lineTo(i, f0(i)); x.lineTo(W, H); x.fill();
    // far treeline
    forest(x, r, ridge(r, H * 0.62, H * 0.012), 8 * sc, 20 * sc, P.spruce, haze, 0.62 + fogK, 0.5);
    // mid forest
    forest(x, r, ridge(r, H * 0.655, H * 0.018), 24 * sc, 66 * sc, P.spruce, haze, 0.34 + fogK, 0.7);
    // plain
    const top = H * 0.668;
    const g = x.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, css(mixc(P.ground, haze, 0.45))); g.addColorStop(0.35, css(P.ground)); g.addColorStop(1, css(mul(P.ground, 0.62)));
    x.fillStyle = g; x.beginPath(); x.moveTo(0, H);
    for (let i = 0; i <= W; i += 8) x.lineTo(i, top + Math.sin(i / W * 4 + 1) * H * 0.004);
    x.lineTo(W, H); x.fill();
    // dirt track to the house
    x.strokeStyle = css(mul(P.ground, st.snowGround ? 0.92 : 0.78), 0.8); x.lineWidth = 2 * sc; x.lineCap = "round";
    x.beginPath(); x.moveTo(W * 0.42, H); x.bezierCurveTo(W * 0.5, H * 0.85, W * 0.62, H * 0.75, W * 0.69, H * 0.705); x.stroke();
    x.beginPath(); x.moveTo(W * 0.5, H); x.bezierCurveTo(W * 0.57, H * 0.85, W * 0.65, H * 0.75, W * 0.705, H * 0.705); x.stroke();
    // grass strokes with perspective
    const gN = Math.round(W * H / 380);
    for (let i = 0; i < gN; i++) {
      const yy = top + Math.pow(r(), 0.55) * (H - top), d = (yy - top) / (H - top);
      const len = (2 + d * 16) * sc * (0.5 + r()), xx = r() * W, lean = (r() - 0.5) * len * 0.6 + st.wind * 0.3 * d;
      const k = 0.55 + r() * 0.6;
      x.strokeStyle = css(st.snowGround ? mul([200, 206, 212], (0.7 + r() * 0.3) * P.lightK) : mixc(mul(P.ground, k), haze, (1 - d) * 0.35), 0.5 + d * 0.4);
      x.lineWidth = 0.6 + d * 1.2; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + lean, yy - len); x.stroke();
    }
    // utility poles receding
    const poles = [[0.08, 0.97, 1], [0.27, 0.8, 0.62], [0.42, 0.735, 0.38], [0.53, 0.705, 0.24], [0.6, 0.69, 0.16]];
    const pc = P.wood, pts = [];
    poles.forEach(([px, py, s]) => {
      const X = W * px, Y = H * py, ph = H * 0.24 * s;
      x.strokeStyle = css(mixc(pc, haze, (1 - s) * 0.6)); x.lineWidth = Math.max(1, 5 * s * sc);
      x.beginPath(); x.moveTo(X, Y); x.lineTo(X + ph * 0.02, Y - ph); x.stroke();
      x.lineWidth = Math.max(1, 3 * s * sc); x.beginPath(); x.moveTo(X - ph * 0.12, Y - ph * 0.9); x.lineTo(X + ph * 0.16, Y - ph * 0.92); x.stroke();
      pts.push([X + ph * 0.02, Y - ph * 0.9]);
    });
    x.strokeStyle = css(mixc(pc, haze, 0.3), 0.7); x.lineWidth = 0.8;
    for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo((a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 10 * sc, b[0], b[1]); x.stroke(); }
    // abandoned izba
    house(x, W * 0.7, H * 0.706, H * 0.06, haze);
    // birch cluster (bare in autumn/winter)
    for (let i = 0; i < 7; i++) birch(x, W * (0.1 + r() * 0.16), H * (0.69 + r() * 0.02), H * (0.12 + r() * 0.1), r, haze);
    // foreground spruces at the edge
    x.fillStyle = css(mul(P.spruce, 0.8));
    spruce(x, W * 0.97, H * 1.02, H * 0.62, r); spruce(x, W * 1.06, H * 1.04, H * 0.8, r); spruce(x, -W * 0.03, H * 1.05, H * 0.5, r);
    if (st.snowGround) { x.fillStyle = "rgba(235,240,245,.35)"; spruce(x, W * 0.97, H * 1.0, H * 0.6, rng(9)); }
    if (st.rain > 0 && !st.snowGround) { x.fillStyle = css(P.hor, 0.10); x.fillRect(0, top, W, H - top); }
  }

  function house(x, cx, by, s, haze) {
    const wd = mixc(P.wood, haze, 0.25), dk = mul(wd, 0.6), w = s * 1.5, h = s * 0.75;
    x.fillStyle = css(wd); x.fillRect(cx - w / 2, by - h, w, h);
    x.strokeStyle = css(dk, 0.6); x.lineWidth = 0.7;
    for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(cx - w / 2, by - h * i / 6); x.lineTo(cx + w / 2, by - h * i / 6); x.stroke(); }
    x.fillStyle = css(mul(wd, 0.75)); x.beginPath();
    x.moveTo(cx - w * 0.58, by - h); x.lineTo(cx - w * 0.04, by - h - s * 0.62); x.lineTo(cx + w * 0.07, by - h - s * 0.56); x.lineTo(cx + w * 0.58, by - h + s * 0.04); x.closePath(); x.fill();
    if (st.snowGround) { x.fillStyle = "rgba(236,240,246,.85)"; x.beginPath(); x.moveTo(cx - w * 0.58, by - h); x.lineTo(cx - w * 0.04, by - h - s * 0.62); x.lineTo(cx + w * 0.07, by - h - s * 0.56); x.lineTo(cx + w * 0.58, by - h + s * 0.04); x.lineTo(cx + w * 0.5, by - h + s * 0.02); x.lineTo(cx, by - h - s * 0.48); x.closePath(); x.fill(); }
    x.fillStyle = css(mul(dk, 0.5)); [-0.25, 0.18].forEach(o => x.fillRect(cx + w * o - s * 0.1, by - h * 0.7, s * 0.2, s * 0.26));
    x.fillStyle = css(mul(dk, 0.7)); x.fillRect(cx + w * 0.12, by - h - s * 0.55, s * 0.09, s * 0.3);
    x.strokeStyle = css(dk, 0.8); x.lineWidth = 1;
    for (let i = 0; i < 9; i++) { const fx = cx - w * 1.4 + i * s * 0.22, lean = (i % 3 - 1) * s * 0.04; x.beginPath(); x.moveTo(fx, by + s * 0.05); x.lineTo(fx + lean, by - s * 0.22); x.stroke(); }
  }

  function birch(x, bx, by, h, r, haze) {
    const trunk = mixc(mul([226, 222, 212], P.lightK), haze, 0.2);
    x.strokeStyle = css(trunk); x.lineWidth = Math.max(1.2, h * 0.025); x.lineCap = "round";
    const lean = (r() - 0.5) * h * 0.08;
    x.beginPath(); x.moveTo(bx, by); x.lineTo(bx + lean, by - h); x.stroke();
    x.strokeStyle = css(mul(trunk, 0.25), 0.8); x.lineWidth = Math.max(0.8, h * 0.012);
    for (let i = 0; i < 6; i++) { const t = 0.15 + r() * 0.75, yy = by - h * t, xx = bx + lean * t; x.beginPath(); x.moveTo(xx - h * 0.01, yy); x.lineTo(xx + h * 0.012, yy); x.stroke(); }
    const leafy = st.season === "summer" || st.season === "spring";
    x.strokeStyle = css(mixc(mul([80, 72, 64], P.lightK), haze, 0.3), 0.75); x.lineWidth = 0.7;
    for (let i = 0; i < 14; i++) {
      const t = 0.45 + r() * 0.55, yy = by - h * t, xx = bx + lean * t, dir = r() < 0.5 ? -1 : 1, l = h * (0.08 + r() * 0.14);
      x.beginPath(); x.moveTo(xx, yy); x.quadraticCurveTo(xx + dir * l * 0.6, yy - l * 0.2, xx + dir * l, yy - l * 0.7); x.stroke();
    }
    if (leafy || st.season === "autumn") {
      const lc = leafy ? [110, 140, 70] : [214, 170, 80];
      for (let i = 0; i < (leafy ? 60 : 12); i++) { x.fillStyle = css(mul(lc, P.lightK * (0.7 + r() * 0.4)), 0.7); x.beginPath(); x.arc(bx + lean * 0.8 + (r() - 0.5) * h * 0.35, by - h * (0.6 + r() * 0.4), 1.2 + r() * 1.6, 0, 7); x.fill(); }
    }
  }

  function buildFog() {
    const fw = W * 2, fh = H * 0.34;
    const [c, x] = L.fog = layer(fw, fh);
    const r = rng(st.seed + 4), col = mixc(P.hor, [255, 255, 255], 0.25 * P.light);
    for (let i = 0; i < 70; i++) {
      const px = r() * fw, py = fh * (0.35 + r() * 0.45), rx = (120 + r() * 300) * (H / 900), ry = rx * (0.12 + r() * 0.1);
      const g = x.createRadialGradient(px, py, 0, px, py, rx);
      g.addColorStop(0, css(col, 0.22)); g.addColorStop(1, css(col, 0));
      x.save(); x.translate(px, py); x.scale(1, ry / rx); x.translate(-px, -py);
      x.fillStyle = g; x.beginPath(); x.arc(px, py, rx, 0, 7); x.fill(); x.restore();
    }
  }

  function buildParts() {
    const r = rng(st.seed + 5);
    const n = st.snow ? Math.round(120 + Math.min(1, st.rain / 2) * 260) : st.rain > 0.05 ? Math.round(Math.min(520, 60 + st.rain * 120)) : 0;
    parts = Array.from({ length: n }, () => ({ x: r() * W, y: r() * H, z: 0.3 + r() * 0.7, p: r() * 6.28 }));
    px.setTransform(1, 0, 0, 1, 0, 0); px.clearRect(0, 0, pc.width, pc.height); // no drops left over from the previous weather
  }

  function build() {
    if (!W) return;
    P = palette(); document.documentElement.style.setProperty("--sky-hor", css(P.hor)); document.documentElement.style.setProperty("--sky-top", css(P.top)); buildBack(); buildClouds(); if (!SKY_ONLY) { buildFront(); buildFog(); } buildParts();
    draw(0);
  }

  // the sky itself is drawn once per weather change; only the drops move
  function drawSky() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(L.back[0], 0, 0);
  }
  // rain / snow: every display frame (up to 60 fps), cleared each time; each drop is drawn as the streak
  // it would leave on film with a 1/48 s shutter (24 fps, 180°), so the motion reads smooth and cinematic
  const SHUTTER = 1 / 48;
  function drawParts(dt) {
    px.setTransform(1, 0, 0, 1, 0, 0); px.clearRect(0, 0, pc.width, pc.height);
    if (!parts.length) return;
    px.setTransform(pdpr, 0, 0, pdpr, 0, 0); px.lineCap = "round";
    const dayL = P.light, lc = mixc(mixc(P.hor, [255, 255, 255], 0.75), [232, 242, 255], 0.5); // bright drops, like Apple's, to stand off dark clouds
    if (st.snow) {
      px.strokeStyle = css([250, 252, 255], 0.9);
      for (const q of parts) {
        const vy = 30 + q.z * 60, vx = st.wind * 6 * q.z + Math.cos(q.p + q.y / 40) * 10;
        q.y += dt * vy; q.x += dt * vx; if (q.y > H) { q.y = -4; q.x = Math.random() * W; } if (q.x > W) q.x -= W; if (q.x < 0) q.x += W;
        px.lineWidth = 1.8 + q.z * 4.2; px.beginPath(); px.moveTo(q.x, q.y); px.lineTo(q.x - vx * SHUTTER, q.y - vy * SHUTTER - 0.01); px.stroke();
      }
    } else {
      const ang = Math.min(0.5, st.wind * 0.04);
      for (const q of parts) { const sp = 700 + q.z * 600; q.y += dt * sp; q.x += dt * sp * ang; if (q.y > H) { q.y = -40; q.x = Math.random() * W; } if (q.x > W) q.x -= W; }
      for (const [far, a, w] of [[true, 0.34 + dayL * 0.12, 1.1], [false, 0.62 + dayL * 0.2, 1.7]]) { // far drops thinner and fainter, near ones brighter
        px.strokeStyle = css(lc, a); px.lineWidth = w; px.beginPath();
        for (const q of parts) { if ((q.z < 0.6) !== far) continue; const l = (700 + q.z * 600) * SHUTTER; px.moveTo(q.x, q.y); px.lineTo(q.x - l * ang, q.y - l); }
        px.stroke();
      }
    }
  }
  function draw(dt) { drawSky(); drawParts(dt); }

  function loop(now) {
    if (!parts.length || document.hidden || reduce || paused || scrollY > H) { last = now; setTimeout(() => requestAnimationFrame(loop), 250); return; } // nothing moves unless it rains or snows
    requestAnimationFrame(loop);
    if (now - last < 15) return; // display rate, capped at 60 fps (120 Hz phones don't need more)
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    drawParts(dt);
  }
  function resize() {
    const w = innerWidth, h = Math.max(innerHeight, document.documentElement.clientHeight);
    if (W && Math.abs(w - W) < 2 && Math.abs(h - H) < H * 0.25) return; // height-only changes (the phone toolbar sliding while you scroll) never rebuild the sky: that rebuild was the flicker
    W = w; H = h; dpr = Math.min(1.5, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    pdpr = Math.min(1, devicePixelRatio || 1); pc.width = Math.round(W * pdpr); pc.height = Math.round(H * pdpr); pc.style.height = H + "px";
    build();
  }
  let rt; addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(resize, 150); });
  resize(); requestAnimationFrame(loop);

  let key = "", paused = false;
  return { pause(p, hide) { paused = p; host.style.visibility = p && hide ? "hidden" : ""; applyPlay(); }, /* pause = clouds freeze in place; hide only when asked */ set(s) { const n = { ...st, ...s }; const k = JSON.stringify(n, (q, v) => typeof v === "number" ? Math.round(v * 10) / 10 : v); if (k === key) return; key = k; st = n; build(); }, colors: () => P };
}

// Liquid glass: bends the background at each tile's rounded edge (Chromium browsers),
// frosted fallback everywhere else (Safari / iPhone).
const NS = "http://www.w3.org/2000/svg";
const defs = document.getElementById("lgDefs");
let uid = 0;

export const refractionSupported = (() => {
  const brands = navigator.userAgentData?.brands || [];
  return brands.some(b => /Chromium/.test(b.brand));
})();

// Convex squircle bezel profile, sampled toward the centre near the rim.
function makeMap(w, h, r, bezel) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(w, h), d = img.data;
  const hw = w / 2, hh = h / 2, ir = Math.min(r, hw, hh);
  const sdf = (x, y) => {
    const qx = Math.abs(x - hw) - (hw - ir), qy = Math.abs(y - hh) - (hh - ir);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - ir;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inset = -sdf(x + .5, y + .5);
      let dx = 0, dy = 0;
      if (inset > 0 && inset < bezel) {
        const nx = sdf(x + 1.5, y + .5) - sdf(x - .5, y + .5);
        const ny = sdf(x + .5, y + 1.5) - sdf(x + .5, y - .5);
        const len = Math.hypot(nx, ny) || 1;
        const t = 1 - inset / bezel;
        const s = Math.pow(1 - Math.pow(1 - t, 4), .25) * t; // squircle-ish falloff
        dx = -nx / len * s; dy = -ny / len * s;
      }
      d[i] = 128 + dx * 127; d[i + 1] = 128 + dy * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function buildFilter(id, w, h, href, scale, chroma) {
  const f = document.createElementNS(NS, "filter");
  f.setAttribute("id", id);
  f.setAttribute("x", "0"); f.setAttribute("y", "0");
  f.setAttribute("width", "100%"); f.setAttribute("height", "100%");
  f.setAttribute("color-interpolation-filters", "sRGB");
  const img = `<feImage href="${href}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>`;
  if (!chroma) {
    f.innerHTML = img + `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>`;
  } else {
    // slight colour split at the rim, like real thick glass
    const pass = (s, m, n) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${s}" xChannelSelector="R" yChannelSelector="G" result="d${n}"/>
      <feColorMatrix in="d${n}" type="matrix" values="${m}" result="c${n}"/>`;
    f.innerHTML = img +
      pass(scale * 1.06, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0", "r") +
      pass(scale, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0", "g") +
      pass(scale * 0.94, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0", "b") +
      `<feBlend in="cr" in2="cg" mode="screen" result="rg"/><feBlend in="rg" in2="cb" mode="screen"/>`;
  }
  return f;
}

function apply(el) {
  const rect = el.getBoundingClientRect();
  const w = Math.round(rect.width), h = Math.round(rect.height);
  if (w < 8 || h < 8) return;
  if (el._lgSize === w + "x" + h) return;
  el._lgSize = w + "x" + h;
  const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 28;
  const strong = el.dataset.glass === "strong";
  const bezel = Math.min(strong ? 34 : 26, Math.min(w, h) / 2.2);
  const id = el._lgId || (el._lgId = "lg" + (++uid));
  document.getElementById(id)?.remove();
  defs.appendChild(buildFilter(id, w, h, makeMap(w, h, r, bezel), strong ? 70 : 52, strong));
  el.style.setProperty("--lg", `url(#${id})`);
}

export function initGlass() {
  if (!refractionSupported) return { disable() {} };
  document.documentElement.classList.add("lg-refract");
  const els = () => document.querySelectorAll(".glass.refract");
  let t;
  const ro = new ResizeObserver(entries => {
    clearTimeout(t);
    t = setTimeout(() => entries.forEach(e => apply(e.target)), 120);
  });
  els().forEach(el => { apply(el); ro.observe(el); });
  return {
    observe(el) { apply(el); ro.observe(el); },
    // performance guard: drop refraction if the device struggles
    disable() { document.documentElement.classList.remove("lg-refract"); }
  };
}

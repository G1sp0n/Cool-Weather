// Real-time Earth: procedural terrain, live sun terminator, city lights, clouds, atmosphere.
import * as THREE from "https://artifactcdn.diabrowser.engineering/ajax/libs/three.js/three.module.js";
import { subsolar } from "./data.js";

// Simplified coastlines [lon, lat]
const LAND = [
  [[-168,65],[-162,70],[-150,71],[-140,70],[-128,70],[-115,68],[-95,72],[-85,70],[-80,73],[-68,67],[-64,60],[-60,55],[-56,52],[-60,47],[-66,45],[-70,42],[-74,40],[-76,37],[-76,34],[-81,31],[-80,26],[-81,25],[-83,29],[-89,30],[-94,29.5],[-97,27],[-97,22],[-96,19],[-92,18.5],[-90,21],[-87,21],[-88,16],[-84,15],[-83,10],[-79.5,9],[-77,8],[-80,7.5],[-85,10],[-87,13],[-92,14.5],[-96,16],[-101,17.5],[-105,20],[-106,23],[-109,24],[-112,29],[-114.5,31],[-115,30],[-110,23],[-112,26],[-114,30],[-117,32.5],[-118.5,34],[-121,35],[-122.5,37.5],[-124,40],[-124.5,43],[-124,46],[-124.7,48.4],[-123,49],[-127,51],[-130,54.5],[-134,57.5],[-137,59],[-141,60],[-146,61],[-151,59.5],[-154,57.5],[-158,56.5],[-162,55],[-158,58],[-162,59.5],[-165,61],[-165,63],[-161,64.5],[-166,65.5]],
  [[-45,60],[-40,65],[-22,70],[-19,76],[-18,80],[-30,83.5],[-60,82.5],[-70,78.5],[-66,76],[-58,75],[-55,69],[-51,64]],
  [[-80,9],[-75,11],[-71,12.5],[-63,10.5],[-58,6.5],[-52,5],[-50,1],[-44,-2.5],[-35,-5.5],[-35,-9],[-39,-13.5],[-39,-18],[-41,-22],[-45,-23.5],[-48.5,-26],[-48.5,-28.5],[-53,-33.5],[-57,-36],[-57.5,-38.5],[-62,-39],[-65,-41],[-64,-43],[-67,-46],[-66,-48],[-68.5,-51],[-69,-52.5],[-71,-54],[-74,-52.5],[-75.5,-48],[-74,-44],[-73.5,-38],[-71.5,-32.5],[-71,-28],[-70.3,-18.5],[-75,-15],[-77,-12],[-79.5,-7.5],[-81,-5],[-80,-2],[-80,1],[-78.5,2.5],[-77.5,7]],
  [[-17,14.7],[-16.5,19.5],[-17,21],[-14.5,26],[-12,28.5],[-9.7,30.5],[-9.5,33],[-6,35.8],[-2,35.2],[3,36.8],[10,37.2],[11,35],[10,33.5],[15,32.3],[20,30.5],[20,32],[25,31.8],[29,31],[32,31.2],[34.5,28],[37,23],[39,19],[43,12.5],[51,12],[51,10.5],[48,5],[42,-1],[40,-5],[39.3,-8],[40.5,-11],[40.5,-15],[35,-20],[35.5,-24],[32.6,-26.5],[32.4,-28.8],[30,-31.5],[27,-33.7],[22,-34],[18.5,-34.3],[18,-31.5],[15,-27],[14.5,-22.5],[11.8,-17],[13.5,-12],[13,-8],[12,-5],[9.5,-1],[9.6,3.8],[8.5,4.5],[5.5,4.3],[2,6.3],[-2,4.8],[-7.5,4.4],[-11.5,6.9],[-13.3,9],[-15,11],[-16.8,12.5]],
  [[-9.5,37],[-8.8,42.5],[-8,43.7],[-1.5,43.4],[-1.2,46],[-4.5,47.8],[-1.5,48.7],[1.5,50.2],[3,51.3],[4.5,52.8],[7,53.6],[8.7,55.4],[8.2,57],[10.5,57.6],[10.6,56],[12.5,55.5],[12.8,54.2],[14.5,54],[18.5,54.8],[21,55.7],[21.5,57.3],[24,57.5],[23.5,59.2],[28,59.5],[30,60],[25,60.2],[21.5,60.8],[21.5,63.5],[25,65],[25.3,65.5],[22,65.8],[19,63.5],[17.5,61],[18.5,59.5],[16.5,57],[15.5,56.2],[13,55.5],[11,58.8],[8,58],[5.5,59],[5.5,62],[10,64],[14,67],[17,69],[21,70.2],[26,71],[31,70.3],[28.5,69],[33,69.2],[41,67],[36,66.5],[40,64.5],[44,66],[44,68.5],[53,68.5],[60,69.5],[60,62],[56,50],[52,46],[48,46.5],[47,43],[49,40.5],[45,40],[42,41.5],[41,43],[38,44.5],[35,45],[33,46],[30,45.5],[29.5,44],[28,41.5],[26,40.5],[26,38],[24,37.8],[23,36.5],[21.5,37],[21,39],[19.5,41.5],[19,42.5],[16,43.5],[13.5,45.5],[12.3,45],[14,42.5],[16,41.5],[18.5,40.2],[16,38],[15.6,39],[13,41.3],[11,42.5],[10,44],[8.5,44.3],[6.5,43.2],[3.3,43.3],[3.2,42],[0.8,41],[-0.5,39.5],[0,38.6],[-0.8,37.6],[-2.1,36.7],[-4.5,36.6],[-5.6,36]],
  [[60,69.5],[67,69],[72,72.8],[80,73.5],[88,75],[95,76],[104,77.7],[112,73.7],[122,73],[130,71],[140,72.5],[150,71],[160,69.5],[170,70],[180,68.5],[180,65],[175,64.5],[178,62.5],[173,61],[165,60],[163,59.8],[162,58],[163.5,56],[162,54],[160,53],[156.7,51],[156,57.5],[152,59],[143,59.5],[137,54.5],[141,52.5],[140,48],[135,43.5],[131,42.5],[129.5,40.5],[128.5,38.5],[129.5,35.5],[127,34.5],[126,37.5],[125,39.5],[121.5,39.5],[122,40.5],[119,39],[118,39.2],[119.5,37.5],[122.5,37],[120.5,36],[119,35],[120.5,33],[122,31],[122,29],[119.5,25.5],[117,23.5],[113.5,22.3],[110.5,21],[110,20],[108,21.5],[106.5,20],[105.7,18.5],[108,16],[109.3,13],[109,11.5],[106,9],[105,8.8],[104.8,10.5],[103,11],[100.7,13.5],[100,12],[99.3,10],[100.3,7],[101.5,4.3],[103.4,1.5],[104,1.3],[103.5,4],[102.2,6.2],[100.5,8.5],[98.5,8.2],[98.5,12],[97.5,16.5],[94.5,16],[94,19],[92,21.5],[89.5,21.8],[87,21.3],[86.5,20],[84,18],[80.3,15.5],[80,11.5],[79.8,10.3],[77.5,8],[76.5,9],[74.8,12.8],[73,17],[72.8,21],[70.5,20.8],[69,22.5],[67,24.8],[61.5,25.2],[57.3,25.8],[56.4,27.1],[54,26.7],[51.5,27.9],[50,30],[48,30],[48.5,28.5],[50.3,25.8],[51.5,24.2],[54,24.2],[56.3,26.2],[56.3,24.5],[59.8,22.4],[58.5,20.5],[55,17],[52,16],[48,14],[43.5,12.7],[42.7,15.5],[41,19],[38.6,22],[37,25.5],[35,28],[34.5,29.5],[33,31],[35.5,34.5],[36,36.8],[32,36.5],[30,36.3],[27.3,37],[26.5,39.5],[29,41.2],[31.5,41.2],[35,42],[38.3,40.9],[41.5,41.5],[44,42.8],[47.5,41.2],[49.5,40.3],[48.5,38.4],[49.2,37.5],[53.9,37.2],[53.5,39.5],[53,41],[54.8,41.1],[52.8,42],[51.8,45],[53,45.3],[49.4,46.5],[52,46],[56,50],[60,62]],
  [[-5.7,50.1],[1.4,51.2],[1.7,52.7],[0,53.5],[-1.5,55],[-2.1,56.5],[-1.8,57.6],[-4,58.6],[-5,58.6],[-6.2,56.8],[-5,55.8],[-4.9,54.8],[-3,53.9],[-4.6,53.3],[-4.3,52.1],[-5.2,51.7],[-3,51.4]],
  [[-10,51.6],[-6,52.2],[-6,53.5],[-5.7,55.2],[-8.2,55.2],[-10,54.2],[-9.8,53],[-10.3,51.8]],
  [[-24.5,65.5],[-22,64],[-18,63.4],[-14,64.4],[-13.5,65.3],[-15,66.3],[-18,66.2],[-22.5,66.4]],
  [[130,31.2],[131.5,31.5],[132,33.8],[135,33.6],[136.8,34.3],[139,35],[140.8,35.7],[140.6,38],[141.5,40.5],[141.2,41.4],[140,40.7],[139.8,38.5],[137,37],[135.5,35.6],[133,35.6],[131,34.4],[129.7,33.3]],
  [[140,41.5],[141.5,42.6],[143.5,42],[145.5,43.3],[144,44],[141.8,45.5],[141.5,43.5],[140,43]],
  [[113.5,-22],[114,-26.5],[115,-30],[115,-34],[118,-35],[123,-34],[126,-32.3],[131,-31.5],[134,-32.8],[136,-35],[138,-34.5],[138.5,-35.6],[140,-37.8],[143.5,-38.8],[146.3,-39],[150,-37.5],[151.2,-34],[153,-31],[153.5,-28],[153,-25],[150.5,-22.5],[149,-20.5],[146.2,-18.5],[145.5,-15],[143.5,-14],[142.5,-10.8],[141.6,-12.8],[141.5,-16.5],[139.5,-17.4],[136,-15.8],[136.8,-12.3],[132.5,-11.5],[130.2,-12.7],[129.5,-15],[127.5,-14.2],[125,-15.5],[122.5,-17],[121,-19.5],[117,-20.7]],
  [[144.6,-40.7],[148.3,-40.9],[148.2,-42.5],[147,-43.6],[145.3,-42.5]],
  [[172.7,-34.4],[174.5,-36.5],[176,-37.6],[178.5,-37.7],[177.5,-39.2],[176,-41.3],[174.6,-41.3],[175,-39.5],[173.8,-39.2],[174.6,-38],[173,-35.4]],
  [[172.6,-40.5],[174.3,-41.3],[173.5,-42.8],[171.2,-44.5],[170.7,-45.9],[169,-46.6],[166.5,-46],[168.5,-44],[171.5,-41.8]],
  [[44.2,-25],[47.1,-24.9],[49.4,-17.8],[50.4,-15.4],[49.3,-12.1],[48,-13.5],[46.3,-15.8],[44,-17],[43.3,-21.5]],
  [[95.3,5.5],[98,4],[103.8,-1.1],[106,-3.1],[105.8,-5.8],[104.5,-5.8],[101,-2.5],[98.8,0.2],[96.2,2.5]],
  [[105.6,-6.8],[110,-7],[114.5,-7.9],[114.4,-8.7],[110,-8.2],[106.5,-7.4]],
  [[109,1.8],[110,1.5],[111.5,2.8],[113,3.2],[115.5,5.5],[117,7],[119,5.2],[118,4.2],[119,1],[117.5,0],[116.5,-2],[116,-3.8],[114.5,-4],[111.5,-3],[110.2,-1.7],[109,0]],
  [[119.5,-5.5],[120.5,-2],[121,1.2],[124.8,1.5],[122,-1],[121.3,-4.5]],
  [[131,-1.5],[135,-3.3],[138,-1.7],[141,-2.6],[144.5,-4],[146,-5.6],[148,-8],[150,-10.5],[147.5,-10.2],[143,-9.2],[141,-9.1],[138,-8.4],[137.5,-5],[134,-4],[132,-2.8]],
  [[120,18.5],[122.3,18.4],[122,16],[121.5,14],[123.8,13],[124.2,12.5],[122.5,13.8],[120.5,14.5],[120,16]],
  [[122.5,7.5],[125.4,6],[126.5,7.5],[125.5,9.5],[123.5,8]],
  [[120.1,23],[121.5,25.3],[122,24.8],[120.8,22],[120.3,22.6]],
  [[79.8,8],[80.2,9.8],[81.8,7.5],[81,6],[80,6.2]],
  [[-85,22],[-82,23.2],[-77,22.3],[-74.2,20.2],[-77.5,19.9],[-80.5,22],[-84.5,21.7]],
  [[-74.5,19.8],[-69,19.9],[-68.5,18.5],[-71.5,17.6],[-74.4,18.4]],
  [[-180,-72],[-120,-74],[-90,-72],[-60,-63.5],[-58,-64.5],[-60,-70],[-30,-76],[0,-70],[30,-69.5],[60,-67],[90,-66],[120,-66.5],[150,-68.5],[170,-72]]
];
const WATER = [
  [[-95,59],[-92,57],[-87,55.5],[-82,53],[-79.5,51.5],[-78.5,56],[-77,60],[-78,62.5],[-82,63.8],[-86,66],[-90,64],[-94,61]],
  [[47,45],[51,47],[54,45.5],[53,42],[54,40],[54,37.3],[50.5,37],[49,38.5],[50,41]],
  [[28,41.6],[33,42],[38,41],[41.5,41.6],[39.5,44.5],[37,45.5],[35,45.3],[33.5,44.5],[31,46.5],[29.5,45]],
  [[-87.5,41.8],[-84.5,46],[-80.5,45],[-79.5,43.3],[-82.5,41.8],[-86,43.5]]
];

// ---------- procedural noise ----------
function hash3(x, y, z) { let h = x * 374761393 + y * 668265263 + z * 2147483647; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
           l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v), w);
}
function fbm(x, y, z, o = 4) { let a = 0, f = 1, amp = 0.5; for (let i = 0; i < o; i++) { a += vnoise(x * f, y * f, z * f) * amp; f *= 2.03; amp *= 0.5; } return a; }
const mix = (a, b, t) => a + (b - a) * t;
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

let TEX = null;
function buildTextures() {
  if (TEX) return TEX;
  const W = 1024, H = 512;
  const mc = document.createElement("canvas"); mc.width = W; mc.height = H;
  const m = mc.getContext("2d");
  const poly = (rings, fill) => { m.fillStyle = fill; rings.forEach(r => { m.beginPath(); r.forEach(([lo, la], i) => { const x = (lo + 180) / 360 * W, y = (90 - la) / 180 * H; i ? m.lineTo(x, y) : m.moveTo(x, y); }); m.closePath(); m.fill(); }); };
  m.fillStyle = "#000"; m.fillRect(0, 0, W, H);
  poly(LAND, "#fff");
  m.fillRect(0, H * (1 - 18 / 180), W, H); // antarctic interior
  poly(WATER, "#000");
  const mask = m.getImageData(0, 0, W, H).data;
  // separable box blur of mask for organic coasts
  const A = new Float32Array(W * H), B = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) A[i] = mask[i * 4] / 255;
  const R = 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let k = -R; k <= R; k++) s += A[y * W + ((x + k + W) % W)]; B[y * W + x] = s / (2 * R + 1); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let k = -R; k <= R; k++) s += B[clampI(y + k, 0, H - 1) * W + x]; A[y * W + x] = s / (2 * R + 1); }

  const day = document.createElement("canvas"); day.width = W; day.height = H;
  const night = document.createElement("canvas"); night.width = W; night.height = H;
  const cl = document.createElement("canvas"); cl.width = W; cl.height = H;
  const dI = day.getContext("2d").createImageData(W, H), nI = night.getContext("2d").createImageData(W, H), cI = cl.getContext("2d").createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const lat = 90 - (y + .5) / H * 180, la = lat * Math.PI / 180, alat = Math.abs(lat);
    for (let x = 0; x < W; x++) {
      const lon = (x + .5) / W * 360 - 180, lo = lon * Math.PI / 180;
      const px = Math.cos(la) * Math.cos(lo), py = Math.sin(la), pz = Math.cos(la) * Math.sin(lo);
      const n = fbm(px * 4 + 10, py * 4 + 10, pz * 4 + 10, 4);
      const i = y * W + x, o = i * 4;
      const land = A[i] + (n - 0.5) * 0.55 > 0.5;
      let c;
      if (land) {
        const dry = desert(lon, lat);
        const veg = alat < 12 ? [38, 74, 34] : alat < 23 ? [92, 104, 52] : alat < 50 ? [84, 110, 56] : alat < 62 ? [44, 72, 46] : [104, 108, 88];
        c = mixc(veg, [198, 168, 118], clamp01(dry + (n - 0.5) * 0.6));
        const rough = fbm(px * 14, py * 14, pz * 14, 2);
        c = c.map(v => v * (0.78 + rough * 0.45));
        if (alat > 66 || (lon > -55 && lon < -15 && lat > 60 && lat < 84) || lat < -62) c = mixc(c, [236, 242, 246], clamp01((alat - 60) / 6 + 0.6));
        // city lights: populated latitudes, clustered noise
        const pop = fbm(px * 22 + 3, py * 22 + 3, pz * 22 + 3, 2);
        const lit = (alat < 60 && dry < 0.6 ? 1 : 0.15) * Math.max(0, pop - 0.56) * 6 * populated(lon, lat);
        nI.data[o] = 255 * Math.min(1, lit * 1.2); nI.data[o + 1] = 190 * Math.min(1, lit); nI.data[o + 2] = 110 * Math.min(1, lit);
      } else {
        const shallow = clamp01(A[i] * 2.2);
        c = mixc([12, 44, 92], [40, 112, 150], shallow);
        c = c.map(v => v * (0.9 + n * 0.2));
        if (alat > 72) c = mixc(c, [214, 228, 236], clamp01((alat - 72) / 8));
      }
      dI.data[o] = c[0]; dI.data[o + 1] = c[1]; dI.data[o + 2] = c[2]; dI.data[o + 3] = land ? 0 : 255; // alpha = ocean (specular mask)
      nI.data[o + 3] = 255;
      // clouds: domain-warped noise gives swirls; latitude bands mimic real circulation
      // (busy equator + storm tracks near 55°, clearer subtropics near 25°)
      const qx = fbm(px * 1.6 + 5, py * 1.6 + 5, pz * 1.6 + 5, 3), qy = fbm(px * 1.6 + 9, py * 1.6 + 1, pz * 1.6 + 7, 3);
      const cn = fbm(px * 3.4 + qx * 2.4 + 40, py * 3.4 + qy * 2.4 + 40, pz * 3.4 + 40, 5);
      const bands = 0.13 * Math.exp(-((lat / 9) ** 2)) + 0.12 * Math.exp(-(((alat - 55) / 12) ** 2)) - 0.12 * Math.exp(-(((alat - 25) / 9) ** 2));
      const wisp = 0.72 + 0.28 * vnoise(px * 40 + qx * 6, py * 40, pz * 40);
      const cv = clamp01((cn + bands - 0.47) * 4.2) * wisp;
      cI.data[o] = cI.data[o + 1] = cI.data[o + 2] = 255; cI.data[o + 3] = Math.pow(cv, 0.85) * 255;
    }
  }
  day.getContext("2d").putImageData(dI, 0, 0); night.getContext("2d").putImageData(nI, 0, 0); cl.getContext("2d").putImageData(cI, 0, 0);
  const mk = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; };
  const clouds = mk(cl); clouds.wrapS = clouds.wrapT = THREE.RepeatWrapping; // lets clouds drift around the globe without a seam
  TEX = { day: mk(day), night: mk(night), clouds };
  return TEX;
}
function clampI(v, a, b) { return v < a ? a : v > b ? b : v; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function desert(lon, lat) {
  const g = (cx, cy, rx, ry) => Math.max(0, 1 - ((lon - cx) / rx) ** 2 - ((lat - cy) / ry) ** 2);
  return Math.min(1, g(10, 23, 28, 9) * 1.6 + g(47, 23, 13, 8) * 1.6 + g(133, -25, 14, 8) * 1.5 + g(100, 42, 16, 5) * 1.2 + g(-112, 33, 8, 6) + g(-69, -24, 3, 8) + g(62, 40, 10, 4) + g(18, -24, 6, 5));
}
function populated(lon, lat) {
  const g = (cx, cy, rx, ry, w) => w * Math.max(0, 1 - ((lon - cx) / rx) ** 2 - ((lat - cy) / ry) ** 2);
  return 0.25 + Math.min(1.6, g(10, 49, 22, 10, 1.6) + g(-85, 38, 22, 10, 1.6) + g(78, 23, 12, 10, 1.6) + g(115, 32, 14, 10, 1.6) + g(137, 36, 6, 4, 1.6) + g(-46, -20, 8, 8, 1) + g(31, 29, 4, 4, 1.2) + g(38, 55, 12, 4, 1));
}

const VERT = `varying vec2 vUv; varying vec3 vN; varying vec3 vVN;
void main(){ vUv=uv; vN=normal; vVN=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

// Surface. "Artemis" grade: muted saturation with a slight green/teal lean, like the 2026 crew photos.
const FRAG = `uniform sampler2D dayT; uniform sampler2D nightT; uniform sampler2D cloudT; uniform vec3 sun; uniform float cloudShift; uniform float photo; uniform vec3 viewDir; uniform float cloudVis;
varying vec2 vUv; varying vec3 vN; varying vec3 vVN;
vec3 grade(vec3 c){
  float l=dot(c,vec3(0.299,0.587,0.114));
  c=mix(vec3(l),c,0.66);
  c*=vec3(0.94,1.035,0.975);
  c=mix(c,c*vec3(0.92,1.0,1.03)+vec3(0.,0.014,0.02),0.55);
  return c;
}
void main(){
  vec3 n=normalize(vN); float d=dot(n,sun);
  vec4 day=texture2D(dayT,vUv); vec3 night=texture2D(nightT,vUv).rgb;
  vec3 base=grade(day.rgb);
  // hard sunlight: day side stays evenly bright almost to the edge, with a short, crisp falloff
  float lightAmt=smoothstep(-0.06,0.15,d);
  vec3 lit=base*(0.2+0.94*pow(clamp(d,0.,1.),0.4))*mix(1.,1.1,photo);
  float water=photo*smoothstep(0.02,0.10,day.b-max(day.r,day.g))*(1.-smoothstep(0.35,0.6,day.g));
  float shade=texture2D(cloudT,vUv+vec2(cloudShift-0.0025,0.0015)).a*cloudVis; // cloud shadows on the ground
  vec3 hv=normalize(sun+viewDir); lit+=vec3(1.,.95,.86)*pow(max(dot(n,hv),0.),70.)*water*0.5*(1.-shade);
  lit*=1.-shade*0.32;
  vec3 lights=photo>0.5 ? pow(night,vec3(1.2))*1.75 : night*1.8;
  // night side: faint moonlit terrain (cool tint) so continents stay readable, plus brighter city lights
  vec3 moon=base*vec3(0.62,0.74,1.0)*0.21+vec3(0.018,0.03,0.058);
  vec3 dark=moon*(1.-shade*0.4)+lights*(1.-shade*0.55);
  vec3 col=mix(dark,lit,lightAmt);
  // thin blue haze where we look through more air near the edge
  float rim=pow(1.-max(dot(normalize(vVN),vec3(0.,0.,1.)),0.),2.6);
  col=mix(col,vec3(0.42,0.64,0.95)*(0.25+0.9*max(d,0.)),rim*0.5*smoothstep(-0.25,0.3,d));
  gl_FragColor=vec4(col,1.);
}`;

// Cloud shell, rebuilt to feel like real clouds seen from orbit: no embossed shading. Each pixel has a
// thickness; light passing through decides how see-through it is (thin veils show the ground, thick decks turn
// bright white), wisps are stretched east-west like real high cloud, and the view through the edge of the planet
// looks denser because you see through more of the layer.
const CLOUD_F = `uniform sampler2D cloudT; uniform vec3 sun; uniform float cloudShift; uniform float realC; uniform float cloudVis; uniform sampler2D dayT;
varying vec2 vUv; varying vec3 vN; varying vec3 vVN;
// seamless 3D noise on the globe surface (no texture wrapping, so no lines)
float hh(vec3 p){ p=fract(p*0.3183099+vec3(0.1,0.2,0.3)); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hh(i),hh(i+vec3(1.,0.,0.)),f.x),mix(hh(i+vec3(0.,1.,0.)),hh(i+vec3(1.,1.,0.)),f.x),f.y),
             mix(mix(hh(i+vec3(0.,0.,1.)),hh(i+vec3(1.,0.,1.)),f.x),mix(hh(i+vec3(0.,1.,1.)),hh(i+vec3(1.,1.,1.)),f.x),f.y),f.z); }
float dens(vec2 uv){
  float a=texture2D(cloudT,uv).a;
  if(realC>0.5) return a;
  float det=texture2D(cloudT,uv*6.+vec2(0.37,0.11)).a;
  return smoothstep(0.08,0.6,clamp(a-(1.-det)*0.3*(1.-a*0.55),0.,1.));
}
void main(){
  vec2 uv=vUv+vec2(cloudShift,0.);
  float t0=dens(uv);
  if(t0<0.003) discard;
  // fine structure: lumpy billows plus east-west streaks (wind shear)
  // detail rides along with the drifting clouds: rotate the sample point by the same drift
  vec3 n0=normalize(vN); float ra=cloudShift*6.2831853;
  vec3 q=vec3(n0.x*cos(ra)+n0.z*sin(ra),n0.y,n0.z*cos(ra)-n0.x*sin(ra));
  float f1=vn(q*vec3(14.,18.,14.));                  // lumpy billows
  float f2=vn(q*vec3(26.,62.,26.)+vec3(7.1,3.3,5.9)); // squashed north-south = east-west streaks
  float f3=vn(q*vec3(60.,80.,60.)+vec3(2.7,9.1,4.4)); // fine texture
  float tau=t0*(0.5+0.5*f1)+(f2-0.45)*0.22*t0*(1.-t0)+(f3-0.5)*0.08*t0;
  tau=max(tau,0.);
  vec3 n=normalize(vN);
  float d=dot(n,sun);
  float mu=max(dot(normalize(vVN),vec3(0.,0.,1.)),0.);
  float path=mix(2.3,1.,pow(mu,0.6));
  float alpha=min(1.-exp(-tau*3.6*path),0.99)*smoothstep(0.,0.1,mu)*cloudVis;
  // thinner over the ocean, fuller over land: read the ground below (blurred, so coastlines blend softly)
  vec3 g=texture2D(dayT,vUv,4.).rgb;
  float sea=smoothstep(0.015,0.09,g.b-max(g.r,g.g))*(1.-smoothstep(0.32,0.55,g.g));
  // (ocean/land opacity is applied after thickness is known, below)
  if(alpha<0.004) discard;
  float thick=1.-exp(-tau*2.6);
  // brightness follows thickness (light scattering many times inside a deep cloud), not an embossed edge
  float light=smoothstep(-0.06,0.15,d);
  float sunK=0.22+0.84*pow(clamp(d,0.,1.),0.5);
  // over the ocean, thin cloud is lifted toward white so it reads as bright haze, not grey
  vec3 dayC=mix(mix(vec3(0.74,0.77,0.82),vec3(0.93,0.95,0.98),sea),vec3(1.,0.997,0.99),thick)*sunK;
  // very soft self-shadow when the sun is low: the side of a thick deck away from the sun dims a little
  float lon=atan(-n.z,n.x); float lat=asin(clamp(n.y,-1.,1.));
  vec3 east=vec3(-sin(lon),0.,-cos(lon)), north=vec3(-sin(lat)*cos(lon),cos(lat),sin(lat)*sin(lon));
  vec2 s=vec2(dot(sun,east)/max(cos(lat),0.2),dot(sun,north)); float sl=length(s); vec2 sd=sl>1e-4?s/sl:vec2(0.);
  float up=dens(uv+sd*0.005);
  dayC*=1.-clamp((up-t0)*0.5,0.,0.16)*(1.-clamp(d*2.,0.,1.));
  dayC=mix(dayC,dayC*vec3(1.,0.9,0.8),(1.-smoothstep(0.,0.25,d))*light*0.45); // low sun warms the cloud tops slightly
  vec3 nightC=vec3(0.3,0.36,0.5)*(0.62+0.45*thick); // moonlit: dark blue with a pale white sheen on thick cloud
  vec3 c=mix(nightC,dayC,light);
  // land 78%; ocean: thin veils very light (~42%) but thick cores stay fairly solid (~80%) so they read white
  alpha*=mix(0.78,mix(0.42,0.8,thick),sea);
  gl_FragColor=vec4(c,alpha*mix(0.72,1.,light));
}`;

// Atmosphere drawn as a camera-facing ring: bright lower air, blue ozone layer, violet upper air, then space.
const ATM_V = `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const ATM_F = `uniform vec3 sunW; uniform float limbR; varying vec2 vP;
void main(){
  float r=length(vP)/limbR; if(r<0.995) discard;
  float h=(r-1.)/0.085; if(h>1.) discard; h=max(h,0.);
  vec2 dir=normalize(vP);
  float l=dot(vec3(dir,0.),normalize(sunW));
  float day=smoothstep(-0.2,0.24,l);
  vec3 c1=vec3(0.88,0.96,1.), c2=vec3(0.33,0.6,1.), c3=vec3(0.2,0.2,0.66);
  vec3 col=h<0.16?mix(c1,c2,h/0.16):h<0.55?mix(c2,c3,(h-0.16)/0.39):c3;
  float a=exp(-h*3.4)*(1.-smoothstep(0.7,1.,h))*smoothstep(0.995,1.005,r);
  // soft peach glow where sunlight grazes the air at sunrise/sunset (atmosphere only)
  float term=exp(-pow(l/0.19,2.));
  col=mix(col,vec3(1.,0.8,0.66),term*0.7*(1.-h*0.6));
  a*=mix(0.4,1.,day)+term*0.3;
  gl_FragColor=vec4(col,a*0.92);
}`;

// ---------- NASA imagery (Blue Marble: Next Generation monthly + Black Marble 2016) ----------
const BMNG = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/";
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NIGHT_URL = "https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg";
const dayUrl = m => `${BMNG}${MONTHS[m]}/world.topo.bathy.2004${String(m + 1).padStart(2, "0")}.3x5400x2700.jpg`;
const earths = [];
let photos = null;
export const imagery = { status: "loading", onChange: null };

function loadImg(url) {
  return new Promise((res, rej) => {
    const im = new Image(); im.crossOrigin = "anonymous"; im.decoding = "async";
    im.onload = () => res(im); im.onerror = () => rej(new Error("Could not load " + url)); im.src = url;
  });
}
// downscale to a GPU-friendly size (many phones cap textures at 4096)
function toTexture(im, maxW) {
  const w = Math.min(maxW, im.naturalWidth), h = Math.round(w / 2);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.drawImage(im, 0, 0, w, h);
  x.getImageData(0, 0, 1, 1); // throws if the server didn't allow cross-origin use
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function setStatus(s) { imagery.status = s; imagery.onChange && imagery.onChange(s); }
function loadPhotos() {
  const maxW = matchMedia("(max-width: 700px)").matches ? 2048 : 4096;
  // local copies first (images/ folder), then NASA directly
  const m = new Date().getUTCMonth(), mm = String(m + 1).padStart(2, "0");
  const tryAll = urls => urls.reduce((p, u) => p.catch(() => loadImg(u)), Promise.reject());
  Promise.all([
    tryAll([`images/earth-day-${mm}.bin`, "images/earth-day.bin", `images/earth-day-${mm}.jpg`, "images/earth-day.jpg", dayUrl(m)]),
    tryAll(["images/earth-night.bin", "images/earth-night.jpg", NIGHT_URL])
  ])
    .then(([d, n]) => {
      photos = { day: toTexture(d, maxW), night: toTexture(n, Math.min(maxW, 3600)) };
      earths.forEach(applyPhotos); setStatus("nasa");
    })
    .catch(e => { console.warn("NASA imagery unavailable, using generated Earth.", e); setStatus("fallback"); });
}
function applyPhotos(u) { u.dayT.value = photos.day; u.nightT.value = photos.night; u.photo.value = 1; }
// New clouds on every visit. Your map (images/62c67542.png) is the guide: it sets how cloudy each latitude is
// (busy tropics, clear subtropics, stormy mid-latitudes). A fresh random swirl field is then grown to match it.
let cloudTex = null;
function coverageFrom(im) {
  const H = 512, W = 256, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"); x.drawImage(im, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data;
  let opaque = true; for (let i = 3; i < d.length; i += 4 * 97) if (d[i] < 250) { opaque = false; break; }
  const row = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let xx = 0; xx < W; xx++) { const i = (y * W + xx) * 4, v = opaque ? (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) : d[i + 3]; s += v > 90 ? 1 : 0; }
    row[y] = s / W;
  }
  const out = new Float32Array(H); // smooth over ±8 rows so it is a trend, not a copy
  for (let y = 0; y < H; y++) { let s = 0, n = 0; for (let k = -8; k <= 8; k++) { const yy = y + k; if (yy >= 0 && yy < H) { s += row[yy]; n++; } } out[y] = s / n; }
  return out;
}
function defaultCoverage() {
  const H = 512, out = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    const lat = 90 - (y + .5) / H * 180, a = Math.abs(lat);
    out[y] = clamp01(0.4 + 0.25 * Math.exp(-((lat / 9) ** 2)) + 0.22 * Math.exp(-(((a - 55) / 12) ** 2)) - 0.25 * Math.exp(-(((a - 25) / 9) ** 2)));
  }
  return out;
}
const CLOUD_AMOUNT = 0.5; // share of the reference coverage that is shown (1 = full map)
function genClouds(cov) {
  const W = 1024, H = 512, R = () => Math.random() * 400 + 50;
  const o = [R(), R(), R(), R(), R(), R(), R()];
  const N = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const la = (90 - (y + .5) / H * 180) * Math.PI / 180;
    for (let x = 0; x < W; x++) {
      const lo = ((x + .5) / W * 360 - 180) * Math.PI / 180;
      const px = Math.cos(la) * Math.cos(lo), py = Math.sin(la), pz = Math.cos(la) * Math.sin(lo);
      // two layers of warping give the long swirled bands and comma shapes of real weather systems
      const qx = fbm(px * 1.4 + o[0], py * 1.4 + o[1], pz * 1.4 + o[2], 3), qy = fbm(px * 1.4 + o[3], py * 1.4 + o[4], pz * 1.4 + o[5], 3);
      const n = fbm(px * 3.1 + qx * 2.8 + o[6], py * 3.6 + qy * 2.8 + o[0], pz * 3.1 + qx * 1.2 + o[1], 5)
        + 0.12 * vnoise(px * 18 + qy * 4 + o[2], py * 18 + o[3], pz * 18 + o[4]);
      N[y * W + x] = n;
    }
  }
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), img = x.createImageData(W, H), d = img.data, tmp = new Float32Array(W);
  for (let y = 0; y < H; y++) {
    for (let xx = 0; xx < W; xx++) tmp[xx] = N[y * W + xx];
    tmp.sort();
    const cv = Math.max(0.02, Math.min(0.92, cov[y] * CLOUD_AMOUNT)); // fewer clouds, same shapes
    const thr = tmp[Math.floor((1 - cv) * (W - 1))], top = tmp[W - 1], span = Math.max(0.05, top - thr);
    for (let xx = 0; xx < W; xx++) {
      // thickness grows from a faint veil at the edge to a dense core (not a hard cut-out shape)
      const v = N[y * W + xx] - thr, edge = clamp01((v + 0.03) / 0.06), core = clamp01(v / (span * 0.75));
      const a = edge * edge * (0.18 + 0.82 * Math.pow(core, 0.8));
      const i = (y * W + xx) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
function loadClouds() {
  const build = cov => setTimeout(() => { cloudTex = genClouds(cov); earths.forEach(applyClouds); }, 60); // after first paint
  loadImg("images/62c67542.png").then(im => build(coverageFrom(im))).catch(() => build(defaultCoverage()));
}
function applyClouds(u) { u.cloudT.value = cloudTex; u.realC.value = 1; }

export function ll2v(lat, lon, r = 1) {
  const a = lat * Math.PI / 180, o = lon * Math.PI / 180;
  return new THREE.Vector3(r * Math.cos(a) * Math.cos(o), r * Math.sin(a), -r * Math.cos(a) * Math.sin(o));
}

export function createEarth(canvas, opts = {}) {
  const T = buildTextures();
  const MB = !!opts.mini; // page-end globe: gentle motion blur (each frame is blended over the last one)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power", preserveDrawingBuffer: MB });
  renderer.setPixelRatio(Math.min(MB ? 1 : 1.5, devicePixelRatio)); // page-end globe at 1x: it runs at twice the frame rate for the same cost
  // motion blur: draw the globe into an offscreen image, then lay it over the previous frame at 60% strength
  const mb = MB ? (() => {
    const rt = new THREE.WebGLRenderTarget(2, 2, { samples: 2 }); // light antialiasing (4x was twice the work for no visible gain under the blur)
    const K = 0.62; // share of the new frame; the rest is the previous frame fading out (no lasting ghosts)
    const vs = "varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }";
    const base = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, vertexShader: vs };
    // pass 1: dim what is already on screen to (1-K)
    const fade = new THREE.ShaderMaterial({ ...base, fragmentShader: "void main(){ gl_FragColor=vec4(0.,0.,0.," + (1 - K).toFixed(3) + "); }",
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor });
    // pass 2: add the fresh frame at K (it is already premultiplied, like the canvas)
    const mat = new THREE.ShaderMaterial({ ...base, uniforms: { t: { value: rt.texture } },
      fragmentShader: "uniform sampler2D t; varying vec2 u; void main(){ gl_FragColor=texture2D(t,u)*" + K.toFixed(3) + "; }",
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    const quad = m => { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; return q; };
    const qf = quad(fade), q = quad(mat); qf.renderOrder = 0; q.renderOrder = 1;
    const qs = new THREE.Scene(); qs.add(qf, q);
    renderer.autoClear = false;
    return { rt, qs, qc: new THREE.Camera(), size: new THREE.Vector2() };
  })() : null;
  const scene = new THREE.Scene();
  let D0 = 4.45; const DMIN = 1.55;      // zoom range: whole planet ↔ close to the surface
  let D = D0, targetD = D0;
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50); cam.position.set(0, 0, D);
  const group = new THREE.Group(); scene.add(group);
  const uni = { dayT: { value: T.day }, nightT: { value: T.night }, cloudT: { value: T.clouds }, sun: { value: new THREE.Vector3(1, 0, 0) }, cloudShift: { value: 0 }, photo: { value: 0 }, realC: { value: 0 }, cloudVis: { value: 1 }, viewDir: { value: new THREE.Vector3(0, 0, 1) } };
  earths.push(uni);
  if (photos) applyPhotos(uni); else if (earths.length === 1) loadPhotos();
  if (cloudTex) applyClouds(uni); else if (earths.length === 1) loadClouds();
  const globe = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 88), new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG }));
  group.add(globe);
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.012, 128, 88), new THREE.ShaderMaterial({
    uniforms: { cloudT: uni.cloudT, sun: uni.sun, cloudShift: uni.cloudShift, realC: uni.realC, cloudVis: uni.cloudVis, dayT: uni.dayT }, vertexShader: VERT, fragmentShader: CLOUD_F,
    transparent: true, depthWrite: false }));
  clouds.renderOrder = 2; group.add(clouds);
  const limb = d => d / Math.sqrt(d * d - 1);
  const limb0 = limb(D0);
  const atmU = { sunW: { value: new THREE.Vector3(1, 0, 0) }, limbR: { value: limb0 } };
  const atm = new THREE.Mesh(new THREE.PlaneGeometry(limb0 * 2.4, limb0 * 2.4), new THREE.ShaderMaterial({
    uniforms: atmU, vertexShader: ATM_V, fragmentShader: ATM_F, transparent: true, depthWrite: false }));
  atm.renderOrder = 1; scene.add(atm);

  // location dots: solid saturated colour + white rim + softly breathing glow
  const dot = (color, size) => {
    const g = new THREE.Group();
    const col = MB ? new THREE.Color().setHex(color, THREE.LinearSRGBColorSpace) : color; // offscreen pass skips the usual colour conversion
    const core = new THREE.Mesh(new THREE.SphereGeometry(size, 20, 14), new THREE.MeshBasicMaterial({ color: col }));
    const halo = new THREE.Mesh(new THREE.SphereGeometry(size * 1.32, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const pulse = new THREE.Mesh(new THREE.SphereGeometry(size, 20, 14), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.4, depthWrite: false }));
    halo.renderOrder = 3; core.renderOrder = 4; pulse.renderOrder = 3;
    g.add(halo, core, pulse); g.visible = false; g.userData = { pulse, size }; group.add(g); return g;
  };
  const userDot = dot(0x14ff5c, opts.dotSize ?? (opts.mini ? 0.05 : 0.026));
  const selDot = dot(0x1673ff, opts.dotSize ?? (opts.mini ? 0.05 : 0.026));

  let view = { lat: 20, lon: 0 }, anim = null, dragging = false, visible = true;
  let vel = { lon: 0, lat: 0 }; // drag inertia (degrees per second)
  const setRot = () => { group.rotation.set(view.lat * Math.PI / 180, -Math.PI / 2 - view.lon * Math.PI / 180, 0); };
  const zoomK = () => (D - 1) / (D0 - 1); // 1 = zoomed out, smaller = closer

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (mb) { renderer.getDrawingBufferSize(mb.size); mb.rt.setSize(mb.size.x, mb.size.y); }
    if (opts.fit) { // full-screen globe: size the starting view so the title and buttons have room
      const r = Math.max(110, Math.min(w * 0.42, (h - 250) / 2, 420));
      const t = r * Math.tan(15 * Math.PI / 180) / (h / 2);
      const wasOut = Math.abs(targetD - D0) < 0.02;
      D0 = Math.max(2.2, Math.sqrt(1 + 1 / (t * t)));
      if (wasOut || targetD > D0) { D = targetD = D0; }
    }
  }
  new ResizeObserver(resize).observe(canvas); resize();

  function updateSun() { const s = subsolar(new Date()); uni.sun.value.copy(ll2v(s.lat, s.lon)).normalize(); }
  updateSun(); setInterval(updateSun, 60000);

  function flyTo(lat, lon, ms = 1100, zoom) {
    const dl = ((lon - view.lon + 540) % 360) - 180;
    vel = { lon: 0, lat: 0 };
    anim = { from: { ...view, D }, to: { lat: Math.max(-75, Math.min(75, lat)), lon: view.lon + dl, D: zoom ?? targetD }, t0: performance.now(), ms };
    if (ms === 0) { view = { lat: anim.to.lat, lon: anim.to.lon }; D = targetD = anim.to.D; anim = null; }
  }
  const zoomBy = f => { anim = null; targetD = Math.max(DMIN, Math.min(D0, 1 + (targetD - 1) * f)); };

  if (opts.interactive) {
    const pts = new Map();
    let moved = 0, last = null, lastT = 0, pinch0 = 0, pinchD0 = 0, lastTap = 0;
    const pinchDist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener("pointerdown", e => {
      canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      anim = null; vel = { lon: 0, lat: 0 };
      if (pts.size === 1) { dragging = true; moved = 0; last = [e.clientX, e.clientY]; lastT = performance.now(); }
      if (pts.size === 2) { pinch0 = pinchDist(); pinchD0 = targetD; moved = 99; }
    });
    canvas.addEventListener("pointermove", e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const f = pinch0 / Math.max(10, pinchDist()); targetD = D = Math.max(DMIN, Math.min(D0, 1 + (pinchD0 - 1) * f)); return; }
      if (!dragging) return;
      const now = performance.now(), dt = Math.max(1, now - lastT) / 1000;
      const dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY]; lastT = now;
      moved += Math.abs(dx) + Math.abs(dy);
      const k = 120 / canvas.clientWidth * Math.max(0.12, zoomK());   // slower spin when close, like Google Earth
      view.lon -= dx * k; view.lat = Math.max(-80, Math.min(80, view.lat + dy * k));
      vel = { lon: mix(vel.lon, -dx * k / dt, 0.5), lat: mix(vel.lat, dy * k / dt, 0.5) };
    });
    const end = e => {
      const wasTap = pts.size === 1 && moved < 6;
      pts.delete(e.pointerId);
      if (pts.size === 1) { const p = [...pts.values()][0]; last = [p.x, p.y]; lastT = performance.now(); return; }
      if (pts.size) return;
      dragging = false;
      if (performance.now() - lastT > 80) vel = { lon: 0, lat: 0 };
      if (!wasTap) return;
      const now = performance.now();
      const r = canvas.getBoundingClientRect();
      const p = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster(); ray.setFromCamera(p, cam);
      const hit = ray.intersectObject(globe)[0];
      if (now - lastTap < 320 && hit) { // double tap / double click: zoom in on that spot
        clearTimeout(end.t); lastTap = 0;
        const v = globe.worldToLocal(hit.point.clone()).normalize();
        flyTo(Math.asin(v.y) * 180 / Math.PI, Math.atan2(-v.z, v.x) * 180 / Math.PI, 700, Math.max(DMIN, 1 + (targetD - 1) * 0.45));
        return;
      }
      lastTap = now;
      if (hit && opts.onPick) {
        const v = globe.worldToLocal(hit.point.clone()).normalize();
        const pick = { lat: Math.asin(v.y) * 180 / Math.PI, lon: Math.atan2(-v.z, v.x) * 180 / Math.PI };
        end.t = setTimeout(() => opts.onPick(pick), 330); // wait to see if it's a double tap
      }
    };
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("wheel", e => { e.preventDefault(); zoomBy(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0018))); }, { passive: false });
  }

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), invM = new THREE.Matrix4();
  const dofCtx = opts.dof ? opts.dof.getContext("2d") : null;
  function project(lat, lon) {
    tmp.copy(ll2v(lat, lon, 1.0)); group.localToWorld(tmp);
    tmp2.copy(cam.position).sub(tmp).normalize();
    const facing = tmp.clone().normalize().dot(tmp2); // >0 means this side faces the camera
    tmp.project(cam);
    return { x: (tmp.x + 1) / 2 * canvas.clientWidth, y: (1 - tmp.y) / 2 * canvas.clientHeight, front: facing > 0.18 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05, zoom: zoomK() };
  }

  let lastFrame = 0;
  function frame(now) {
    if (!visible || !onScreen || (opts.isActive && !opts.isActive())) { setTimeout(() => requestAnimationFrame(frame), 250); return; } // idle: wake 4x a second, not 60-120x
    requestAnimationFrame(frame);
    // frame budget: header globe 15 fps; big globe 30 fps while moving, 12 fps when idle (clouds + dot glow only)
    const moving = anim || dragging || Math.abs(vel.lon) + Math.abs(vel.lat) > 0.5 || Math.abs(D - targetD) > 0.002 || (opts.autoSpin && opts.autoSpin());
    const fps = 30; // every globe runs at a steady 30 fps (moving or idle)
    if (now - lastFrame < 1000 / fps - 2) return;
    const dt = Math.min(0.1, (now - (lastFrame || now)) / 1000); lastFrame = now;
    if (anim) {
      const t = Math.min(1, (now - anim.t0) / anim.ms), e = 1 - Math.pow(1 - t, 4); // quick start, long soft landing (lighter than ease-in-out)
      view = { lat: mix(anim.from.lat, anim.to.lat, e), lon: mix(anim.from.lon, anim.to.lon, e) };
      D = targetD = mix(anim.from.D, anim.to.D, e);
      if (t >= 1) anim = null;
    } else if (!dragging) {
      if (Math.abs(vel.lon) + Math.abs(vel.lat) > 0.5) { // glide after a flick
        view.lon += vel.lon * dt; view.lat = Math.max(-80, Math.min(80, view.lat + vel.lat * dt));
        const f = Math.pow(0.05, dt); vel.lon *= f; vel.lat *= f;
      } else if (opts.autoSpin && opts.autoSpin()) view.lon -= (opts.spinSpeed || 4) * dt;
      D = mix(D, targetD, 1 - Math.pow(0.0005, dt)); // smooth zoom
    }
    cam.position.set(0, 0, D);
    atm.scale.setScalar(limb(D) / limb0); // ring keeps hugging the planet edge at every zoom level
    uni.cloudShift.value = (now / 1000) * 0.0012 % 1;
    uni.cloudVis.value = Math.max(0, Math.min(1, (zoomK() - 0.9) / 0.07)); // clouds fade out as soon as you start zooming in
    clouds.visible = uni.cloudVis.value > 0.01;
    const s = 0.5 + 0.5 * Math.sin(now / 1100 * Math.PI);
    const ds = Math.max(0.35, Math.pow(zoomK(), 0.7)); // dots shrink as you zoom in so they stay pin-sized
    [userDot, selDot].forEach(d => { d.scale.setScalar(ds); const u = d.userData.pulse; u.scale.setScalar(1.55 + 0.65 * s); u.material.opacity = 0.18 + 0.24 * s; });
    setRot(); group.updateMatrixWorld();
    uni.viewDir.value.copy(cam.position).applyMatrix4(invM.copy(group.matrixWorld).invert()).normalize();
    atmU.sunW.value.copy(uni.sun.value).applyQuaternion(group.quaternion);
    if (mb) { renderer.setRenderTarget(mb.rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(mb.qs, mb.qc); }
    else renderer.render(scene, cam);
    if (dofCtx) {
      const dw = Math.max(1, Math.round(canvas.width / 4)), dh = Math.max(1, Math.round(canvas.height / 4)); // quarter-size copy: upscaling does the blurring
      if (opts.dof.width !== dw || opts.dof.height !== dh) { opts.dof.width = dw; opts.dof.height = dh; }
      dofCtx.clearRect(0, 0, dw, dh); dofCtx.drawImage(canvas, 0, 0, dw, dh);
      const op = Math.max(0, Math.min(1, (zoomK() - 0.25) / 0.5)).toFixed(2); // less edge blur when zoomed in
      if (op !== frame.op) { frame.op = op; opts.dof.style.opacity = op; }
      if (opts.fit) { // keep the focus ring matched to the globe size on screen
        const gr = Math.tan(Math.asin(1 / D)) / Math.tan(15 * Math.PI / 180) * canvas.clientHeight / 2 / 0.87;
        if (Math.abs(gr - (frame.gr || 0)) > 1) { frame.gr = gr;
          opts.dof.style.setProperty("--dofmask", `radial-gradient(circle ${gr}px at 50% 50%,transparent 0 ${gr * 0.56}px,rgba(0,0,0,.45) ${gr * 0.76}px,#000 ${gr * 0.94}px)`); }
      }
    }
    opts.onFrame && opts.onFrame(project);
  }
  requestAnimationFrame(frame);
  let onScreen = true; // the page-end globe only draws while it is scrolled into view
  new IntersectionObserver(es => { onScreen = es[0].isIntersecting; }).observe(canvas);
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; });

  return {
    setUser(lat, lon) { userDot.position.copy(ll2v(lat, lon, 1.022)); userDot.visible = true; },
    setSelected(p) { selDot.visible = !!p; if (p) selDot.position.copy(ll2v(p.lat, p.lon, 1.022)); },
    flyTo, project, zoomBy,
    resetZoom() { targetD = D0; }
  };
}

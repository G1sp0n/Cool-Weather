// Stylized interactive globe (hand-drawn simplified coastlines, [lon, lat]).
const LAND_RINGS = [
  // North America
  [[-168,65],[-160,70],[-140,70],[-125,72],[-95,72],[-80,73],[-65,62],[-60,55],[-55,50],[-66,45],[-70,42],[-76,38],[-76,34],[-81,31],[-80,25],[-83,29],[-90,30],[-97,27],[-97,21],[-92,18],[-87,21],[-88,15],[-83,9],[-78,8],[-85,11],[-92,15],[-105,20],[-110,24],[-112,30],[-117,32],[-121,36],[-124,41],[-124,48],[-130,54],[-137,59],[-150,60],[-158,57],[-165,60]],
  // Greenland
  [[-45,60],[-20,70],[-18,80],[-35,83],[-60,82],[-72,77],[-55,68]],
  // South America
  [[-78,8],[-72,12],[-62,11],[-52,5],[-35,-5],[-38,-13],[-40,-22],[-48,-26],[-58,-34],[-62,-40],[-66,-46],[-68,-52],[-72,-54],[-75,-48],[-73,-38],[-71,-30],[-70,-18],[-76,-14],[-81,-5],[-80,0]],
  // Africa
  [[-17,15],[-17,21],[-10,30],[-6,35],[10,37],[20,32],[32,31],[35,28],[43,12],[51,12],[42,-1],[40,-10],[40,-16],[35,-24],[32,-29],[20,-35],[18,-30],[12,-18],[13,-6],[9,4],[-8,4],[-13,8]],
  // Europe
  [[-10,36],[-9,43],[-2,44],[-5,48],[2,51],[8,54],[8,57],[12,56],[10,59],[5,62],[15,69],[25,71],[40,68],[30,60],[45,55],[40,45],[30,46],[28,41],[23,37],[20,40],[13,45],[15,40],[8,44],[3,43],[-1,37]],
  // Asia
  [[30,46],[40,68],[60,70],[80,73],[100,77],[130,72],[160,70],[180,68],[178,62],[160,58],[155,50],[140,47],[135,43],[128,38],[122,40],[121,31],[117,24],[108,21],[106,10],[100,13],[100,5],[104,1],[98,8],[94,17],[90,22],[80,15],[77,8],[72,20],[66,25],[57,26],[56,23],[52,17],[44,12],[43,16],[35,28],[35,36]],
  // UK, Japan, Australia, NZ, Madagascar, Indonesia bits
  [[-5,50],[1,51],[2,53],[-2,57],[-5,58],[-6,56],[-3,54],[-5,52]],
  [[130,31],[135,34],[140,36],[142,40],[141,45],[144,43],[140,39],[138,35],[132,34]],
  [[114,-22],[122,-18],[130,-12],[137,-12],[142,-11],[146,-19],[153,-25],[150,-37],[141,-38],[135,-35],[130,-32],[115,-34]],
  [[172,-34],[178,-38],[174,-41],[167,-46],[171,-44]],
  [[44,-25],[47,-25],[50,-15],[49,-12],[44,-17]],
  [[95,5],[106,-6],[114,-8],[108,-3],[102,-1]],
  [[109,1],[118,7],[119,0],[116,-4],[110,-3]],
  // Antarctica (rough cap)
  [[-180,-72],[-120,-74],[-60,-66],[0,-70],[60,-67],[120,-67]]
];

const LAND = LAND_RINGS.map(r => {
  const ring = r.concat([r[0]]);
  let f = { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] } };
  if (d3.geoArea(f) > 2 * Math.PI) f.geometry.coordinates = [ring.slice().reverse()];
  return f;
});

let globeUid = 0;

function makeGlobe(svgEl, opts) {
  const id = "g" + (++globeUid);
  const S = 400, R = 192;
  const svg = d3.select(svgEl);
  svg.selectAll("*").remove();
  const proj = d3.geoOrthographic().scale(R).translate([S / 2, S / 2]).clipAngle(90).precision(0.5);
  const path = d3.geoPath(proj);
  let rot = [0, -20, 0];
  let user = null, selected = null, pins = opts.pins || [];

  const defs = svg.append("defs");
  const og = defs.append("radialGradient").attr("id", id + "o").attr("cx", "35%").attr("cy", "28%").attr("r", "80%");
  og.append("stop").attr("offset", "0").attr("stop-color", "#ffffff");
  og.append("stop").attr("offset", ".45").attr("stop-color", "#cfe7ee");
  og.append("stop").attr("offset", "1").attr("stop-color", "#75b8c8");
  const sh = defs.append("radialGradient").attr("id", id + "s").attr("cx", "30%").attr("cy", "22%").attr("r", "75%");
  sh.append("stop").attr("offset", "0").attr("stop-color", "#fff").attr("stop-opacity", .85);
  sh.append("stop").attr("offset", ".35").attr("stop-color", "#fff").attr("stop-opacity", 0);
  sh.append("stop").attr("offset", ".85").attr("stop-color", "#004e98").attr("stop-opacity", 0);
  sh.append("stop").attr("offset", "1").attr("stop-color", "#004e98").attr("stop-opacity", .35);
  const rim = defs.append("linearGradient").attr("id", id + "r").attr("x1", 0).attr("y1", 0).attr("x2", 1).attr("y2", 1);
  [["0", "#75b8c8"], [".3", "#ffffff"], [".55", "#f2c57d"], [".8", "#004e98"], ["1", "#75b8c8"]]
    .forEach(([o, c]) => rim.append("stop").attr("offset", o).attr("stop-color", c));

  svg.append("circle").attr("cx", S / 2).attr("cy", S / 2 + 14).attr("r", R * .9).attr("fill", "#004e98").attr("opacity", .12).style("filter", "blur(14px)");
  const sphere = svg.append("path").datum({ type: "Sphere" }).attr("fill", `url(#${id}o)`);
  const grat = svg.append("path").datum(d3.geoGraticule10()).attr("fill", "none").attr("stroke", "#fff").attr("stroke-opacity", .55).attr("stroke-width", .8);
  const land = svg.append("g").selectAll("path").data(LAND).join("path")
    .attr("fill", "#f6efe2").attr("stroke", "#e2c48f").attr("stroke-width", 1.1).attr("stroke-linejoin", "round");
  svg.append("path").datum({ type: "Sphere" }).attr("fill", `url(#${id}s)`).style("pointer-events", "none");
  svg.append("path").datum({ type: "Sphere" }).attr("fill", "none").attr("stroke", `url(#${id}r)`).attr("stroke-width", 4).style("pointer-events", "none");
  const pinG = svg.append("g");
  const selG = svg.append("g").style("pointer-events", "none");
  const userG = svg.append("g").style("pointer-events", "none");

  const visible = c => d3.geoDistance(c, [-rot[0], -rot[1]]) < Math.PI / 2 - 0.03;

  function drawPoint(g, coord, color, size, pulse) {
    g.selectAll("*").remove();
    if (!coord || !visible(coord)) return;
    const [x, y] = proj(coord);
    if (pulse) g.append("circle").attr("class", "pulse").attr("cx", x).attr("cy", y).attr("r", size).attr("fill", color);
    g.append("circle").attr("cx", x).attr("cy", y).attr("r", size + 3).attr("fill", "#fff");
    g.append("circle").attr("cx", x).attr("cy", y).attr("r", size).attr("fill", color);
  }

  function render() {
    proj.rotate(rot);
    sphere.attr("d", path); grat.attr("d", path); land.attr("d", path);
    const p = pinG.selectAll("g.pin").data(pins.filter(c => visible([c.lon, c.lat])), d => d.name);
    p.exit().remove();
    const pe = p.enter().append("g").attr("class", "pin").style("cursor", "pointer")
      .on("click", (e, d) => { e.stopPropagation(); opts.onPick && opts.onPick(d); });
    pe.append("circle").attr("r", 14).attr("fill", "transparent");
    pe.append("circle").attr("class", "c").attr("r", 4.5).attr("fill", "#004e98").attr("stroke", "#fff").attr("stroke-width", 2);
    pe.append("text").attr("x", 8).attr("y", 4);
    pe.merge(p).attr("transform", d => `translate(${proj([d.lon, d.lat])})`).select("text").text(d => d.name);
    drawPoint(selG, selected, "#f2a93b", 6, false);
    drawPoint(userG, user, "#2fcf6a", opts.mini ? 11 : 7, true);
  }

  function rotateTo(coord, ms = 900) {
    const target = [-coord[0], Math.max(-60, Math.min(60, -coord[1] + (opts.mini ? 8 : 0))), 0];
    const from = rot.slice();
    if (target[0] - from[0] > 180) from[0] += 360;
    if (from[0] - target[0] > 180) from[0] -= 360;
    const i = d3.interpolate(from, target);
    d3.select(svgEl).transition().duration(ms).ease(d3.easeCubicInOut)
      .tween("rot", () => t => { rot = i(t); render(); });
  }

  if (opts.interactive) {
    let moved = 0, spin = true;
    svg.call(d3.drag()
      .on("start", () => { moved = 0; spin = false; svg.interrupt(); })
      .on("drag", e => {
        moved += Math.abs(e.dx) + Math.abs(e.dy);
        const k = 0.45;
        rot = [rot[0] + e.dx * k, Math.max(-80, Math.min(80, rot[1] - e.dy * k)), 0];
        render();
      })
      .on("end", e => {
        if (moved < 6 && opts.onPick && !(e.sourceEvent.target.closest && e.sourceEvent.target.closest(".pin"))) {
          const [mx, my] = d3.pointer(e.sourceEvent, svgEl);
          if (Math.hypot(mx - S / 2, my - S / 2) <= R) {
            const ll = proj.invert([mx, my]);
            if (ll) opts.onPick({ name: null, lon: ll[0], lat: ll[1] });
          }
        }
      }));
    d3.timer(() => { if (spin && opts.isOpen && opts.isOpen()) { rot[0] += 0.08; render(); } });
    svgEl.__stopSpin = () => { spin = false; };
  }

  render();
  return {
    setUser(c) { user = c; render(); },
    setSelected(c) { selected = c; render(); },
    rotateTo,
    render
  };
}

// Rebuild tas-routes.js from the 0.6.3 TAS routes and the local 0.4.1 gates.
// The 0.6.3 routes are in tas-routes-063.json. The local gates are in
// local-gates.json. Tracks without local gates keep the 0.6.3 route.
// Use .cjs: the parent package.json has "type": "module", so a .js file here
// is ESM and cannot use require().
const fs = require("node:fs");
const path = require("node:path");

const HERE = __dirname;
const ROOT = path.join(HERE, "..");
const EPS = 100; // inverse-distance falloff, in m^2
const RAMP = 100; // points over which the warp fades in from the start

const base = JSON.parse(fs.readFileSync(path.join(HERE, "tas-routes-063.json"), "utf8"));
const gates = JSON.parse(fs.readFileSync(path.join(HERE, "local-gates.json"), "utf8"));
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

function warp(route, gateList) {
  // 1. Find the nearest record point to each gate, in gate order.
  let from = 0;
  const src = [];
  for (const t of gateList) {
    let best = Infinity;
    let bi = from;
    for (let i = from; i < route.length; i++) {
      const dx = route[i][0] - t[0];
      const dy = route[i][1] - t[1];
      const dz = route[i][2] - t[2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    src.push({ i: bi, t });
    from = Math.min(route.length - 1, bi + 5);
  }

  // 2. Pull every point by the inverse-distance sum of the gate offsets.
  //    The first 10 points are fixed and the next RAMP points fade in, so the
  //    start transform stays exact.
  const moved = [];
  for (let i = 0; i < route.length; i++) {
    const p = route[i];
    let wx = 0;
    let wy = 0;
    let wz = 0;
    let ws = 0;
    for (const s of src) {
      const dx = p[0] - route[s.i][0];
      const dy = p[1] - route[s.i][1];
      const dz = p[2] - route[s.i][2];
      const w = 1 / (dx * dx + dy * dy + dz * dz + EPS);
      wx += w * (s.t[0] - route[s.i][0]);
      wy += w * (s.t[1] - route[s.i][1]);
      wz += w * (s.t[2] - route[s.i][2]);
      ws += w;
    }
    const ramp = Math.max(0, Math.min(1, (i - 10) / RAMP));
    moved.push([
      +(p[0] + (wx / ws) * ramp).toFixed(2),
      +(p[1] + (wy / ws) * ramp).toFixed(2),
      +(p[2] + (wz / ws) * ramp).toFixed(2),
      p[3],
    ]);
  }

  // 3. Resample along the moved line with the record's speed profile. This
  //    keeps the record's braking and acceleration, and avoids a fast segment
  //    where the warp stretches the line.
  const cum = [0];
  for (let i = 1; i < moved.length; i++) cum.push(cum[i - 1] + dist(moved[i - 1], moved[i]));
  const total = cum[cum.length - 1];
  const speeds = [];
  for (let i = 0; i < route.length - 1; i++) speeds.push(dist(route[i], route[i + 1]) / 0.02);
  const at = (s) => {
    s = Math.max(0, Math.min(total, s));
    let lo = 0;
    let hi = cum.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const seg = cum[hi] - cum[lo] || 1;
    const u = (s - cum[lo]) / seg;
    const a = moved[lo];
    const b = moved[hi];
    return [
      +(a[0] + (b[0] - a[0]) * u).toFixed(2),
      +(a[1] + (b[1] - a[1]) * u).toFixed(2),
      +(a[2] + (b[2] - a[2]) * u).toFixed(2),
      a[3],
    ];
  };
  const out = [moved[0].slice()];
  let s = 0;
  let k = 0;
  while (s < total - 0.01 && k < 20000) {
    s += speeds[Math.min(k, speeds.length - 1)] * 0.02;
    out.push(at(Math.min(s, total)));
    k++;
  }
  out[out.length - 1] = moved[moved.length - 1].slice();
  return out;
}

const MAX_GATE_DIST = 2; // metres; the replay passes a gate from this close
const out = {};
let missed = false;
for (const key of Object.keys(base)) {
  if (!gates[key]) {
    out[key] = base[key];
    continue;
  }
  const r = warp(base[key], gates[key]);
  out[key] = r;
  console.log("track", key, "points", r.length, "start", r[0].slice(0, 3).join(","), "end", r[r.length - 1].slice(0, 3).join(","));
  gates[key].forEach((g, gi) => {
    let best = Infinity;
    for (const p of r) {
      const dx = p[0] - g[0];
      const dy = p[1] - g[1];
      const dz = p[2] - g[2];
      best = Math.min(best, dx * dx + dy * dy + dz * dz);
    }
    const d = Math.sqrt(best);
    if (d > MAX_GATE_DIST) missed = true;
    console.log("  gate", gi, "dist", d.toFixed(2));
  });
}
if (missed) {
  console.error("A gate is more than " + MAX_GATE_DIST + " m from the line; tas-routes.js was not written.");
  process.exit(1);
}
const file = path.join(ROOT, "tas-routes.js");
fs.writeFileSync(file, "window.PT_TAS_ROUTES = " + JSON.stringify(out) + ";\n");
console.log("tracks", Object.keys(out).length, "bytes", fs.statSync(file).size);

// Seuss Client - advanced physics, time and practice tools.
// This file loads after cheats.js. It uses the public SeussClient API only.
(() => {
  "use strict";
  const C = window.SeussClient;
  if (!C) return;
  const S = C.state;
  const send = C.send;
  const save = C.save;
  const render = C.renderPanels;
  const toast = C.toast;
  const assisted = C.markAssisted;
  const now = () => performance.now();

  // ---------- state defaults for old saves ----------
  S.physics = Object.assign(
    {
      driftAngle: 25,
      gravityDir: "down",
      mass: 1,
      friction: 1,
      size: 1,
      carPreset: "stock",
      nitroOn: false,
    },
    S.physics || {},
  );
  S.time = Object.assign({ scale: 1, paused: false }, S.time || {});
  S.assist = Object.assign({ perfectTurn: false, autoBrake: false }, S.assist || {});
  S.practice = Object.assign({ on: false, loop: false, pointSet: false }, S.practice || {});
  S.input = Object.assign({ recording: false, playing: false, data: null }, S.input || {});
  S.pads = Array.isArray(S.pads) ? S.pads : [];
  // Old saves have no track on the pads. Put them on the last track, so they
  // do not show on every other track.
  const startTrack = String(C.getCurrentTrack() || "").slice(0, 40);
  if (startTrack) {
    let moved = false;
    for (const pad of S.pads) {
      pad.at = 0;
      if (!pad.track) {
        pad.track = startTrack;
        moved = true;
      }
    }
    if (moved) save();
  }
  S.on = S.on || {};
  for (const key of [
    "wallRide",
    "driftLock",
    "bounceProof",
    "momentum",
    "roadMagnet",
    "obstacleRemover",
    "wallRemover",
    "ghostCollisions",
    "practiceLoop",
  ]) {
    if (typeof S.on[key] !== "boolean") S.on[key] = false;
  }
  S.ghostBumpOffset = S.ghostBumpOffset || null;

  const PRESETS = {
    stock: { label: "Stock", mass: 1, friction: 1, size: 1 },
    light: { label: "Light", mass: 0.55, friction: 1.1, size: 1 },
    heavy: { label: "Heavy", mass: 2.2, friction: 1, size: 1 },
    drift: { label: "Drift", mass: 0.9, friction: 0.55, size: 1 },
    tiny: { label: "Tiny", mass: 0.7, friction: 1, size: 0.5 },
    giant: { label: "Giant", mass: 1.8, friction: 1, size: 2 },
  };
  const GRAVITY = {
    down: "Down",
    up: "Up",
    left: "Left",
    right: "Right",
    forward: "Forward",
    back: "Back",
  };
  const PAINT_TYPES = { boost: "Boost pad", ramp: "Ramp" };

  // ---------- worker sync ----------
  function sendCollision(post = send) {
    post({
      messageType: 113,
      noCollisions: !!(S.on.noCollisions || S.on.obstacleRemover || S.on.wallRemover),
    });
  }
  function sendTuning(post = send) {
    const p = S.physics;
    post({ messageType: 126, mass: p.mass, friction: p.friction, size: p.size });
  }
  function sendAll(post = send) {
    post({ messageType: 120, scale: S.time.scale, paused: S.time.paused });
    post({ messageType: 122, on: !!S.on.driftLock, angle: S.physics.driftAngle });
    post({ messageType: 123, on: !!S.physics.nitroOn });
    post({ messageType: 124, dir: S.physics.gravityDir });
    post({ messageType: 125, on: !!S.on.wallRide });
    post({ messageType: 128, steer: !!S.assist.perfectTurn, brake: !!S.assist.autoBrake });
    post({ messageType: 131, loop: !!S.on.practiceLoop });
    post({ messageType: 134, bounceProof: !!S.on.bounceProof, momentum: !!S.on.momentum });
    sendTuning(post);
    sendCollision(post);
  }
  window.SeussExtraPush = () => sendAll();
  window.SeussExtraPushWorker = (worker) => {
    try {
      sendAll((payload) => worker.postMessage(payload));
    } catch {
      // The worker is gone.
    }
  };

  // ---------- time and practice ----------
  function setTime(scale, paused) {
    S.time.scale = Math.max(0.1, Math.min(3, Number(scale) || 1));
    if (typeof paused === "boolean") S.time.paused = paused;
    send({ messageType: 120, scale: S.time.scale, paused: S.time.paused });
    save();
    updateExtraHud();
  }
  function stepFrame() {
    S.time.paused = true;
    send({ messageType: 120, scale: S.time.scale, paused: true, step: 1 });
    save();
    toast("One physics frame");
  }
  function airBrake() {
    send({ messageType: 121, on: true });
    assisted();
    toast("Air brake: 1.5 s freeze");
  }
  function skipCheckpoint() {
    if (!S.practice.on) {
      toast("Turn on Practice mode first");
      return;
    }
    send({ messageType: 102 });
    assisted();
    toast("Jumped to the next checkpoint");
  }
  function restartKeep() {
    send({ messageType: 127 });
    assisted();
    toast("Restart with speed and direction kept");
  }
  function setLoopPoint() {
    send({ messageType: 131, setPoint: true });
    S.practice.pointSet = true;
    save();
    render();
    toast("Practice loop point set");
  }
  function loopNow() {
    if (!S.practice.pointSet) {
      toast("Set a loop point first");
      return;
    }
    send({ messageType: 131, jump: true });
    assisted();
    toast("Restart at the loop point");
  }
  function respawn(text) {
    send({ messageType: 137 });
    assisted();
    toast(text);
  }
  function setPracticeLoop(on) {
    S.on.practiceLoop = !!on;
    send({ messageType: 131, loop: !!on });
    if (on) assisted();
    save();
  }

  // ---------- input recorder ----------
  function startRecord() {
    S.input.recording = true;
    S.input.data = null;
    S.input.playing = false;
    send({ messageType: 129, on: true });
    assisted();
    save();
    render();
    toast("Recording your inputs");
  }
  function stopRecord() {
    send({ messageType: 129, on: false });
    toast("Saving the input record...");
  }
  function playInput() {
    if (!Array.isArray(S.input.data) || !S.input.data.length) {
      toast("Record an input first");
      return;
    }
    S.input.playing = true;
    S.input.recording = false;
    send({ messageType: 130, inputs: S.input.data });
    assisted();
    save();
    render();
    toast("Playing your inputs");
  }
  function stopPlay() {
    send({ messageType: 130, inputs: null });
    S.input.playing = false;
    save();
    render();
  }

  // ---------- car tuning ----------
  function applyPreset(name) {
    const p = PRESETS[name] || PRESETS.stock;
    S.physics.carPreset = name;
    S.physics.mass = p.mass;
    S.physics.friction = p.friction;
    S.physics.size = p.size;
    sendTuning();
    assisted();
    save();
    render();
    toast("Car handling: " + p.label);
  }
  function setTuning(field, value) {
    S.physics.carPreset = "custom";
    S.physics[field] = Number(value);
    sendTuning();
    save();
  }

  // ---------- shortcut pads ----------
  function trackName() {
    return String(C.getCurrentTrack() || "").slice(0, 40);
  }
  function padIsHere(pad) {
    const track = trackName();
    return !pad.track || !track || pad.track === track;
  }
  function addPad(x, y, z, type) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    S.pads.push({
      x,
      y: Number(y) || 0,
      z,
      type: type === "ramp" ? "ramp" : "boost",
      track: trackName(),
      at: 0,
    });
    if (S.pads.length > 120) S.pads.shift();
    save();
    render();
    return true;
  }
  function paintAtCar() {
    const car = C.telemetry.car;
    if (!car || !car.position || !car.quaternion) {
      toast("Start a run first");
      return;
    }
    const q = car.quaternion;
    const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
    const x = car.position.x + Math.sin(yaw) * 8;
    const z = car.position.z + Math.cos(yaw) * 8;
    if (addPad(x, car.position.y, z, paint.type)) toast("Pad placed ahead of the car");
  }
  function resetPads(scope) {
    const here = trackName();
    const before = S.pads.length;
    if (scope === "all") S.pads = [];
    else S.pads = S.pads.filter((pad) => !padIsHere(pad));
    const removed = before - S.pads.length;
    save();
    render();
    if (!removed) {
      toast("No pads to reset");
      return;
    }
    toast(
      removed +
        " pad" +
        (removed === 1 ? "" : "s") +
        " reset" +
        (scope === "all" || !here ? " on all tracks" : " on this track"),
    );
  }
  const paint = { mode: false, type: "boost" };
  function togglePaintMode() {
    paint.mode = !paint.mode;
    toast(paint.mode ? "Click the track to place " + PAINT_TYPES[paint.type].toLowerCase() : "Paint mode off");
    render();
  }

  // ---------- best segments ----------
  function segmentData() {
    const track = C.getCurrentTrack();
    const all = C.getGhosts().filter(
      (g) =>
        !g.assisted &&
        !String(g.id || "").startsWith("seg") &&
        Array.isArray(g.samples) &&
        g.samples.length > 1 &&
        Array.isArray(g.splits) &&
        (!track || g.track === track || C.getGhosts().length === 1),
    );
    const usable = all.filter((g) => g.splits.length > 0);
    if (!usable.length) return null;
    const count = Math.max(...usable.map((g) => g.splits.length)) + 1;
    const segments = [];
    for (let i = 0; i < count; i++) {
      let best = null;
      for (const g of usable) {
        const bounds = [0, ...g.splits.map((s) => Number(s.t) || 0), Number(g.time) || 0];
        if (bounds.length < count + 1) continue;
        const start = bounds[i];
        const end = bounds[i + 1];
        const time = end - start;
        if (!(time > 0.05)) continue;
        if (!best || time < best.time) best = { time, start, end, ghost: g };
      }
      if (best) segments.push(best);
      else segments.push(null);
    }
    const total = segments.reduce((sum, s) => sum + (s ? s.time : 0), 0);
    return { segments, total, track: usable[0].track };
  }
  function stitchBest() {
    const data = segmentData();
    if (!data) {
      toast("Finish a clean run with splits first");
      return;
    }
    if (data.segments.some((s) => !s)) {
      toast("Not enough checkpoints in the saved runs");
      return;
    }
    const samples = [];
    const splits = [];
    let offset = 0;
    let lastT = -1;
    for (let i = 0; i < data.segments.length; i++) {
      const seg = data.segments[i];
      let added = 0;
      for (const s of seg.ghost.samples) {
        if (s[0] < seg.start || s[0] > seg.end) continue;
        const t = Math.max(lastT, s[0] - seg.start + offset);
        if (samples.length && t <= lastT) continue;
        samples.push([t, s[1], s[2], s[3], s[4]]);
        lastT = t;
        added++;
      }
      if (!added) {
        toast("A segment has no samples");
        return;
      }
      offset += seg.time;
      if (i < data.segments.length - 1) splits.push({ cp: i + 1, t: offset });
    }
    const total = samples.length ? samples[samples.length - 1][0] : offset;
    for (const split of splits) split.t = Math.min(split.t, total);
    const ghost = {
      id: "seg" + Date.now().toString(36),
      track: data.track,
      time: total,
      at: Date.now(),
      assisted: false,
      splits,
      samples,
    };
    C.addGhost(ghost);
    S.ghost.selected = ghost.id;
    S.ghost.show = true;
    save();
    render();
    toast("Best-segment ghost built: " + total.toFixed(2) + " s (theoretical)");
  }

  // ---------- ghost helpers ----------
  function ghostPoint(g, t) {
    if (!g || !Array.isArray(g.samples) || !g.samples.length) return null;
    const list = g.samples;
    let lo = 0;
    let hi = list.length - 1;
    if (t <= list[0][0]) return { x: list[0][1], y: list[0][2], z: list[0][3] };
    if (t >= list[hi][0]) return { x: list[hi][1], y: list[hi][2], z: list[hi][3] };
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (list[mid][0] <= t) lo = mid;
      else hi = mid;
    }
    const a = list[lo];
    const b = list[hi];
    const span = b[0] - a[0] || 1;
    const f = Math.max(0, Math.min(1, (t - a[0]) / span));
    return {
      x: a[1] + (b[1] - a[1]) * f,
      y: a[2] + (b[2] - a[2]) * f,
      z: a[3] + (b[3] - a[3]) * f,
    };
  }
  function activeGhost() {
    const list = C.getGhosts();
    return list.find((g) => g.id === S.ghost.selected) || list.find((g) => g.track === C.getCurrentTrack()) || null;
  }

  // ---------- world projection ----------
  function mul4(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        o[c * 4 + r] =
          a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3];
    return o;
  }
  function inv4(m) {
    const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
    const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
    const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
    const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    return [
      (a11 * b11 - a12 * b10 + a13 * b09) * det,
      (a02 * b10 - a01 * b11 - a03 * b09) * det,
      (a31 * b05 - a32 * b04 + a33 * b03) * det,
      (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det,
      (a00 * b11 - a02 * b08 + a03 * b07) * det,
      (a32 * b02 - a30 * b05 - a33 * b01) * det,
      (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det,
      (a01 * b08 - a00 * b10 - a03 * b06) * det,
      (a30 * b04 - a31 * b02 + a33 * b00) * det,
      (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det,
      (a00 * b09 - a01 * b07 + a02 * b06) * det,
      (a31 * b01 - a30 * b03 - a32 * b00) * det,
      (a20 * b03 - a21 * b01 + a22 * b00) * det,
    ];
  }
  function screenToWorld(cx, cy, planeY) {
    const p = C.glMats.proj;
    const v = C.glMats.view;
    if (!p || !v) return null;
    const inv = inv4(mul4(p, v));
    if (!inv) return null;
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const nx = (cx / w) * 2 - 1;
    const ny = -(cy / h) * 2 + 1;
    const un = (z) => {
      const x = inv[0] * nx + inv[4] * ny + inv[8] * z + inv[12];
      const y = inv[1] * nx + inv[5] * ny + inv[9] * z + inv[13];
      const zz = inv[2] * nx + inv[6] * ny + inv[10] * z + inv[14];
      const ww = inv[3] * nx + inv[7] * ny + inv[11] * z + inv[15];
      return { x: x / ww, y: y / ww, z: zz / ww };
    };
    const a = un(-1);
    const b = un(1);
    const dy = b.y - a.y;
    if (Math.abs(dy) < 1e-6) return null;
    const t = (planeY - a.y) / dy;
    if (!Number.isFinite(t)) return null;
    return { x: a.x + (b.x - a.x) * t, y: planeY, z: a.z + (b.z - a.z) * t };
  }

  // ---------- extra HUD ----------
  const hud = document.createElement("div");
  hud.id = "pt-extra-hud";
  hud.innerHTML =
    '<div class="pt-extra-hud-head"><span>NITRO</span><strong id="pt-nitro-val">100%</strong></div>' +
    '<div class="pt-nitro-track"><div id="pt-nitro-fill" class="pt-nitro-fill"></div></div>' +
    '<div id="pt-extra-status" class="pt-extra-status"></div>';
  document.body.appendChild(hud);
  const nitroFill = hud.querySelector("#pt-nitro-fill");
  const nitroVal = hud.querySelector("#pt-nitro-val");
  const statusEl = hud.querySelector("#pt-extra-status");
  function updateExtraHud() {
    const on = S.on.hud !== false;
    hud.style.display = on ? "flex" : "none";
    if (!on) return;
    const car = C.telemetry.car;
    const bar = car && Number.isFinite(car.nitroBar) ? Math.max(0, Math.min(1, car.nitroBar)) : 1;
    nitroFill.style.width = (bar * 100).toFixed(1) + "%";
    nitroVal.textContent = Math.round(bar * 100) + "%";
    const bits = [];
    if (S.time.scale !== 1) bits.push(S.time.scale.toFixed(2) + "x");
    if (S.time.paused) bits.push("PAUSED");
    if (S.practice.on) bits.push("PRACTICE");
    if (S.assist.perfectTurn) bits.push("TURN");
    if (S.assist.autoBrake) bits.push("BRAKE");
    statusEl.textContent = bits.join("  ");
  }
  setInterval(updateExtraHud, 100);

  // ---------- pad and ghost loop ----------
  const overlay = document.createElement("canvas");
  overlay.id = "pt-extra-overlay";
  document.body.appendChild(overlay);
  function resizeOverlay() {
    const dpr = window.devicePixelRatio || 1;
    overlay.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    overlay.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    overlay.style.width = window.innerWidth + "px";
    overlay.style.height = window.innerHeight + "px";
  }
  resizeOverlay();
  window.addEventListener("resize", resizeOverlay);

  function drawOverlay() {
    const dpr = window.devicePixelRatio || 1;
    const ctx = overlay.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const pad of S.pads) {
      if (!padIsHere(pad)) continue;
      const pt = C.projectPoint(pad.x, pad.y + 0.25, pad.z);
      if (!pt) continue;
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = pad.type === "ramp" ? "rgba(244,114,182,0.22)" : "rgba(34,211,238,0.22)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = pad.type === "ramp" ? "#f472b6" : "#22d3ee";
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.font = "600 10px Segoe UI, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pad.type === "ramp" ? "RAMP" : "BOOST", pt.x, pt.y + 3);
      ctx.restore();
    }
    requestAnimationFrame(drawOverlay);
  }
  requestAnimationFrame(drawOverlay);

  let lastGhostHit = 0;
  let lastMagnet = 0;
  setInterval(() => {
    const t = now();
    const car = C.telemetry.car;
    if (!car || !car.hasStarted || !car.position) return;

    // Shortcut pads.
    for (const pad of S.pads) {
      if (!padIsHere(pad)) continue;
      const dx = car.position.x - pad.x;
      const dz = car.position.z - pad.z;
      if (dx * dx + dz * dz < 100 && t - (pad.at || 0) > 1200) {
        pad.at = t;
        send({
          messageType: 133,
          forward: pad.type === "ramp" ? 6 : 14,
          up: pad.type === "ramp" ? 9 : 0,
        });
        assisted();
      }
    }

    // Road magnet.
    if (S.on.roadMagnet && car.position.y < -25 && t - lastMagnet > 2500) {
      lastMagnet = t;
      respawn("Road magnet: respawned at the last safe point");
    }

    // Ghost collision.
    if (S.on.ghostCollisions && !car.hasFinished) {
      const ghost = activeGhost();
      const p = ghostPoint(ghost, Math.max(0, Number(car.frames) / 1000));
      if (p) {
        const dx = car.position.x - p.x;
        const dz = car.position.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 3.2 && t - lastGhostHit > 450) {
          lastGhostHit = t;
          send({ messageType: 132, x: (dx / d) * 2.5, z: (dz / d) * 2.5 });
          S.ghostBumpOffset = { x: (-dx / d) * 0.55, z: (-dz / d) * 0.55, until: t + 350 };
          assisted();
        }
      }
    }
  }, 100);

  // Click to paint. Capture so the game does not also treat it as a click.
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!paint.mode) return;
      if (S.open) return;
      const car = C.telemetry.car;
      if (!car || !car.position) return;
      const target = screenToWorld(event.clientX, event.clientY, car.position.y);
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      if (addPad(target.x, car.position.y, target.z, paint.type)) {
        toast(PAINT_TYPES[paint.type] + " placed");
      }
    },
    true,
  );

  // ---------- hotkeys ----------
  window.addEventListener("keydown", (event) => {
    if (S.open) return;
    const tag = (event.target && event.target.tagName) || "";
    if (/input|textarea|select/i.test(tag)) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    switch (event.code) {
      case "KeyH":
        airBrake();
        break;
      case "KeyN":
        S.physics.nitroOn = !S.physics.nitroOn;
        send({ messageType: 123, on: S.physics.nitroOn });
        assisted();
        save();
        break;
      case "KeyK":
        skipCheckpoint();
        break;
      case "KeyY":
        restartKeep();
        break;
      case "KeyJ":
        loopNow();
        break;
      default:
        return;
    }
    event.preventDefault();
  });

  // ---------- panel ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function btn(label, onClick) {
    const b = el("button", "pt-action", label);
    b.type = "button";
    b.addEventListener("click", (event) => {
      event.stopPropagation();
      onClick();
    });
    return b;
  }
  function item(title, desc, control) {
    const row = el("div", "pt-module");
    const text = el("div", "pt-module-text");
    text.appendChild(el("div", "pt-module-name", title));
    if (desc) text.appendChild(el("div", "pt-extra-note", desc));
    if (control) text.appendChild(control);
    row.appendChild(text);
    return row;
  }
  function toggle(title, desc, key, onChange) {
    const b = btn(S.on[key] ? "On" : "Off", () => {
      S.on[key] = !S.on[key];
      if (onChange) onChange(S.on[key]);
      save();
      render();
    });
    b.classList.add("pt-extra-toggle");
    if (S.on[key]) b.classList.add("pt-on");
    return item(title, desc, b);
  }
  function toggleState(title, desc, get, set) {
    const b = btn(get() ? "On" : "Off", () => {
      set(!get());
      save();
      render();
    });
    b.classList.add("pt-extra-toggle");
    if (get()) b.classList.add("pt-on");
    return item(title, desc, b);
  }
  function range(label, min, max, step, value, suffix, onInput) {
    const wrap = el("div", "pt-extra-row");
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const out = el("span", "pt-extra-value", Number(value).toFixed(step < 1 ? 2 : 0) + suffix);
    input.addEventListener("input", () => {
      const v = Number(input.value);
      out.textContent = v.toFixed(step < 1 ? 2 : 0) + suffix;
      onInput(v);
    });
    wrap.append(input, out);
    return item(label, "", wrap);
  }
  function select(label, options, value, onChange) {
    const sel = document.createElement("select");
    sel.className = "pt-select";
    for (const [key, text] of Object.entries(options)) {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = text;
      if (key === value) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => onChange(sel.value));
    return item(label, "", sel);
  }
  function section(title) {
    return el("div", "pt-block-title", title);
  }

  function renderPanel(panelsEl) {
    const panel = el("section", "pt-panel pt-wide pt-extra-panel");
    const head = el("div", "pt-panel-head");
    head.innerHTML = "<span>Advanced</span><span class='pt-count'>physics, time, practice</span>";
    const collapse = el("button", "pt-collapse", "\u25be");
    collapse.type = "button";
    collapse.addEventListener("click", (event) => {
      event.stopPropagation();
      panel.classList.toggle("pt-collapsed");
    });
    head.appendChild(collapse);
    const body = el("div", "pt-panel-body");
    panel.append(head, body);

    body.appendChild(section("Air and surface"));
    body.appendChild(
      item(
        "Air brake",
        "Freeze in midair for 1.5 s. Hotkey H. The car keeps its momentum when it lands.",
        btn("Freeze", airBrake),
      ),
    );
    body.appendChild(
      toggle("Wall ride", "Stick to walls and ceilings while you hold throttle.", "wallRide", (on) => {
        send({ messageType: 125, on });
        if (on) assisted();
      }),
    );
    body.appendChild(
      select("Gravity direction", GRAVITY, S.physics.gravityDir, (dir) => {
        S.physics.gravityDir = dir;
        send({ messageType: 124, dir });
        assisted();
        save();
        render();
      }),
    );
    const driftToggle = toggle("Drift lock", "Hold the chosen drift angle at full speed.", "driftLock", (on) => {
      send({ messageType: 122, on, angle: S.physics.driftAngle });
      if (on) assisted();
    });
    body.appendChild(driftToggle);
    body.appendChild(
      range("Drift angle", 5, 60, 1, S.physics.driftAngle, "\u00b0", (v) => {
        S.physics.driftAngle = v;
        send({ messageType: 122, on: !!S.on.driftLock, angle: v });
        save();
      }),
    );
    body.appendChild(
      toggle("Bounce-proof landings", "Jumps do not lose speed on touchdown.", "bounceProof", (on) => {
        send({ messageType: 134, bounceProof: on, momentum: !!S.on.momentum });
        if (on) assisted();
      }),
    );
    body.appendChild(
      toggle("Momentum keeper", "Keep speed through crashes and manual resets.", "momentum", (on) => {
        send({ messageType: 134, bounceProof: !!S.on.bounceProof, momentum: on });
        if (on) assisted();
      }),
    );
    body.appendChild(
      toggleState(
        "Nitro",
        "Unlimited boost with a recharge bar. Hotkey N.",
        () => !!S.physics.nitroOn,
        (on) => {
          S.physics.nitroOn = on;
          send({ messageType: 123, on });
          if (on) assisted();
        },
      ),
    );
    body.appendChild(
      toggle("Road magnet", "Respawn at the last safe point after a fall.", "roadMagnet", (on) => {
        if (on) assisted();
      }),
    );

    body.appendChild(section("Time and run control"));
    body.appendChild(
      item(
        "Time scale",
        "0.1x to 3x for the whole game. Pause and step are exact worker frames.",
        (() => {
          const wrap = el("div", "pt-extra-row");
          const input = document.createElement("input");
          input.type = "range";
          input.min = "0.1";
          input.max = "3";
          input.step = "0.05";
          input.value = String(S.time.scale);
          const out = el("span", "pt-extra-value", S.time.scale.toFixed(2) + "x");
          input.addEventListener("input", () => {
            out.textContent = Number(input.value).toFixed(2) + "x";
            setTime(input.value, S.time.paused);
          });
          wrap.append(input, out);
          wrap.append(btn("1x", () => { setTime(1, false); render(); }));
          wrap.append(btn(S.time.paused ? "Resume" : "Pause", () => {
            setTime(S.time.scale, !S.time.paused);
            render();
          }));
          wrap.append(btn("Step", stepFrame));
          return wrap;
        })(),
      ),
    );
    body.appendChild(
      toggleState(
        "Practice mode",
        "Checkpoint skip and loops only work in practice.",
        () => !!S.practice.on,
        (on) => {
          S.practice.on = on;
          if (!on) {
            S.on.practiceLoop = false;
            S.practice.loop = false;
            send({ messageType: 131, loop: false });
          }
        },
      ),
    );
    body.appendChild(
      item("Checkpoint skip", "Jump to the next checkpoint. Hotkey K. Practice only.", btn("Skip", skipCheckpoint)),
    );
    body.appendChild(
      item("Restart, keep speed", "Restart at the start or last checkpoint with speed and direction. Hotkey Y.", btn("Restart", restartKeep)),
    );
    body.appendChild(
      item(
        "Practice loop",
        "Set a point, then restart there on demand or after a fall. Hotkey J jumps.",
        (() => {
          const wrap = el("div", "pt-extra-row");
          wrap.append(btn("Set point", setLoopPoint));
          wrap.append(btn("Loop now", loopNow));
          const loopBtn = btn(S.on.practiceLoop ? "Loop: On" : "Loop: Off", () => {
            setPracticeLoop(!S.on.practiceLoop);
            render();
          });
          if (S.on.practiceLoop) loopBtn.classList.add("pt-on");
          wrap.append(loopBtn);
          return wrap;
        })(),
      ),
    );
    const seg = segmentData();
    body.appendChild(
      item(
        "Best-segment stitcher",
        seg
          ? "Theoretical best: " + seg.total.toFixed(2) + " s from " + seg.segments.filter(Boolean).length + " segments."
          : "Save clean runs with checkpoints to build a theoretical best.",
        btn("Build best ghost", stitchBest),
      ),
    );

    body.appendChild(section("Input recorder and TAS"));
    body.appendChild(
      item(
        "Input recorder",
        S.input.recording
          ? "Recording now. Press Stop, then Play."
          : S.input.data
            ? "Saved " + S.input.data.length + " input samples."
            : "Records throttle, brake and steering at 200 Hz.",
        (() => {
          const wrap = el("div", "pt-extra-row");
          if (S.input.recording) wrap.append(btn("Stop", stopRecord));
          else wrap.append(btn("Record", startRecord));
          if (S.input.playing) wrap.append(btn("Stop playback", stopPlay));
          else wrap.append(btn("Play", playInput));
          return wrap;
        })(),
      ),
    );
    body.appendChild(
      item(
        "Tool-assisted mode",
        "Slow time, pause, step, rewind to the last safe point, then re-record.",
        (() => {
          const wrap = el("div", "pt-extra-row");
          wrap.append(btn("0.25x", () => { setTime(0.25, false); render(); }));
          wrap.append(btn("Pause", () => { setTime(S.time.scale, true); render(); }));
          wrap.append(btn("Step", stepFrame));
          wrap.append(btn("Restart", restartKeep));
          wrap.append(btn("Rewind", () => respawn("Rewound to the last safe point")));
          wrap.append(btn(S.input.recording ? "Stop rec" : "Record", () => {
            if (S.input.recording) stopRecord();
            else startRecord();
          }));
          return wrap;
        })(),
      ),
    );

    body.appendChild(section("Car and world"));
    body.appendChild(
      select(
        "Car swap",
        Object.fromEntries(Object.entries(PRESETS).map(([k, v]) => [k, v.label])),
        S.physics.carPreset === "custom" ? "stock" : S.physics.carPreset,
        applyPreset,
      ),
    );
    body.appendChild(
      range("Mass", 0.3, 3, 0.05, S.physics.mass, "x", (v) => setTuning("mass", v)),
    );
    body.appendChild(
      range("Friction", 0.2, 2, 0.05, S.physics.friction, "x", (v) => setTuning("friction", v)),
    );
    body.appendChild(
      range("Size", 0.5, 2, 0.05, S.physics.size, "x", (v) => setTuning("size", v)),
    );
    body.appendChild(
      toggle("Obstacle remover", "Remove cones, blocks and barriers from collisions.", "obstacleRemover", (on) => {
        sendCollision();
        if (on) assisted();
      }),
    );
    body.appendChild(
      toggle("Wall remover", "Drive through walls and barriers. The visible mesh stays.", "wallRemover", (on) => {
        sendCollision();
        if (on) assisted();
      }),
    );
    const padsHere = S.pads.filter((pad) => padIsHere(pad)).length;
    body.appendChild(
      item(
        "Shortcut painter",
        "Place a boost pad or ramp. " +
          (padsHere ? padsHere + " pad" + (padsHere === 1 ? "" : "s") + " on this track. " : "") +
          (S.pads.length > padsHere
            ? S.pads.length - padsHere + " on other tracks. "
            : "") +
          "Click the track, or place one ahead of the car. Pads are 2D markers with a real impulse.",
        (() => {
          const wrap = el("div", "pt-extra-row");
          const sel = document.createElement("select");
          sel.className = "pt-select";
          for (const [k, label] of Object.entries(PAINT_TYPES)) {
            const o = document.createElement("option");
            o.value = k;
            o.textContent = label;
            if (k === paint.type) o.selected = true;
            sel.appendChild(o);
          }
          sel.addEventListener("change", () => {
            paint.type = sel.value;
          });
          const modeBtn = btn(paint.mode ? "Stop painting" : "Paint at cursor", () => {
            togglePaintMode();
          });
          if (paint.mode) modeBtn.classList.add("pt-on");
          const reset = btn("Reset pads", () => resetPads("track"));
          reset.disabled = padsHere === 0;
          reset.title = "Remove the boost pads and ramps on this track";
          wrap.append(sel, modeBtn, btn("At car", paintAtCar), reset);
          if (S.pads.length > padsHere) {
            const all = btn("Reset all", () => resetPads("all"));
            all.title = "Remove every boost pad and ramp on every track";
            wrap.append(all);
          }
          return wrap;
        })(),
      ),
    );
    body.appendChild(
      toggle("Ghost collisions", "Bump and push your ghost. The push is real; the ghost is a replay.", "ghostCollisions", (on) => {
        if (on) assisted();
      }),
    );
    body.appendChild(
      item(
        "Editing limits",
        "Obstacle remover and Wall remover share the collision-off flag, so each removes both object and wall collisions. The visible meshes stay. Car swap, mass, friction and size change handling and collisions, not the 3D body.",
        null,
      ),
    );

    body.appendChild(section("Assists"));
    body.appendChild(
      toggleState(
        "Perfect-turn assist",
        "Auto-steers through corners. You control the speed.",
        () => !!S.assist.perfectTurn,
        (on) => {
          S.assist.perfectTurn = on;
          send({ messageType: 128, steer: on, brake: !!S.assist.autoBrake });
          if (on) assisted();
        },
      ),
    );
    body.appendChild(
      toggleState(
        "Auto-brake",
        "Brakes before corners. Steering stays with you.",
        () => !!S.assist.autoBrake,
        (on) => {
          S.assist.autoBrake = on;
          send({ messageType: 128, steer: !!S.assist.perfectTurn, brake: on });
          if (on) assisted();
        },
      ),
    );
    body.appendChild(
      item(
        "Practice loop hotkeys",
        "H air brake | N nitro | K checkpoint skip | Y restart keep | J loop point",
        el("div", "pt-extra-note", "The old menu keys still work."),
      ),
    );

    panelsEl.appendChild(panel);
  }

  window.SeussModules = { render: renderPanel };
  const tabs = document.querySelector(".pt-tabs");
  if (tabs) {
    const advanced = document.createElement("button");
    advanced.className = "pt-tab pt-advanced-tab";
    advanced.textContent = "Advanced";
    advanced.title = "Open the advanced physics, time and practice tools";
    advanced.addEventListener("click", (event) => {
      event.stopPropagation();
      C.open();
      S.tab = "modules";
      render();
      setTimeout(() => {
        const panel = document.querySelector(".pt-extra-panel");
        if (panel) panel.scrollIntoView({ block: "start" });
      }, 80);
    });
    tabs.appendChild(advanced);
  }
  sendAll();
  updateExtraHud();
  render();
})();

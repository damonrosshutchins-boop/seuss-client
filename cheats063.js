// PolyTrack 0.6.3 visual speed/fly controls.
// The game worker owns the real physics: race time and checkpoints come from the
// worker, not from the car position or speed shown here. The warning below says so.
(() => {
  "use strict";
  const WARNING_BODY = "These visual controls do not change the race time or checkpoints.";
  const WARNING = "VISUAL ONLY: " + WARNING_BODY;
  const S = {
    fly: false,
    speed: 1,
    worker: null,
    shown: null,
    pos: null,
    cars: null,
    keys: Object.create(null),
    hud: null,
    note: null,
    noteTimer: 0,
    lastAt: 0,
    err: null,
  };
  window.__pt063 = S;

  const toast = () => {
    if (!S.note) {
      S.note = document.createElement("div");
      S.note.id = "pt063-note";
      S.note.style.cssText =
        "position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
        "background:linear-gradient(155deg,rgba(42,18,30,.97),rgba(20,10,16,.98));color:#ffd9a3;" +
        "font:700 12px/1.45 'Segoe UI',Inter,system-ui,sans-serif;letter-spacing:.2px;padding:10px 14px;" +
        "border-radius:10px;border:1px solid rgba(255,190,90,.4);border-left:3px solid #ffb347;" +
        "box-shadow:0 12px 34px rgba(0,0,0,.55),0 0 18px rgba(255,150,60,.12);" +
        "pointer-events:none;text-align:center;max-width:min(360px,calc(100vw - 24px))";
      document.body.appendChild(S.note);
    }
    S.note.textContent = WARNING;
    S.note.style.display = "block";
    clearTimeout(S.noteTimer);
    S.noteTimer = setTimeout(() => {
      S.note.style.display = "none";
    }, 4000);
  };

  const updateHud = () => {
    if (!S.hud) return;
    S.hud.innerHTML =
      "<div style='display:flex;align-items:center;gap:6px;margin-bottom:4px'>" +
      "<span style='width:8px;height:8px;border-radius:50%;background:#b98cff;box-shadow:0 0 8px #b98cff'></span>" +
      "<b style='font-size:12.5px;letter-spacing:.3px'>POLYTRACK <span style='color:#b98cff'>0.6.3</span></b></div>" +
      "<div style='color:#ffd166;font-weight:700;font-size:10.5px;line-height:1.4;margin-bottom:5px'>VISUAL ONLY: " + WARNING_BODY + "</div>" +
      "<div style='color:#cfc7e6'>F fly <b id=\"pt063-fly\">" + (S.fly ? "ON" : "OFF") + "</b>" +
      "<span style='color:#6f6688'> &middot; </span>X speed <b id=\"pt063-speed\">x" + S.speed + "</b></div>" +
      "<div style='color:#8f86a6;margin-top:2px'>E up &middot; Q down &middot; WASD move</div>";
  };
  const boot = () => {
    if (S.hud) return;
    if (!document.getElementById("pt063-style")) {
      const style = document.createElement("style");
      style.id = "pt063-style";
      style.textContent =
        "#pt063-hud, #pt063-hud * { font-family: 'Segoe UI', Inter, system-ui, sans-serif !important; }" +
        "#pt063-note, #pt063-note * { font-family: 'Segoe UI', Inter, system-ui, sans-serif !important; }";
      (document.head || document.documentElement).appendChild(style);
    }
    S.hud = document.createElement("div");
    S.hud.id = "pt063-hud";
    S.hud.style.cssText =
      "position:fixed;left:10px;bottom:64px;z-index:2147483646;color:#f3efff;" +
      "font:12px/1.5 'Segoe UI',Inter,system-ui,sans-serif;padding:10px 12px;" +
      "border-radius:10px;border:1px solid rgba(176,128,255,.32);border-left:3px solid #b06bff;" +
      "background:linear-gradient(155deg,rgba(32,21,62,.94),rgba(14,11,26,.96));" +
      "box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.06);" +
      "backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);" +
      "pointer-events:none;max-width:min(340px,calc(100vw - 20px))";
    document.body.appendChild(S.hud);
    updateHud();
  };
  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot);

  addEventListener(
    "keydown",
    (e) => {
      S.keys[e.code] = true;
      if (e.code === "KeyF" && !e.repeat) {
        S.fly = !S.fly;
        S.pos = S.worker ? { x: S.worker.x, y: S.worker.y, z: S.worker.z } : null;
        S.shown = null;
        S.cars = null;
        updateHud();
        toast();
      }
      if (e.code === "KeyX" && !e.repeat) {
        S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 4 : S.speed === 4 ? 8 : 1;
        S.shown = null;
        S.cars = null;
        updateHud();
        toast();
      }
      if (S.fly && /^(KeyW|KeyA|KeyS|KeyD|KeyE|KeyQ)$/.test(e.code)) e.preventDefault();
    },
    true
  );
  addEventListener(
    "keyup",
    (e) => {
      S.keys[e.code] = false;
    },
    true
  );

  function parse(buf) {
    const dv = new DataView(buf);
    const u = new Uint8Array(buf);
    if (dv.byteLength < 64) return null;
    const posOff = 14 + (u[11] & 2 ? 3 : 0);
    if (posOff + 28 > dv.byteLength) return null;
    return {
      id: u[0] | (u[1] << 8) | (u[2] << 16) | (u[3] << 24),
      dv,
      posOff,
      worker: {
        x: dv.getFloat32(posOff, true),
        y: dv.getFloat32(posOff + 4, true),
        z: dv.getFloat32(posOff + 8, true),
      },
      q: {
        x: dv.getFloat32(posOff + 12, true),
        y: dv.getFloat32(posOff + 16, true),
        z: dv.getFloat32(posOff + 20, true),
        w: dv.getFloat32(posOff + 24, true),
      },
    };
  }
  function setPos(item, p) {
    item.dv.setFloat32(item.posOff, p.x, true);
    item.dv.setFloat32(item.posOff + 4, p.y, true);
    item.dv.setFloat32(item.posOff + 8, p.z, true);
  }

  function applyMessage(buffers) {
    const items = [];
    for (const buf of buffers) {
      const it = parse(buf);
      if (it) items.push(it);
    }
    if (!items.length) return;
    const first = items[0];
    S.worker = { x: first.worker.x, y: first.worker.y, z: first.worker.z };
    const now = performance.now();
    const dt = Math.min(0.03, Math.max(0.001, (now - S.lastAt) / 1000 || 0.016));
    S.lastAt = now;

    if (S.fly) {
      if (!S.pos) S.pos = { x: first.worker.x, y: first.worker.y, z: first.worker.z };
      const fx = 2 * (first.q.x * first.q.z + first.q.w * first.q.y);
      const fz = 1 - 2 * (first.q.x * first.q.x + first.q.y * first.q.y);
      const rx = 1 - 2 * (first.q.y * first.q.y + first.q.z * first.q.z);
      const rz = 2 * (first.q.x * first.q.z - first.q.w * first.q.y);
      const step = 12 * dt;
      if (S.keys.KeyW) {
        S.pos.x += fx * step;
        S.pos.z += fz * step;
      }
      if (S.keys.KeyS) {
        S.pos.x -= fx * step;
        S.pos.z -= fz * step;
      }
      if (S.keys.KeyD) {
        S.pos.x += rx * step;
        S.pos.z += rz * step;
      }
      if (S.keys.KeyA) {
        S.pos.x -= rx * step;
        S.pos.z -= rz * step;
      }
      if (S.keys.KeyE) S.pos.y += step;
      if (S.keys.KeyQ) S.pos.y -= step;
      for (const it of items) setPos(it, S.pos);
      S.shown = { x: S.pos.x, y: S.pos.y, z: S.pos.z };
      return;
    }

    if (S.speed > 1) {
      if (!S.cars) S.cars = new Map();
      for (const it of items) {
        let c = S.cars.get(it.id);
        if (!c) {
          c = { shown: { x: it.worker.x, y: it.worker.y, z: it.worker.z }, last: { x: it.worker.x, y: it.worker.y, z: it.worker.z } };
          S.cars.set(it.id, c);
        }
        c.shown.x += (it.worker.x - c.last.x) * S.speed;
        c.shown.y += (it.worker.y - c.last.y) * S.speed;
        c.shown.z += (it.worker.z - c.last.z) * S.speed;
        setPos(it, c.shown);
        const speedOff = 7;
        if (speedOff + 4 <= it.dv.byteLength) {
          it.dv.setFloat32(speedOff, it.dv.getFloat32(speedOff, true) * S.speed, true);
        }
        c.last = { x: it.worker.x, y: it.worker.y, z: it.worker.z };
      }
      const c0 = S.cars.get(first.id);
      S.shown = c0 ? { x: c0.shown.x, y: c0.shown.y, z: c0.shown.z } : { x: first.worker.x, y: first.worker.y, z: first.worker.z };
    } else {
      S.shown = { x: first.worker.x, y: first.worker.y, z: first.worker.z };
    }
  }

  const RealWorker = window.Worker;
  window.Worker = function (url, opts) {
    const w = new RealWorker(url, opts);
    // Added before the game's own listener, so the game sees the changed state.
    w.addEventListener("message", (e) => {
      const d = e.data;
      if (!d || d.messageType !== 10 || !Array.isArray(d.carStateBuffers)) return;
      try {
        applyMessage(d.carStateBuffers);
      } catch (err) {
        S.err = String(err);
      }
    });
    return w;
  };
})();

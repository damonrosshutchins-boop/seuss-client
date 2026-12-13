// PolyTrack 0.6.3 speed and fly controls.
// The TAS worker patch applies the extra physics steps (speed) and the car velocity (fly),
// so both controls change the real car, race time and checkpoints.
(() => {
  "use strict";
  const S = {
    fly: false,
    speed: 1,
    keys: Object.create(null),
    hud: null,
    note: null,
    noteTimer: 0,
    err: null,
  };
  window.__pt063 = S;

  const send = () => {
    S.err = null;
    if (window.__pt) {
      window.__pt.rate = S.speed;
      window.__pt.fly.on = S.fly;
      window.__pt.fly.up = !!S.keys.KeyE;
      window.__pt.fly.down = !!S.keys.KeyQ;
      window.__pt.fly.fwd = !!S.keys.KeyW;
      window.__pt.fly.back = !!S.keys.KeyS;
      window.__pt.fly.left = !!S.keys.KeyA;
      window.__pt.fly.right = !!S.keys.KeyD;
    }
    if (typeof window.__ptSend === "function") window.__ptSend();
    else S.err = "TAS worker not ready";
  };

  const toast = (text) => {
    if (!S.note) {
      S.note = document.createElement("div");
      S.note.id = "pt063-note";
      S.note.style.cssText =
        "position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
        "background:linear-gradient(155deg,rgba(20,42,30,.97),rgba(10,20,16,.98));color:#d9ffe3;" +
        "font:700 12px/1.45 'Segoe UI',Inter,system-ui,sans-serif;letter-spacing:.2px;padding:10px 14px;" +
        "border-radius:10px;border:1px solid rgba(110,255,160,.4);border-left:3px solid #6bff9d;" +
        "box-shadow:0 12px 34px rgba(0,0,0,.55),0 0 18px rgba(80,255,140,.12);" +
        "pointer-events:none;text-align:center;max-width:min(360px,calc(100vw - 24px))";
      document.body.appendChild(S.note);
    }
    S.note.textContent = text;
    S.note.style.display = "block";
    clearTimeout(S.noteTimer);
    S.noteTimer = setTimeout(() => {
      S.note.style.display = "none";
    }, 3000);
  };

  const updateHud = () => {
    if (!S.hud) return;
    const patch = window.__ptPatched;
    const state = S.err
      ? "<span style='color:#ff9a9a'>" + S.err + "</span>"
      : patch === false
        ? "<span style='color:#ff9a9a'>WORKER NOT PATCHED</span>"
        : patch === true
          ? "REAL PHYSICS"
          : "LOADING PHYSICS";
    S.hud.innerHTML =
      "<div style='display:flex;align-items:center;gap:6px;margin-bottom:4px'>" +
      "<span style='width:8px;height:8px;border-radius:50%;background:#6bff9d;box-shadow:0 0 8px #6bff9d'></span>" +
      "<b style='font-size:12.5px;letter-spacing:.3px'>POLYTRACK <span style='color:#9dffb9'>0.6.3</span></b></div>" +
      "<div style='color:#8fe3a0;font-weight:700;font-size:10.5px;line-height:1.4;margin-bottom:5px'>" +
      state + "</div>" +
      "<div style='color:#cfc7e6'>F fly <b id=\"pt063-fly\">" + (S.fly ? "ON" : "OFF") + "</b>" +
      "<span style='color:#6f6688'> &middot; </span>X speed <b id=\"pt063-speed\">x" + S.speed + "</b></div>" +
      "<div style='color:#8f86a6;margin-top:2px'>E up &middot; Q down &middot; WASD move</div>" +
      "<div style='color:#8f86a6;margin-top:2px;font-size:10.5px'>TAS runs with this setting will not verify.</div>";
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
      "border-radius:10px;border:1px solid rgba(110,255,160,.28);border-left:3px solid #4fe887;" +
      "background:linear-gradient(155deg,rgba(17,42,28,.94),rgba(9,18,14,.96));" +
      "box-shadow:0 10px 30px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.06);" +
      "backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);" +
      "pointer-events:none;max-width:min(340px,calc(100vw - 20px))";
    document.body.appendChild(S.hud);
    updateHud();
  };
  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot);
  addEventListener("pt-ready", updateHud);

  addEventListener(
    "keydown",
    (e) => {
      S.keys[e.code] = true;
      if (e.code === "KeyF" && !e.repeat) {
        S.fly = !S.fly;
        send();
        updateHud();
        toast(S.fly ? "Fly ON — E up, Q down" : "Fly OFF");
      }
      if (e.code === "KeyX" && !e.repeat) {
        S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 4 : S.speed === 4 ? 8 : 1;
        send();
        updateHud();
        toast("Speed x" + S.speed);
      }
      if (S.fly && /^KeyE$|^KeyQ$|^KeyW$|^KeyA$|^KeyS$|^KeyD$/.test(e.code)) send();
    },
    true
  );
  addEventListener(
    "keyup",
    (e) => {
      S.keys[e.code] = false;
      if (S.fly && /^KeyE$|^KeyQ$|^KeyW$|^KeyA$|^KeyS$|^KeyD$/.test(e.code)) send();
    },
    true
  );
})();

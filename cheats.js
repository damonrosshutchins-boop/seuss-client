// Seuss Client - Meteor Client inspired cheat menu.
// Loaded before the game, so it can capture the workers the game creates.
(() => {
  "use strict";

  // ---------- custom car storage ----------
  const DB_NAME = "pt-client";
  const dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("files")) {
          req.result.createObjectStore("files");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  function dbGet(key) {
    return dbPromise.then((db) =>
      db
        ? new Promise((resolve) => {
            const tx = db.transaction("files", "readonly");
            const req = tx.objectStore("files").get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
          })
        : null,
    );
  }

  function dbPut(key, value) {
    return dbPromise.then((db) =>
      db
        ? new Promise((resolve) => {
            const tx = db.transaction("files", "readwrite");
            tx.objectStore("files").put(value, key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          })
        : false,
    );
  }

  function dbDelete(key) {
    return dbPromise.then((db) =>
      db
        ? new Promise((resolve) => {
            const tx = db.transaction("files", "readwrite");
            tx.objectStore("files").delete(key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          })
        : false,
    );
  }

  // ---------- offline account API (works on GitHub Pages) ----------
  function apiMock(url, method) {
    const text = String(url || "");
    if (!/\/api\//.test(text)) return null;
    const route = text.split("/api/")[1].split("?")[0];
    if (route === "user") {
      return {
        status: 200,
        body: { name: "Driver", carColors: "3388ffffffff131313666666", isVerifier: false },
      };
    }
    if (route === "leaderboard") {
      return {
        status: 200,
        body: method === "POST" ? null : { total: 0, entries: [], userEntry: null },
      };
    }
    if (route === "verifyRecordings") {
      return { status: 200, body: { exhaustive: true, unverifiedRecordings: [] } };
    }
    if (route === "recording") {
      return { status: 404, body: { error: "No recordings offline" } };
    }
    return { status: 200, body: {} };
  }

  // Serve the uploaded car model in place of models/car.glb.
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    try {
      const url = typeof input === "string" ? input : input && input.url ? input.url : "";
      if (url.includes("models/car.glb")) {
        const blob = await dbGet("car");
        if (blob) {
          return new Response(blob, {
            status: 200,
            headers: { "Content-Type": "model/gltf-binary" },
          });
        }
      }
      const mocked = apiMock(url, (init && init.method) || "GET");
      if (mocked) {
        return new Response(JSON.stringify(mocked.body), {
          status: mocked.status,
          headers: { "Content-Type": "application/json" },
        });
      }
    } catch {
      // Fall back to the normal request.
    }
    return nativeFetch(input, init);
  };

  // The game's account calls use XMLHttpRequest, so mock those too.
  const nativeXhrOpen = XMLHttpRequest.prototype.open;
  const nativeXhrSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__ptApi = apiMock(url, String(method || "GET").toUpperCase());
    return nativeXhrOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    const mocked = this.__ptApi;
    if (!mocked) return nativeXhrSend.apply(this, arguments);
    setTimeout(() => {
      try {
        const body = JSON.stringify(mocked.body);
        Object.defineProperty(this, "readyState", { value: 4, configurable: true });
        Object.defineProperty(this, "status", { value: mocked.status, configurable: true });
        Object.defineProperty(this, "responseText", { value: body, configurable: true });
        Object.defineProperty(this, "response", { value: body, configurable: true });
        this.dispatchEvent(new Event("readystatechange"));
        if (mocked.status === 200) this.dispatchEvent(new Event("load"));
        this.dispatchEvent(new Event("loadend"));
      } catch {
        // The request was aborted.
      }
    }, 0);
  };

  // ---------- path overlay camera capture ----------
  const glMats = { proj: null, view: null };
  const glNames = new Map();
  function hookGL(proto) {
    if (!proto || proto.__ptHooked) return;
    proto.__ptHooked = true;
    const getLoc = proto.getUniformLocation;
    if (getLoc) {
      proto.getUniformLocation = function (program, name) {
        const loc = getLoc.call(this, program, name);
        if (loc != null && (name === "projectionMatrix" || name === "viewMatrix")) {
          glNames.set(loc, name);
        }
        return loc;
      };
    }
    const bindFb = proto.bindFramebuffer;
    if (bindFb) {
      proto.bindFramebuffer = function (target, framebuffer) {
        this.__ptMainPass = framebuffer == null;
        return bindFb.call(this, target, framebuffer);
      };
    }
    const setMatrix = proto.uniformMatrix4fv;
    if (setMatrix) {
      proto.uniformMatrix4fv = function (loc, transpose, data) {
        const name = glNames.get(loc);
        if (this.canvas && this.canvas.id === "screen" && this.__ptMainPass !== false) {
          if (name === "projectionMatrix") {
            this.__ptPersp = Math.abs(data[15]) < 0.0001;
            if (this.__ptPersp) glMats.proj = Float32Array.from(data);
          } else if (name === "viewMatrix" && this.__ptPersp) {
            glMats.view = Float32Array.from(data);
          }
        }
        return setMatrix.call(this, loc, transpose, data);
      };
    }
  }
  if (window.WebGLRenderingContext) hookGL(WebGLRenderingContext.prototype);
  if (window.WebGL2RenderingContext) hookGL(WebGL2RenderingContext.prototype);

  const telemetry = { car: null, path: null, line: null };
  const pathCanvas = document.createElement("canvas");
  pathCanvas.id = "pt-path";
  document.body.appendChild(pathCanvas);

  const CAR_PARTS = [
    "Body",
    "Suspension",
    "SuspensionFL",
    "SuspensionFR",
    "SuspensionBL",
    "SuspensionBR",
    "WheelFL",
    "WheelFR",
    "WheelBL",
    "WheelBR",
    "Collision",
  ];

  function glbNodeNames(buffer) {
    try {
      const view = new DataView(buffer);
      if (view.getUint32(0, true) !== 0x46546c67) return null;
      const length = view.getUint32(12, true);
      const json = JSON.parse(
        new TextDecoder().decode(new Uint8Array(buffer, 20, length)),
      );
      return new Set((json.nodes || []).map((node) => node.name).filter(Boolean));
    } catch {
      return null;
    }
  }

  // ---------- worker bridge ----------
  const workers = new Set();
  const NativeWorker = window.Worker;
  window.Worker = class extends NativeWorker {
    constructor(...args) {
      super(...args);
      workers.add(this);
      window.__ptWorkers = (window.__ptWorkers || 0) + 1;
      try {
        const channel = new MessageChannel();
        channel.port1.onmessage = (event) => {
          const data = event.data;
          if (data && data.messageType === 110) {
            telemetry.path = data;
            telemetry.path.at = Date.now();
          } else if (data && data.messageType === 114) {
            telemetry.line = data;
            telemetry.line.at = Date.now();
          }
        };
        channel.port1.start();
        this.postMessage({ messageType: 109, port: channel.port2 }, [channel.port2]);
      } catch {
        // The worker does not take a path channel.
      }
      this.addEventListener("message", (event) => {
        const data = event.data;
        if (data && data.messageType === 10 && Array.isArray(data.carStates)) {
          window.__ptMsgs = (window.__ptMsgs || 0) + 1;
          if (data.carStates[0]) telemetry.car = data.carStates[0];
        }
      });
    }
  };

  function send(payload) {
    for (const worker of workers) {
      try {
        worker.postMessage(payload);
      } catch {
        // The worker is gone. Nothing to do.
      }
    }
  }

  function sendOne(worker, payload) {
    try {
      worker.postMessage(payload);
    } catch {
      // The worker is gone. Nothing to do.
    }
  }

  function sendAutoSettings() {
    send({
      messageType: 112,
      aggression: state.auto.aggression,
      safety: state.auto.safety,
      lookahead: state.auto.lookahead,
      useJumps: state.auto.useJumps,
      quality: state.auto.quality,
    });
  }

  // ---------- state ----------
  const SKY = {
    day: "none",
    sunset: "sepia(0.35) saturate(1.5) hue-rotate(-18deg) brightness(1.05)",
    night: "brightness(0.55) saturate(0.75) hue-rotate(205deg)",
    neon: "saturate(2.2) hue-rotate(120deg) contrast(1.1)",
  };
  const ACCENTS = ["#913de2", "#22d3ee", "#f472b6", "#4ade80", "#f59e0b"];
  const SAVE_KEY = "polytrack-client-v1";
  const RUNS_KEY = "polytrack-client-runs-v1";
  const TRACK_KEY = "pt-current-track";
  const MAX_RUNS = 30;
  const FPS_SAMPLES = 600;
  const state = {
    speed: 2,
    auto: {
      aggression: 70,
      safety: 4,
      lookahead: 14,
      useJumps: true,
      quality: "medium",
    },
    overlay: {
      on: true,
      mode: 2,
      width: 3.4,
      opacity: 0.9,
      ahead: 150,
      alwaysTop: true,
      palette: "speed",
      target: true,
      markers: true,
      checkpoints: true,
      alt: true,
      predicted: true,
      profiler: false,
    },
    hudLayout: {
      x: 12,
      y: 12,
      scale: 1,
      opacity: 0.92,
      edit: false,
    },
    sky: "day",
    hue: 0,
    accent: "#913de2",
    tab: "modules",
    search: "",
    collapsed: {},
    on: {
      speed: false,
      autoDrive: false,
      autoCheckpoint: false,
      moon: false,
      freeze: false,
      noClip: false,
      noCollisions: false,
      hud: true,
      fps: true,
      runHistory: true,
      rainbow: false,
    },
    open: false,
  };

  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    if (Number.isFinite(saved.speed)) {
      state.speed = Math.min(8, Math.max(1, saved.speed));
    }
    if (saved.auto && typeof saved.auto === "object") {
      if (Number.isFinite(saved.auto.aggression))
        state.auto.aggression = Math.max(0, Math.min(100, saved.auto.aggression));
      if (Number.isFinite(saved.auto.safety))
        state.auto.safety = Math.max(1, Math.min(10, saved.auto.safety));
      if (Number.isFinite(saved.auto.lookahead))
        state.auto.lookahead = Math.max(6, Math.min(30, saved.auto.lookahead));
      if (typeof saved.auto.useJumps === "boolean")
        state.auto.useJumps = saved.auto.useJumps;
      if (["low", "medium", "high"].includes(saved.auto.quality))
        state.auto.quality = saved.auto.quality;
    }
    if (saved.overlay && typeof saved.overlay === "object") {
      const o = saved.overlay;
      for (const key of [
        "on",
        "alwaysTop",
        "target",
        "markers",
        "checkpoints",
        "alt",
        "predicted",
        "profiler",
      ])
        if (typeof o[key] === "boolean") state.overlay[key] = o[key];
      if (Number.isFinite(o.mode)) state.overlay.mode = Math.max(0, Math.min(2, o.mode));
      if (Number.isFinite(o.width)) state.overlay.width = Math.max(1, Math.min(8, o.width));
      if (Number.isFinite(o.opacity)) state.overlay.opacity = Math.max(0.2, Math.min(1, o.opacity));
      if (Number.isFinite(o.ahead)) state.overlay.ahead = Math.max(40, Math.min(400, o.ahead));
      if (o.palette === "speed" || o.palette === "colorblind") state.overlay.palette = o.palette;
    }
    if (saved.hudLayout && typeof saved.hudLayout === "object") {
      const l = saved.hudLayout;
      if (Number.isFinite(l.x)) state.hudLayout.x = Math.max(0, Math.min(5000, l.x));
      if (Number.isFinite(l.y)) state.hudLayout.y = Math.max(0, Math.min(5000, l.y));
      if (Number.isFinite(l.scale))
        state.hudLayout.scale = Math.max(0.5, Math.min(2, l.scale));
      if (Number.isFinite(l.opacity))
        state.hudLayout.opacity = Math.max(0.2, Math.min(1, l.opacity));
    }
    if (saved.on && typeof saved.on === "object") Object.assign(state.on, saved.on);
    if (typeof saved.sky === "string" && SKY[saved.sky]) state.sky = saved.sky;
    if (Number.isFinite(saved.hue)) state.hue = Math.max(0, Math.min(360, saved.hue));
    if (typeof saved.accent === "string") state.accent = saved.accent;
    if (saved.tab === "modules" || saved.tab === "hud") state.tab = saved.tab;
  } catch {
    // Bad save. Use the defaults.
  }

  const save = () => {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({
          speed: state.speed,
          auto: state.auto,
          overlay: state.overlay,
          on: state.on,
          sky: state.sky,
          hue: state.hue,
          accent: state.accent,
          tab: state.tab,
          hudLayout: state.hudLayout,
        }),
      );
    } catch {
      // Storage can be full or blocked. The menu still works.
    }
  };

  // ---------- run history ----------
  let currentTrack = "";
  try {
    currentTrack = String(localStorage.getItem(TRACK_KEY) || "").slice(0, 40);
  } catch {
    // Storage can be blocked. Use the default.
  }
  let runs = [];
  try {
    const stored = JSON.parse(localStorage.getItem(RUNS_KEY) || "[]");
    if (Array.isArray(stored)) {
      runs = stored
        .filter((run) => run && Number.isFinite(run.time) && run.time > 0)
        .slice(0, MAX_RUNS);
    }
  } catch {
    // Bad history. Start empty.
  }

  function saveRuns() {
    try {
      localStorage.setItem(RUNS_KEY, JSON.stringify(runs));
    } catch {
      // Storage can be full or blocked. The list still works.
    }
  }

  function formatTime(seconds) {
    const total = Math.max(0, Number(seconds) || 0);
    let minutes = Math.floor(total / 60);
    let rest = total - minutes * 60;
    rest = Math.round(rest * 10) / 10;
    if (rest >= 60) {
      minutes++;
      rest = 0;
    }
    return minutes + ":" + (rest < 10 ? "0" : "") + rest.toFixed(1);
  }

  let runWasLive = false;
  let runDone = false;
  let assistedRun = false;
  function recordRun(car) {
    const time = Math.max(0, Number(car.frames) / 1000);
    if (!(time > 0)) return;
    const total =
      (telemetry.line &&
        Array.isArray(telemetry.line.checkpoints) &&
        telemetry.line.checkpoints.length) ||
      (telemetry.path && telemetry.path.total) ||
      car.nextCheckpointIndex ||
      0;
    const entry = {
      track: (currentTrack || "Track").slice(0, 40),
      time: Number(time.toFixed(3)),
      checkpoints: car.nextCheckpointIndex || total,
      total,
      assisted: !!assistedRun,
      at: Date.now(),
    };
    runs.unshift(entry);
    runs = runs.slice(0, MAX_RUNS);
    saveRuns();
    updateHud();
    if (state.open) renderPanels();
    toast("Run saved: " + entry.track + " " + formatTime(entry.time));
  }

  function watchRuns() {
    const car = telemetry.car;
    if (!car) return;
    if (!car.hasFinished) {
      if (!car.hasStarted) {
        runWasLive = false;
        runDone = false;
        return;
      }
      if (!runWasLive || runDone) {
        runWasLive = true;
        assistedRun = !!state.on.autoCheckpoint || !!state.on.noCollisions;
      }
      runDone = false;
      return;
    }
    if (runWasLive && !runDone) {
      recordRun(car);
      runDone = true;
    }
  }

  function clearRuns() {
    runs = [];
    saveRuns();
    updateHud();
    renderPanels();
    toast("Run history cleared");
  }

  // ---------- icons ----------
  const ico = (path, viewBox = "0 0 24 24") =>
    '<svg viewBox="' + viewBox + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + path + "</svg>";
  const ICONS = {
    move: ico('<path d="M12 2v20M2 12h20M12 2l-3 3m3-3 3 3M12 22l-3-3m3 3 3-3M2 12l3-3m-3 3 3 3M22 12l-3-3m3 3-3 3"/>'),
    monitor: ico('<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/>'),
    sliders: ico('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
    search: ico('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  };

  // ---------- modules ----------
  const MODULES = [
    {
      id: "autoDrive",
      cat: "Movement",
      name: "Auto Drive",
      desc: "Builds the fastest racing line through every checkpoint. Toggle key V. Any driving key cancels.",
      kind: "toggle",
      icon: "route",
      settings: makeAutoDriveControls,
    },
    {
      id: "speed",
      cat: "Movement",
      name: "Speed",
      desc: "Multiply the engine force. Higher values are faster.",
      kind: "toggle",
      icon: "bolt",
      slider: true,
    },
    {
      id: "autoCheckpoint",
      cat: "Movement",
      name: "Auto Checkpoint",
      desc: "Teleport through every checkpoint and cross the finish.",
      kind: "toggle",
      icon: "flag",
    },
    {
      id: "instantFinish",
      cat: "Movement",
      name: "Instant Finish",
      desc: "Jump through all checkpoints and finish the run now.",
      kind: "action",
      icon: "skip",
      action: "instant",
      label: "Run",
    },
    {
      id: "nextCheckpoint",
      cat: "Movement",
      name: "Teleport to Next",
      desc: "Move the car to the next checkpoint once.",
      kind: "action",
      icon: "move",
      action: "next",
      label: "Teleport",
    },
    {
      id: "reset",
      cat: "Movement",
      name: "Reset Run",
      desc: "Put the car at the start, reset the timer and checkpoints.",
      kind: "action",
      icon: "reset",
      action: "reset",
      label: "Reset",
    },
    {
      id: "moon",
      cat: "Movement",
      name: "Moon Gravity",
      desc: "Turn off gravity for the car. The car will float.",
      kind: "toggle",
      icon: "moon",
    },
    {
      id: "hud",
      cat: "HUD",
      name: "HUD",
              desc: "Show the active modules on the screen.",
        kind: "toggle",
        icon: "eye",
      },
      {
        id: "fps",
        cat: "HUD",
        name: "FPS Counter",
        desc: "Show the average FPS and the 1% low FPS on the HUD. The 1% low is the average of the slowest 1% of frames in the last 600 frames.",
        kind: "toggle",
        icon: "monitor",
      },
      {
        id: "hudLayout",
        cat: "HUD",
        name: "HUD Layout",
        desc: "Move, scale and fade the HUD. Turn on Move HUD, close the menu and drag the panel.",
        kind: "custom",
        icon: "move",
        render: makeHudLayoutControls,
      },
      {
        id: "runHistory",
        cat: "HUD",
        name: "Run History",
        desc: "Save finished runs in this browser and show the best time and the recent runs on the HUD. A * marks an assisted run.",
        kind: "toggle",
        icon: "timer",
        settings: makeHistoryControls,
      },
      {
        id: "rainbow",
      cat: "HUD",
      name: "Rainbow UI",
      desc: "Cycle the menu and HUD text through colors.",
      kind: "toggle",
      icon: "rainbow",
    },
    {
      id: "sky",
      cat: "HUD",
      name: "Sky / Time",
      desc: "Tint the sky and track: day, sunset, night or neon.",
      kind: "custom",
      icon: "sun",
      render: makeSkyControls,
    },
    {
      id: "accent",
      cat: "HUD",
      name: "Accent",
      desc: "Pick the menu accent color.",
      kind: "custom",
      icon: "palette",
      render: makeAccentControls,
    },
    {
      id: "customCar",
      cat: "HUD",
      name: "Custom Car",
      desc: "Upload a GLB with the game's car part names.",
      kind: "custom",
      icon: "car",
      render: makeCarControls,
    },
    {
      id: "freeze",
      cat: "Misc",
      name: "Freeze Timer",
      desc: "Stop the race timer while the car keeps moving.",
      kind: "toggle",
      icon: "timer",
    },
    {
      id: "noClip",
      cat: "Misc",
      name: "No Clip",
      desc: "Pass through walls and float. Use with care.",
      kind: "toggle",
      icon: "ghost",
    },
    {
      id: "noCollisions",
      cat: "Misc",
      name: "No Collisions",
      desc: "Drive through walls and obstacles. The car floats while it is on. In Moon Gravity, W and S push forward and back.",
      kind: "toggle",
      icon: "ghost",
    },
    {
      id: "pathOverlay",
      cat: "HUD",
      name: "Path Overlay",
      desc: "Show the planned racing line, speed colors, markers and predicted path. O toggles, P changes the mode.",
      kind: "custom",
      icon: "route",
      render: makeOverlayControls,
    },
  ];

  const CATS = [
    { name: "Movement", icon: "move" },
    { name: "Misc", icon: "sliders" },
  ];

  // ---------- messaging ----------
  function applySetting(id, value) {
    if (id === "speed")
      send({
        messageType: 100,
        speed: typeof value === "number" ? value : value ? state.speed : 1,
      });
    if (id === "freeze") send({ messageType: 105, freeze: value });
    if (id === "autoCheckpoint") {
      send({ messageType: 106, auto: value });
      if (value) assistedRun = true;
    }
    if (id === "moon") send({ messageType: 104, noGravity: value });
    if (id === "autoDrive") {
      send({ messageType: 107, autoDrive: value });
      sendAutoSettings();
    }
    if (id === "noClip") send({ messageType: 108, noClip: value });
    if (id === "noCollisions") {
      send({ messageType: 113, noCollisions: value });
      if (value) assistedRun = true;
    }
  }

  function pushAll() {
    send({ messageType: 100, speed: state.on.speed ? state.speed : 1 });
    send({ messageType: 105, freeze: !!state.on.freeze });
    send({ messageType: 106, auto: !!state.on.autoCheckpoint });
    send({ messageType: 104, noGravity: !!state.on.moon });
    send({ messageType: 107, autoDrive: !!state.on.autoDrive });
    send({ messageType: 108, noClip: !!state.on.noClip });
    send({ messageType: 113, noCollisions: !!state.on.noCollisions });
    sendAutoSettings();
  }

  function isPlaying() {
    return !!document.querySelector(".checkpoint") || /km\/h/.test(document.body.innerText);
  }

  // Workers are created for each race. Send the current settings once the
  // game is in a race, so track validation is never affected.
  const configured = new WeakSet();
  setInterval(() => {
    if (!isPlaying()) return;
    for (const worker of workers) {
      if (configured.has(worker)) continue;
      configured.add(worker);
      sendOne(worker, { messageType: 100, speed: state.on.speed ? state.speed : 1 });
      sendOne(worker, { messageType: 105, freeze: !!state.on.freeze });
      sendOne(worker, { messageType: 106, auto: !!state.on.autoCheckpoint });
      sendOne(worker, { messageType: 104, noGravity: !!state.on.moon });
      sendOne(worker, { messageType: 107, autoDrive: !!state.on.autoDrive });
      sendOne(worker, { messageType: 108, noClip: !!state.on.noClip });
      sendOne(worker, {
        messageType: 113,
        noCollisions: !!state.on.noCollisions,
      });
      sendOne(worker, {
        messageType: 112,
        aggression: state.auto.aggression,
        safety: state.auto.safety,
        lookahead: state.auto.lookahead,
        useJumps: state.auto.useJumps,
        quality: state.auto.quality,
      });
    }
  }, 700);

  // ---------- UI ----------
  const root = document.createElement("div");
  root.id = "pt-client";
  root.className = "pt-hidden";
  root.innerHTML = `
    <div class="pt-gui" role="dialog" aria-label="Seuss Client">
      <div class="pt-topbar">
        <div class="pt-brand"><span class="pt-logo">S</span>Seuss Client <span class="pt-ver">1.0</span></div>
        <div class="pt-top-right"><span id="pt-status">Ready</span><button data-pt="close" title="Close (Right Shift)">&#10005;</button></div>
      </div>
      <div class="pt-tabs">
        <button class="pt-tab pt-active" data-tab="modules">Modules</button>
        <button class="pt-tab" data-tab="hud">HUD</button>
      </div>
      <div class="pt-panels" id="pt-panels"></div>
      <div class="pt-help"><span>Click a module to toggle it</span><span>Hover a module to see its description</span></div>
    </div>`;
  document.body.appendChild(root);

  const hud = document.createElement("div");
  hud.id = "pt-hud";
  hud.innerHTML = `<div class="pt-hud-title"><span class="pt-dot"></span>Seuss Client</div><div id="pt-hud-lines"></div>`;
  document.body.appendChild(hud);

  const toasts = document.createElement("div");
  toasts.id = "pt-toasts";
  document.body.appendChild(toasts);

  function applyHudLayout() {
    const l = state.hudLayout;
    const scale = Math.max(0.5, l.scale);
    const width = (hud.offsetWidth || 220) * scale;
    const height = (hud.offsetHeight || 80) * scale;
    const x = Math.max(0, Math.min(Math.max(0, innerWidth - width), l.x));
    const y = Math.max(0, Math.min(Math.max(0, innerHeight - height), l.y));
    l.x = x;
    l.y = y;
    hud.style.left = x + "px";
    hud.style.top = y + "px";
    hud.style.transform = "scale(" + scale + ")";
    hud.style.transformOrigin = "top left";
    hud.style.opacity = String(l.opacity);
    hud.classList.toggle("pt-hud-edit", !!l.edit);
  }

  let hudDrag = null;
  hud.addEventListener("pointerdown", (event) => {
    if (!state.hudLayout.edit || event.button !== 0) return;
    hudDrag = {
      x: event.clientX,
      y: event.clientY,
      left: state.hudLayout.x,
      top: state.hudLayout.y,
    };
    try {
      hud.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available.
    }
    event.preventDefault();
  });
  hud.addEventListener("pointermove", (event) => {
    if (!hudDrag) return;
    const scale = state.hudLayout.scale || 1;
    const width = (hud.offsetWidth || 220) * scale;
    const height = (hud.offsetHeight || 80) * scale;
    state.hudLayout.x = Math.max(
      0,
      Math.min(
        Math.max(0, innerWidth - width),
        hudDrag.left + (event.clientX - hudDrag.x) / scale,
      ),
    );
    state.hudLayout.y = Math.max(
      0,
      Math.min(
        Math.max(0, innerHeight - height),
        hudDrag.top + (event.clientY - hudDrag.y) / scale,
      ),
    );
    applyHudLayout();
  });
  const endHudDrag = () => {
    if (!hudDrag) return;
    hudDrag = null;
    save();
  };
  hud.addEventListener("pointerup", endHudDrag);
  hud.addEventListener("pointercancel", endHudDrag);
  window.addEventListener("resize", applyHudLayout);

  const fpsTimes = new Float32Array(FPS_SAMPLES);
  let fpsIndex = 0;
  let fpsCount = 0;
  let fpsLastAt = 0;
  let fpsPaintAt = 0;
  let fpsAvg = 0;
  let fpsLow = 0;

  function fpsLoop(now) {
    requestAnimationFrame(fpsLoop);
    if (!fpsLastAt) {
      fpsLastAt = now;
      return;
    }
    const dt = now - fpsLastAt;
    fpsLastAt = now;
    if (!state.on.fps) {
      fpsCount = 0;
      fpsIndex = 0;
      fpsAvg = 0;
      fpsLow = 0;
      return;
    }
    if (document.hidden) {
      fpsCount = 0;
      fpsIndex = 0;
      return;
    }
    if (dt <= 0) return;
    if (dt > 5000) {
      fpsCount = 0;
      fpsIndex = 0;
      return;
    }
    fpsTimes[fpsIndex] = dt;
    fpsIndex = (fpsIndex + 1) % FPS_SAMPLES;
    if (fpsCount < FPS_SAMPLES) fpsCount++;
    if (now - fpsPaintAt < 500 || fpsCount < 10) return;
    fpsPaintAt = now;
    let sum = 0;
    for (let i = 0; i < fpsCount; i++) sum += fpsTimes[i];
    fpsAvg = 1000 / (sum / fpsCount);
    const sorted = Array.from(fpsTimes.subarray(0, fpsCount)).sort((a, b) => b - a);
    const slowCount = Math.max(1, Math.round(sorted.length * 0.01));
    let slowSum = 0;
    for (let i = 0; i < slowCount; i++) slowSum += sorted[i];
    fpsLow = 1000 / (slowSum / slowCount);
    const avgEl = hud.querySelector("#pt-fps-avg");
    const lowEl = hud.querySelector("#pt-fps-low");
    if (avgEl) avgEl.textContent = String(Math.round(fpsAvg));
    if (lowEl) lowEl.textContent = String(Math.round(fpsLow));
  }

  document.addEventListener("visibilitychange", () => {
    fpsLastAt = 0;
    fpsCount = 0;
    fpsIndex = 0;
    fpsAvg = 0;
    fpsLow = 0;
  });

  const panelsEl = root.querySelector("#pt-panels");
  const statusEl = root.querySelector("#pt-status");

  function toast(text) {
    const el = document.createElement("div");
    el.className = "pt-toast";
    el.textContent = text;
    toasts.appendChild(el);
    setTimeout(() => el.remove(), 2800);
  }

  function status(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function applySky() {
    const canvas = document.querySelector("#screen");
    if (!canvas) return;
    const base = SKY[state.sky] || "none";
    const hue = state.hue ? ` hue-rotate(${state.hue}deg)` : "";
    canvas.style.filter =
      base === "none" ? (state.hue ? `hue-rotate(${state.hue}deg)` : "") : base + hue;
  }

  function applyRainbow() {
    root.classList.toggle("pt-rainbow", !!state.on.rainbow);
    hud.classList.toggle("pt-rainbow", !!state.on.rainbow);
  }

  function applyAccent() {
    document.documentElement.style.setProperty("--pt-accent", state.accent);
  }

  function toggleModule(id) {
    state.on[id] = !state.on[id];
    save();
    applySetting(id, state.on[id]);
    if (id === "hud") updateHud();
    if (id === "rainbow") applyRainbow();
    renderPanels();
    updateHud();
    toast((state.on[id] ? "Enabled " : "Disabled ") + MODULES.find((m) => m.id === id).name);
  }

  function makeSwitch(id) {
    const button = document.createElement("button");
    button.className = "pt-switch" + (state.on[id] ? " pt-on" : "");
    button.setAttribute("aria-label", "Toggle " + id);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleModule(id);
    });
    return button;
  }

  function makeSlider() {
    const wrap = document.createElement("div");
    wrap.className = "pt-slider";
    const input = document.createElement("input");
    input.type = "range";
    input.min = "1";
    input.max = "8";
    input.step = "0.25";
    input.value = String(state.speed);
    const value = document.createElement("span");
    value.className = "pt-slider-value";
    value.textContent = state.speed.toFixed(2).replace(/0$/, "") + "x";
    input.addEventListener("input", () => {
      state.speed = Number(input.value);
      value.textContent = state.speed.toFixed(2).replace(/0$/, "") + "x";
      if (!state.on.speed) {
        state.on.speed = true;
        renderPanels();
      }
      save();
      applySetting("speed", state.speed);
      updateHud();
    });
    wrap.append(input, value);
    return wrap;
  }

  function makeAutoDriveControls(box) {
    const qualityRow = document.createElement("label");
    qualityRow.className = "pt-auto-row";
    const qualityName = document.createElement("span");
    qualityName.textContent = "Quality";
    const quality = document.createElement("select");
    quality.className = "pt-select";
    for (const value of ["low", "medium", "high"]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value.charAt(0).toUpperCase() + value.slice(1);
      option.selected = state.auto.quality === value;
      quality.appendChild(option);
    }
    quality.addEventListener("change", () => {
      state.auto.quality = ["low", "medium", "high"].includes(quality.value)
        ? quality.value
        : "medium";
      save();
      sendAutoSettings();
      toast("Auto Drive quality: " + state.auto.quality);
    });
    qualityRow.append(qualityName, quality);
    box.append(qualityRow);
    const row = (key, label, min, max, step, unit) => {
      const wrap = document.createElement("label");
      wrap.className = "pt-auto-row";
      const name = document.createElement("span");
      name.textContent = label;
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(state.auto[key]);
      const value = document.createElement("b");
      value.textContent = state.auto[key] + unit;
      input.addEventListener("input", () => {
        state.auto[key] = Number(input.value);
        value.textContent = state.auto[key] + unit;
        save();
        sendAutoSettings();
      });
      wrap.append(name, input, value);
      return wrap;
    };
    box.append(
      row("aggression", "Aggression", 0, 100, 5, "%"),
      row("safety", "Wall margin", 1, 10, 1, " m"),
      row("lookahead", "Lookahead", 6, 30, 1, " m"),
    );
    const jumps = document.createElement("label");
    jumps.className = "pt-auto-row pt-auto-check";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = !!state.auto.useJumps;
    check.addEventListener("change", () => {
      state.auto.useJumps = check.checked;
      save();
      sendAutoSettings();
    });
    const text = document.createElement("span");
    text.textContent = "Use jumps and boosts";
    jumps.append(check, text);
    box.append(jumps);
    const note = document.createElement("div");
    note.className = "pt-auto-note";
    note.textContent =
      "Auto Drive keeps normal collisions so the car stays on the road. Quality trades line accuracy for speed: low is fastest, high is smoothest. No boost pads in this game. In Moon Gravity, W and S push forward and back. Press V to toggle; any driving key cancels.";
    box.append(note);
  }

  function makeSkyControls(box) {
    const presets = document.createElement("div");
    presets.className = "pt-presets";
    for (const [id, label] of [
      ["day", "Day"],
      ["sunset", "Sunset"],
      ["night", "Night"],
      ["neon", "Neon"],
    ]) {
      const button = document.createElement("button");
      button.className = "pt-preset" + (state.sky === id ? " pt-active" : "");
      button.textContent = label;
      button.addEventListener("click", () => {
        state.sky = id;
        save();
        applySky();
        renderPanels();
        toast("Sky: " + label);
      });
      presets.appendChild(button);
    }
    const hue = document.createElement("div");
    hue.className = "pt-slider pt-hue";
    const input = document.createElement("input");
    input.type = "range";
    input.min = "0";
    input.max = "360";
    input.step = "5";
    input.value = String(state.hue);
    const value = document.createElement("span");
    value.className = "pt-slider-value";
    value.textContent = state.hue + "\u00b0";
    input.addEventListener("input", () => {
      state.hue = Number(input.value);
      value.textContent = state.hue + "\u00b0";
      save();
      applySky();
    });
    hue.append(input, value);
    box.append(presets, hue);
  }

  function makeAccentControls(box) {
    for (const color of ACCENTS) {
      const button = document.createElement("button");
      button.className = "pt-swatch" + (state.accent === color ? " pt-active" : "");
      button.style.background = color;
      button.title = color;
      button.addEventListener("click", () => {
        state.accent = color;
        save();
        applyAccent();
        renderPanels();
      });
      box.appendChild(button);
    }
  }

  function makeCarControls(box) {
    const name = document.createElement("span");
    name.className = "pt-file-name";
    name.textContent = localStorage.getItem("pt-car-name") || "Default car";

    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".glb,model/gltf-binary";
    file.style.display = "none";

    const upload = document.createElement("button");
    upload.className = "pt-action";
    upload.textContent = "Upload";
    upload.addEventListener("click", () => file.click());

    file.addEventListener("change", async () => {
      const selected = file.files && file.files[0];
      if (!selected) return;
      if (!selected.name.toLowerCase().endsWith(".glb")) {
        toast("Choose a .glb file");
        return;
      }
      if (selected.size > 25 * 1024 * 1024) {
        toast("Model is too large (max 25 MB)");
        return;
      }
      const buffer = await selected.arrayBuffer();
      const names = glbNodeNames(buffer);
      if (!names) {
        toast("That file is not a valid GLB");
        return;
      }
      const missing = CAR_PARTS.filter((part) => !names.has(part));
      if (missing.length) {
        toast("Missing parts: " + missing.slice(0, 3).join(", "));
        return;
      }
      const ok = await dbPut("car", new Blob([buffer], { type: "model/gltf-binary" }));
      if (!ok) {
        toast("Could not save the model");
        return;
      }
      localStorage.setItem("pt-car-name", selected.name);
      toast("Car saved. Reloading...");
      setTimeout(() => location.reload(), 600);
    });

    const reset = document.createElement("button");
    reset.className = "pt-action";
    reset.textContent = "Reset";
    reset.addEventListener("click", async () => {
      await dbDelete("car");
      localStorage.removeItem("pt-car-name");
      toast("Default car restored. Reloading...");
      setTimeout(() => location.reload(), 600);
    });

    box.append(name, upload, reset, file);
  }

  function makeModule(mod) {
    const row = document.createElement("div");
    row.className =
      "pt-module" +
      (state.on[mod.id] ? " pt-on" : "") +
      (mod.kind === "toggle" ? " pt-toggle-row" : "");
    row.title = mod.desc;
    const text = document.createElement("div");
    text.className = "pt-module-text";
    text.innerHTML = `<div class="pt-module-name">${mod.name}</div>`;
    row.appendChild(text);

    if (mod.kind === "toggle") {
      if (mod.slider && state.on[mod.id]) {
        const slider = makeSlider();
        slider.classList.add("pt-inline-slider");
        text.appendChild(slider);
      }
      if (mod.settings) {
        row.classList.add("pt-has-settings");
        const box = document.createElement("div");
        box.className = "pt-custom pt-auto-settings";
        mod.settings(box);
        box.addEventListener("click", (event) => event.stopPropagation());
        text.appendChild(box);
      }
      row.appendChild(makeSwitch(mod.id));
      row.addEventListener("click", (event) => {
        if (event.target.closest(".pt-switch, .pt-slider, input, button")) return;
        toggleModule(mod.id);
      });
    } else if (mod.kind === "action") {
      const button = document.createElement("button");
      button.className = "pt-action";
      button.textContent = mod.label;
      button.addEventListener("click", () => {
        if (mod.action === "instant") {
          assistedRun = true;
          send({ messageType: 101 });
          toast("Finished the run");
          status("Sent instant finish");
        } else if (mod.action === "next") {
          assistedRun = true;
          send({ messageType: 102 });
          toast("Teleported to next checkpoint");
          status("Sent teleport");
        } else if (mod.action === "reset") {
          assistedRun = false;
          send({ messageType: 103 });
          toast("Run reset");
          status("Sent reset");
        }
      });
      row.appendChild(button);
    } else if (mod.kind === "custom") {
      const box = document.createElement("div");
      box.className = "pt-custom";
      mod.render(box);
      text.appendChild(box);
    }
    return row;
  }

  function makePanel(cat, modules, wide) {
    const panel = document.createElement("section");
    panel.className =
      "pt-panel" +
      (wide ? " pt-wide" : "") +
      (state.collapsed[cat.name] ? " pt-collapsed" : "");
    const head = document.createElement("div");
    head.className = "pt-panel-head";
    head.innerHTML =
      ICONS[cat.icon] +
      `<span>${cat.name}</span><span class="pt-count">${modules.length}</span>`;
    head.appendChild(makeCollapse(cat.name, panel));
    const body = document.createElement("div");
    body.className = "pt-panel-body";
    for (const mod of modules) body.appendChild(makeModule(mod));
    panel.append(head, body);
    return panel;
  }

  function makeCollapse(name, panel) {
    const button = document.createElement("button");
    button.className = "pt-collapse";
    button.textContent = "\u25be";
    button.title = "Collapse " + name;
    button.setAttribute("aria-label", "Collapse " + name);
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      state.collapsed[name] = !state.collapsed[name];
      panel.classList.toggle("pt-collapsed", state.collapsed[name]);
    });
    return button;
  }

  function renderSearchResults(container) {
    const query = state.search.trim().toLowerCase();
    container.innerHTML = "";
    if (!query) {
      const hint = document.createElement("div");
      hint.className = "pt-search-hint";
      hint.textContent = "Type to search all modules.";
      container.appendChild(hint);
      return;
    }
    const list = MODULES.filter((m) =>
      (m.name + " " + m.desc).toLowerCase().includes(query),
    );
    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "pt-search-hint";
      empty.textContent = "No modules found.";
      container.appendChild(empty);
      return;
    }
    for (const mod of list) container.appendChild(makeModule(mod));
  }

  function makeSearchPanel() {
    const panel = document.createElement("section");
    panel.className =
      "pt-panel pt-search-panel" +
      (state.collapsed.Search ? " pt-collapsed" : "");
    const head = document.createElement("div");
    head.className = "pt-panel-head";
    head.innerHTML = ICONS.search + "<span>Search</span>";
    head.appendChild(makeCollapse("Search", panel));
    const body = document.createElement("div");
    body.className = "pt-panel-body";
    const input = document.createElement("input");
    input.className = "pt-search-input";
    input.type = "text";
    input.placeholder = "Search modules...";
    input.value = state.search;
    input.autocomplete = "off";
    input.spellcheck = false;
    const results = document.createElement("div");
    results.className = "pt-search-results";
    input.addEventListener("input", () => {
      state.search = input.value;
      renderSearchResults(results);
    });
    body.append(input, results);
    panel.append(head, body);
    renderSearchResults(results);
    return panel;
  }

  function renderPanels() {
    panelsEl.innerHTML = "";
    if (state.tab === "hud") {
      const hudCat = { name: "HUD", icon: "monitor" };
      panelsEl.appendChild(
        makePanel(hudCat, MODULES.filter((m) => m.cat === "HUD"), true),
      );
    } else {
      for (const cat of CATS) {
        panelsEl.appendChild(
          makePanel(cat, MODULES.filter((m) => m.cat === cat.name)),
        );
      }
      panelsEl.appendChild(makeSearchPanel());
    }
    for (const tab of root.querySelectorAll(".pt-tab")) {
      tab.classList.toggle("pt-active", tab.dataset.tab === state.tab);
    }
  }

  function render() {
    renderPanels();
  }

  const escapeHudText = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );

  function updateHud() {
    hud.classList.toggle("pt-hidden", !state.on.hud);
    const lines = [];
    if (state.on.autoDrive) lines.push(["Auto Drive", "ON"]);
    if (state.on.speed) lines.push(["Speed", state.speed.toFixed(2).replace(/0$/, "") + "x"]);
    if (state.on.autoCheckpoint) lines.push(["Auto Checkpoint", "ON"]);
    if (state.on.noClip) lines.push(["No Clip", "ON"]);
    if (state.on.noCollisions) lines.push(["No Collisions", "ON"]);
    if (state.on.moon) lines.push(["Moon Gravity", "ON"]);
    if (state.on.freeze) lines.push(["Freeze Timer", "ON"]);
    if (state.on.rainbow) lines.push(["Rainbow", "ON"]);
    if (state.sky !== "day") lines.push(["Sky", state.sky]);
    if (state.on.runHistory) {
      const clean = runs.filter(
        (run) => !run.assisted && (!currentTrack || run.track === currentTrack),
      );
      let best = clean.length ? clean[0] : null;
      if (best) for (const run of clean) if (run.time < best.time) best = run;
      if (best) lines.push(["Best run", formatTime(best.time)]);
      else if (runs.length) lines.push(["Best run", "no clean run"]);
      if (runs.length) {
        for (const run of runs.slice(0, 3))
          lines.push([run.track + (run.assisted ? " *" : ""), formatTime(run.time)]);
      } else {
        lines.push(["Runs", "none yet"]);
      }
    }
    const box = hud.querySelector("#pt-hud-lines");
    let html = "";
    if (state.on.fps) {
      html +=
        '<div class="pt-hud-line"><span>FPS</span><b><span id="pt-fps-avg">' +
        (fpsAvg ? Math.round(fpsAvg) : "--") +
        '</span> / 1% <span id="pt-fps-low">' +
        (fpsLow ? Math.round(fpsLow) : "--") +
        "</span></b></div>";
    }
    if (lines.length) {
      html += lines
        .map(
          ([k, v]) =>
            `<div class="pt-hud-line"><span>${escapeHudText(k)}</span><b>${escapeHudText(v)}</b></div>`,
        )
        .join("");
    }
    box.innerHTML =
      html || '<div class="pt-hud-line" style="color:var(--pt-muted)">No modules</div>';
    if (state.on.hud) applyHudLayout();
  }

  function openMenu() {
    state.open = true;
    root.classList.remove("pt-hidden");
    render();
    updateHud();
    applySky();
    status("Ready");
  }

  function closeMenu() {
    state.open = false;
    root.classList.add("pt-hidden");
  }

  // Remember the selected track name for the run history.
  document.addEventListener(
    "click",
    (event) => {
      const card =
        event.target && event.target.closest
          ? event.target.closest(".track-selection .track")
          : null;
      if (!card) return;
      const title = card.querySelector(".track-title");
      const text = String((title && title.innerText) || card.innerText || "").trim();
      const name = text.split("\n")[0].slice(0, 40);
      if (!name) return;
      currentTrack = name;
      try {
        localStorage.setItem(TRACK_KEY, name);
      } catch {
        // Storage can be blocked. The run still records.
      }
      updateHud();
    },
    true,
  );

  // Buttons
  root.querySelector("[data-pt=close]").addEventListener("click", closeMenu);
  root.addEventListener("mousedown", (event) => {
    if (event.target === root) closeMenu();
  });
  for (const tab of root.querySelectorAll(".pt-tab")) {
    tab.addEventListener("click", () => {
      state.tab = tab.dataset.tab;
      save();
      renderPanels();
    });
  }

  // Drag the GUI by its top bar.
  const guiEl = root.querySelector(".pt-gui");
  const topbar = root.querySelector(".pt-topbar");
  let drag = null;
  topbar.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    if (event.target.closest("button")) return;
    const rect = guiEl.getBoundingClientRect();
    drag = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    event.preventDefault();
  });
  window.addEventListener("mousemove", (event) => {
    if (!drag) return;
    const x = drag.left + event.clientX - drag.x;
    const y = drag.top + event.clientY - drag.y;
    guiEl.style.position = "fixed";
    guiEl.style.left = Math.max(0, Math.min(innerWidth - 120, x)) + "px";
    guiEl.style.top = Math.max(0, Math.min(innerHeight - 60, y)) + "px";
    guiEl.style.margin = "0";
  });
  window.addEventListener("mouseup", () => {
    drag = null;
  });

  // Keys. Right Shift opens and closes. While open, the game gets no keys.
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.code === "ShiftRight") {
        event.preventDefault();
        event.stopImmediatePropagation();
        state.open ? closeMenu() : openMenu();
        return;
      }
      if (!state.open && event.code === "KeyV") {
        const tag = event.target && event.target.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          event.preventDefault();
          toggleModule("autoDrive");
          toast(state.on.autoDrive ? "Auto Drive on (V to cancel)" : "Auto Drive off");
          return;
        }
      }
      if (!state.open && event.code === "KeyO") {
        const tag = event.target && event.target.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          event.preventDefault();
          state.overlay.on = !state.overlay.on;
          save();
          renderPanels();
          toast(state.overlay.on ? "Path overlay on" : "Path overlay off");
          return;
        }
      }
      if (!state.open && event.code === "KeyL") {
        const tag = event.target && event.target.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          event.preventDefault();
          state.overlay.profiler = !state.overlay.profiler;
          save();
          renderPanels();
          toast(
            state.overlay.profiler ? "Profiler on" : "Profiler off",
          );
          return;
        }
      }
      if (!state.open && event.code === "KeyP") {
        const tag = event.target && event.target.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") {
          event.preventDefault();
          state.overlay.mode = (state.overlay.mode + 1) % 3;
          save();
          renderPanels();
          toast(
            "Overlay: " +
              ["line only", "line + markers", "full debug"][state.overlay.mode],
          );
          return;
        }
      }
      if (
        !state.open &&
        state.on.autoDrive &&
        ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(
          event.code,
        )
      ) {
        toggleModule("autoDrive");
        toast("Manual takeover");
      }
      if (state.open) {
        if (event.code === "Escape") {
          event.preventDefault();
          event.stopImmediatePropagation();
          closeMenu();
          return;
        }
        event.stopImmediatePropagation();
        const tag = event.target && event.target.tagName;
        if (tag !== "INPUT" && tag !== "TEXTAREA") event.preventDefault();
      }
    },
    true,
  );

  window.addEventListener(
    "keyup",
    (event) => {
      if (state.open || event.code === "ShiftRight") {
        event.stopImmediatePropagation();
        event.preventDefault();
      }
    },
    true,
  );

  // ---------- path overlay ----------
  function projectPoint(x, y, z) {
    const p = glMats.proj,
      v = glMats.view;
    if (!p || !v) return null;
    const vx = v[0] * x + v[4] * y + v[8] * z + v[12];
    const vy = v[1] * x + v[5] * y + v[9] * z + v[13];
    const vz = v[2] * x + v[6] * y + v[10] * z + v[14];
    const vw = v[3] * x + v[7] * y + v[11] * z + v[15];
    if (vw <= 0.0001) return null;
    const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12] * vw;
    const cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13] * vw;
    const cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15] * vw;
    if (cw <= 0.0001) return null;
    return {
      x: ((cx / cw) * 0.5 + 0.5) * innerWidth,
      y: ((-cy / cw) * 0.5 + 0.5) * innerHeight,
    };
  }

  function driveColor(value, min, max, palette) {
    const t = Math.max(0, Math.min(1, (value - min) / Math.max(1, max - min)));
    if (palette === "colorblind") {
      // Slow is orange, fast is blue. This pair stays distinct for common color blindness.
      return "hsl(" + Math.round(26 + 190 * t) + ", 88%, 58%)";
    }
    // Slow is red, medium is yellow, fast is green.
    const hue =
      t < 0.5 ? (t / 0.5) * 52 : 52 + ((t - 0.5) / 0.5) * 76;
    return "hsl(" + Math.round(hue) + ", 90%, 55%)";
  }

  function makeHudLayoutControls(box) {
    const row = (label, key, min, max, step, unit) => {
      const wrap = document.createElement("label");
      wrap.className = "pt-auto-row";
      const name = document.createElement("span");
      name.textContent = label;
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(state.hudLayout[key]);
      const value = document.createElement("b");
      const show = () =>
        (value.textContent =
          Number(state.hudLayout[key]).toFixed(step < 1 ? 2 : 0) + unit);
      show();
      input.addEventListener("input", () => {
        state.hudLayout[key] = Number(input.value);
        show();
        applyHudLayout();
        save();
      });
      wrap.append(name, input, value);
      return wrap;
    };
    const edit = document.createElement("label");
    edit.className = "pt-auto-row pt-auto-check";
    const editInput = document.createElement("input");
    editInput.type = "checkbox";
    editInput.checked = !!state.hudLayout.edit;
    editInput.addEventListener("change", () => {
      state.hudLayout.edit = editInput.checked;
      applyHudLayout();
      save();
      toast(editInput.checked ? "HUD move on - close the menu and drag" : "HUD move off");
    });
    const editText = document.createElement("span");
    editText.textContent = "Move HUD (close the menu, then drag)";
    edit.append(editInput, editText);
    const reset = document.createElement("button");
    reset.className = "pt-action";
    reset.textContent = "Reset layout";
    reset.addEventListener("click", () => {
      state.hudLayout = { x: 12, y: 12, scale: 1, opacity: 0.92, edit: false };
      applyHudLayout();
      save();
      renderPanels();
      toast("HUD layout reset");
    });
    box.append(
      edit,
      row("X", "x", 0, Math.max(240, innerWidth - 160), 1, " px"),
      row("Y", "y", 0, Math.max(120, innerHeight - 80), 1, " px"),
      row("Scale", "scale", 0.8, 1.6, 0.05, "x"),
      row("Opacity", "opacity", 0.4, 1, 0.05, ""),
      reset,
    );
    const note = document.createElement("div");
    note.className = "pt-auto-note";
    note.textContent =
      "X and Y move the panel. Scale and opacity also save. Turn on Move HUD, close the menu, then drag the panel.";
    box.append(note);
  }

  function makeHistoryControls(box) {
    const head = document.createElement("div");
    head.className = "pt-run-head";
    const title = document.createElement("span");
    title.textContent = "Recent runs";
    const clear = document.createElement("button");
    clear.className = "pt-action";
    clear.textContent = "Clear";
    clear.addEventListener("click", clearRuns);
    head.append(title, clear);
    const list = document.createElement("div");
    list.className = "pt-run-list";
    if (!runs.length) {
      const empty = document.createElement("div");
      empty.className = "pt-auto-note";
      empty.textContent = "No finished runs yet.";
      list.appendChild(empty);
    } else {
      const clean = runs.filter(
        (run) => !run.assisted && (!currentTrack || run.track === currentTrack),
      );
      let best = clean.length ? clean[0] : null;
      if (best) for (const run of clean) if (run.time < best.time) best = run;
      const makeRow = (run, label) => {
        const row = document.createElement("div");
        row.className = "pt-run-row";
        const main = document.createElement("div");
        main.className = "pt-run-main";
        const track = document.createElement("span");
        track.className = "pt-run-track";
        track.textContent =
          (label ? label + "  " : "") +
          (run.track || "Track") +
          (run.assisted ? " *" : "");
        const time = document.createElement("b");
        time.textContent = formatTime(run.time);
        main.append(track, time);
        const meta = document.createElement("div");
        meta.className = "pt-run-meta";
        const date = run.at ? new Date(run.at).toLocaleDateString() : "";
        meta.textContent =
          (run.checkpoints || 0) +
          "/" +
          (run.total || "?") +
          " CP" +
          (date ? "  " + date : "");
        row.append(main, meta);
        return row;
      };
      if (best) list.appendChild(makeRow(best, "BEST"));
      for (const run of runs.slice(0, 10)) {
        if (run !== best) list.appendChild(makeRow(run, ""));
      }
    }
    box.append(head, list);
    const note = document.createElement("div");
    note.className = "pt-auto-note";
    note.textContent =
      "A * marks an assisted run (Instant Finish, Auto Checkpoint, Teleport to Next or No Collisions). Assisted runs are not used for the best time. The history stays in this browser.";
    box.append(note);
  }

  function makeOverlayControls(box) {
    const checkRow = (label, key) => {
      const wrap = document.createElement("label");
      wrap.className = "pt-auto-row pt-auto-check";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.checked = !!state.overlay[key];
      input.addEventListener("change", () => {
        state.overlay[key] = input.checked;
        save();
      });
      const text = document.createElement("span");
      text.textContent = label;
      wrap.append(input, text);
      return wrap;
    };
    const sliderRow = (label, key, min, max, step, unit) => {
      const wrap = document.createElement("label");
      wrap.className = "pt-auto-row";
      const name = document.createElement("span");
      name.textContent = label;
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(state.overlay[key]);
      const value = document.createElement("b");
      value.textContent = state.overlay[key] + unit;
      input.addEventListener("input", () => {
        state.overlay[key] = Number(input.value);
        value.textContent = state.overlay[key] + unit;
        save();
      });
      wrap.append(name, input, value);
      return wrap;
    };
    const modeRow = document.createElement("label");
    modeRow.className = "pt-auto-row";
    const modeName = document.createElement("span");
    modeName.textContent = "Mode (P)";
    const mode = document.createElement("select");
    mode.className = "pt-select";
    for (const [value, label] of [
      [0, "Line only"],
      [1, "Line + markers"],
      [2, "Full debug"],
    ]) {
      const option = document.createElement("option");
      option.value = String(value);
      option.textContent = label;
      option.selected = state.overlay.mode === value;
      mode.appendChild(option);
    }
    mode.addEventListener("change", () => {
      state.overlay.mode = Number(mode.value) || 0;
      save();
    });
    modeRow.append(modeName, mode);
    const paletteRow = document.createElement("label");
    paletteRow.className = "pt-auto-row";
    const paletteName = document.createElement("span");
    paletteName.textContent = "Palette";
    const palette = document.createElement("select");
    palette.className = "pt-select";
    for (const [value, label] of [
      ["speed", "Red / yellow / green"],
      ["colorblind", "Orange / blue (color blind)"],
    ]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      option.selected = state.overlay.palette === value;
      palette.appendChild(option);
    }
    palette.addEventListener("change", () => {
      state.overlay.palette = palette.value === "colorblind" ? "colorblind" : "speed";
      save();
    });
    paletteRow.append(paletteName, palette);
    box.append(
      checkRow("Show overlay (O)", "on"),
      modeRow,
      sliderRow("Line width", "width", 1, 8, 0.2, " px"),
      sliderRow("Opacity", "opacity", 0.2, 1, 0.05, ""),
      sliderRow("Distance ahead", "ahead", 40, 400, 10, " m"),
      paletteRow,
      checkRow("Always on top", "alwaysTop"),
      checkRow("Target point", "target"),
      checkRow("Brake / apex / turn markers", "markers"),
      checkRow("Checkpoints", "checkpoints"),
      checkRow("Alternative path", "alt"),
      checkRow("Predicted path", "predicted"),
      checkRow("Profiler (L)", "profiler"),
    );
    const note = document.createElement("div");
    note.className = "pt-auto-note";
    note.textContent =
      "O shows or hides the overlay. P cycles the display mode. L shows or hides the plan and control timings. The line uses the game camera, so it needs no extra 3D objects.";
    box.append(note);
  }

  function quatForward(q) {
    return {
      x: 2 * (q.x * q.z + q.w * q.y),
      y: 2 * (q.y * q.z - q.w * q.x),
      z: 1 - 2 * (q.x * q.x + q.y * q.y),
    };
  }

  function predictTrajectory() {
    const car = telemetry.car;
    if (!car || !car.position || !car.quaternion) return [];
    const speed = Math.max(0, (car.speedKmh || 0) / 3.6);
    const c = car.controls || {};
    const steer = (c.left ? 1 : 0) - (c.right ? 1 : 0);
    const f = quatForward(car.quaternion);
    let yaw = Math.atan2(f.x, f.z);
    let x = car.position.x,
      z = car.position.z;
    const out = [];
    for (let t = 0.2; t <= 1.8; t += 0.2) {
      yaw += steer * Math.min(1, speed / 20) * 0.55 * 0.2;
      x += Math.sin(yaw) * speed * 0.2;
      z += Math.cos(yaw) * speed * 0.2;
      out.push({ x, y: car.position.y + 0.4, z });
    }
    return out;
  }

  function drawProfiler(ctx, prof) {
    const build = Number(prof.buildMs ?? prof.planMs ?? 0);
    const lines = [
      "quality " + String(prof.quality || "medium") + (prof.cache ? "  cache hit" : "  new plan " + build.toFixed(2) + " ms"),
      "plan/frame " + Number(prof.planPerFrame || 0).toFixed(3) + " ms   worst " + Number(prof.planWorst || build).toFixed(2) + " ms",
      "control " + Number(prof.ctrlMs || 0).toFixed(3) + " ms   avg " + Number(prof.ctrlAvg || 0).toFixed(3) + "   worst " + Number(prof.ctrlWorst || 0).toFixed(3),
    ];
    const bw = 340,
      bh = 24 + lines.length * 16;
    const bx = 12,
      by = Math.max(12, innerHeight - 74 - bh);
    ctx.fillStyle = "rgba(8,10,20,0.76)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "rgba(34,211,238,0.45)";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.font = "600 11px Segoe UI, system-ui, sans-serif";
    ctx.fillStyle = "#22d3ee";
    ctx.fillText("PROFILER", bx + 10, by + 16);
    ctx.font = "11px Consolas, ui-monospace, monospace";
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], bx + 10, by + 33 + i * 16);
  }

  function drawPath() {
    requestAnimationFrame(drawPath);
    watchRuns();
    const ctx = pathCanvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = innerWidth,
      h = innerHeight;
    if (
      pathCanvas.width !== Math.round(w * dpr) ||
      pathCanvas.height !== Math.round(h * dpr)
    ) {
      pathCanvas.width = Math.round(w * dpr);
      pathCanvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const o = state.overlay;
    const drive = telemetry.path;
    const fresh = drive && Date.now() - drive.at < 1500;
    if (o.profiler && fresh && drive.prof) drawProfiler(ctx, drive.prof);
    if (!state.on.autoDrive || !o.on) return;
    if (!fresh) return;
    const mode = Math.max(0, Math.min(2, o.mode | 0));
    const full = mode >= 2;
    const showMarks = mode >= 1;
    const meta = telemetry.line;
    const markers = (meta && meta.markers) || drive.markers || [];
    const checkpoints = (meta && meta.checkpoints) || drive.checkpoints || [];
    const altPath = (meta && meta.alt) || drive.alt || [];
    const panel = (title, lines, bad) => {
      const bw = 250,
        bh = 24 + lines.length * 16;
      const bx = w - bw - 12,
        by = 12;
      ctx.fillStyle = bad ? "rgba(70,8,16,0.82)" : "rgba(8,10,20,0.74)";
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = bad ? "rgba(255,90,90,0.6)" : "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      ctx.font = "600 11px Segoe UI, system-ui, sans-serif";
      ctx.fillStyle = bad ? "#ff9b9b" : "#ffffff";
      ctx.fillText(title, bx + 10, by + 16);
      ctx.font = "11px Segoe UI, system-ui, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.84)";
      for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], bx + 10, by + 33 + i * 16);
    };
    if (drive.error) {
      panel("AUTO DRIVE", [String(drive.error)], true);
      return;
    }
    const path = drive.path;
    if (!path || path.length < 2) {
      panel("AUTO DRIVE", ["Planning racing line..."]);
      return;
    }
    const lineIndex = Number(drive.lineIndex) || 0;
    const points = [];
    const speeds = [];
    const car = telemetry.car && telemetry.car.position;
    if (car) points.push(projectPoint(car.x, car.y + 1.1, car.z));
    let travelled = 0;
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      if (i > 0) travelled += Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z);
      if (travelled > o.ahead) break;
      points.push(projectPoint(p.x, p.y + 0.25, p.z));
      speeds.push(Number(p.v) || 0);
    }
    let min = Infinity,
      max = -Infinity;
    for (const v of speeds) {
      if (v <= 0) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
      min = 0;
      max = 1;
    }
    if (full && o.alt && Array.isArray(altPath) && altPath.length > 1) {
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = "rgba(180,190,210,0.32)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      let altStarted = false;
      for (const p of altPath) {
        const pt = projectPoint(p.x, p.y + 0.2, p.z);
        if (!pt) {
          altStarted = false;
          continue;
        }
        if (!altStarted) {
          ctx.moveTo(pt.x, pt.y);
          altStarted = true;
        } else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = o.opacity * (o.alwaysTop ? 1 : 0.7);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = o.width + 3.6;
    ctx.beginPath();
    let started = false;
    for (const pt of points) {
      if (!pt) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(pt.x, pt.y);
        started = true;
      } else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    for (let i = 1; i < points.length - 1; i++) {
      const a = points[i],
        b = points[i + 1];
      if (!a || !b) continue;
      ctx.strokeStyle = driveColor(speeds[i] || min, min, max, o.palette);
      ctx.lineWidth = o.width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let i = 2; i < points.length; i += 6) {
      const pt = points[i];
      if (!pt) continue;
      ctx.fillStyle = driveColor(speeds[i - 1] || min, min, max, o.palette);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const target = drive.target;
    if (showMarks && o.target && target) {
      const t = projectPoint(target.x, target.y + 0.4, target.z);
      if (t) {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = "600 9px Segoe UI, system-ui, sans-serif";
        ctx.fillStyle = "#ffffff";
        ctx.fillText("TARGET", t.x + 10, t.y + 3);
      }
    }
    if (showMarks && o.markers && Array.isArray(markers)) {
      const colors = {
        brake: "#ff4d4d",
        apex: "#ffffff",
        turn: "#ffd166",
        jump: "#22d3ee",
        boost: "#a78bfa",
      };
      for (const m of markers) {
        if (!m || m.i < lineIndex || m.i > lineIndex + 160) continue;
        const pt = projectPoint(m.x, m.y + 0.35, m.z);
        if (!pt) continue;
        const color = colors[m.type] || "#ffffff";
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (m.type === "apex") {
          ctx.moveTo(pt.x, pt.y - 5);
          ctx.lineTo(pt.x + 5, pt.y);
          ctx.lineTo(pt.x, pt.y + 5);
          ctx.lineTo(pt.x - 5, pt.y);
          ctx.closePath();
        } else {
          ctx.moveTo(pt.x - 5, pt.y);
          ctx.lineTo(pt.x + 5, pt.y);
          ctx.moveTo(pt.x, pt.y - 5);
          ctx.lineTo(pt.x, pt.y + 5);
        }
        ctx.stroke();
        if (full) {
          ctx.font = "600 9px Segoe UI, system-ui, sans-serif";
          ctx.fillStyle = color;
          ctx.fillText(String(m.type).toUpperCase(), pt.x + 8, pt.y - 4);
        }
      }
    }
    if (showMarks && o.checkpoints && Array.isArray(checkpoints)) {
      for (const c of checkpoints) {
        const pt = projectPoint(c.x, (c.y || 0) + 1.2, c.z);
        if (!pt) continue;
        const next = c.index === (drive.index || 0);
        ctx.strokeStyle = next ? "#4ade80" : "rgba(255,255,255,0.42)";
        ctx.lineWidth = next ? 2.2 : 1.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, next ? 9 : 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = (next ? "700 " : "500 ") + "10px Segoe UI, system-ui, sans-serif";
        ctx.fillStyle = next ? "#4ade80" : "rgba(255,255,255,0.55)";
        ctx.fillText("CP " + (c.index + 1), pt.x + 11, pt.y + 3);
      }
    }
    if (full && o.predicted) {
      const predicted = predictTrajectory();
      if (predicted.length > 1) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = "rgba(34,211,238,0.9)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        let pStarted = false;
        for (const p of predicted) {
          const pt = projectPoint(p.x, p.y + 0.5, p.z);
          if (!pt) {
            pStarted = false;
            continue;
          }
          if (!pStarted) {
            ctx.moveTo(pt.x, pt.y);
            pStarted = true;
          } else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();
        ctx.font = "600 9px Segoe UI, system-ui, sans-serif";
        ctx.fillStyle = "#22d3ee";
        ctx.fillText("PREDICT", 14, h - 62);
      }
    }
    const index = drive.index || 0;
    const total = drive.total || 0;
    const speed = Math.round((telemetry.car && telemetry.car.speedKmh) || 0);
    const targetSpeed = Math.round(drive.targetSpeed || 0);
    const lap = Number(drive.lapTime) || 0;
    const remaining = Number(drive.remaining) || 0;
    let nextBrake = null;
    for (const m of markers)
      if (m.type === "brake" && m.i >= lineIndex) {
        nextBrake = m;
        break;
      }
    const brakeDist = nextBrake ? Math.max(0, (nextBrake.i - lineIndex) * 4) : null;
    const lines = [
      "Speed " + speed + " / target " + targetSpeed + " km/h",
      "Lap estimate " + lap.toFixed(1) + " s, " + remaining.toFixed(1) + " s left",
      "Checkpoint " +
        Math.min(index + 1, total) +
        "/" +
        total +
        (drive.flying ? "  FLYING" : drive.onRoad ? "" : "  OFF TRACK") +
        (drive.recoveries ? "  reverses " + drive.recoveries : ""),
      "Next brake " + (brakeDist == null ? "none ahead" : Math.round(brakeDist) + " m"),
    ];
    if (full) panel("AUTO DRIVE", lines, !drive.onRoad);
    if (full) {
      const legendY = 12 + 24 + lines.length * 16 + 13;
      const gx = w - 240 - 12 + 10;
      const grad = ctx.createLinearGradient(gx, 0, gx + 120, 0);
      grad.addColorStop(0, driveColor(min, min, max, o.palette));
      grad.addColorStop(1, driveColor(max, min, max, o.palette));
      ctx.fillStyle = grad;
      ctx.fillRect(gx, legendY, 120, 4);
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.font = "10px Segoe UI, system-ui, sans-serif";
      ctx.fillText(min.toFixed(0) + " km/h", gx, legendY + 16);
      ctx.fillText(max.toFixed(0) + " km/h", gx + 88, legendY + 16);
    }
    const label =
      "AUTO DRIVE  " +
      (index < total ? "CP " + (index + 1) + "/" + total : "FINISH") +
      (mode === 2 ? "  FULL DEBUG" : mode === 1 ? "  MARKERS" : "  LINE");
    ctx.font = "600 11px Segoe UI, system-ui, sans-serif";
    const tw = ctx.measureText(label).width;
    const lx = Math.max(8, Math.min(w - tw - 16, innerWidth / 2 - tw / 2));
    const ly = h - 46;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(lx - 5, ly - 12, tw + 10, 18);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, lx, ly);
  }
  requestAnimationFrame(drawPath);

  // Test and console hook. The game itself never uses this.
  window.SeussClient = {
    state,
    telemetry,
    glMats,
    setAutoDrive(on) {
      if (state.on.autoDrive !== !!on) toggleModule("autoDrive");
    },
    setNoCollisions(on) {
      if (state.on.noCollisions !== !!on) toggleModule("noCollisions");
    },
    setSpeed(value) {
      const speed = Math.max(1, Math.min(8, Number(value) || 1));
      state.speed = speed;
      state.on.speed = true;
      save();
      applySetting("speed", speed);
      renderPanels();
      updateHud();
    },
    settings: state.auto,
    setSettings(values) {
      if (values && typeof values === "object") Object.assign(state.auto, values);
      save();
      sendAutoSettings();
      renderPanels();
    },
    sendRaw: (payload) => {
      if (payload && (payload.messageType === 101 || payload.messageType === 102))
        assistedRun = true;
      if (payload && payload.messageType === 103) assistedRun = false;
      if (payload && payload.messageType === 106 && payload.auto) assistedRun = true;
      if (payload && payload.messageType === 113 && payload.noCollisions)
        assistedRun = true;
      send(payload);
    },
    getRuns: () => runs.slice(),
    getFps: () => ({ avg: fpsAvg, low: fpsLow, samples: fpsCount }),
    applyHudLayout,
    clearRuns,
    get hudLayout() {
      return state.hudLayout;
    },
    open: openMenu,
    close: closeMenu,
  };

  // ---------- start ----------
  render();
  updateHud();
  applyHudLayout();
  requestAnimationFrame(fpsLoop);
  applySky();
  applyRainbow();
  applyAccent();
  pushAll();
  console.log("Seuss Client ready. Press Right Shift for the menu.");
})();

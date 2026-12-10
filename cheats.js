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

  // ---------- canvas capture support ----------
  // The game may not keep the drawing buffer. Ask for it, so screenshots and
  // canvas clips work.
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (
      (type === "webgl" || type === "webgl2" || type === "experimental-webgl") &&
      this.id === "screen"
    ) {
      attrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
    }
    return nativeGetContext.call(this, type, attrs);
  };

  // ---------- livery pattern ----------
  // The game draws images/car_stripe.svg to a canvas and uses its alpha as the
  // pattern mask. Replace that image with a generated PNG when the user picks
  // a pattern. The pattern has no RGB effect; only alpha is sampled.
  const patternCache = {};
  function patternDataUrl(kind) {
    if (!kind || kind === "stock") return null;
    if (patternCache[kind]) return patternCache[kind];
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const g = canvas.getContext("2d");
    if (!g) return null;
    g.clearRect(0, 0, 256, 256);
    g.fillStyle = "#ffffff";
    if (kind === "wide") {
      for (let y = 0; y < 256; y += 64) g.fillRect(0, y, 256, 34);
    } else if (kind === "checker") {
      for (let y = 0; y < 256; y += 32)
        for (let x = 0; x < 256; x += 32)
          if (((x + y) / 32) % 2 === 0) g.fillRect(x, y, 32, 32);
    } else if (kind === "dots") {
      for (let y = 16; y < 256; y += 32)
        for (let x = 16; x < 256; x += 32) {
          g.beginPath();
          g.arc(x, y, 9, 0, Math.PI * 2);
          g.fill();
        }
    } else if (kind === "split") {
      g.fillRect(0, 0, 256, 128);
    } else if (kind === "camo") {
      let seed = 1337;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      for (let i = 0; i < 32; i++) {
        const x = rnd() * 256;
        const y = rnd() * 256;
        const r = 14 + rnd() * 28;
        g.beginPath();
        g.ellipse(x, y, r, r * (0.55 + rnd() * 0.5), rnd() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
    } else if (kind === "flames") {
      for (let i = 0; i < 14; i++) {
        const x = (i / 14) * 300 - 20;
        g.beginPath();
        g.moveTo(x, 256);
        g.quadraticCurveTo(x + 14, 120, x + 30, 0);
        g.quadraticCurveTo(x + 44, 120, x + 58, 256);
        g.closePath();
        g.fill();
      }
    } else {
      return null;
    }
    patternCache[kind] = canvas.toDataURL("image/png");
    return patternCache[kind];
  }

  try {
    const imageSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
    if (imageSrc && imageSrc.set) {
      Object.defineProperty(HTMLImageElement.prototype, "src", {
        configurable: true,
        enumerable: imageSrc.enumerable,
        get() {
          return imageSrc.get.call(this);
        },
        set(value) {
          try {
            if (
              typeof value === "string" &&
              /car_stripe\.svg/.test(value) &&
              state.livery.pattern !== "stock"
            ) {
              const pattern = patternDataUrl(state.livery.pattern);
              if (pattern) value = pattern;
            }
          } catch {
            // State is not ready yet. Use the stock image.
          }
          return imageSrc.set.call(this, value);
        },
      });
    }
  } catch {
    // The browser does not let us hook the image source. Livery still works.
  }

  // ---------- offline account API (works on GitHub Pages) ----------
  // The client keeps the chosen livery in localStorage and serves it in the
  // mocked profile, so the car keeps the colors after a reload.
  function readCarColors() {
    try {
      const value = localStorage.getItem("pt-car-colors");
      if (typeof value === "string" && /^[0-9a-f]{24}$/i.test(value)) return value;
    } catch {
      // Storage can be blocked.
    }
    return "3388ffffffff131313666666";
  }

  function apiMock(url, method) {
    const text = String(url || "");
    if (!/\/api\//.test(text)) return null;
    const route = text.split("/api/")[1].split("?")[0];
    if (route === "user") {
      return {
        status: 200,
        body: { name: "Driver", carColors: readCarColors(), isVerifier: false },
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
  window.__ptCamera = { zoom: 1, distance: 0, height: 0 };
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
        let out = data;
        if (this.canvas && this.canvas.id === "screen" && this.__ptMainPass !== false) {
          const cam = window.__ptCamera;
          if (name === "projectionMatrix") {
            this.__ptPersp = Math.abs(data[15]) < 0.0001;
            if (this.__ptPersp) {
              out = Float32Array.from(data);
              if (cam) {
                out[0] *= cam.zoom;
                out[5] *= cam.zoom;
              }
              glMats.proj = out;
            }
          } else if (name === "viewMatrix" && this.__ptPersp) {
            out = Float32Array.from(data);
            if (cam) {
              out[12] -= cam.distance;
              out[13] -= cam.height;
            }
            glMats.view = out;
          }
        }
        return setMatrix.call(this, loc, transpose, out);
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
      // A ghost car is sent to the same worker with a recording. Only the car
      // without a recording is the player. Track those ids so ghost states do
      // not overwrite the player telemetry.
      const playerIds = new Set();
      const nativePost = this.postMessage.bind(this);
      this.postMessage = (payload, transfer) => {
        try {
          if (payload && payload.messageType === 3 && payload.carId != null) {
            if (payload.carRecording == null) playerIds.add(payload.carId);
          }
          if (payload && payload.messageType === 103) requestAbort();
        } catch {
          // Not a car message.
        }
        return transfer === undefined ? nativePost(payload) : nativePost(payload, transfer);
      };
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
        if (data && data.messageType === 135) {
          state.input.data = Array.isArray(data.inputs) ? data.inputs : [];
          state.input.recording = false;
          toast("Input recorded: " + state.input.data.length + " samples");
          renderPanels();
        } else if (data && data.messageType === 136) {
          state.input.playing = false;
          toast("Input playback done");
          renderPanels();
        } else if (data && data.messageType === 139) {
          state.on.autoWin = false;
          assistedRun = true;
          const seconds = (Number(data.time) || 0) / 1000;
          toast(
            "Auto Win: " +
              seconds.toFixed(2) +
              " s, " +
              (data.checkpoints || 0) +
              "/" +
              (data.total || 0) +
              (data.timeout ? " stopped" : " assisted"),
          );
          status("Auto Win finished");
          renderPanels();
          updateHud();
        } else if (data && data.messageType === 10 && Array.isArray(data.carStates)) {
          // A ghost worker has no player car. Ignore its states, or the ghost
          // would replace the player and put false runs into the history.
          const player = playerIds.size
            ? data.carStates.find((state) => playerIds.has(state.id))
            : null;
          if (player) telemetry.car = player;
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
    fog: "brightness(0.98) saturate(0.55) contrast(0.88) blur(1px)",
    dawn: "sepia(0.2) saturate(1.25) hue-rotate(-8deg) brightness(1.1)",
  };
  const SKY_OVERLAY = {
    day: "none",
    sunset:
      "linear-gradient(180deg, rgba(255,140,60,0.24), rgba(255,90,120,0.1) 45%, rgba(40,20,60,0.22))",
    night:
      "linear-gradient(180deg, rgba(8,14,45,0.55), rgba(4,8,24,0.3) 60%, rgba(0,0,0,0.45))",
    neon:
      "linear-gradient(180deg, rgba(0,255,220,0.1), rgba(160,0,255,0.16) 60%, rgba(0,0,0,0.25))",
    fog: "linear-gradient(180deg, rgba(205,214,222,0.55), rgba(228,234,238,0.7))",
    dawn:
      "linear-gradient(180deg, rgba(255,190,130,0.18), rgba(110,150,255,0.12) 55%, rgba(255,255,255,0.08))",
  };
  const ACCENTS = ["#913de2", "#22d3ee", "#f472b6", "#4ade80", "#f59e0b"];
  const SAVE_KEY = "polytrack-client-v1";
  const RUNS_KEY = "polytrack-client-runs-v1";
  const TRACK_KEY = "pt-current-track";
  const PB_KEY = "pt-pb-v1";
  const GHOST_KEY = "pt-ghosts-v1";
  const MAX_RUNS = 60;
  const MAX_GHOSTS = 30;
  const GHOST_SAMPLE_MS = 120;
  const GRAPH_SAMPLE_MS = 60;
  const FPS_SAMPLES = 600;
  let hadSavedSound = false;
  const heldKeys = new Set();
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
      bestPath: true,
      yourPath: true,
      profiler: false,
    },
    hudLayout: {
      x: 12,
      y: 12,
      scale: 1,
      opacity: 0.92,
      edit: false,
      width: 0,
      height: 0,
      bg: "#181818",
      fg: "#e6e6e6",
      accentColor: "#b06cf0",
    },
    units: "kmh",
    camera: {
      fov: 60,
      distance: 0,
      height: 0,
      shake: 0,
      preset: "chase",
    },
    effects: {
      smoke: false,
      neon: false,
      speedLines: false,
      smokeColor: "#d7dee8",
      neonColor: "#22d3ee",
    },
    graphics: "high",
    sound: { sfx: 1, music: 1, checkpoint: 1, custom: 0.7 },
    ghost: { show: true, selected: null },
    ghostBumpOffset: null,
    replay: { playing: false, speed: 1, time: 0, ghostId: null },
    livery: {
      primary: "#3388ff",
      secondary: "#ffffff",
      frame: "#131313",
      rims: "#666666",
      pattern: "stock",
    },
    physics: {
      driftAngle: 25,
      gravityDir: "down",
      mass: 1,
      friction: 1,
      size: 1,
      carPreset: "stock",
      nitroOn: false,
    },
    time: { scale: 1, paused: false },
    assist: { perfectTurn: false, autoBrake: false },
    practice: { on: false, loop: false, pointSet: false },
    input: { recording: false, playing: false, data: null },
    pads: [],
    ghostBump: false,
    trackList: [],
    trackMeta: {},
    sky: "day",
    hue: 0,
    accent: "#913de2",
    tab: "modules",
    search: "",
    collapsed: {},
    on: {
      speed: false,
      autoDrive: false,
      autoWin: false,
      autoCheckpoint: false,
      moon: false,
      freeze: false,
      noClip: false,
      noCollisions: false,
      hud: true,
      fps: true,
      runHistory: true,
      rainbow: false,
      speedo: true,
      splits: true,
      delta: true,
      ghost: true,
      inputs: true,
      graph: false,
      wallRide: false,
      driftLock: false,
      bounceProof: false,
      momentum: false,
      roadMagnet: false,
      obstacleRemover: false,
      wallRemover: false,
      ghostCollisions: false,
      perfectTurn: false,
      autoBrake: false,
      practice: false,
      practiceLoop: false,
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
        "bestPath",
        "yourPath",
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
      if (Number.isFinite(l.width)) state.hudLayout.width = Math.max(0, Math.min(600, l.width));
      if (Number.isFinite(l.height))
        state.hudLayout.height = Math.max(0, Math.min(700, l.height));
      if (typeof l.bg === "string") state.hudLayout.bg = l.bg;
      if (typeof l.fg === "string") state.hudLayout.fg = l.fg;
      if (typeof l.accentColor === "string")
        state.hudLayout.accentColor = l.accentColor;
    }
    if (saved.units === "mph") state.units = "mph";
    if (saved.camera && typeof saved.camera === "object") {
      for (const key of ["fov", "distance", "height", "shake"])
        if (Number.isFinite(saved.camera[key])) state.camera[key] = saved.camera[key];
      if (["chase", "far", "low", "wide", "cinematic", "hood"].includes(saved.camera.preset))
        state.camera.preset = saved.camera.preset;
    }
    if (saved.effects && typeof saved.effects === "object") {
      for (const key of ["smoke", "neon", "speedLines"])
        if (typeof saved.effects[key] === "boolean") state.effects[key] = saved.effects[key];
      if (typeof saved.effects.smokeColor === "string")
        state.effects.smokeColor = saved.effects.smokeColor;
      if (typeof saved.effects.neonColor === "string")
        state.effects.neonColor = saved.effects.neonColor;
    }
    if (["high", "balanced", "low", "potato"].includes(saved.graphics))
      state.graphics = saved.graphics;
    if (saved.sound && typeof saved.sound === "object") {
      hadSavedSound = true;
      for (const key of ["sfx", "music", "checkpoint", "custom"])
        if (Number.isFinite(saved.sound[key]))
          state.sound[key] = Math.max(0, Math.min(1, saved.sound[key]));
    }
    if (saved.ghost && typeof saved.ghost === "object") {
      if (typeof saved.ghost.show === "boolean") state.ghost.show = saved.ghost.show;
      if (typeof saved.ghost.selected === "string") state.ghost.selected = saved.ghost.selected;
    }
    if (saved.livery && typeof saved.livery === "object") {
      for (const key of ["primary", "secondary", "frame", "rims"])
        if (typeof saved.livery[key] === "string" && /^#[0-9a-f]{6}$/i.test(saved.livery[key]))
          state.livery[key] = saved.livery[key];
      if (
        ["stock", "wide", "checker", "dots", "split", "camo", "flames"].includes(
          saved.livery.pattern,
        )
      )
        state.livery.pattern = saved.livery.pattern;
    }
    if (saved.physics && typeof saved.physics === "object") {
      const p = saved.physics;
      if (Number.isFinite(p.driftAngle))
        state.physics.driftAngle = Math.max(5, Math.min(60, p.driftAngle));
      if (["down", "up", "left", "right", "forward", "back", "zero"].includes(p.gravityDir))
        state.physics.gravityDir = p.gravityDir;
      for (const key of ["mass", "friction", "size"])
        if (Number.isFinite(p[key])) state.physics[key] = p[key];
      if (typeof p.carPreset === "string") state.physics.carPreset = p.carPreset;
      if (typeof p.nitroOn === "boolean") state.physics.nitroOn = p.nitroOn;
    }
    if (saved.time && typeof saved.time === "object") {
      if (Number.isFinite(saved.time.scale))
        state.time.scale = Math.max(0.1, Math.min(3, saved.time.scale));

    }
    if (saved.assist && typeof saved.assist === "object") {
      if (typeof saved.assist.perfectTurn === "boolean")
        state.assist.perfectTurn = saved.assist.perfectTurn;
      if (typeof saved.assist.autoBrake === "boolean")
        state.assist.autoBrake = saved.assist.autoBrake;
    }
    if (saved.practice && typeof saved.practice === "object") {
      if (typeof saved.practice.on === "boolean") state.practice.on = saved.practice.on;
    }
    if (Array.isArray(saved.pads))
      state.pads = saved.pads
        .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z))
        .slice(0, 120)
        .map((p) => ({
          x: p.x,
          y: Number(p.y) || 0,
          z: p.z,
          type: p.type === "ramp" ? "ramp" : "boost",
          track: typeof p.track === "string" ? p.track.slice(0, 40) : "",
          // at is a performance.now() value. A new page has a new clock.
          at: 0,
        }));
    if (typeof saved.ghostBump === "boolean") state.ghostBump = saved.ghostBump;
    if (Array.isArray(saved.trackList))
      state.trackList = saved.trackList.filter((t) => typeof t === "string").slice(0, 60);
    if (saved.trackMeta && typeof saved.trackMeta === "object") state.trackMeta = saved.trackMeta;
    if (saved.on && typeof saved.on === "object") Object.assign(state.on, saved.on);
    // Auto Win is a one-shot action. A reload is never in the middle of one.
    state.on.autoWin = false;
    // The worker owns the practice point and loop point. A reload has no point.
    state.practice.loop = false;
    state.practice.pointSet = false;
    state.on.practiceLoop = false;
    if (typeof saved.sky === "string" && SKY[saved.sky]) state.sky = saved.sky;
    if (Number.isFinite(saved.hue)) state.hue = Math.max(0, Math.min(360, saved.hue));
    if (typeof saved.accent === "string") state.accent = saved.accent;
    if (saved.tab === "modules" || saved.tab === "hud" || saved.tab === "mods")
      state.tab = saved.tab;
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
          units: state.units,
          camera: state.camera,
          effects: state.effects,
          graphics: state.graphics,
          sound: state.sound,
          ghost: state.ghost,
          livery: state.livery,
          physics: state.physics,
          time: { scale: state.time.scale, paused: false },
          assist: state.assist,
          practice: state.practice,
          pads: state.pads.map(({ x, y, z, type, track }) => ({ x, y, z, type, track })),
          ghostBump: state.ghostBump,
          trackList: state.trackList,
          trackMeta: state.trackMeta,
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
  // Fastest known tool-assisted records for the official tracks of PolyTrack
  // 0.6.3. This 0.4.1 copy replaces Track 11 with a custom track, and it cannot
  // replay the inputs (the tracks and the car physics changed), so the table
  // is only a reference for Auto Win.
  const TAS_WR = {
    1: { name: "Summer 1", time: 21.818 },
    2: { name: "Winter 1", time: 16.959 },
    3: { name: "Summer 2", time: 15.152 },
    4: { name: "Summer 3", time: 20.152 },
    5: { name: "Winter 3", time: 34.219 },
    6: { name: "Summer 4", time: 33.992 },
    7: { name: "Desert 1", time: 25.009 },
    8: { name: "Summer 5", time: 49.577 },
    9: { name: "Winter 2", time: 26.669 },
    10: { name: "Summer 6", time: 36.92 },
    11: { name: "Desert 2", time: 28.062 },
    12: { name: "Desert 3", time: 20.15 },
    13: { name: "Summer 7", time: 31.029 },
  };
  function tasTrackNumber() {
    const match = /^Track\s+(\d+)\b/i.exec(currentTrack || "");
    return match ? Number(match[1]) : 0;
  }
  function currentTasRecord() {
    const number = tasTrackNumber();
    return number ? TAS_WR[number] || null : null;
  }
  function tasNoteText() {
    const record = currentTasRecord();
    if (record)
      return "TAS WR " + record.time.toFixed(3) + " s (0.6.3)";
    return "No official TAS WR for this track";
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
  let currentRun = null;
  let liveDelta = null;
  let deltaSearchIndex = 0;

  function loadStore(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value == null ? fallback : value;
    } catch {
      return fallback;
    }
  }

  function storeValue(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage can be full or blocked. The data still lives in memory.
    }
  }

  let pbs = loadStore(PB_KEY, {});
  if (!pbs || typeof pbs !== "object") pbs = {};
  let ghosts = loadStore(GHOST_KEY, []);
  if (!Array.isArray(ghosts)) ghosts = [];
  ghosts = ghosts
    .filter(
      (g) =>
        g &&
        typeof g.id === "string" &&
        typeof g.track === "string" &&
        Array.isArray(g.samples) &&
        g.samples.length > 1,
    )
    .slice(0, MAX_GHOSTS);

  function savePbs() {
    storeValue(PB_KEY, pbs);
  }

  function saveGhosts() {
    storeValue(GHOST_KEY, ghosts);
  }

  function trackKey(name) {
    return String(name || "Track").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 40);
  }

  function ghostsForTrack(track) {
    const key = trackKey(track || currentTrack);
    return ghosts.filter((g) => trackKey(g.track) === key);
  }

  function activeGhost() {
    if (state.ghost.selected) {
      const found = ghosts.find((g) => g.id === state.ghost.selected);
      if (found && trackKey(found.track) === trackKey(currentTrack)) return found;
    }
    const list = ghostsForTrack(currentTrack);
    if (!list.length) return null;
    let best = list[0];
    for (const g of list) if (!g.assisted && (best.assisted || g.time < best.time)) best = g;
    return best;
  }

  function replayGhost() {
    if (state.replay.ghostId) {
      const found = ghosts.find((g) => g.id === state.replay.ghostId);
      if (found) return found;
    }
    return activeGhost() || ghosts[0] || null;
  }

  function pbForTrack(track) {
    return pbs[trackKey(track || currentTrack)] || null;
  }

  function formatDelta(value) {
    const n = Number(value) || 0;
    const sign = n >= 0 ? "+" : "-";
    return sign + Math.abs(n).toFixed(2) + " s";
  }

  function recordAttempt(summary) {
    const time = Math.max(0, Number(summary.time) || 0);
    if (time < 0.8) return;
    const total =
      (telemetry.line &&
        Array.isArray(telemetry.line.checkpoints) &&
        telemetry.line.checkpoints.length) ||
      (telemetry.path && telemetry.path.total) ||
      summary.total ||
      0;
    runs.unshift({
      track: (summary.track || currentTrack || "Track").slice(0, 40),
      time: Number(time.toFixed(3)),
      checkpoints: summary.checkpoints || 0,
      total,
      assisted: !!summary.assisted,
      status: "aborted",
      at: Date.now(),
    });
    runs = runs.slice(0, MAX_RUNS);
    saveRuns();
  }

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
      status: "finished",
      at: Date.now(),
    };
    runs.unshift(entry);
    runs = runs.slice(0, MAX_RUNS);
    saveRuns();
    const ghost = saveRunGhost(entry);
    const key = trackKey(entry.track);
    const old = pbs[key];
    if (!entry.assisted && (!old || entry.time < old.time)) {
      pbs[key] = {
        time: entry.time,
        splits: currentRun ? currentRun.splits.slice() : [],
        at: entry.at,
      };
      savePbs();
      if (ghost) state.ghost.selected = ghost.id;
      toast("New best: " + entry.track + " " + formatTime(entry.time));
    } else {
      updateHud();
      if (state.open) renderPanels();
      toast("Run saved: " + entry.track + " " + formatTime(entry.time));
    }
    updateHud();
    if (state.open) renderPanels();
  }

  function saveRunGhost(entry) {
    if (!currentRun || currentRun.ghostSamples.length < 2) return null;
    const ghost = {
      id: "g" + Date.now().toString(36) + Math.floor(Math.random() * 999).toString(36),
      track: entry.track,
      time: entry.time,
      at: entry.at,
      assisted: !!entry.assisted,
      splits: currentRun.splits.slice(),
      samples: currentRun.ghostSamples.slice(),
    };
    ghosts.unshift(ghost);
    ghosts = ghosts.slice(0, MAX_GHOSTS);
    saveGhosts();
    const key = trackKey(ghost.track);
    const list = ghostsForTrack(ghost.track);
    let best = null;
    for (const g of list) if (!g.assisted && (!best || g.time < best.time)) best = g;
    if (best === ghost) state.ghost.selected = ghost.id;
    else if (!state.ghost.selected) state.ghost.selected = ghost.id;
    if (!state.replay.ghostId) state.replay.ghostId = ghost.id;
    state.replay.time = 0;
    state.replay.playing = false;
    save();
    return ghost;
  }

  function startRun() {
    currentRun = {
      track: currentTrack || "Track",
      time: 0,
      splits: [],
      lastCheckpoint: 0,
      lastGhostAt: 0,
      lastGraphAt: 0,
      ghostSamples: [],
      graph: [],
      lastPos: null,
      lastPosAt: 0,
    };
    deltaSearchIndex = 0;
    liveDelta = null;
  }

  function sampleRun(car) {
    if (!currentRun || !car || !car.position) return;
    const now = performance.now();
    const time = Math.max(0, Number(car.frames) / 1000);
    currentRun.time = time;
    const cp = Number(car.nextCheckpointIndex) || 0;
    while (currentRun.lastCheckpoint < cp) {
      currentRun.lastCheckpoint += 1;
      currentRun.splits.push({ cp: currentRun.lastCheckpoint, t: time });
    }
    const q = car.quaternion || { x: 0, y: 0, z: 0, w: 1 };
    const p = car.position;
    if (!currentRun.lastPos) {
      currentRun.lastPos = { x: p.x, y: p.y, z: p.z };
      currentRun.lastPosAt = time;
    }
    const forward = quatForward(q);
    const dx = p.x - currentRun.lastPos.x;
    const dz = p.z - currentRun.lastPos.z;
    const dt = Math.max(0.001, time - currentRun.lastPosAt);
    const vx = dx / dt;
    const vz = dz / dt;
    const vlen = Math.hypot(vx, vz);
    let drift = 0;
    if (vlen > 2.5) {
      const dot = (forward.x * vx + forward.z * vz) / Math.max(0.0001, vlen);
      drift = (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
    }
    const steer = (car.controls && car.controls.left ? 1 : 0) - (car.controls && car.controls.right ? 1 : 0);
    const controls = car.controls || {};
    if (now - currentRun.lastGhostAt >= GHOST_SAMPLE_MS) {
      currentRun.lastGhostAt = now;
      currentRun.ghostSamples.push([
        Number(time.toFixed(2)),
        Number(p.x.toFixed(2)),
        Number(p.y.toFixed(2)),
        Number(p.z.toFixed(2)),
        Number(q.x.toFixed(3)),
        Number(q.y.toFixed(3)),
        Number(q.z.toFixed(3)),
        Number(q.w.toFixed(3)),
      ]);
      if (currentRun.ghostSamples.length > 5000) currentRun.ghostSamples.shift();
    }
    if (now - currentRun.lastGraphAt >= GRAPH_SAMPLE_MS) {
      currentRun.lastGraphAt = now;
      currentRun.graph.push({
        t: Number(time.toFixed(2)),
        speed: Number(car.speedKmh) || 0,
        steer: Number(steer) * 100,
        drift: Number(drift.toFixed(1)),
        throttle: controls.up ? 1 : 0,
        brake: controls.down ? 1 : 0,
      });
      if (currentRun.graph.length > 9000) currentRun.graph.shift();
    }
    currentRun.lastPos = { x: p.x, y: p.y, z: p.z };
    currentRun.lastPosAt = time;
  }

  function finishRun(car) {
    if (!currentRun) return;
    sampleRun(car);
    // Mark the run as handled before the save. If the save throws, the client
    // must not save the same finish again on the next frame.
    runDone = true;
    try {
      recordRun(car);
    } catch (error) {
      console.error("Seuss: could not save the run", error);
    }
    currentRun = null;
    updateHud();
    if (state.open) renderPanels();
  }

  function requestAbort() {
    if (currentRun) abortRun();
  }

  function abortRun() {
    if (!currentRun) return;
    const summary = currentRun;
    recordAttempt({
      track: summary.track,
      time: summary.time,
      checkpoints: summary.lastCheckpoint,
      assisted: !!assistedRun,
    });
    currentRun = null;
    runWasLive = false;
    runDone = false;
    updateHud();
    if (state.open) renderPanels();
  }

  function watchRuns() {
    const car = telemetry.car;
    if (!car) return;
    if (!car.hasFinished) {
      if (!car.hasStarted) {
        if (currentRun) abortRun();
        runWasLive = false;
        runDone = false;
        liveDelta = null;
        return;
      }
      if (!runWasLive || runDone) {
        runWasLive = true;
        runDone = false;
        assistedRun =
          !!state.on.autoWin ||
          !!state.on.autoCheckpoint ||
          !!state.on.noCollisions ||
          !!state.on.noClip ||
          !!state.on.moon;
        startRun();
      }
      sampleRun(car);
      return;
    }
    if (runWasLive && !runDone) finishRun(car);
  }

  function computeLiveDelta() {
    const car = telemetry.car;
    if (!car || !car.hasStarted || car.hasFinished || !car.position) {
      liveDelta = null;
      return null;
    }
    const ghost = activeGhost();
    if (!ghost) {
      liveDelta = null;
      return null;
    }
    const time = Math.max(0, Number(car.frames) / 1000);
    const p = car.position;
    let best = Infinity;
    let bestIndex = -1;
    const from = Math.max(0, deltaSearchIndex - 80);
    const to = Math.min(ghost.samples.length, deltaSearchIndex + 260);
    for (let i = from; i < to; i++) {
      const s = ghost.samples[i];
      if (!s) continue;
      const d = Math.hypot(s[1] - p.x, s[3] - p.z) + Math.abs(s[0] - time) * 1.5;
      if (d < best) {
        best = d;
        bestIndex = i;
      }
    }
    if (bestIndex < 0) {
      liveDelta = null;
      return null;
    }
    deltaSearchIndex = bestIndex;
    liveDelta = time - Number(ghost.samples[bestIndex][0]);
    return liveDelta;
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
      id: "autoWin",
      cat: "Movement",
      name: "Auto Win",
      desc: "Fly through every gate and finish an official track. The tested 0.6.3 TAS WR inputs do not fit this 0.4.1 copy, so this is not a WR replay. The run is marked assisted.",
      kind: "action",
      icon: "flag",
      action: "autoWin",
      label: "Win",
      note: tasNoteText,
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
      desc: "Set low Moon gravity. The car can still drive and jump much higher.",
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
      desc: "Pass through walls and objects. Combine with Moon Gravity to float.",
      kind: "toggle",
      icon: "ghost",
    },
    {
      id: "noCollisions",
      cat: "Misc",
      name: "No Collisions",
      desc: "Drive through walls and obstacles. The car keeps its gravity, so it can still drive. Combine with Moon Gravity to float.",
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
    {
      id: "speedo",
      cat: "HUD",
      name: "Speedometer",
      desc: "Live speed from the game simulation, in km/h or mph.",
      kind: "toggle",
      icon: "bolt",
      settings: makeSpeedoControls,
    },
    {
      id: "splits",
      cat: "HUD",
      name: "Split Timer",
      desc: "Shows each checkpoint split and compares it with your best clean run.",
      kind: "toggle",
      icon: "timer",
      settings: makeSplitControls,
    },
    {
      id: "delta",
      cat: "HUD",
      name: "Delta Timer",
      desc: "Live time ahead or behind the selected ghost at the same point on the track.",
      kind: "toggle",
      icon: "timer",
    },
    {
      id: "ghost",
      cat: "HUD",
      name: "Ghost Manager",
      desc: "Saves, loads and switches between recorded ghost runs.",
      kind: "toggle",
      icon: "ghost",
      settings: makeGhostControls,
    },
    {
      id: "inputs",
      cat: "HUD",
      name: "Input Display",
      desc: "Shows the W, A, S and D keys that the car uses: throttle, steering and brake.",
      kind: "toggle",
      icon: "monitor",
    },
    {
      id: "graph",
      cat: "HUD",
      name: "Telemetry Graph",
      desc: "Draws speed, steering and drift angle for the whole run.",
      kind: "toggle",
      icon: "monitor",
      settings: makeGraphControls,
    },
    {
      id: "camera",
      cat: "Visuals",
      name: "Camera",
      desc: "Change FOV, distance, height and shake. Use the game cockpit view too.",
      kind: "custom",
      icon: "monitor",
      render: makeCameraControls,
    },
    {
      id: "trails",
      cat: "Visuals",
      name: "Trail Effects",
      desc: "Drift smoke, neon wheel trails and speed lines.",
      kind: "custom",
      icon: "palette",
      render: makeTrailControls,
    },
    {
      id: "livery",
      cat: "Visuals",
      name: "Car Livery",
      desc: "Set the body, stripe, frame and rim colors of your car.",
      kind: "custom",
      icon: "car",
      render: makeLiveryControls,
    },
    {
      id: "graphics",
      cat: "Visuals",
      name: "Graphics Presets",
      desc: "Lower render scale, shadows, clouds, particles and skid marks on weak PCs.",
      kind: "custom",
      icon: "monitor",
      render: makeGraphicsControls,
    },
    {
      id: "capture",
      cat: "Media",
      name: "Screenshot / Clip",
      desc: "Save a PNG of the game view or record a WebM clip.",
      kind: "custom",
      icon: "monitor",
      render: makeCaptureControls,
    },
    {
      id: "replay",
      cat: "Media",
      name: "Replay Viewer",
      desc: "Play a saved ghost with pause, slow motion and frame steps, plus the game spectator camera.",
      kind: "custom",
      icon: "ghost",
      render: makeReplayControls,
    },
    {
      id: "tracks",
      cat: "Utility",
      name: "Track Browser",
      desc: "Search tracks, mark favorites and set difficulty tags. Click a track to select it in the game.",
      kind: "custom",
      icon: "search",
      render: makeTrackControls,
    },
    {
      id: "sound",
      cat: "Utility",
      name: "Sound Mixer",
      desc: "Set engine/effects, music and checkpoint volumes, and play your own music.",
      kind: "custom",
      icon: "sliders",
      render: makeSoundControls,
    },
    {
      id: "profiles",
      cat: "Utility",
      name: "Theme / Profiles",
      desc: "Export, import and share the client theme and settings, or pick a theme.",
      kind: "custom",
      icon: "palette",
      render: makeProfileControls,
    },
  ];

  const CATS = [
    { name: "Movement", icon: "move" },
    { name: "Misc", icon: "sliders" },
    { name: "Visuals", icon: "monitor" },
    { name: "Media", icon: "monitor" },
    { name: "Utility", icon: "sliders" },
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
    if (id === "moon") {
      send({ messageType: 104, noGravity: value });
      if (value) assistedRun = true;
    }
    if (id === "autoDrive") {
      send({ messageType: 107, autoDrive: value });
      sendAutoSettings();
    }
    if (id === "noClip") {
      send({ messageType: 108, noClip: value });
      if (value) assistedRun = true;
    }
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
    send({
      messageType: 113,
      noCollisions: !!(state.on.noCollisions || state.on.obstacleRemover || state.on.wallRemover),
    });
    sendAutoSettings();
    if (window.SeussExtraPush) window.SeussExtraPush();
  }

  function isPlaying() {
    return !!document.querySelector(".checkpoint") || /km\/h/.test(document.body.innerText);
  }

  let playingCacheAt = 0;
  let playingCache = false;
  function isPlayingCached(now) {
    if (now - playingCacheAt > 500) {
      playingCacheAt = now;
      playingCache = isPlaying();
    }
    return playingCache;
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
        noCollisions: !!(state.on.noCollisions || state.on.obstacleRemover || state.on.wallRemover),
      });
      sendOne(worker, {
        messageType: 112,
        aggression: state.auto.aggression,
        safety: state.auto.safety,
        lookahead: state.auto.lookahead,
        useJumps: state.auto.useJumps,
        quality: state.auto.quality,
      });
      if (window.SeussExtraPushWorker) window.SeussExtraPushWorker(worker);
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
        <button class="pt-tab" data-tab="mods">Mods</button>
      </div>
      <div class="pt-panels" id="pt-panels"></div>
      <div class="pt-help"><span>Click a module to toggle it</span><span>Hover a module to see its description</span></div>
    </div>`;
  document.body.appendChild(root);

  const hud = document.createElement("div");
  hud.id = "pt-hud";
  hud.innerHTML =
    '<div class="pt-hud-title"><span class="pt-dot"></span>Seuss Client</div><div id="pt-hud-lines"></div><div class="pt-hud-resize" title="Resize HUD"></div>';
  document.body.appendChild(hud);

  const inputsEl = document.createElement("div");
  inputsEl.id = "pt-inputs";
  inputsEl.className = "pt-hidden";
      inputsEl.innerHTML = `
    <div class="pt-key pt-throttle" data-input="up">W<small>Throttle</small></div>
    <div class="pt-key pt-steer" data-input="left">A<small>Left</small></div>
    <div class="pt-key pt-brake" data-input="down">S<small>Brake</small></div>
    <div class="pt-key pt-steer" data-input="right">D<small>Right</small></div>`;
  document.body.appendChild(inputsEl);

  const atmosphere = document.createElement("div");
  atmosphere.id = "pt-atmosphere";
  document.body.appendChild(atmosphere);

  const toasts = document.createElement("div");
  toasts.id = "pt-toasts";
  document.body.appendChild(toasts);

  function applyHudLayout() {
    const l = state.hudLayout;
    const scale = Math.max(0.5, l.scale);
    if (l.width > 0) {
      hud.style.width = l.width + "px";
      hud.style.maxWidth = l.width + "px";
    } else {
      hud.style.width = "";
      hud.style.maxWidth = "";
    }
    if (l.height > 0) {
      hud.style.height = l.height + "px";
      hud.style.overflowY = "auto";
    } else {
      hud.style.height = "";
      hud.style.overflowY = "";
    }
    hud.style.backgroundColor = l.bg || "rgba(24,24,24,0.92)";
    hud.style.color = l.fg || "#e6e6e6";
    hud.style.setProperty("--pt-hud-accent", l.accentColor || "#b06cf0");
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
    if (state.on.hud) hud.style.display = "";
  }

  let hudDrag = null;
  hud.addEventListener("pointerdown", (event) => {
    if (!state.hudLayout.edit || event.button !== 0) return;
    if (event.target.closest(".pt-hud-resize")) return;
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

  let hudResize = null;
  hud.querySelector(".pt-hud-resize").addEventListener("pointerdown", (event) => {
    if (!state.hudLayout.edit || event.button !== 0) return;
    hudResize = {
      x: event.clientX,
      y: event.clientY,
      w: hud.offsetWidth || 220,
      h: hud.offsetHeight || 80,
    };
    try {
      hud.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is not available.
    }
    event.preventDefault();
    event.stopPropagation();
  });
  hud.addEventListener("pointermove", (event) => {
    if (!hudResize) return;
    const scale = state.hudLayout.scale || 1;
    state.hudLayout.width = Math.max(
      150,
      Math.min(520, hudResize.w + (event.clientX - hudResize.x) / scale),
    );
    state.hudLayout.height = Math.max(
      80,
      Math.min(600, hudResize.h + (event.clientY - hudResize.y) / scale),
    );
    applyHudLayout();
  });
  const endHudResize = () => {
    if (!hudResize) return;
    hudResize = null;
    save();
  };
  hud.addEventListener("pointerup", endHudResize);
  hud.addEventListener("pointercancel", endHudResize);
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
    atmosphere.style.background = SKY_OVERLAY[state.sky] || "none";
    atmosphere.style.opacity = state.sky === "day" ? "0" : "1";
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
      ["fog", "Fog"],
      ["dawn", "Dawn"],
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

  // ---------- small control helpers ----------
  function uiNote(box, text, warn) {
    const el = document.createElement("div");
    el.className = warn ? "pt-warn" : "pt-auto-note";
    el.textContent = text;
    box.appendChild(el);
    return el;
  }

  function uiSlider(box, label, min, max, step, value, onChange, unit) {
    const wrap = document.createElement("label");
    wrap.className = "pt-auto-row";
    const name = document.createElement("span");
    name.textContent = label;
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    const out = document.createElement("b");
    const show = () => {
      const n = Number(input.value);
      out.textContent = (step < 1 ? n.toFixed(2) : String(Math.round(n))) + (unit || "");
    };
    show();
    input.addEventListener("input", () => {
      show();
      onChange(Number(input.value));
    });
    wrap.append(name, input, out);
    box.appendChild(wrap);
    return input;
  }

  function uiSelect(box, label, options, value, onChange) {
    const wrap = document.createElement("label");
    wrap.className = "pt-auto-row";
    const name = document.createElement("span");
    name.textContent = label;
    const select = document.createElement("select");
    select.className = "pt-select";
    for (const [key, text] of options) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = text;
      option.selected = key === value;
      select.appendChild(option);
    }
    select.addEventListener("change", () => onChange(select.value));
    wrap.append(name, select);
    box.appendChild(wrap);
    return select;
  }

  function uiCheck(box, label, checked, onChange) {
    const wrap = document.createElement("label");
    wrap.className = "pt-auto-row pt-auto-check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = !!checked;
    input.addEventListener("change", () => onChange(input.checked));
    const text = document.createElement("span");
    text.textContent = label;
    wrap.append(input, text);
    box.appendChild(wrap);
    return input;
  }

  function uiButton(box, label, onClick) {
    const button = document.createElement("button");
    button.className = "pt-action";
    button.textContent = label;
    button.addEventListener("click", onClick);
    box.appendChild(button);
    return button;
  }

  function uiChips(box, items, activeValue, onPick) {
    const wrap = document.createElement("div");
    wrap.className = "pt-presets";
    for (const item of items) {
      const value = Array.isArray(item) ? item[0] : item;
      const label = Array.isArray(item) ? item[1] : item;
      const button = document.createElement("button");
      button.className = "pt-preset" + (value === activeValue ? " pt-active" : "");
      button.textContent = label;
      button.addEventListener("click", () => onPick(value));
      wrap.appendChild(button);
    }
    box.appendChild(wrap);
    return wrap;
  }

  function uiColor(box, label, value, onChange) {
    const wrap = document.createElement("label");
    wrap.className = "pt-color-row";
    const span = document.createElement("span");
    span.textContent = label;
    const inputValue = (() => {
      if (/^#[0-9a-f]{6}$/i.test(value)) return value;
      const match = String(value).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
      if (!match) return "#000000";
      return "#" + [1, 2, 3].map((i) => Math.round(Number(match[i])).toString(16).padStart(2, "0")).join("");
    })();
    const swatch = document.createElement("span");
    swatch.className = "pt-color-box";
    swatch.style.background = inputValue;
    const input = document.createElement("input");
    input.type = "color";
    input.value = inputValue;
    const code = document.createElement("code");
    code.textContent = value;
    input.addEventListener("input", () => {
      swatch.style.background = input.value;
      code.textContent = input.value;
      onChange(input.value);
    });
    swatch.appendChild(input);
    wrap.append(span, swatch, code);
    box.appendChild(wrap);
    return input;
  }

  function makeSpeedoControls(box) {
    uiSelect(
      box,
      "Units",
      [
        ["kmh", "km/h"],
        ["mph", "mph"],
      ],
      state.units,
      (value) => {
        state.units = value === "mph" ? "mph" : "kmh";
        save();
        updateHud();
        renderPanels();
      },
    );
    uiNote(box, "The HUD shows the speed that the game simulation reports. It changes every frame.");
  }

  function makeSplitControls(box) {
    uiButton(box, "Clear best for this track", () => {
      const key = trackKey(currentTrack);
      delete pbs[key];
      savePbs();
      updateHud();
      renderPanels();
      toast("Best time cleared for this track");
    });
    uiNote(
      box,
      "A clean finished run saves the best time and the checkpoint splits. Assisted runs do not change the best. Each split shows the change against that best.",
    );
  }

  function makeGraphControls(box) {
    uiButton(box, "Clear graph", () => {
      if (currentRun) currentRun.graph.length = 0;
      drawTelemetryGraph();
      toast("Telemetry graph cleared");
    });
    uiNote(
      box,
      "The graph shows speed (green), steering (cyan) and drift angle (purple) for the whole run. A drift angle above 10 degrees also starts the smoke effect.",
    );
  }

  function makeGhostControls(box) {
    uiCheck(box, "Show the ghost marker", state.ghost.show, (on) => {
      state.ghost.show = on;
      save();
    });
    const list = ghostsForTrack(currentTrack);
    const head = document.createElement("div");
    head.className = "pt-run-head";
    head.innerHTML = "<span>Ghosts for this track</span>";
    box.appendChild(head);
    const listEl = document.createElement("div");
    listEl.className = "pt-list";
    if (!list.length) {
      uiNote(listEl, "No ghosts yet. Finish a run and it saves here.");
    } else {
      for (const ghost of list.slice(0, 10)) {
        const row = document.createElement("div");
        row.className = "pt-list-row";
        const main = document.createElement("div");
        main.className = "pt-list-main";
        main.innerHTML =
          "<b>" +
          formatTime(ghost.time) +
          "</b> " +
          (ghost.assisted ? "* " : "") +
          new Date(ghost.at || Date.now()).toLocaleDateString() +
          (state.ghost.selected === ghost.id ? ' <span style="color:#4ade80">loaded</span>' : "");
        const load = document.createElement("button");
        load.className = "pt-action";
        load.textContent = state.ghost.selected === ghost.id ? "On" : "Load";
        load.addEventListener("click", () => {
          state.ghost.selected = ghost.id;
          state.replay.ghostId = ghost.id;
          state.replay.time = 0;
          state.ghost.show = true;
          state.on.ghost = true;
          save();
          updateHud();
          renderPanels();
          toast("Ghost loaded: " + formatTime(ghost.time));
        });
        const del = document.createElement("button");
        del.className = "pt-action";
        del.textContent = "X";
        del.title = "Delete ghost";
        del.addEventListener("click", () => {
          ghosts = ghosts.filter((g) => g.id !== ghost.id);
          if (state.ghost.selected === ghost.id) state.ghost.selected = null;
          if (state.replay.ghostId === ghost.id) state.replay.ghostId = null;
          saveGhosts();
          save();
          renderPanels();
          toast("Ghost deleted");
        });
        row.append(main, load, del);
        listEl.appendChild(row);
      }
    }
    box.appendChild(listEl);
    uiNote(
      box,
      "Every finished run saves a ghost of its path. Load puts it in the delta timer, the racing line overlay and the replay viewer. A * marks an assisted run.",
    );
  }

  // ---------- game settings and files ----------
  const GAME_SETTING_NAMES = [
    "ImperialUnitsEnabled",
    "ResetHintEnabled",
    "GhostCarEnabled",
    "CockpitCameraToggle",
    "CheckpointsPosition",
    "TimerPosition",
    "SpeedometerPosition",
    "Language",
    "CarShadowQuality",
    "TrackShadowEnabled",
    "CloudsEnabled",
    "ParticlesEnabled",
    "SkidmarksEnabled",
    "RenderScale",
    "Antialiasing",
    "SoundEffectVolume",
    "MusicVolume",
    "CheckpointVolume",
  ];

  function gameSettingsKey() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (/^polytrack_v3_(dev_|beta_)?settings$/.test(key)) return key;
      }
    } catch {
      // Storage can be blocked.
    }
    return "polytrack_v3_settings";
  }

  function readGameSettings() {
    const map = new Map();
    try {
      const list = JSON.parse(localStorage.getItem(gameSettingsKey()) || "[]");
      if (!Array.isArray(list)) return map;
      for (const item of list) {
        if (Array.isArray(item) && item.length === 2 && typeof item[0] === "string")
          map.set(item[0], String(item[1]));
      }
    } catch {
      // Bad settings. Use the game defaults.
    }
    return map;
  }

  function gameSetting(name, fallback) {
    const map = readGameSettings();
    return map.has(name) ? map.get(name) : fallback;
  }

  function writeGameSettings(patch) {
    const map = readGameSettings();
    for (const [name, value] of Object.entries(patch)) map.set(name, String(value));
    const list = GAME_SETTING_NAMES.filter((name) => map.has(name)).map((name) => [name, map.get(name)]);
    try {
      localStorage.setItem(gameSettingsKey(), JSON.stringify(list));
      return true;
    } catch {
      return false;
    }
  }

  function downloadUrl(name, url) {
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  function downloadBlob(name, blob) {
    const url = URL.createObjectURL(blob);
    downloadUrl(name, url);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const GAME_KEY_FLAG = "__ptGameKey";
  function sendGameKey(code) {
    const key = code === "Period" ? "." : code === "KeyC" ? "c" : code.replace("Key", "").toLowerCase();
    const dispatch = (type) => {
      const event = new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true });
      Object.defineProperty(event, GAME_KEY_FLAG, { value: true });
      const target = document.body || document;
      target.dispatchEvent(event);
    };
    dispatch("keydown");
    setTimeout(() => dispatch("keyup"), 90);
  }

  const CAM_PRESETS = {
    chase: { fov: 60, distance: 0, height: 0 },
    far: { fov: 65, distance: 4, height: 1.5 },
    low: { fov: 62, distance: 1, height: -1.2 },
    wide: { fov: 90, distance: 0, height: 0 },
    cinematic: { fov: 80, distance: 3, height: 2.5 },
  };

  function makeCameraControls(box) {
    uiChips(
      box,
      [
        ["chase", "Chase"],
        ["far", "Far"],
        ["low", "Low"],
        ["wide", "Wide"],
        ["cinematic", "Cinematic"],
      ],
      state.camera.preset,
      (name) => {
        const preset = CAM_PRESETS[name];
        if (!preset) return;
        Object.assign(state.camera, preset, { preset: name });
        applyCamera();
        save();
        renderPanels();
        toast("Camera: " + name);
      },
    );
    uiSlider(box, "FOV", 40, 110, 1, state.camera.fov, (value) => {
      state.camera.fov = value;
      state.camera.preset = "custom";
      applyCamera();
      save();
    }, "\u00b0");
    uiSlider(box, "Distance", -2, 10, 0.5, state.camera.distance, (value) => {
      state.camera.distance = value;
      state.camera.preset = "custom";
      applyCamera();
      save();
    }, " m");
    uiSlider(box, "Height", -3, 6, 0.5, state.camera.height, (value) => {
      state.camera.height = value;
      state.camera.preset = "custom";
      applyCamera();
      save();
    }, " m");
    uiSlider(box, "Shake", 0, 1, 0.05, state.camera.shake, (value) => {
      state.camera.shake = value;
      save();
    }, "");
    uiButton(box, "Cockpit view (C)", () => {
      sendGameKey("KeyC");
      toast("Game cockpit view toggled");
    });
    uiButton(box, "Reset camera", () => {
      Object.assign(state.camera, CAM_PRESETS.chase, { preset: "chase", shake: 0 });
      applyCamera();
      save();
      renderPanels();
      toast("Camera reset");
    });
    uiNote(
      box,
      "FOV and the distance/height offset change the game view. Shake moves the screen. Cockpit uses the game's own cockpit camera (C). The client cannot move the game's camera rig by itself.",
    );
  }

  function makeTrailControls(box) {
    uiCheck(box, "Drift smoke", state.effects.smoke, (on) => {
      state.effects.smoke = on;
      save();
    });
    uiCheck(box, "Neon wheel trails", state.effects.neon, (on) => {
      state.effects.neon = on;
      save();
    });
    uiCheck(box, "Speed lines", state.effects.speedLines, (on) => {
      state.effects.speedLines = on;
      save();
    });
    uiColor(box, "Smoke color", state.effects.smokeColor, (value) => {
      state.effects.smokeColor = value;
      save();
    });
    uiColor(box, "Neon color", state.effects.neonColor, (value) => {
      state.effects.neonColor = value;
      save();
    });
    uiNote(
      box,
      "The effects are drawn by the client on the track overlay. Drift smoke starts above 10 degrees of drift. Speed lines start above 55 km/h.",
    );
  }

  const LIVERIES = {
    stock: ["#3388ff", "#ffffff", "#131313", "#666666"],
    midnight: ["#1b1f2a", "#22d3ee", "#0b0d12", "#2e3440"],
    sunset: ["#ff7a18", "#ffd166", "#2a1210", "#7a3b12"],
    toxic: ["#adff2f", "#111111", "#101010", "#3f6212"],
    ice: ["#dff6ff", "#8be9fd", "#0f172a", "#64748b"],
    candy: ["#ff5fa2", "#ffffff", "#2b0a1a", "#f9a8d4"],
  };

  function liveryHex() {
    return ["primary", "secondary", "frame", "rims"]
      .map((key) => String(state.livery[key]).replace("#", "").padEnd(6, "0").slice(0, 6))
      .join("");
  }

  function makeLiveryControls(box) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "pt-carsil");
    svg.setAttribute("viewBox", "0 0 200 58");
    svg.innerHTML = `
      <rect x="26" y="19" width="148" height="24" rx="9" fill="${state.livery.primary}"/>
      <path d="M44 24 h58 l16 8 h-74 z" fill="${state.livery.secondary}" opacity="0.95"/>
      <path d="M116 24 h34 l10 8 h-44 z" fill="${state.livery.secondary}" opacity="0.5"/>
      <rect x="26" y="39" width="148" height="5" rx="2.5" fill="${state.livery.frame}"/>
      <circle cx="58" cy="46" r="8" fill="${state.livery.rims}" stroke="${state.livery.frame}" stroke-width="3"/>
      <circle cx="146" cy="46" r="8" fill="${state.livery.rims}" stroke="${state.livery.frame}" stroke-width="3"/>`;
    box.appendChild(svg);
    const refresh = () => {
      const rects = svg.querySelectorAll("rect");
      if (rects[0]) rects[0].setAttribute("fill", state.livery.primary);
      const paths = svg.querySelectorAll("path");
      if (paths[0]) paths[0].setAttribute("fill", state.livery.secondary);
      if (paths[1]) paths[1].setAttribute("fill", state.livery.secondary);
      if (rects[1]) rects[1].setAttribute("fill", state.livery.frame);
      const circles = svg.querySelectorAll("circle");
      circles.forEach((c) => {
        c.setAttribute("fill", state.livery.rims);
        c.setAttribute("stroke", state.livery.frame);
      });
    };
    uiColor(box, "Body", state.livery.primary, (value) => {
      state.livery.primary = value;
      refresh();
      save();
    });
    uiColor(box, "Stripe / secondary", state.livery.secondary, (value) => {
      state.livery.secondary = value;
      refresh();
      save();
    });
    uiColor(box, "Frame", state.livery.frame, (value) => {
      state.livery.frame = value;
      refresh();
      save();
    });
    uiColor(box, "Rims", state.livery.rims, (value) => {
      state.livery.rims = value;
      refresh();
      save();
    });
    uiSelect(
      box,
      "Pattern",
      [
        ["stock", "Stock stripe"],
        ["wide", "Wide stripe"],
        ["checker", "Checker"],
        ["dots", "Dots"],
        ["split", "Two-tone"],
        ["camo", "Camo"],
        ["flames", "Flames"],
      ],
      state.livery.pattern,
      (value) => {
        state.livery.pattern = value;
        save();
        toast("Pattern saved. Apply the livery to reload.");
      },
    );
    uiChips(box, [
      ["stock", "Stock"],
      ["midnight", "Midnight"],
      ["sunset", "Sunset"],
      ["toxic", "Toxic"],
      ["ice", "Ice"],
      ["candy", "Candy"],
    ], null, (name) => {
      const livery = LIVERIES[name];
      if (!livery) return;
      ["primary", "secondary", "frame", "rims"].forEach((key, i) => {
        state.livery[key] = livery[i];
      });
      save();
      renderPanels();
      toast("Livery: " + name);
    });
    uiButton(box, "Apply livery (reload)", () => {
      try {
        localStorage.setItem("pt-car-colors", liveryHex());
      } catch {
        toast("Could not save the livery");
        return;
      }
      toast("Livery saved. Reloading...");
      setTimeout(() => location.reload(), 500);
    });
    uiNote(
      box,
      "The game paints the body and the pattern with these four colors. Apply reloads the page so the car uses the new colors and pattern. The pattern image is generated by the client.",
    );
  }

  const GRAPHICS_PRESETS = {
    high: {
      label: "High",
      note: "Full shadows, clouds, particles, skid marks and 100% render scale.",
      settings: {
        CarShadowQuality: "2048",
        TrackShadowEnabled: "true",
        CloudsEnabled: "true",
        ParticlesEnabled: "true",
        SkidmarksEnabled: "true",
        RenderScale: "1",
        Antialiasing: "true",
      },
    },
    balanced: {
      label: "Balanced",
      note: "Smaller car shadow, 100% render scale, full effects.",
      settings: {
        CarShadowQuality: "1024",
        TrackShadowEnabled: "true",
        CloudsEnabled: "true",
        ParticlesEnabled: "true",
        SkidmarksEnabled: "true",
        RenderScale: "1",
        Antialiasing: "true",
      },
    },
    low: {
      label: "Low",
      note: "50% render scale, no clouds, no anti-aliasing, smaller shadow.",
      settings: {
        CarShadowQuality: "1024",
        TrackShadowEnabled: "false",
        CloudsEnabled: "false",
        ParticlesEnabled: "true",
        SkidmarksEnabled: "true",
        RenderScale: "0.5",
        Antialiasing: "false",
      },
    },
    potato: {
      label: "Potato",
      note: "25% render scale, no shadows, clouds, particles or skid marks.",
      settings: {
        CarShadowQuality: "0",
        TrackShadowEnabled: "false",
        CloudsEnabled: "false",
        ParticlesEnabled: "false",
        SkidmarksEnabled: "false",
        RenderScale: "0.25",
        Antialiasing: "false",
      },
    },
  };

  function makeGraphicsControls(box) {
    uiChips(
      box,
      [
        ["high", "High"],
        ["balanced", "Balanced"],
        ["low", "Low"],
        ["potato", "Potato"],
      ],
      state.graphics,
      (name) => {
        if (!GRAPHICS_PRESETS[name]) return;
        state.graphics = name;
        save();
        renderPanels();
        toast("Graphics preset: " + GRAPHICS_PRESETS[name].label);
      },
    );
    const preset = GRAPHICS_PRESETS[state.graphics] || GRAPHICS_PRESETS.high;
    uiNote(box, preset.note);
    uiButton(box, "Apply and reload", () => {
      if (!writeGameSettings(preset.settings)) {
        toast("Could not write the game settings");
        return;
      }
      toast("Graphics saved. Reloading...");
      setTimeout(() => location.reload(), 500);
    });
    const current = readGameSettings();
    uiNote(
      box,
      "Render scale: " +
        (current.get("RenderScale") || "1") +
        ", car shadow: " +
        (current.get("CarShadowQuality") || "2048") +
        ", particles: " +
        (current.get("ParticlesEnabled") || "true") +
        ". These are the game's own settings. Reload applies them.",
    );
  }

  let captureHideHud = false;
  let clipRecorder = null;
  let clipChunks = [];
  let clipStream = null;
  let clipAutoStop = null;
  let clipCanvas = null;
  let clipCtx = null;
  let clipTimer = null;

  function drawCaptureHud(ctx, w) {
    if (!state.on.hud) return;
    const cardW = Math.min(280, Math.max(190, w - 24));
    const cardH = 88;
    const x = 12;
    const y = 12;
    ctx.save();
    const accent = state.hudLayout.accentColor || "#b06cf0";
    const text = state.hudLayout.fg || "#e6e6e6";
    ctx.fillStyle = "rgba(8,12,18,0.8)";
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cardW - 1, cardH - 1);
    ctx.font = "bold 11px Segoe UI, system-ui, sans-serif";
    ctx.fillStyle = accent;
    ctx.fillText("SEUSS CLIENT", x + 10, y + 17);
    ctx.font = "11px Segoe UI, system-ui, sans-serif";
    ctx.fillStyle = text;
    ctx.fillText((currentTrack || "No track").slice(0, 28), x + 10, y + 34);
    const speed = telemetry.car ? Math.max(0, Number(telemetry.car.speedKmh) || 0) : 0;
    const shown = state.units === "mph" ? speed * 0.621371 : speed;
    const unit = state.units === "mph" ? "mph" : "km/h";
    const time = currentRun ? formatTime(currentRun.time) : "--";
    const pb = pbForTrack(currentTrack);
    const best = pb ? formatTime(pb.time) : "--";
    const delta = computeLiveDelta();
    ctx.fillText("TIME " + time + "   SPD " + Math.round(shown) + " " + unit, x + 10, y + 50);
    ctx.fillText(
      "BEST " + best + "   DELTA " + (delta == null ? "--" : formatDelta(delta)),
      x + 10,
      y + 66,
    );
    ctx.fillStyle = "rgba(230,230,230,0.7)";
    ctx.font = "10px Segoe UI, system-ui, sans-serif";
    ctx.fillText("FPS " + Math.round(fpsAvg) + " / 1% " + Math.round(fpsLow), x + 10, y + 80);
    ctx.restore();
  }

  function renderCapture(ctx, game, w, h) {
    try {
      ctx.drawImage(game, 0, 0, w, h);
    } catch {
      return false;
    }
    if (!captureHideHud) {
      try {
        ctx.drawImage(pathCanvas, 0, 0, w, h);
      } catch {
        // The overlay is not ready.
      }
      try {
        drawCaptureHud(ctx, w);
      } catch {
        // Keep the game image if the card cannot draw.
      }
    }
    return true;
  }

  async function takeScreenshot() {
    const canvas = document.querySelector("#screen");
    if (!canvas) {
      toast("No game canvas found");
      return;
    }
    const hidden = [];
    const hide = (el) => {
      if (el && el.style.display !== "none") {
        hidden.push([el, el.style.display]);
        el.style.display = "none";
      }
    };
    hide(root);
    if (captureHideHud) {
      hide(hud);
      hide(inputsEl);
      hide(pathCanvas);
    }
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    try {
      const out = document.createElement("canvas");
      out.width = canvas.width;
      out.height = canvas.height;
      const ctx = out.getContext("2d");
      const url =
        ctx && renderCapture(ctx, canvas, out.width, out.height)
          ? out.toDataURL("image/png")
          : canvas.toDataURL("image/png");
      downloadUrl("seuss-" + new Date().toISOString().replace(/[:.]/g, "-") + ".png", url);
      toast("Screenshot saved");
    } catch {
      toast("Screenshot failed: the canvas is not readable");
    } finally {
      for (const [el, display] of hidden) el.style.display = display;
    }
  }

  function stopClip() {
    if (!clipRecorder) return;
    const recorder = clipRecorder;
    clipRecorder = null;
    if (clipAutoStop) {
      clearTimeout(clipAutoStop);
      clipAutoStop = null;
    }
    if (clipTimer) {
      clearInterval(clipTimer);
      clipTimer = null;
    }
    clipCanvas = null;
    clipCtx = null;
    try {
      recorder.stop();
    } catch {
      // The recorder already stopped. Release the stream here.
      if (clipStream) {
        for (const track of clipStream.getTracks()) track.stop();
        clipStream = null;
      }
    }
    renderPanels();
  }

  function startClip() {
    const canvas = document.querySelector("#screen");
    if (!canvas || !canvas.width || !canvas.height) {
      toast("No game canvas found");
      return;
    }
    if (!window.MediaRecorder || !canvas.captureStream) {
      toast("This browser cannot record the canvas");
      return;
    }
    clipCanvas = document.createElement("canvas");
    clipCanvas.width = canvas.width;
    clipCanvas.height = canvas.height;
    clipCtx = clipCanvas.getContext("2d");
    if (!clipCtx) {
      toast("Canvas capture is not available");
      return;
    }
    const draw = () => {
      if (clipCtx && clipCanvas) renderCapture(clipCtx, canvas, clipCanvas.width, clipCanvas.height);
    };
    draw();
    clipTimer = setInterval(draw, 33);
    try {
      clipStream = clipCanvas.captureStream(30);
    } catch {
      if (clipTimer) clearInterval(clipTimer);
      clipTimer = null;
      clipCanvas = null;
      clipCtx = null;
      toast("Canvas capture failed");
      return;
    }
    clipChunks = [];
    const streamRef = clipStream;
    let mimeType = "video/webm";
    if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9")) mimeType = "video/webm;codecs=vp9";
    try {
      clipRecorder = new MediaRecorder(clipStream, { mimeType, videoBitsPerSecond: 8000000 });
    } catch {
      toast("The recorder did not start");
      if (clipTimer) clearInterval(clipTimer);
      clipTimer = null;
      clipCanvas = null;
      clipCtx = null;
      clipStream = null;
      return;
    }
    clipRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size) clipChunks.push(event.data);
    };
    clipRecorder.onstop = () => {
      const blob = new Blob(clipChunks, { type: "video/webm" });
      clipChunks = [];
      if (streamRef) {
        for (const track of streamRef.getTracks()) track.stop();
        if (clipStream === streamRef) clipStream = null;
      }
      if (blob.size) {
        downloadBlob("seuss-clip-" + Date.now() + ".webm", blob);
        toast("Clip saved");
      } else {
        toast("Clip was empty");
      }
    };
    clipRecorder.onerror = () => {
      toast("Clip recorder error");
      stopClip();
    };
    clipRecorder.start(500);
    clipAutoStop = setTimeout(stopClip, 60000);
    toast("Recording clip (60 s max)");
    renderPanels();
  }

  function makeCaptureControls(box) {
    uiCheck(box, "Hide overlay and HUD card in capture", captureHideHud, (on) => {
      captureHideHud = on;
    });
    uiButton(box, "Screenshot (PNG)", () => {
      takeScreenshot();
    });
    uiButton(box, clipRecorder ? "Stop clip" : "Start clip (WebM)", () => {
      if (clipRecorder) stopClip();
      else startClip();
    });
    uiNote(
      box,
      "The capture adds the client overlay, trails and a small HUD card. The menu and DOM HUD are never in the file. The hide option omits the overlay and card for a clean game image. A clip stops at 60 seconds.",
    );
  }

  function makeReplayControls(box) {
    if (!ghosts.length) {
      uiNote(box, "No ghosts to replay. Finish a run first.");
      return;
    }
    const ghost = replayGhost();
    const wrap = document.createElement("label");
    wrap.className = "pt-auto-row";
    const name = document.createElement("span");
    name.textContent = "Ghost";
    const select = document.createElement("select");
    select.className = "pt-select";
    for (const g of ghosts.slice(0, 24)) {
      const option = document.createElement("option");
      option.value = g.id;
      option.textContent = (g.track || "Track").slice(0, 14) + " " + formatTime(g.time);
      option.selected = ghost && g.id === ghost.id;
      select.appendChild(option);
    }
    select.addEventListener("change", () => {
      state.replay.ghostId = select.value;
      state.replay.time = 0;
      state.replay.playing = false;
      renderPanels();
    });
    wrap.append(name, select);
    box.appendChild(wrap);
    if (!ghost) return;
    const duration = Math.max(0.1, ghost.samples[ghost.samples.length - 1][0]);
    uiButton(box, state.replay.playing ? "Pause" : "Play", () => {
      if (!state.replay.playing && state.replay.time >= duration - 0.05) state.replay.time = 0;
      state.replay.playing = !state.replay.playing;
      state.replay.lastAt = performance.now();
      renderPanels();
    });
    uiChips(
      box,
      ["0.25x", "0.5x", "1x"],
      state.replay.speed === 0.25 ? "0.25x" : state.replay.speed === 0.5 ? "0.5x" : "1x",
      (value) => {
        state.replay.speed = Number(String(value).replace("x", "")) || 1;
        renderPanels();
        toast("Replay speed " + value);
      },
    );
    const timeline = document.createElement("input");
    timeline.type = "range";
    timeline.className = "pt-timeline";
    timeline.min = "0";
    timeline.max = String(duration);
    timeline.step = "0.05";
    timeline.value = String(Math.min(duration, Math.max(0, state.replay.time)));
    timeline.addEventListener("input", () => {
      state.replay.time = Number(timeline.value);
      state.replay.playing = false;
    });
    box.appendChild(timeline);
    const clock = document.createElement("div");
    clock.id = "pt-replay-clock";
    clock.className = "pt-hud-line";
    clock.style.color = "var(--pt-muted)";
    clock.textContent = state.replay.time.toFixed(1) + " / " + duration.toFixed(1) + " s";
    box.appendChild(clock);
    const row = document.createElement("div");
    row.className = "pt-custom";
    const stepBack = document.createElement("button");
    stepBack.className = "pt-action";
    stepBack.textContent = "-1 step";
    stepBack.addEventListener("click", () => {
      state.replay.playing = false;
      state.replay.time = Math.max(0, state.replay.time - 0.1);
      renderPanels();
    });
    const stepFwd = document.createElement("button");
    stepFwd.className = "pt-action";
    stepFwd.textContent = "+1 step";
    stepFwd.addEventListener("click", () => {
      state.replay.playing = false;
      state.replay.time = Math.min(duration, state.replay.time + 0.1);
      renderPanels();
    });
    row.append(stepBack, stepFwd);
    box.appendChild(row);
    uiButton(box, "Stop replay", () => {
      state.replay.playing = false;
      state.replay.time = 0;
      state.replay.ghostId = "";
      renderPanels();
    });
    uiButton(box, "Free camera (.)", () => {
      sendGameKey("Period");
      toast("Game spectator camera toggled");
    });
    uiButton(box, "Cockpit camera (C)", () => {
      sendGameKey("KeyC");
      toast("Game cockpit camera toggled");
    });
    uiNote(
      box,
      "The replay draws the saved ghost path and marker, not a full 3D video. One step is 0.1 s. The game spectator camera (.) is a free camera that you can fly with W, A, S and D.",
    );
  }

  let trackQuery = "";

  function refreshTrackList() {
    const titles = [];
    for (const el of document.querySelectorAll(".track-selection .track .track-title")) {
      const text = String(el.textContent || "").replace(/\s+/g, " ").trim();
      if (text) titles.push(text.slice(0, 60));
    }
    if (titles.length) {
      const list = [...new Set(titles)].slice(0, 60);
      if (JSON.stringify(list) !== JSON.stringify(state.trackList)) {
        state.trackList = list;
        save();
      }
    }
    return titles.length;
  }

  function findTrackCard(name) {
    const target = trackKey(name);
    for (const card of document.querySelectorAll(".track-selection .track")) {
      const title = card.querySelector(".track-title");
      const text = trackKey(title ? title.textContent : card.textContent);
      if (text === target || text.includes(target) || target.includes(text)) return card;
    }
    return null;
  }

  function selectTrackInGame(name) {
    closeMenu();
    const pick = () => {
      const card = findTrackCard(name);
      if (!card) return false;
      const button = card.querySelector("button");
      if (button) button.click();
      else card.click();
      toast("Selected " + name);
      return true;
    };
    if (pick()) return;
    const play = [...document.querySelectorAll("button")].find(
      (b) => /^Play$/i.test(String(b.textContent || "").trim()) && b.offsetParent !== null,
    );
    if (!play) {
      toast("Open the Play menu first");
      return;
    }
    play.click();
    setTimeout(() => {
      if (!pick()) toast("Track not found in the list");
    }, 800);
  }

  function makeTrackControls(box) {
    refreshTrackList();
    const head = document.createElement("div");
    head.className = "pt-run-head";
    const title = document.createElement("span");
    title.textContent = "Tracks";
    const refresh = document.createElement("button");
    refresh.className = "pt-action";
    refresh.textContent = "Refresh";
    refresh.addEventListener("click", () => {
      refreshTrackList();
      renderPanels();
      toast("Track list refreshed");
    });
    head.append(title, refresh);
    box.appendChild(head);
    const input = document.createElement("input");
    input.className = "pt-search-input";
    input.type = "text";
    input.placeholder = "Search tracks...";
    input.value = trackQuery;
    input.autocomplete = "off";
    box.appendChild(input);
    const list = document.createElement("div");
    list.className = "pt-list";
    box.appendChild(list);
    const draw = () => {
      list.innerHTML = "";
      const q = trackQuery.trim().toLowerCase();
      const names = state.trackList.filter((name) => !q || name.toLowerCase().includes(q));
      names.sort((a, b) => {
        const fa = state.trackMeta[a] && state.trackMeta[a].fav ? 0 : 1;
        const fb = state.trackMeta[b] && state.trackMeta[b].fav ? 0 : 1;
        return fa - fb;
      });
      if (!names.length) {
        uiNote(list, state.trackList.length ? "No track matches." : "Open the game's track list once, then press Refresh.");
        return;
      }
      for (const name of names) {
        const meta = state.trackMeta[name] || {};
        const row = document.createElement("div");
        row.className = "pt-track-row";
        const star = document.createElement("button");
        star.className = "pt-star" + (meta.fav ? " pt-on" : "");
        star.textContent = "\u2605";
        star.title = "Favorite";
        star.addEventListener("click", () => {
          state.trackMeta[name] = Object.assign({}, state.trackMeta[name], { fav: !meta.fav });
          save();
          draw();
        });
        const label = document.createElement("span");
        label.className = "pt-track-name";
        label.textContent = name;
        label.title = "Select this track in the game";
        label.addEventListener("click", () => selectTrackInGame(name));
        const diff = document.createElement("select");
        diff.className = "pt-diff";
        for (const [value, text] of [
          ["0", "-"],
          ["1", "Easy"],
          ["2", "Medium"],
          ["3", "Hard"],
          ["4", "Expert"],
        ]) {
          const option = document.createElement("option");
          option.value = value;
          option.textContent = text;
          option.selected = String(meta.diff || 0) === value;
          diff.appendChild(option);
        }
        diff.addEventListener("change", () => {
          state.trackMeta[name] = Object.assign({}, state.trackMeta[name], { diff: Number(diff.value) });
          save();
        });
        row.append(star, label, diff);
        list.appendChild(row);
      }
    };
    input.addEventListener("input", () => {
      trackQuery = input.value;
      draw();
    });
    draw();
    uiNote(
      box,
      "Click a track name to close the menu and select that track in the game. Favorites sort first. Difficulty tags are your own labels and stay in this browser.",
    );
  }

  let customMusicEl = null;
  let customMusicUrl = null;

  async function loadCustomMusic() {
    try {
      const blob = await dbGet("music");
      if (!blob) return;
      if (customMusicUrl) URL.revokeObjectURL(customMusicUrl);
      customMusicUrl = URL.createObjectURL(blob);
      customMusicEl = new Audio(customMusicUrl);
      customMusicEl.loop = true;
      customMusicEl.volume = Math.max(0, Math.min(1, state.sound.custom));
    } catch {
      // No custom music. The mixer still works.
    }
  }

  let soundSynced = false;
  function makeSoundControls(box) {
    if (!soundSynced && !hadSavedSound) {
      soundSynced = true;
      const current = readGameSettings();
      const read = (name, fallback) => Number(current.get(name) || fallback);
      if (!current.has("MusicVolume")) {
        state.sound.music = 1;
        state.sound.sfx = 1;
        state.sound.checkpoint = 1;
      } else {
        state.sound.music = read("MusicVolume", 1);
        state.sound.sfx = read("SoundEffectVolume", 1);
        state.sound.checkpoint = read("CheckpointVolume", 1);
      }
    } else {
      soundSynced = true;
    }
    uiSlider(box, "Engine / effects", 0, 100, 1, Math.round(state.sound.sfx * 100), (value) => {
      state.sound.sfx = value / 100;
      save();
    }, "%");
    uiSlider(box, "Music", 0, 100, 1, Math.round(state.sound.music * 100), (value) => {
      state.sound.music = value / 100;
      save();
    }, "%");
    uiSlider(box, "Checkpoints", 0, 100, 1, Math.round(state.sound.checkpoint * 100), (value) => {
      state.sound.checkpoint = value / 100;
      save();
    }, "%");
    uiButton(box, "Apply game volumes (reload)", () => {
      writeGameSettings({
        SoundEffectVolume: state.sound.sfx,
        MusicVolume: state.sound.music,
        CheckpointVolume: state.sound.checkpoint,
      });
      toast("Volumes saved. Reloading...");
      setTimeout(() => location.reload(), 500);
    });
    const divider = document.createElement("div");
    divider.className = "pt-block-title";
    divider.textContent = "Custom music";
    box.appendChild(divider);
    const file = document.createElement("input");
    file.type = "file";
    file.accept = "audio/*";
    file.style.display = "none";
    const choose = document.createElement("button");
    choose.className = "pt-action";
    choose.textContent = localStorage.getItem("pt-music-name") || "Choose file";
    choose.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const selected = file.files && file.files[0];
      if (!selected) return;
      if (selected.size > 40 * 1024 * 1024) {
        toast("Music file is too large (max 40 MB)");
        return;
      }
      const ok = await dbPut("music", selected);
      if (!ok) {
        toast("Could not save the music file");
        return;
      }
      localStorage.setItem("pt-music-name", selected.name);
      await loadCustomMusic();
      if (customMusicEl) {
        customMusicEl.play().catch(() => {});
      }
      renderPanels();
      toast("Custom music loaded");
    });
    const play = document.createElement("button");
    play.className = "pt-action";
    play.textContent = customMusicEl && !customMusicEl.paused ? "Pause" : "Play";
    play.addEventListener("click", () => {
      if (!customMusicEl) {
        toast("Choose a music file first");
        return;
      }
      if (customMusicEl.paused) customMusicEl.play().catch(() => {});
      else customMusicEl.pause();
      renderPanels();
    });
    uiSlider(box, "Custom music volume", 0, 100, 1, Math.round(state.sound.custom * 100), (value) => {
      state.sound.custom = value / 100;
      if (customMusicEl) customMusicEl.volume = state.sound.custom;
      save();
    }, "%");
    box.append(choose, play, file);
    uiNote(
      box,
      "Engine, music and checkpoint volumes are the game's own settings. They apply after a reload. Custom music plays from this browser and does not replace the game music.",
    );
  }

  const THEMES = {
    midnight: {
      label: "Midnight",
      accent: "#913de2",
      bg: "#181818",
      fg: "#e6e6e6",
      accentColor: "#b06cf0",
    },
    neon: {
      label: "Neon",
      accent: "#22d3ee",
      bg: "#081014",
      fg: "#e6fbff",
      accentColor: "#22d3ee",
    },
    carbon: {
      label: "Carbon",
      accent: "#f59e0b",
      bg: "#121212",
      fg: "#e5e7eb",
      accentColor: "#fbbf24",
    },
    ocean: {
      label: "Ocean",
      accent: "#3b82f6",
      bg: "#0a1626",
      fg: "#dbeafe",
      accentColor: "#60a5fa",
    },
  };

  function applyTheme(name) {
    const theme = THEMES[name];
    if (!theme) return;
    state.accent = theme.accent;
    state.hudLayout.bg = theme.bg;
    state.hudLayout.fg = theme.fg;
    state.hudLayout.accentColor = theme.accentColor;
    applyAccent();
    applyHudLayout();
    save();
    renderPanels();
    toast("Theme: " + theme.label);
  }

  function collectProfile() {
    return {
      v: 1,
      app: "seuss-client",
      at: Date.now(),
      state: {
        accent: state.accent,
        sky: state.sky,
        hue: state.hue,
        units: state.units,
        hudLayout: state.hudLayout,
        camera: state.camera,
        effects: state.effects,
        graphics: state.graphics,
        sound: state.sound,
        livery: state.livery,
        overlay: state.overlay,
        ghost: state.ghost,
        on: state.on,
      },
      trackMeta: state.trackMeta,
    };
  }

  function applyProfile(profile, reload = false) {
    if (!profile || typeof profile !== "object" || !profile.state) return false;
    const s = profile.state;
    const needsReload = !!(s.graphics || s.sound || s.livery);
    if (typeof s.accent === "string") state.accent = s.accent;
    if (typeof s.sky === "string" && SKY[s.sky]) state.sky = s.sky;
    if (Number.isFinite(s.hue)) state.hue = s.hue;
    if (s.units === "mph" || s.units === "kmh") state.units = s.units;
    for (const key of ["camera", "effects", "sound", "livery", "ghost"]) {
      if (s[key] && typeof s[key] === "object") Object.assign(state[key], s[key]);
    }
    if (s.hudLayout && typeof s.hudLayout === "object") Object.assign(state.hudLayout, s.hudLayout);
    if (s.overlay && typeof s.overlay === "object") Object.assign(state.overlay, s.overlay);
    if (s.on && typeof s.on === "object") Object.assign(state.on, s.on);
    if (typeof s.graphics === "string" && GRAPHICS_PRESETS[s.graphics]) state.graphics = s.graphics;
    if (profile.trackMeta && typeof profile.trackMeta === "object") state.trackMeta = profile.trackMeta;
    save();
    applyAccent();
    applySky();
    applyCamera();
    applyHudLayout();
    updateHud();
    renderPanels();
    applyRainbow();
    pushAll();
    // Graphics, game volumes and the car colors are read by the game on load.
    // Write them now so an imported profile changes the game after the reload.
    if (s.graphics && GRAPHICS_PRESETS[state.graphics])
      writeGameSettings(GRAPHICS_PRESETS[state.graphics].settings);
    writeGameSettings({
      SoundEffectVolume: state.sound.sfx,
      MusicVolume: state.sound.music,
      CheckpointVolume: state.sound.checkpoint,
    });
    try {
      localStorage.setItem("pt-car-colors", liveryHex());
    } catch {
      // The mock profile will read the colors from state.
    }
    if (reload && needsReload) {
      toast("Profile applied. Reloading for graphics, sound and livery...");
      setTimeout(() => location.reload(), 700);
    }
    return true;
  }

  function makeProfileControls(box) {
    const title = document.createElement("div");
    title.className = "pt-block-title";
    title.textContent = "Theme";
    box.appendChild(title);
    uiChips(
      box,
      Object.entries(THEMES).map(([key, theme]) => [key, theme.label]),
      Object.keys(THEMES).find((key) => THEMES[key].accent === state.accent) || null,
      (name) => applyTheme(name),
    );
    const divider = document.createElement("div");
    divider.className = "pt-block-title";
    divider.textContent = "Profile";
    box.appendChild(divider);
    uiButton(box, "Export settings", () => {
      const blob = new Blob([JSON.stringify(collectProfile(), null, 2)], { type: "application/json" });
      downloadBlob("seuss-profile.json", blob);
      toast("Profile exported");
    });
    const file = document.createElement("input");
    file.type = "file";
    file.accept = ".json,application/json";
    file.style.display = "none";
    const imp = document.createElement("button");
    imp.className = "pt-action";
    imp.textContent = "Import settings";
    imp.addEventListener("click", () => file.click());
    file.addEventListener("change", async () => {
      const selected = file.files && file.files[0];
      if (!selected) return;
      try {
        const profile = JSON.parse(await selected.text());
        if (applyProfile(profile, true)) toast("Profile imported");
        else toast("That file is not a Seuss profile");
      } catch {
        toast("Could not read that file");
      }
    });
    uiButton(box, "Copy share link", () => {
      const json = JSON.stringify(collectProfile());
      let encoded = "";
      try {
        encoded = btoa(unescape(encodeURIComponent(json)));
      } catch {
        toast("Could not encode the profile");
        return;
      }
      const url = location.origin + location.pathname + "#pt=" + encoded;
      const done = () => toast("Share link copied");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(() => toast("Copy failed"));
      } else {
        const input = document.createElement("input");
        input.className = "pt-share";
        input.value = url;
        box.appendChild(input);
        input.select();
        toast("Share link ready - copy it");
      }
    });
    box.append(imp, file);
    uiNote(
      box,
      "A profile stores the theme, HUD layout, camera, graphics, sounds and livery settings. It does not store runs or ghosts. The share link loads the profile when it is opened.",
    );
  }

  function startAutoWin() {
    assistedRun = true;
    state.on.autoWin = true;
    save();
    send({ messageType: 103 });
    send({ messageType: 138, on: true, speed: 55 });
    const record = currentTasRecord();
    toast(
      "Auto Win: assisted fly" +
        (record ? " - TAS WR " + record.time.toFixed(3) + " s (0.6.3)" : ""),
    );
    status("Auto Win running");
    renderPanels();
    updateHud();
  }

  function stopAutoWin() {
    state.on.autoWin = false;
    save();
    send({ messageType: 138, on: false });
    toast("Auto Win stopped");
    status("Auto Win off");
    renderPanels();
    updateHud();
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
    if (mod.note) {
      const note = document.createElement("div");
      note.className = "pt-auto-note";
      note.textContent = mod.note();
      text.appendChild(note);
    }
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
          // A mid-fly reset must not turn the assisted attempt into a clean DNF.
          if (!state.on.autoWin) assistedRun = false;
          state.on.autoWin = false;
          send({ messageType: 103 });
          toast("Run reset");
          status("Sent reset");
          updateHud();
          renderPanels();
        } else if (mod.action === "autoWin") {
          if (state.on.autoWin) stopAutoWin();
          else startAutoWin();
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
    } else if (state.tab === "mods") {
      if (window.SeussMods && window.SeussMods.render) window.SeussMods.render(panelsEl);
    } else {
      for (const cat of CATS) {
        panelsEl.appendChild(
          makePanel(cat, MODULES.filter((m) => m.cat === cat.name)),
        );
      }
      panelsEl.appendChild(makeSearchPanel());
      if (window.SeussModules && window.SeussModules.render) window.SeussModules.render(panelsEl);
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

  function applyCamera() {
    const c = state.camera;
    const fov = Math.max(30, Math.min(120, Number(c.fov) || 60));
    const zoom = Math.tan((60 * Math.PI) / 180 / 2) / Math.tan((fov * Math.PI) / 180 / 2);
    window.__ptCamera = {
      zoom: Number.isFinite(zoom) ? zoom : 1,
      distance: Number(c.distance) || 0,
      height: Number(c.height) || 0,
    };
  }

  function updateHud() {
    hud.classList.toggle("pt-hidden", !state.on.hud);
    const lines = [];
    if (state.on.autoDrive) lines.push(["Auto Drive", "ON"]);
    if (state.on.autoWin) lines.push(["Auto Win", "ON"]);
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
        (run) =>
          !run.assisted &&
          run.status !== "aborted" &&
          (!currentTrack || run.track === currentTrack),
      );
      let best = clean.length ? clean[0] : null;
      if (best) for (const run of clean) if (run.time < best.time) best = run;
      if (best) lines.push(["Best run", formatTime(best.time)]);
      else if (runs.length) lines.push(["Best run", "no clean run"]);
      if (runs.length) {
        for (const run of runs.slice(0, 3))
          lines.push([
            run.track +
              (run.assisted ? " *" : "") +
              (run.status === "aborted" ? " DNF" : ""),
            formatTime(run.time),
          ]);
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
    if (state.on.speedo) {
      html +=
        '<div class="pt-hud-speed"><b id="pt-speed-val">--</b><span id="pt-speed-unit">' +
        (state.units === "mph" ? "mph" : "km/h") +
        "</span></div>";
    }
    if (state.on.delta) {
      html +=
        '<div class="pt-hud-delta"><span>Delta</span><b id="pt-delta-val">--</b></div>';
    }
    if (state.on.splits) html += '<div class="pt-splits" id="pt-hud-splits"></div>';
    if (lines.length) {
      html += lines
        .map(
          ([k, v]) =>
            `<div class="pt-hud-line"><span>${escapeHudText(k)}</span><b>${escapeHudText(v)}</b></div>`,
        )
        .join("");
    }
    if (state.on.graph) {
      html += '<canvas id="pt-graph" class="pt-graph" width="240" height="62"></canvas>';
    }
    box.innerHTML =
      html || '<div class="pt-hud-line" style="color:var(--pt-muted)">No modules</div>';
    if (state.on.hud) applyHudLayout();
  }

  let lastHudDynAt = 0;
  let lastGraphAt = 0;
  function updateHudDynamic(now) {
    if (state.on.inputs) {
      inputsEl.classList.remove("pt-hidden");
      const c = (telemetry.car && telemetry.car.controls) || {};
      const live = {
        up: c.up || heldKeys.has("KeyW") || heldKeys.has("ArrowUp"),
        down: c.down || heldKeys.has("KeyS") || heldKeys.has("ArrowDown"),
        left: c.left || heldKeys.has("KeyA") || heldKeys.has("ArrowLeft"),
        right: c.right || heldKeys.has("KeyD") || heldKeys.has("ArrowRight"),
      };
      for (const key of ["up", "left", "down", "right"]) {
        const el = inputsEl.querySelector('[data-input="' + key + '"]');
        if (el) el.classList.toggle("pt-on", !!live[key]);
      }
    } else {
      inputsEl.classList.add("pt-hidden");
    }
    if (state.camera.shake > 0 && telemetry.car && telemetry.car.hasStarted) {
      const s = Number(state.camera.shake) * 3.2;
      const sx = (Math.random() - 0.5) * s;
      const sy = (Math.random() - 0.5) * s;
      const screen = document.querySelector("#screen");
      if (screen) screen.style.transform = "translate(" + sx.toFixed(2) + "px," + sy.toFixed(2) + "px)";
    } else {
      const screen = document.querySelector("#screen");
      if (screen && screen.style.transform) screen.style.transform = "";
    }
    if (state.replay.playing) {
      const ghost = replayGhost();
      if (ghost && ghost.samples.length > 1) {
        const last = ghost.samples[ghost.samples.length - 1][0];
        const dt = Math.min(0.1, Math.max(0, (now - (state.replay.lastAt || now)) / 1000));
        state.replay.lastAt = now;
        state.replay.time = Math.min(last, state.replay.time + dt * state.replay.speed);
        if (state.replay.time >= last) state.replay.playing = false;
        if (state.open) {
          const timeline = root.querySelector(".pt-timeline");
          if (timeline && document.activeElement !== timeline)
            timeline.value = String(state.replay.time);
          const clock = root.querySelector("#pt-replay-clock");
          if (clock) clock.textContent = state.replay.time.toFixed(1) + " / " + last.toFixed(1) + " s";
        }
      }
    } else {
      state.replay.lastAt = now;
    }
    if (!state.on.hud) return;
    if (now - lastHudDynAt < 70) return;
    lastHudDynAt = now;
    const car = telemetry.car;
    const speedEl = hud.querySelector("#pt-speed-val");
    if (speedEl) {
      const raw = car ? Math.max(0, Number(car.speedKmh) || 0) : 0;
      const value = state.units === "mph" ? raw * 0.621371 : raw;
      speedEl.textContent = value >= 100 ? String(Math.round(value)) : value.toFixed(1);
    }
    const delta = computeLiveDelta();
    const deltaEl = hud.querySelector("#pt-delta-val");
    if (deltaEl) {
      if (delta == null) {
        deltaEl.textContent = "--";
        deltaEl.className = "";
      } else {
        deltaEl.textContent = formatDelta(delta);
        deltaEl.className = delta <= 0 ? "pt-lead" : "pt-trail";
      }
    }
    const splitEl = hud.querySelector("#pt-hud-splits");
    if (splitEl) {
      const splits = (currentRun && currentRun.splits) || [];
      const pb = pbForTrack(currentTrack);
      const rows = [];
      if (!splits.length && pb) {
        rows.push('<div class="pt-split-row"><span>Best (PB)</span><b>' + formatTime(pb.time) + "</b></div>");
      }
      for (let i = Math.max(0, splits.length - 4); i < splits.length; i++) {
        const s = splits[i];
        const ref = pb && pb.splits ? pb.splits.find((x) => x.cp === s.cp) : null;
        const diff = ref ? s.t - ref.t : null;
        rows.push(
          '<div class="pt-split-row"><span>CP ' +
            s.cp +
            " &nbsp;" +
            formatTime(s.t) +
            "</span>" +
            (diff == null
              ? '<b class="pt-lead">--</b>'
              : '<b class="' +
                (diff <= 0 ? "pt-lead" : "pt-trail") +
                '">' +
                formatDelta(diff) +
                "</b>") +
            "</div>",
        );
      }
      splitEl.innerHTML = rows.join("") || '<div class="pt-split-row"><span>No splits yet</span></div>';
    }
    if (state.on.graph && now - lastGraphAt > 80) {
      lastGraphAt = now;
      drawTelemetryGraph();
    }
  }

  function drawTelemetryGraph() {
    const canvas = hud.querySelector("#pt-graph");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.max(80, canvas.clientWidth || 240);
    const height = Math.max(40, canvas.clientHeight || 62);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const data = (currentRun && currentRun.graph) || [];
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      const y = (height / 3) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    if (data.length < 2) {
      ctx.fillStyle = "rgba(255,255,255,0.32)";
      ctx.font = "9px Segoe UI, system-ui, sans-serif";
      ctx.fillText("telemetry: start a run", 6, height / 2 + 3);
      return;
    }
    let maxSpeed = 40;
    for (const d of data) if (d.speed > maxSpeed) maxSpeed = d.speed;
    const step = Math.max(1, Math.floor(data.length / width));
    const t0 = data[0].t;
    const t1 = Math.max(0.01, data[data.length - 1].t - t0);
    const xAt = (t) => ((t - t0) / t1) * width;
    const yAt = (v, max) => height - Math.max(0, Math.min(1, v / max)) * (height - 8) - 4;
    ctx.strokeStyle = "rgba(34,211,238,0.5)";
    ctx.beginPath();
    for (let i = 0; i < data.length; i += step) {
      const d = data[i];
      const x = xAt(d.t);
      const y = height / 2 - Math.max(-1, Math.min(1, d.steer / 100)) * (height / 2 - 6);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < data.length; i += step) {
      const d = data[i];
      const x = xAt(d.t);
      const y = yAt(d.speed, maxSpeed);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < data.length; i += step) {
      const d = data[i];
      const x = xAt(d.t);
      const y = yAt(d.drift, 60);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.font = "8px Segoe UI, system-ui, sans-serif";
    ctx.fillText(Math.round(maxSpeed) + " km/h", 4, 9);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(74,222,128,0.9)";
    ctx.fillText("speed", width - 5, 9);
    ctx.fillStyle = "rgba(192,132,252,0.9)";
    ctx.fillText("drift", width - 5, 18);
    ctx.textAlign = "left";
  }

  function openMenu() {
    state.open = true;
    heldKeys.clear();
    root.classList.remove("pt-hidden");
    refreshTrackList();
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
      // The Auto Win note names the current track's TAS WR time.
      renderPanels();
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
      if (event[GAME_KEY_FLAG]) return;
      if (!state.open && /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(event.code)) {
        heldKeys.add(event.code);
      }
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
      if (event[GAME_KEY_FLAG]) return;
      heldKeys.delete(event.code);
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
      state.hudLayout = {
        x: 12,
        y: 12,
        scale: 1,
        opacity: 0.92,
        edit: false,
        width: 0,
        height: 0,
        bg: "#181818",
        fg: "#e6e6e6",
        accentColor: "#b06cf0",
      };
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
      row("Width (0 = auto)", "width", 0, 520, 10, " px"),
      row("Height (0 = auto)", "height", 0, 600, 10, " px"),
      reset,
    );
    uiColor(box, "Background", state.hudLayout.bg, (value) => {
      state.hudLayout.bg = value;
      applyHudLayout();
      save();
    });
    uiColor(box, "Text", state.hudLayout.fg, (value) => {
      state.hudLayout.fg = value;
      applyHudLayout();
      save();
    });
    uiColor(box, "Accent", state.hudLayout.accentColor, (value) => {
      state.hudLayout.accentColor = value;
      applyHudLayout();
      save();
    });
    const note = document.createElement("div");
    note.className = "pt-auto-note";
    note.textContent =
      "Drag the panel to move it. In edit mode, drag the corner handle to resize. Width, height, colors, scale and opacity save. The color picker shows a hex color; the background can be translucent.";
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
        (run) =>
          !run.assisted &&
          run.status !== "aborted" &&
          (!currentTrack || run.track === currentTrack),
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
        const aborted = run.status === "aborted";
        track.textContent =
          (label ? label + "  " : "") +
          (run.track || "Track") +
          (run.assisted ? " *" : "") +
          (aborted ? "  DNF" : "");
        const time = document.createElement("b");
        time.textContent = formatTime(run.time);
        main.append(track, time);
        const meta = document.createElement("div");
        meta.className = "pt-run-meta";
        const date = run.at ? new Date(run.at).toLocaleDateString() : "";
        meta.textContent =
          (aborted ? "attempt  " : "") +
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
      "Every attempt is saved: finished runs and runs that you reset. DNF marks an attempt that did not finish. A * marks an assisted run (Instant Finish, Auto Checkpoint, Teleport to Next, No Collisions, No Clip or Moon Gravity). Assisted runs are not used for the best time. The history stays in this browser.";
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
      checkRow("Best run path", "bestPath"),
      checkRow("Your run path", "yourPath"),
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

  function ghostAtTime(ghost, time) {
    if (!ghost || !ghost.samples || !ghost.samples.length) return null;
    const s = ghost.samples;
    if (time <= s[0][0]) return s[0];
    if (time >= s[s.length - 1][0]) return s[s.length - 1];
    let lo = 0;
    let hi = s.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (s[mid][0] <= time) lo = mid;
      else hi = mid;
    }
    const a = s[lo];
    const b = s[hi];
    const t = (time - a[0]) / Math.max(0.001, b[0] - a[0]);
    return [
      time,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
      a[3] + (b[3] - a[3]) * t,
    ];
  }

  function drawGhostMarker(ctx, point, color, label, size) {
    const pt = projectPoint(point[1], point[2] + 0.85, point[3]);
    if (!pt) return;
    const s = size || 9;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = color;
    ctx.fillStyle = color + "33";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - s);
    ctx.lineTo(pt.x + s * 0.7, pt.y);
    ctx.lineTo(pt.x, pt.y + s);
    ctx.lineTo(pt.x - s * 0.7, pt.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.font = "700 9px Segoe UI, system-ui, sans-serif";
    ctx.fillStyle = color;
    ctx.fillText(label, pt.x + s + 3, pt.y + 3);
    ctx.restore();
  }

  function applyGhostBump(point) {
    const bump = state.ghostBumpOffset;
    if (!bump || performance.now() >= bump.until) return;
    point.x += bump.x;
    point.z += bump.z;
  }

  function drawRunOverlays(ctx, w, h) {
    const o = state.overlay;
    if (!o.on) return;
    const replaying = state.replay.playing || state.replay.time > 0;
    if (!isPlayingCached(performance.now()) && !replaying) return;
    const selected = activeGhost();
    const car = telemetry.car;
    if (o.bestPath && selected && trackKey(selected.track) === trackKey(currentTrack)) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      let started = false;
      const step = Math.max(1, Math.floor(selected.samples.length / 900));
      for (let i = 0; i < selected.samples.length; i += step) {
        const s = selected.samples[i];
        const pt = projectPoint(s[1], s[2] + 0.2, s[3]);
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
      ctx.restore();
    }
    if (o.yourPath && currentRun && currentRun.ghostSamples.length > 1) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < currentRun.ghostSamples.length; i += 2) {
        const s = currentRun.ghostSamples[i];
        const pt = projectPoint(s[1], s[2] + 0.2, s[3]);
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
      ctx.restore();
    }
    if (
      state.on.ghost &&
      state.ghost.show &&
      selected &&
      trackKey(selected.track) === trackKey(currentTrack) &&
      car &&
      car.hasStarted &&
      !car.hasFinished
    ) {
      const point = ghostAtTime(selected, Math.max(0, Number(car.frames) / 1000));
      if (point) {
        applyGhostBump(point);
        drawGhostMarker(ctx, point, "#22d3ee", "BEST", 8);
      }
    }
    if (state.replay.playing || state.replay.time > 0) {
      const ghost = replayGhost();
      if (ghost && ghost.samples.length > 1) {
        const point = ghostAtTime(ghost, state.replay.time);
        if (point) {
          applyGhostBump(point);
          const t = state.replay.time;
          ctx.save();
          ctx.globalAlpha = 0.5;
          ctx.strokeStyle = "#f472b6";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          let started = false;
          for (const s of ghost.samples) {
            if (s[0] > t) break;
            const pt = projectPoint(s[1], s[2] + 0.25, s[3]);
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
          ctx.restore();
          drawGhostMarker(ctx, point, "#f472b6", "REPLAY", 10);
        }
      }
    }
    const badge =
      state.replay.playing || state.replay.time > 0
        ? "REPLAY " + state.replay.time.toFixed(1) + " s"
        : state.ghost.show && selected
          ? "GHOST " + formatTime(selected.time)
          : "";
    if (badge) {
      ctx.font = "600 10px Segoe UI, system-ui, sans-serif";
      const tw = ctx.measureText(badge).width;
      const bx = w / 2 - tw / 2 - 7;
      const by = h - 70;
      ctx.fillStyle = "rgba(8,10,20,0.7)";
      ctx.fillRect(bx, by, tw + 14, 18);
      ctx.fillStyle = "#f472b6";
      ctx.fillText(badge, bx + 7, by + 13);
    }
  }

  const trailLeft = [];
  const trailRight = [];
  const smokePuffs = [];
  let lastSmokeAt = 0;
  function drawEffects(ctx, w, h) {
    const fx = state.effects;
    if (!fx.smoke && !fx.neon && !fx.speedLines) {
      trailLeft.length = 0;
      trailRight.length = 0;
      smokePuffs.length = 0;
      return;
    }
    const car = telemetry.car;
    if (!car || !car.hasStarted || !car.position) return;
    const now = performance.now();
    const speed = Math.max(0, Number(car.speedKmh) || 0);
    const drift =
      currentRun && currentRun.graph.length
        ? currentRun.graph[currentRun.graph.length - 1].drift
        : 0;
    const wheels = car.wheelPosition || [];
    if (fx.neon) {
      for (const [list, wheel] of [
        [trailLeft, wheels[2]],
        [trailRight, wheels[3]],
      ]) {
        if (!wheel) continue;
        list.push({ x: wheel.x, y: wheel.y, z: wheel.z, t: now });
        while (list.length > 70) list.shift();
        ctx.save();
        ctx.shadowBlur = 12;
        ctx.shadowColor = fx.neonColor;
        ctx.strokeStyle = fx.neonColor;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        let started = false;
        for (const p of list) {
          const age = (now - p.t) / 1000;
          if (age > 1.2) continue;
          const pt = projectPoint(p.x, p.y + 0.12, p.z);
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
        ctx.restore();
      }
    } else {
      trailLeft.length = 0;
      trailRight.length = 0;
    }
    if (fx.smoke) {
      if (drift > 10 && speed > 30 && now - lastSmokeAt > 60) {
        lastSmokeAt = now;
        for (const wheel of [wheels[2], wheels[3]]) {
          if (wheel)
            smokePuffs.push({
              x: wheel.x,
              y: wheel.y,
              z: wheel.z,
              t: now,
              seed: Math.random(),
            });
        }
        while (smokePuffs.length > 80) smokePuffs.shift();
      }
      ctx.save();
      for (const p of smokePuffs) {
        const age = (now - p.t) / 900;
        if (age >= 1) continue;
        const pt = projectPoint(p.x, p.y + 0.2 + age * 0.9, p.z);
        if (!pt) continue;
        const r = 3 + age * 13 + p.seed * 4;
        ctx.globalAlpha = (1 - age) * 0.32;
        ctx.fillStyle = fx.smokeColor;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      smokePuffs.length = 0;
    }
    if (fx.speedLines && speed > 55) {
      const strength = Math.min(1, (speed - 55) / 90);
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1.3;
      const cx = w / 2;
      const cy = h / 2;
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * Math.PI * 2 + now * 0.0008;
        const r1 = Math.min(w, h) * (0.36 + ((i * 37) % 17) / 100);
        const len = 20 + strength * (50 + ((i * 53) % 70));
        const a = Math.cos(angle);
        const b = Math.sin(angle);
        ctx.globalAlpha = 0.12 + strength * 0.3;
        ctx.beginPath();
        ctx.moveTo(cx + a * r1, cy + b * r1);
        ctx.lineTo(cx + a * (r1 + len), cy + b * (r1 + len));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPath(now) {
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
    updateHudDynamic(now || performance.now());
    drawEffects(ctx, w, h);
    drawRunOverlays(ctx, w, h);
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
    setNoClip(on) {
      if (state.on.noClip !== !!on) toggleModule("noClip");
    },
    setMoonGravity(on) {
      if (state.on.moon !== !!on) toggleModule("moon");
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
    setFeature(id, on) {
      if (state.on[id] !== !!on) toggleModule(id);
    },
    winRun: () => startAutoWin(),
    stopAutoWin: () => stopAutoWin(),
    get autoWinActive() {
      return !!state.on.autoWin;
    },
    toggleModule,
    applyCamera,
    getGhosts: () => ghosts.slice(),
    addGhost: (ghost) => {
      ghosts.unshift(ghost);
      while (ghosts.length > MAX_GHOSTS) ghosts.pop();
      saveGhosts();
      return true;
    },
    saveGhosts: () => saveGhosts(),
    getCurrentTrack: () => currentTrack,
    send: (payload) => send(payload),
    save: () => save(),
    renderPanels: () => renderPanels(),
    toast: (text) => toast(text),
    markAssisted: () => { assistedRun = true; },
    hud: hud,
    pathCanvas: pathCanvas,
    projectPoint: (x, y, z) => projectPoint(x, y, z),
    getPbs: () => JSON.parse(JSON.stringify(pbs)),
    getCurrentRun: () =>
      currentRun
        ? {
            time: currentRun.time,
            splits: currentRun.splits.slice(),
            samples: currentRun.ghostSamples.length,
            graph: currentRun.graph.length,
          }
        : null,
    getLiveDelta: () => liveDelta,
    takeScreenshot,
    startClip,
    stopClip,
    refreshTrackList,
    collectProfile,
    applyProfile,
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
      if (
        payload &&
        payload.messageType >= 120 &&
        payload.messageType <= 136
      )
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
  applyCamera();
  loadCustomMusic();
  requestAnimationFrame(fpsLoop);
  applySky();
  applyRainbow();
  applyAccent();
  pushAll();
  refreshTrackList();
  setInterval(refreshTrackList, 1500);
  window.addEventListener("blur", () => heldKeys.clear());
  try {
    const match = location.hash.match(/#pt=(.+)$/);
    if (match) {
      // A copied URL can percent-encode the base64 padding. Decode it first.
      const encoded = decodeURIComponent(match[1]);
      const profile = JSON.parse(decodeURIComponent(escape(atob(encoded))));
      // Remove the hash before a reload, or the same profile would load again.
      history.replaceState(null, "", location.pathname + location.search);
      if (applyProfile(profile, true)) toast("Profile loaded from the share link");
    }
  } catch {
    // Bad share link. Ignore it.
  }
  console.log("Seuss Client ready. Press Right Shift for the menu.");
})();

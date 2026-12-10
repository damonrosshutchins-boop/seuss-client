// Headless Auto Drive test. Usage: node .test-tracks.mjs [trackIndex] [maxSeconds]
import { spawn } from "node:child_process";
import fs from "node:fs";

const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE = process.env.PT_PROFILE || "D:/Temp/pt-tracks";
const URL = process.env.PT_URL || "http://127.0.0.1:8901/";
const TRACK = Number(process.argv[2] || 0);
const MAX_SECONDS = Number(process.argv[3] || 120);
const QUALITY = process.env.PT_QUALITY || "medium";
const AGG = Number(process.env.PT_AGG || 70);
const SAFE = Number(process.env.PT_SAFE || 4);
const LOOK = Number(process.env.PT_LOOK || 14);
const START_WAIT = Number(process.env.PT_START_WAIT || 2500);
const RESET_TEST = process.env.PT_RESET === "1";
const INSTANT = process.env.PT_INSTANT === "1";
const NC = process.env.PT_NC === "1";
const MOON = process.env.PT_MOON === "1";
const NOCLIP = process.env.PT_NOCLIP === "1";
const DRIVE = process.env.PT_DRIVE === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

fs.rmSync(PROFILE, { recursive: true, force: true });
fs.mkdirSync(PROFILE, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${PROFILE}`,
    "--enable-unsafe-swiftshader",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--window-size=1280,800",
    "about:blank",
  ],
  { stdio: "ignore" },
);

async function getTarget() {
  const portFile = PROFILE + "/DevToolsActivePort";
  for (let i = 0; i < 130; i++) {
    try {
      const port = Number(fs.readFileSync(portFile, "utf8").split(/\r?\n/)[0]);
      if (port) {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        const page = list.find((t) => t.type === "page");
        if (page) return page;
      }
    } catch {}
    await sleep(200);
  }
  throw new Error("Chrome did not start");
}

const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = rej;
});
let nextId = 0;
const pending = new Map();
const errors = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method === "Runtime.exceptionThrown") {
    errors.push(
      msg.params.exceptionDetails.text +
        " " +
        (msg.params.exceptionDetails.exception?.description || ""),
    );
  } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
    errors.push("log: " + msg.params.entry.text);
  }
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJs(expression) {
  const res = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(
      res.exceptionDetails.text + " " + (res.exceptionDetails.exception?.description || ""),
    );
  }
  return res.result.value;
}
async function waitFor(expression, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (await evalJs(expression)) return true;
    } catch {}
    await sleep(200);
  }
  return false;
}

await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await send("Page.navigate", { url: URL });
const loaded = await waitFor(
  `document.readyState === "complete" && !!document.querySelector("#screen")`,
  30000,
);
await sleep(2500);
const menu = await waitFor(
  `[...document.querySelectorAll("button")].some((b) => /Play/i.test(b.textContent) && b.offsetParent !== null)`,
  20000,
);
console.log("loaded/menu:", loaded, menu);
await evalJs(
  `window.SeussClient && (window.SeussClient.state.overlay.profiler = true, window.SeussClient.state.overlay.on = true, window.SeussClient.state.overlay.mode = 2)`,
);
await evalJs(`window.SeussClient && window.SeussClient.setAutoDrive(true)`);
await evalJs(
  `window.SeussClient && window.SeussClient.setSettings({ aggression: ${AGG}, safety: ${SAFE}, lookahead: ${LOOK}, useJumps: true, quality: "${QUALITY}" })`,
);
if (NC) {
  await evalJs(`window.SeussClient && window.SeussClient.setNoCollisions(true)`);
}
if (MOON) {
  await evalJs(`window.SeussClient && window.SeussClient.setMoonGravity(true)`);
}
if (NOCLIP) {
  await evalJs(`window.SeussClient && window.SeussClient.setNoClip(true)`);
}
await sleep(300);
console.log(
  "autoDrive:",
  await evalJs(
    `JSON.stringify({ on: window.SeussClient?.state.on.autoDrive, settings: window.SeussClient?.settings })`,
  ),
);

await evalJs(
  `[...document.querySelectorAll("button")].find((b) => /Play/i.test(b.textContent) && b.offsetParent !== null)?.click()`,
);
const cards = await waitFor(
  `document.querySelectorAll(".track-selection .track button").length > ${TRACK}`,
  20000,
);
console.log(
  "track cards:",
  cards,
  await evalJs(`document.querySelectorAll(".track-selection .track button").length`),
);
await evalJs(
  `document.querySelectorAll(".track-selection .track button")[${TRACK}]?.click()`,
);
const info = await waitFor(`!!document.querySelector(".track-info .button.play")`, 15000);
const trackName = await evalJs(
  `document.querySelectorAll(".track-selection .track")[${TRACK}]?.innerText?.split("\\n")?.slice(0, 3)?.join(" ")`,
);
console.log("track info:", info, trackName);
await evalJs(`document.querySelector(".track-info .button.play")?.click()`);
await sleep(START_WAIT);
await evalJs(`window.SeussClient && (window.SeussClient.state.overlay.profiler = true)`);
await sleep(300);
const diag = await evalJs(`(() => {
  const p = window.SeussClient?.telemetry.path;
  const c = window.SeussClient?.telemetry.car;
  return {
    text: document.body.innerText.slice(0, 260),
    autoDrive: !!window.SeussClient?.state.on.autoDrive,
    started: !!c?.hasStarted,
    speed: Math.round(c?.speedKmh || 0),
    pathLen: p?.path?.length || 0,
    lapTime: p?.lapTime ?? null,
    targetSpeed: p?.targetSpeed ?? null,
    remaining: p?.remaining ?? null,
    onRoad: p?.onRoad ?? null,
    error: p?.error ?? null,
    line: p?.lineTotal ?? null,
    lineIndex: p?.lineIndex ?? null,
    pathFirst: p?.path?.slice(0, 4) ?? null,
    startAlt: window.SeussClient?.telemetry.line?.alt?.slice(0, 5) ?? null,
    carQuat: c?.quaternion ?? null,
    prof: p?.prof ?? null,
    workers: window.__ptWorkers || 0,
    msgs: window.__ptMsgs || 0,
    canvases: [...document.querySelectorAll("canvas")].map((c) => c.id),
    noCollisions: window.SeussClient?.state.on.noCollisions ?? null,
    moon: window.SeussClient?.state.on.moon ?? null,
    noClip: window.SeussClient?.state.on.noClip ?? null,
    flying: window.SeussClient?.telemetry.path?.flying ?? null,
    gates: window.SeussClient?.telemetry.line?.checkpoints ?? null,
    hudText: document.querySelector("#pt-hud")?.innerText ?? null,
    hudStyle: (() => {
      const h = document.querySelector("#pt-hud");
      return h ? { left: h.style.left, top: h.style.top, transform: h.style.transform, opacity: h.style.opacity } : null;
    })(),
    fps: window.SeussClient?.getFps?.() ?? null,
    runs: window.SeussClient?.getRuns?.() ?? null,
  };
})()`);
console.log("diag:", diag);
const diagShot = await send("Page.captureScreenshot", { format: "png" });
fs.writeFileSync("diag.png", Buffer.from(diagShot.data, "base64"));

const started = await waitFor(`!!window.SeussClient?.telemetry.car?.hasStarted`, 30000);
console.log("race started:", started);

if (DRIVE) {
  const sample = () => evalJs(`(() => {
    const c = window.SeussClient?.telemetry.car;
    const p = window.SeussClient?.telemetry.path;
    return c ? {
      time: +(c.frames / 1000).toFixed(2),
      kmh: Math.round(c.speedKmh),
      x: +c.position.x.toFixed(2),
      y: +c.position.y.toFixed(2),
      z: +c.position.z.toFixed(2),
      cp: c.nextCheckpointIndex,
      done: c.hasFinished,
      onRoad: p?.onRoad ?? null,
    } : null;
  })()`);
  await evalJs(`window.SeussClient && window.SeussClient.setAutoDrive(false)`);
  await sleep(400);
  const before = await sample();
  const key = {
    key: "w",
    code: "KeyW",
    windowsVirtualKeyCode: 87,
    nativeVirtualKeyCode: 87,
  };
  await send("Input.dispatchKeyEvent", { ...key, type: "keyDown" });
  await sleep(2500);
  const after = await sample();
  await send("Input.dispatchKeyEvent", { ...key, type: "keyUp" });
  const moved = Math.hypot(after.x - before.x, after.z - before.z);
  console.log(
    "DRIVE " +
      JSON.stringify({
        before,
        after,
        moved: +moved.toFixed(2),
        drop: +(before.y - after.y).toFixed(2),
      }),
  );
  chrome.kill();
  ws.close();
  process.exit(0);
}

if (INSTANT) {
  const layout = await evalJs(`(() => {
    const c = window.SeussClient;
    if (!c) return null;
    c.state.hudLayout.x = 300;
    c.state.hudLayout.y = 100;
    c.state.hudLayout.scale = 1.2;
    c.applyHudLayout();
    const h = document.querySelector("#pt-hud");
    return h ? { left: h.style.left, top: h.style.top, transform: h.style.transform, opacity: h.style.opacity } : null;
  })()`);
  console.log("LAYOUT " + JSON.stringify(layout));
  const menu = await evalJs(`(() => {
    const c = window.SeussClient;
    c?.open();
    [...document.querySelectorAll(".pt-tab")].find((b) => b.dataset.tab === "hud")?.click();
    const text = document.querySelector("#pt-client")?.textContent || "";
    return {
      fps: text.includes("FPS Counter"),
      layout: text.includes("HUD Layout"),
      history: text.includes("Run History"),
      move: text.includes("Move HUD"),
      recent: text.includes("Recent runs"),
    };
  })()`);
  console.log("MENU " + JSON.stringify(menu));
  await sleep(300);
  if (process.env.PT_MENU_SHOT) {
    const menuShot = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(process.env.PT_MENU_SHOT, Buffer.from(menuShot.data, "base64"));
  }
  await evalJs(`window.SeussClient?.close()`);
  const clamp = await evalJs(`(() => {
    const c = window.SeussClient;
    c.state.hudLayout.x = 99999;
    c.state.hudLayout.y = 99999;
    c.applyHudLayout();
    const h = document.querySelector("#pt-hud");
    const r = h.getBoundingClientRect();
    return { left: h.style.left, top: h.style.top, right: Math.round(r.right), bottom: Math.round(r.bottom), w: innerWidth, h: innerHeight };
  })()`);
  console.log("CLAMP " + JSON.stringify(clamp));
  await sleep(1000);
  await evalJs(`window.SeussClient?.sendRaw({ messageType: 101 })`);
  await sleep(2000);
  const history = await evalJs(`(() => ({
    runs: window.SeussClient?.getRuns?.() ?? null,
    stored: (() => { try { return JSON.parse(localStorage.getItem("polytrack-client-runs-v1") || "null"); } catch { return null; } })(),
    hud: document.querySelector("#pt-hud")?.innerText ?? "",
    fps: window.SeussClient?.getFps?.() ?? null,
  }))()`);
  console.log("HISTORY " + JSON.stringify(history));
  console.log("errors:", errors.slice(0, 8));
  chrome.kill();
  ws.close();
  process.exit(0);
}

if (RESET_TEST) {
  await sleep(2000);
  const sample = () => evalJs(`(() => {
    const c = window.SeussClient?.telemetry.car;
    const p = window.SeussClient?.telemetry.path;
    return c ? {
      time: +(c.frames / 1000).toFixed(3),
      kmh: Math.round(c.speedKmh),
      cp: c.nextCheckpointIndex,
      x: +c.position.x.toFixed(1),
      y: +c.position.y.toFixed(1),
      z: +c.position.z.toFixed(1),
      lineIndex: p?.lineIndex ?? null,
      lineTotal: p?.lineTotal ?? null,
      error: p?.error ?? null,
    } : null;
  })()`);
  const before = await sample();
  await evalJs(`window.SeussClient?.sendRaw({ messageType: 103 })`);
  await sleep(900);
  const after = await sample();
  await sleep(1500);
  const moved = await sample();
  console.log("RESET TEST " + JSON.stringify({ before, after, moved }));
  chrome.kill();
  ws.close();
  process.exit(0);
}
const t0 = Date.now();
let last = null;
let finished = false;
let lastPos = null;
let dumped = false;
let jumps = 0;
let offTrack = 0;
for (let i = 0; i < MAX_SECONDS * 2; i++) {
  await sleep(500);
  const state = await evalJs(`(() => {
    const c = window.SeussClient?.telemetry.car;
    const p = window.SeussClient?.telemetry.path;
    return c ? {
      frames: c.frames,
      time: +(c.frames / 1000).toFixed(3),
      kmh: Math.round(c.speedKmh),
      cp: c.nextCheckpointIndex,
      done: c.hasFinished,
      x: +c.position.x.toFixed(1),
      y: +c.position.y.toFixed(1),
      z: +c.position.z.toFixed(1),
      pos: { x: c.position.x, y: c.position.y, z: c.position.z },
      pathLen: p?.path?.length || 0,
      targetSpeed: p?.targetSpeed || 0,
      target: p?.target ?? null,
      lineIndex: p?.lineIndex ?? null,
      lapTime: p?.lapTime || 0,
      remaining: p?.remaining || 0,
      onRoad: p?.onRoad ?? null,
      flying: p?.flying ?? null,
      error: p?.error || null,
      rec: p?.recoveries || 0,
      stuck: !!p?.stuck,
      total: p?.total || 0,
      line: p?.lineTotal || 0,
      prof: p?.prof || null,
    } : null;
  })()`);
  if (state) {
    if (lastPos) {
      const d = Math.hypot(state.x - lastPos.x, state.y - lastPos.y, state.z - lastPos.z);
      const allowed = (state.kmh / 3.6) * 0.5 + 12;
      if (d > allowed + 25) jumps++;
    }
    lastPos = { x: state.x, y: state.y, z: state.z };
    if (state.onRoad === false) offTrack++;
    last = state;
    if (i % 3 === 0 || i < 12) {
      console.log("t", ((Date.now() - t0) / 1000).toFixed(1), state);
    }
    if (!dumped && state.kmh < 1 && state.time > 6) {
      dumped = true;
      const dump = await evalJs(`(() => {
        const p = window.SeussClient?.telemetry.path;
        const meta = window.SeussClient?.telemetry.line;
        return {
          idx: p?.lineIndex ?? null,
          next: p?.path?.slice(0, 16) ?? null,
          alt: meta?.alt?.slice(8, 24) ?? null,
          markers: (meta?.markers || []).filter((m) => Math.abs((m.i || 0) - (p?.lineIndex || 0)) < 24),
        };
      })()`);
      console.log("STUCK DUMP " + JSON.stringify(dump));
    }
    if (state.error && /flipped|Track data|cannot/i.test(state.error)) {
      console.log("AUTO DRIVE ERROR:", state.error);
      break;
    }
    if (state.done) {
      finished = true;
      console.log("FINISHED", state);
      break;
    }
  }
}
const runsAfter = await evalJs(`window.SeussClient?.getRuns?.() ?? null`);
const result = last
  ? {
      track: TRACK,
      name: trackName,
      finished,
      time: last.time,
      speed: last.kmh,
      checkpoints: last.cp,
      total: last.total,
      line: last.line,
      quality: QUALITY,
      prof: last.prof,
      lapTime: last.lapTime,
      targetSpeed: last.targetSpeed,
      jumps,
      offTrack,
      recoveries: last.rec,
      error: last.error,
      onRoad: last.onRoad,
      flying: last.flying ?? null,
      runs: runsAfter,
    }
  : { track: TRACK, name: trackName, finished: false, error: "no car state" };
console.log("RESULT " + JSON.stringify(result));
console.log("errors:", errors.slice(0, 8));
chrome.kill();
ws.close();
process.exit(0);

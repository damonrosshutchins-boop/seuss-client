// Tiny static server for local testing.
// Usage: node serve.mjs [port]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] || 8900);
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".track": "application/octet-stream",
};

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(body);
}

http
  .createServer((req, res) => {
    let urlPath = decodeURIComponent(req.url.split("?")[0]);

    // Offline stand-in for the PolyTrack account and leaderboard server.
    if (urlPath.startsWith("/api/")) {
      if (urlPath === "/api/user" && req.method === "GET") {
        sendJson(res, 200, {
          name: "Driver",
          carColors: "3388ffffffff131313666666",
          isVerifier: false,
        });
        return;
      }
      if (urlPath === "/api/leaderboard" && req.method === "GET") {
        sendJson(res, 200, { total: 0, entries: [], userEntry: null });
        return;
      }
      if (urlPath === "/api/leaderboard" && req.method === "POST") {
        res.writeHead(200, { "Content-Type": "application/json" }).end("null");
        return;
      }
      if (urlPath === "/api/verifyRecordings") {
        sendJson(res, 200, { exhaustive: true, unverifiedRecordings: [] });
        return;
      }
      if (urlPath === "/api/recording") {
        sendJson(res, 404, { error: "No recordings offline" });
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" }).end("{}");
      return;
    }

    if (urlPath === "/") urlPath = "/index.html";
    const file = path.join(root, path.normalize(urlPath));
    if (!file.startsWith(root)) {
      res.writeHead(403).end("Forbidden");
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404).end("Not found");
        return;
      }
      res.setHeader("Content-Type", types[path.extname(file)] || "application/octet-stream");
      res.setHeader("Cache-Control", "no-store");
      res.writeHead(200).end(data);
    });
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`PolyTrack cheats running at http://127.0.0.1:${port}/`);
  });

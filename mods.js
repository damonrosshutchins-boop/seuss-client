// Seuss Client - script mod loader.
// Loads .js mods from a file or a URL. Uses the public SeussClient API.
(() => {
  "use strict";
  const C = window.SeussClient;
  if (!C) return;
  const S = C.state;
  const STORE_KEY = "pt-script-mods-v1";
  const MAX_MODS = 10;
  const MAX_BYTES = 128 * 1024;
  const encoder = new TextEncoder();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function cleanName(value, fallback) {
    const name = String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 80);
    return name || fallback;
  }

  function newId() {
    return "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function bytesOf(code) {
    return encoder.encode(code).length;
  }

  function formatBytes(value) {
    return value < 1024 ? value + " B" : (value / 1024).toFixed(1) + " KB";
  }

  function publicMod(mod) {
    return {
      id: mod.id,
      name: mod.name,
      source: mod.source,
      url: mod.url,
      enabled: !!mod.enabled,
      bytes: mod.bytes,
      runs: mod.runs || 0,
      error: mod.error || null,
    };
  }

  let mods = [];
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (raw && Array.isArray(raw.mods)) {
      mods = raw.mods
        .filter(
          (mod) =>
            mod &&
            typeof mod.id === "string" &&
            typeof mod.name === "string" &&
            typeof mod.code === "string" &&
            mod.code.trim(),
        )
        .slice(0, MAX_MODS)
        .map((mod) => ({
          id: mod.id.slice(0, 40),
          name: cleanName(mod.name, "mod.js"),
          source: mod.source === "url" ? "url" : mod.source === "api" ? "api" : "file",
          url: typeof mod.url === "string" ? mod.url.slice(0, 500) : "",
          code: mod.code,
          enabled: mod.enabled !== false,
          bytes: bytesOf(mod.code),
          runs: 0,
          error: null,
        }));
    }
  } catch {
    // A bad save starts with no mods.
    mods = [];
  }

  function saveMods() {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({
          v: 1,
          mods: mods.map((mod) => ({
            id: mod.id,
            name: mod.name,
            source: mod.source,
            url: mod.url,
            code: mod.code,
            enabled: !!mod.enabled,
          })),
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  function runMod(mod, force) {
    if (!mod || (!mod.enabled && !force)) return false;
    try {
      // The mod runs in this page. It gets the client and its own metadata.
      const runner = new Function(
        "SeussClient",
        "mod",
        mod.code + "\n//# sourceURL=pt-mod-" + mod.id + ".js",
      );
      runner(C, { id: mod.id, name: mod.name, source: mod.source, url: mod.url });
      mod.error = null;
      mod.runs = (mod.runs || 0) + 1;
      return true;
    } catch (error) {
      mod.error = String(error && error.message ? error.message : error).slice(0, 300);
      return false;
    }
  }

  function runEnabled() {
    let count = 0;
    // The list is newest first. Run the older mods first.
    for (const mod of mods.slice().reverse()) {
      if (mod.enabled && runMod(mod)) count++;
    }
    return count;
  }

  function refresh() {
    if (S.tab === "mods") C.renderPanels();
  }

  function addMod(input) {
    const code = input && typeof input.code === "string" ? input.code : "";
    if (!code.trim()) {
      C.toast("The mod is empty.");
      return null;
    }
    const bytes = bytesOf(code);
    if (bytes > MAX_BYTES) {
      C.toast("The mod is too large. The limit is 128 KB.");
      return null;
    }
    if (mods.length >= MAX_MODS) {
      C.toast("Remove a mod first. The limit is " + MAX_MODS + " mods.");
      return null;
    }
    const mod = {
      id: newId(),
      name: cleanName(input.name, "mod.js"),
      source: input.source === "url" ? "url" : input.source === "api" ? "api" : "file",
      url: typeof input.url === "string" ? input.url.slice(0, 500) : "",
      code,
      enabled: input.enabled !== false,
      bytes,
      runs: 0,
      error: null,
    };
    mods.unshift(mod);
    if (!saveMods()) {
      mods = mods.filter((item) => item !== mod);
      C.toast("The browser storage is full. Remove a mod or clear space.");
      return null;
    }
    const ok = runMod(mod);
    C.toast((ok ? "Mod loaded: " : "Mod added, but it failed: ") + mod.name);
    refresh();
    return publicMod(mod);
  }

  function removeMod(id) {
    const index = mods.findIndex((mod) => mod.id === id);
    if (index < 0) return false;
    const [mod] = mods.splice(index, 1);
    if (!saveMods()) {
      mods.splice(index, 0, mod);
      C.toast("Could not remove the mod. The browser storage is blocked or full.");
      refresh();
      return false;
    }
    C.toast("Mod removed: " + mod.name);
    refresh();
    return true;
  }

  function setEnabled(id, on) {
    const mod = mods.find((item) => item.id === id);
    if (!mod) return false;
    const previous = mod.enabled;
    mod.enabled = !!on;
    if (!saveMods()) {
      mod.enabled = previous;
      C.toast("Could not save the change. The browser storage is blocked or full.");
      refresh();
      return false;
    }
    if (mod.enabled) {
      const ok = runMod(mod);
      C.toast(ok ? "On. " + mod.name + " is running." : "On, but " + mod.name + " failed.");
    } else {
      C.toast("Off. " + mod.name + " will not run at the next load. Reload to remove its effects.");
    }
    refresh();
    return true;
  }

  function runById(id) {
    const mod = mods.find((item) => item.id === id);
    if (!mod) return false;
    // Run now, even when the mod is off. Do not change the saved on/off state.
    const ok = runMod(mod, true);
    C.toast(ok ? "Ran " + mod.name : mod.name + " failed: " + (mod.error || "unknown error"));
    refresh();
    return ok;
  }

  async function loadFromFile(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      C.toast("The file is too large. The limit is 128 KB.");
      return;
    }
    try {
      const code = await file.text();
      addMod({ name: file.name, code, source: "file" });
    } catch {
      C.toast("Cannot read the file.");
    }
  }

  async function loadFromUrl(value) {
    const text = String(value == null ? "" : value).trim();
    if (!text) {
      C.toast("Enter a mod URL.");
      return;
    }
    let url;
    try {
      url = new URL(text);
    } catch {
      C.toast("That URL is not valid.");
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      C.toast("Use an http or https URL.");
      return;
    }
    try {
      const response = await fetch(url.href, { cache: "no-store", credentials: "omit" });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const length = Number(response.headers.get("content-length") || 0);
      if (length > MAX_BYTES) {
        C.toast("The mod is too large. The limit is 128 KB.");
        return;
      }
      const code = await response.text();
      let name = "mod.js";
      try {
        name = decodeURIComponent(url.pathname.split("/").pop() || "mod.js");
      } catch {
        // Keep the default name.
      }
      addMod({ name, code, source: "url", url: url.href });
    } catch (error) {
      C.toast("The URL load failed. The host must allow CORS.");
      console.warn("Seuss mod URL failed:", error);
    }
  }

  function makeRow(mod) {
    const row = el("div", "pt-mod-row");
    const toggle = el("button", "pt-switch" + (mod.enabled ? " pt-on" : ""));
    toggle.type = "button";
    toggle.title = mod.enabled ? "On. Runs at the next load." : "Off. Does not run at the next load.";
    toggle.setAttribute("aria-label", (mod.enabled ? "Turn off " : "Turn on ") + mod.name + " at the next load");
    toggle.setAttribute("aria-pressed", mod.enabled ? "true" : "false");
    toggle.addEventListener("click", () => setEnabled(mod.id, !mod.enabled));

    const main = el("div", "pt-mod-main");
    main.appendChild(el("div", "pt-mod-name", mod.name));
    const source =
      mod.source === "url" ? mod.url : mod.source === "api" ? "Added by a mod" : "Local file";
    const runs = mod.runs
      ? " | ran " + mod.runs + (mod.runs === 1 ? " time" : " times")
      : "";
    main.appendChild(
      el(
        "div",
        "pt-mod-meta",
        formatBytes(mod.bytes) + " | " + source + runs,
      ),
    );
    if (mod.error) main.appendChild(el("div", "pt-mod-error", "Failed: " + mod.error));

    const run = el("button", "pt-action", "Run");
    run.type = "button";
    run.title = "Run this mod now";
    run.setAttribute("aria-label", "Run " + mod.name + " now");
    run.addEventListener("click", () => runById(mod.id));

    const remove = el("button", "pt-action pt-mod-remove", "\u00d7");
    remove.type = "button";
    remove.title = "Remove this mod";
    remove.setAttribute("aria-label", "Remove " + mod.name);
    remove.addEventListener("click", () => removeMod(mod.id));

    row.append(toggle, main, run, remove);
    return row;
  }

  function render(host) {
    host.innerHTML = "";
    const panel = el("section", "pt-panel pt-wide pt-mods-panel");
    const head = el("div", "pt-panel-head");
    head.appendChild(el("span", "", "Mod Loader"));
    const enabled = mods.filter((mod) => mod.enabled).length;
    head.appendChild(
      el(
        "span",
        "pt-count",
        mods.length + (mods.length === 1 ? " mod" : " mods") + ", " + enabled + " on",
      ),
    );
    const collapse = el("button", "pt-collapse", "\u25be");
    collapse.type = "button";
    collapse.title = "Collapse Mod Loader";
    collapse.setAttribute("aria-label", "Collapse Mod Loader");
    collapse.addEventListener("click", (event) => {
      event.stopPropagation();
      panel.classList.toggle("pt-collapsed");
    });
    head.appendChild(collapse);

    const body = el("div", "pt-panel-body");
    const inner = el("div", "pt-mods-body");
    inner.appendChild(
      el(
        "div",
        "pt-mods-note",
        "Load a .js mod. It runs in this page with full access. Load only mods you trust.",
      ),
    );
    inner.appendChild(
      el(
        "div",
        "pt-mods-hint",
        "Saved mods run on the next page load. URL mods must allow CORS.",
      ),
    );

    const actions = el("div", "pt-mods-actions");
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".js,.mjs,text/javascript,application/javascript";
    fileInput.style.display = "none";
    fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (file) loadFromFile(file);
    });
    const fileButton = el("button", "pt-action", "Load .js file");
    fileButton.type = "button";
    fileButton.addEventListener("click", () => fileInput.click());

    const urlInput = document.createElement("input");
    urlInput.className = "pt-mods-url";
    urlInput.type = "url";
    urlInput.placeholder = "https://example.com/mod.js";
    urlInput.autocomplete = "off";
    urlInput.spellcheck = false;
    urlInput.setAttribute("aria-label", "Mod URL");
    const urlButton = el("button", "pt-action", "Load URL");
    urlButton.type = "button";
    urlButton.addEventListener("click", () => loadFromUrl(urlInput.value));
    urlInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") loadFromUrl(urlInput.value);
    });

    const runAll = el("button", "pt-action", "Run enabled");
    runAll.type = "button";
    runAll.title = "Run every enabled mod now";
    runAll.addEventListener("click", () => {
      const count = runEnabled();
      C.toast(count + (count === 1 ? " mod ran" : " mods ran"));
      refresh();
    });

    actions.append(fileInput, fileButton, urlInput, urlButton, runAll);
    inner.appendChild(actions);

    if (!mods.length) {
      inner.appendChild(el("div", "pt-mods-empty", "No script mods yet. Load one above."));
    } else {
      for (const mod of mods) inner.appendChild(makeRow(mod));
    }

    const help = document.createElement("details");
    help.className = "pt-mods-help";
    const summary = document.createElement("summary");
    summary.textContent = "Mod API";
    const example = document.createElement("pre");
    example.textContent =
      '// Example mod\n' +
      'const C = window.SeussClient;\n' +
      'C.toast("Hello from a mod");\n' +
      'C.setSpeed(1.5);';
    help.append(summary, example);
    inner.appendChild(help);

    body.appendChild(inner);
    panel.append(head, body);
    host.appendChild(panel);
  }

  window.SeussMods = { render };
  C.mods = {
    version: 1,
    list: () => mods.map(publicMod),
    add: (input) =>
      addMod(
        Object.assign({}, input, {
          source: input && input.source ? input.source : "api",
        }),
      ),
    remove: removeMod,
    run: runById,
    setEnabled,
    reload: () => {
      const count = runEnabled();
      C.toast(count + (count === 1 ? " mod ran" : " mods ran"));
      refresh();
      return count;
    },
    open: () => {
      C.open();
      S.tab = "mods";
      C.save();
      C.renderPanels();
    },
  };

  C.renderPanels();
  const loaded = runEnabled();
  if (loaded) console.log("Seuss mods loaded: " + loaded);
})();

// GTA Cheats Helper: tray app. Detects a running GTA game and types cheats when your website asks.
const { app, Tray, Menu, nativeImage, dialog, shell } = require("electron");
const path = require("path");
const { loadConfig, loadSettings } = require("./src/config");
const games = require("./src/games");
const { createServer } = require("./src/server");
const { createLog } = require("./src/log");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("window-all-closed", () => {}); // stay alive in the tray, there are no windows
  app.whenReady().then(main);
}

async function main() {
  const userDir = app.getPath("userData");
  const log = createLog(userDir);
  log.write("Helper " + app.getVersion() + " started on Windows " + process.getSystemVersion());
  process.on("uncaughtException", (e) => log.write("Unexpected error: " + e.message));
  const { cfg, file: cfgFile, error: cfgError } = loadConfig(userDir, path.join(app.getAppPath(), "config.default.json"));
  const store = loadSettings(userDir);
  let keys;
  try { keys = require("./src/keys"); } catch (e) { log.write("Could not load key sender: " + e.message); dialog.showErrorBox("GTA Cheats Helper", "Could not load the key sender: " + e.message); app.quit(); return; }

  let status = { game: null, pids: [], safe: true, blocked: [] };
  let pairingCode = null, port = null, busy = false, tray;

  const gameName = (id) => (cfg.games[id] ? cfg.games[id].name : id);
  function statusText() {
    if (!port) return "Not running (no free port)";
    if (!status.game) return "Waiting for a GTA game";
    if (!status.safe) return gameName(status.game) + ": BLOCKED (anti-cheat or GTA Online detected)";
    return "Ready: " + gameName(status.game);
  }
  function getStatus() {
    return { game: status.game, safe: status.safe, message: status.safe ? "" : "Anti-cheat or GTA Online detected. Cheats are disabled." };
  }

  // ---- applying a cheat ----
  async function apply(gameId, code, notifyPending) {
    log.write("Apply requested: " + gameId + " " + code);
    if (busy) return { ok: false, message: "Still typing the last cheat. Try again in a moment." };
    const g = cfg.games[gameId];
    if (!status.game) return { ok: false, message: "No supported GTA game is running." };
    if (status.game !== gameId) return { ok: false, message: "That cheat is for " + g.name + ", but " + gameName(status.game) + " is running." };
    if (!status.safe) return { ok: false, message: "Blocked: anti-cheat or GTA Online detected. Use cheats in single-player only." };
    busy = true;
    try {
      // Clicking Apply puts the browser in front, so wait until the game window is in front.
      let inFront = status.pids.includes(keys.foregroundPid());
      if (!inFront) {
        notifyPending("Switch to " + g.name + " now. Typing starts when the game window is in front (up to " + Math.round(cfg.applyWaitMs / 1000) + " seconds).");
        const end = Date.now() + cfg.applyWaitMs;
        while (Date.now() < end && !(inFront = status.pids.includes(keys.foregroundPid()))) await sleep(250);
      }
      if (!inFront) return { ok: false, message: "The game window was not in front. Click inside " + g.name + " and press Apply again." };
      await sleep(cfg.settleMs);
      if (!status.pids.includes(keys.foregroundPid())) return { ok: false, message: "The game window lost focus. Nothing was typed." };
      if (!status.safe) return { ok: false, message: "Blocked: anti-cheat or GTA Online detected." };
      await keys.typeCheat(code, { delay: cfg.keyDelayMs, hold: cfg.keyHoldMs, openConsole: !!g.openConsole, consoleDelay: cfg.consoleOpenDelayMs });
      log.write("Typed " + code + " into " + g.name);
      return { ok: true, message: "Sent " + code.toUpperCase() + " to " + g.name + "." };
    } catch (e) {
      log.write("Typing failed: " + (e.code || "") + " " + e.message);
      if (e.code === "BLOCKED") return { ok: false, message: "Windows blocked the keys. If the game runs as administrator, run this helper as administrator too." };
      return { ok: false, message: "Could not send the keys: " + e.message };
    } finally { busy = false; }
  }

  const server = createServer({ cfg, store, getStatus, apply, log: log.write, onPairingChange: (c) => { pairingCode = c; updateTray(); } });

  // ---- tray ----
  function makeIcon() {
    const n = 32, buf = Buffer.alloc(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const corner = (x < 4 || x > n - 5) && (y < 4 || y > n - 5);
      const i = (y * n + x) * 4;
      buf[i] = 0x3b; buf[i + 1] = 0xa2; buf[i + 2] = 0xe9; buf[i + 3] = corner ? 0 : 255; // BGRA, amber
    }
    return nativeImage.createFromBitmap(buf, { width: n, height: n }).resize({ width: 16, height: 16 });
  }
  function updateTray() {
    if (!tray) return;
    const pairLabel = pairingCode ? "Pairing code: " + pairingCode.slice(0, 3) + " " + pairingCode.slice(3) : (store.data.tokens.length ? "Paired with a browser" : "Not paired yet");
    tray.setToolTip("GTA Cheats Helper: " + statusText());
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: statusText(), enabled: false },
      { label: pairLabel, enabled: false },
      { type: "separator" },
      { label: "Pair a browser (new code)", click: () => server.newPairingCode() },
      { label: "Forget all paired browsers", click: () => { store.clearTokens(); server.newPairingCode(); } },
      { type: "separator" },
      { label: "Start with Windows", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin,
        click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked }) },
      { label: "Open settings folder", click: () => shell.showItemInFolder(cfgFile) },
      { label: "Open log file", click: () => shell.showItemInFolder(log.file) },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() },
    ]));
  }
  tray = new Tray(makeIcon());
  tray.on("click", () => tray.popUpContextMenu());

  // ---- start everything ----
  try { port = await server.start(); log.write("Listening on 127.0.0.1:" + port + ". Allowed sites: " + cfg.allowedOrigins.join(", ")); } catch (e) { log.write("Server failed: " + e.message); dialog.showErrorBox("GTA Cheats Helper", "Could not start: " + e.message); }
  if (cfgError) dialog.showErrorBox("GTA Cheats Helper", cfgError);
  if (!store.data.tokens.length) server.newPairingCode();
  updateTray();

  if (!store.data.firstRunDone) {
    store.data.firstRunDone = true; store.save();
    dialog.showMessageBox({
      type: "info", title: "GTA Cheats Helper", buttons: ["OK, I understand"],
      message: "Use cheats in single-player only.",
      detail: "Many cheats turn off achievements or trophies, and cheating in GTA Online can get your account banned. This helper refuses to type while anti-cheat or GTA Online is detected, but you are responsible for how you use it.\n\nYour pairing code is " + (pairingCode || "(open the tray menu)") + ". Type it on the website when it asks. You can find it again in the tray menu (bottom right of your screen).",
    });
  }

  async function poll() {
    try {
      const d = await games.detect(cfg);
      const changed = d.game !== status.game || d.safe !== status.safe;
      status = d;
      if (changed) { log.write("Status: game=" + d.game + " safe=" + d.safe + (d.blocked.length ? " blocked by " + d.blocked.join(",") : "")); updateTray(); server.pushStatus(); }
    } catch (e) {}
  }
  await poll();
  setInterval(poll, cfg.pollMs);

  if (app.isPackaged && cfg.autoUpdate) {
    try {
      const { autoUpdater } = require("electron-updater");
      autoUpdater.on("error", (e) => log.write("Update check failed: " + e.message));
      autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    } catch (e) {}
  }
}

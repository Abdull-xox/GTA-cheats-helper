// Local WebSocket server. Listens on 127.0.0.1 only. Checks the website's Origin,
// needs a one-time pairing code, and validates every message.
const { WebSocketServer } = require("ws");
const crypto = require("crypto");

const CODE_RE = /^[A-Za-z0-9]{1,30}$/;
const PAIR_RE = /^\d{6}$/;

// deps: { cfg, store:{data,addToken}, getStatus(), apply(game, code, notifyPending), onPairingChange(code|null) }
function createServer(deps) {
  const { cfg, store, getStatus, apply, onPairingChange } = deps;
  const log = deps.log || (() => {});
  let wss = null, pairingCode = null, pairingExpires = 0, globalFails = 0;
  const clients = new Set();

  const activeCode = () => (pairingCode && Date.now() < pairingExpires ? pairingCode : null);
  function newPairingCode() {
    pairingCode = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    pairingExpires = Date.now() + 10 * 60 * 1000; // valid for 10 minutes
    globalFails = 0;
    if (onPairingChange) onPairingChange(pairingCode);
    return pairingCode;
  }
  function clearPairingCode() { pairingCode = null; if (onPairingChange) onPairingChange(null); }

  const send = (c, obj) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(obj)); };
  function statusMsg() {
    const s = getStatus();
    const m = { type: "status", game: s.game || null, safe: s.safe !== false };
    if (s.message) m.message = s.message;
    return m;
  }
  function pushStatus() { for (const c of clients) if (c.authed) send(c, statusMsg()); }

  function safeEqual(a, b) {
    const x = Buffer.from(a), y = Buffer.from(b);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
  }

  async function handle(c, m) {
    switch (m.type) {
      case "hello": {
        const t = typeof m.token === "string" ? m.token.slice(0, 80) : "";
        if (t && store.data.tokens.some((k) => safeEqual(k, t))) { c.authed = true; send(c, { type: "hello-ok" }); send(c, statusMsg()); }
        else send(c, { type: "need-pair", canPair: !!activeCode() });
        break;
      }
      case "pair": {
        const code = activeCode();
        if (!code) return send(c, { type: "pair-failed", message: "No pairing code is open. In the helper's tray menu, choose \"Pair a browser\"." });
        if (typeof m.code !== "string" || !PAIR_RE.test(m.code) || !safeEqual(m.code, code)) {
          c.fails++; globalFails++;
          if (globalFails >= 10) newPairingCode(); // too many guesses anywhere: change the code
          log("Wrong pairing code entered");
          send(c, { type: "pair-failed", message: "That code is not right." });
          if (c.fails >= 5) c.ws.close();
          return;
        }
        const token = crypto.randomBytes(24).toString("hex");
        store.addToken(token);
        clearPairingCode();
        c.authed = true;
        log("A browser was paired");
        send(c, { type: "paired", token });
        send(c, statusMsg());
        break;
      }
      case "apply": {
        if (!c.authed) return send(c, { type: "result", ok: false, message: "This browser is not paired with the helper." });
        if (typeof m.game !== "string" || !Object.prototype.hasOwnProperty.call(cfg.games, m.game) ||
            m.kind !== "text" || typeof m.code !== "string" || !CODE_RE.test(m.code)) {
          return send(c, { type: "result", ok: false, message: "That cheat format is not supported." });
        }
        const r = await apply(m.game, m.code, (message) => send(c, { type: "pending", message }));
        log("Result: " + (r.ok ? "ok" : "failed") + " - " + r.message);
        send(c, { type: "result", ok: !!r.ok, message: String(r.message || "") });
        break;
      }
      default: break; // ignore anything unknown
    }
  }

  function onConnection(ws) {
    const c = { ws, authed: false, fails: 0 };
    clients.add(c);
    ws.on("message", (raw) => {
      let m; try { m = JSON.parse(raw.toString()); } catch (e) { return; }
      if (!m || typeof m !== "object" || Array.isArray(m)) return;
      handle(c, m).catch(() => {});
    });
    ws.on("close", () => clients.delete(c));
    ws.on("error", () => {});
  }

  function listenOn(port) {
    return new Promise((resolve, reject) => {
      const s = new WebSocketServer({
        host: "127.0.0.1", port, maxPayload: 2048,
        verifyClient: (info, cb) => { const ok = cfg.allowedOrigins.includes(info.origin); if (!ok) log("Refused a connection from origin: " + info.origin); cb(ok, ok ? 200 : 403, "Origin not allowed"); },
      });
      s.once("listening", () => { wss = s; s.on("error", () => {}); s.on("connection", onConnection); resolve(port); });
      s.once("error", reject);
    });
  }

  async function start() {
    for (const port of cfg.ports) {
      try { return await listenOn(port); } catch (e) { if (e.code !== "EADDRINUSE") throw e; }
    }
    throw new Error("None of the ports are free: " + cfg.ports.join(", "));
  }
  function stop() { if (wss) wss.close(); for (const c of clients) c.ws.terminate(); }

  return { start, stop, pushStatus, newPairingCode };
}

module.exports = { createServer, CODE_RE };

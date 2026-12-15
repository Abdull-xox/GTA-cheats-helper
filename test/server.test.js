// Tests the local server without Electron or a game. Run: npm test
const WebSocket = require("ws");
const { createServer } = require("../src/server");

const ORIGIN = "https://example.web.app";
const cfg = { allowedOrigins: [ORIGIN], ports: [48121, 48122],
  games: { sa: { name: "San Andreas" }, gta5: { name: "GTA V" } } };
const store = { data: { tokens: [] }, addToken(t) { this.data.tokens.push(t); } };
let status = { game: "sa", safe: true }, applied = [], pairing = null;
const server = createServer({ cfg, store, getStatus: () => status,
  apply: async (g, c, pending) => { pending("wait"); applied.push([g, c]); return { ok: true, message: "typed " + c }; },
  onPairingChange: (c) => { pairing = c; } });

let fails = 0;
const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) fails++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function connect(port, origin) {
  return new Promise((resolve) => {
    const ws = new WebSocket("ws://127.0.0.1:" + port, origin ? { origin } : {});
    const got = [];
    ws.on("message", (d) => got.push(JSON.parse(d)));
    ws.on("open", () => resolve({ ws, got, ok: true }));
    ws.on("error", () => resolve({ ws, got, ok: false }));
    ws.on("unexpected-response", () => resolve({ ws, got, ok: false }));
  });
}
const say = async (c, o) => { c.ws.send(JSON.stringify(o)); await wait(60); };

(async () => {
  const port = await server.start();
  ok(port === 48121, "server listens on the first free port");
  ok((await connect(port, "https://evil.example")).ok === false, "wrong Origin is rejected");
  ok((await connect(port, null)).ok === false, "no Origin (not a browser) is rejected");

  const a = await connect(port, ORIGIN);
  ok(a.ok, "correct Origin is accepted");
  await say(a, { type: "hello", token: "" });
  ok(a.got.at(-1).type === "need-pair", "unknown browser is asked to pair");
  await say(a, { type: "apply", game: "sa", kind: "text", code: "HESOYAM" });
  ok(a.got.at(-1).ok === false && applied.length === 0, "apply before pairing is refused");

  server.newPairingCode();
  ok(/^\d{6}$/.test(pairing), "pairing code is 6 digits");
  await say(a, { type: "pair", code: "000000" === pairing ? "111111" : "000000" });
  ok(a.got.at(-1).type === "pair-failed", "wrong pairing code fails");
  await say(a, { type: "pair", code: pairing });
  const paired = a.got.find((m) => m.type === "paired");
  ok(paired && paired.token.length === 48, "right code pairs and returns a token");
  ok(a.got.at(-1).type === "status" && a.got.at(-1).game === "sa", "status is sent after pairing");
  ok(pairing === null, "pairing code is used up");

  await say(a, { type: "apply", game: "sa", kind: "text", code: "HESOYAM" });
  ok(applied.length === 1 && a.got.some((m) => m.type === "pending") && a.got.at(-1).ok === true, "valid apply works");
  for (const bad of [
    { game: "sa", kind: "text", code: "HES OYAM" }, { game: "sa", kind: "text", code: "A".repeat(31) },
    { game: "sa", kind: "text", code: "" }, { game: "sa", kind: "text", code: "HESOYAM;rm" },
    { game: "sa", kind: "buttons", code: "HESOYAM" }, { game: "hack", kind: "text", code: "HESOYAM" },
    { game: "sa", kind: "text", code: 12345 }, { game: "__proto__", kind: "text", code: "ABC" },
  ]) await say(a, { type: "apply", ...bad });
  ok(applied.length === 1, "8 invalid cheat messages were all refused");
  a.ws.send("not json"); a.ws.send(JSON.stringify([1, 2])); await wait(60);
  ok(a.ws.readyState === 1, "garbage messages are ignored, connection stays up");

  const b = await connect(port, ORIGIN);
  await say(b, { type: "hello", token: paired.token });
  ok(b.got[0].type === "hello-ok", "saved token works on a new connection");
  status = { game: "gta5", safe: false, message: "blocked" }; server.pushStatus(); await wait(60);
  ok(b.got.at(-1).game === "gta5" && b.got.at(-1).safe === false, "status changes are pushed to connected sites");

  const c = await connect(port, ORIGIN);
  await say(c, { type: "hello", token: "wrong" });
  ok(c.got[0].type === "need-pair", "wrong token is not accepted");
  server.newPairingCode();
  for (let i = 0; i < 5; i++) await say(c, { type: "pair", code: pairing === "123456" ? "654321" : "123456" });
  await wait(100);
  ok(c.ws.readyState > 1, "connection is closed after 5 wrong pairing guesses");

  console.log(fails ? fails + " FAILED" : "ALL PASSED");
  server.stop(); process.exit(fails ? 1 : 0);
})();

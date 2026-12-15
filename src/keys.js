// Sends physical key presses (scan codes) to Windows with SendInput.
// Needs Windows. Uses "koffi" to call user32.dll without compiling anything.
const koffi = require("koffi");

const user32 = koffi.load("user32.dll");
const KEYBDINPUT = koffi.struct("KEYBDINPUT", { wVk: "uint16", wScan: "uint16", dwFlags: "uint32", time: "uint32", dwExtraInfo: "uintptr_t" });
const MOUSEINPUT = koffi.struct("MOUSEINPUT", { dx: "int32", dy: "int32", mouseData: "uint32", dwFlags: "uint32", time: "uint32", dwExtraInfo: "uintptr_t" });
const INPUT = koffi.struct("INPUT", { type: "uint32", u: koffi.union("INPUT_UNION", { mi: MOUSEINPUT, ki: KEYBDINPUT }) });
const SendInput = user32.func("uint32 __stdcall SendInput(uint32 cInputs, INPUT *pInputs, int cbSize)");
const GetForegroundWindow = user32.func("void *__stdcall GetForegroundWindow()");
const GetWindowThreadProcessId = user32.func("uint32 __stdcall GetWindowThreadProcessId(void *hWnd, _Out_ uint32_t *lpdwProcessId)");

const KEYEVENTF_KEYUP = 0x0002, KEYEVENTF_SCANCODE = 0x0008;

// Scan codes (set 1) for the physical keys. These do not depend on keyboard layout.
const SC = { ENTER: 0x1C, GRAVE: 0x29 };
"QWERTYUIOP".split("").forEach((c, i) => (SC[c] = 0x10 + i));
"ASDFGHJKL".split("").forEach((c, i) => (SC[c] = 0x1E + i));
"ZXCVBNM".split("").forEach((c, i) => (SC[c] = 0x2C + i));
"1234567890".split("").forEach((c, i) => (SC[c] = 0x02 + i));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function send(scan, up) {
  const input = { type: 1, u: { ki: { wVk: 0, wScan: scan, dwFlags: KEYEVENTF_SCANCODE | (up ? KEYEVENTF_KEYUP : 0), time: 0, dwExtraInfo: 0 } } };
  return SendInput(1, [input], koffi.sizeof(INPUT)) === 1;
}

async function tap(scan, holdMs) {
  if (!send(scan, false)) { const e = new Error("Windows blocked the key press"); e.code = "BLOCKED"; throw e; }
  await sleep(holdMs);
  send(scan, true);
}

function foregroundPid() {
  const hwnd = GetForegroundWindow();
  if (!hwnd) return 0;
  const pid = [0];
  GetWindowThreadProcessId(hwnd, pid);
  return pid[0];
}

// opts: { delay, hold, openConsole, consoleDelay }
async function typeCheat(code, opts) {
  if (opts.openConsole) { await tap(SC.GRAVE, opts.hold); await sleep(opts.consoleDelay); }
  for (const ch of code.toUpperCase()) {
    if (!SC[ch]) throw new Error("Unsupported character: " + ch);
    await tap(SC[ch], opts.hold);
    await sleep(opts.delay);
  }
  if (opts.openConsole) { await sleep(opts.delay); await tap(SC.ENTER, opts.hold); }
}

module.exports = { typeCheat, foregroundPid };

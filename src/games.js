// Finds which GTA game is running, using the Windows "tasklist" command.
const { execFile } = require("child_process");

function listProcesses() {
  return new Promise((resolve) => {
    execFile("tasklist", ["/fo", "csv", "/nh"], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve([]);
      resolve(
        out.split(/\r?\n/)
          .map((line) => { const m = line.match(/^"([^"]+)","(\d+)"/); return m ? { name: m[1].toLowerCase(), pid: Number(m[2]) } : null; })
          .filter(Boolean)
      );
    });
  });
}

// Returns { game: "sa"|null, pids: [..], safe: true|false, blocked: [..] }
async function detect(cfg) {
  const procs = await listProcesses();
  const names = new Set(procs.map((p) => p.name));
  let game = null, pids = [];
  for (const [id, g] of Object.entries(cfg.games)) {
    const wanted = g.processes.map((p) => p.toLowerCase());
    if (wanted.some((p) => names.has(p))) {
      game = id;
      pids = procs.filter((p) => wanted.includes(p.name)).map((p) => p.pid);
      break;
    }
  }
  const blocked = cfg.blockedProcesses.filter((p) => names.has(p.toLowerCase()));
  return { game, pids, safe: blocked.length === 0, blocked };
}

module.exports = { detect };

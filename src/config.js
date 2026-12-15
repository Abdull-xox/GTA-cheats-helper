// Loads config.json (yours to edit) and settings.json (tokens, first-run flag).
const fs = require("fs");
const path = require("path");

function loadConfig(userDir, defaultPath) {
  const def = JSON.parse(fs.readFileSync(defaultPath, "utf8"));
  const file = path.join(userDir, "config.json");
  fs.mkdirSync(userDir, { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, JSON.stringify(def, null, 2));
    return { cfg: def, file };
  }
  try {
    return { cfg: { ...def, ...JSON.parse(fs.readFileSync(file, "utf8")) }, file };
  } catch (e) {
    return { cfg: def, file, error: "config.json has a mistake (" + e.message + "). Using defaults." };
  }
}

function loadSettings(userDir) {
  const file = path.join(userDir, "settings.json");
  let data = { tokens: [], firstRunDone: false };
  try { data = { ...data, ...JSON.parse(fs.readFileSync(file, "utf8")) }; } catch (e) {}
  const save = () => { try { fs.writeFileSync(file, JSON.stringify(data, null, 2)); } catch (e) {} };
  return {
    data,
    save,
    addToken(t) { data.tokens.push(t); save(); },
    clearTokens() { data.tokens = []; save(); },
  };
}

module.exports = { loadConfig, loadSettings };

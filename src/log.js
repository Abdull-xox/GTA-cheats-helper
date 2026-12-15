// Simple log file (helper.log) so problems on another PC can be diagnosed.
// It never writes pairing codes or tokens.
const fs = require("fs");
const path = require("path");

function createLog(dir) {
  const file = path.join(dir, "helper.log");
  try { if (fs.existsSync(file) && fs.statSync(file).size > 500000) fs.renameSync(file, file + ".old"); } catch (e) {}
  return { file, write(msg) { try { fs.appendFileSync(file, new Date().toISOString() + "  " + msg + "\n"); } catch (e) {} } };
}

module.exports = { createLog };

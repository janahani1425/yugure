'use strict';
// Loads the newest copy of Yugure's code: an installed update in userData/code, or the
// built-in one. If an update never finished starting last time, fall back to built-in,
// so the app can't get stuck on a broken update.
const { app } = require('electron');
const path = require('path');
const fs = require('fs');

const builtIn = __dirname;
const updDir = path.join(app.getPath('userData'), 'code');
const marker = path.join(app.getPath('userData'), 'boot-state.json');
const ver = d => { try { return JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')).version; } catch { return null; } };
const newer = (a, b) => { const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); return false; };

let state = {}; try { state = JSON.parse(fs.readFileSync(marker, 'utf8')); } catch { /* first run */ }
const uv = ver(updDir), bv = ver(builtIn);
let dir = builtIn;
if (app.isPackaged && uv && bv && newer(uv, bv) && !(state.trying === uv && !state.ok)) dir = updDir;
try { fs.mkdirSync(path.dirname(marker), { recursive: true }); fs.writeFileSync(marker, JSON.stringify({ trying: ver(dir), ok: false })); } catch { /* ignore */ }

global.YUGURE_CODE_DIR = dir;
global.YUGURE_BOOT_MARKER = marker;
try { require(path.join(dir, 'main.js')); }
catch (e) {
  console.error('Yugure: could not start the update, using the built-in version', e);
  if (dir === builtIn) throw e;
  global.YUGURE_CODE_DIR = builtIn;
  require(path.join(builtIn, 'main.js'));
}

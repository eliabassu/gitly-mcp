// Puts the page together as one self-contained HTML file.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
// Read once at start: an update may replace these files while this server still runs the old code.
const FILES = Object.fromEntries(['index.html', 'style.css', 'city.js', 'app.js', 'vendor/three.min.js'].map(f => [f, readFileSync(join(APP, f), 'utf8')])), get = f => FILES[f];
/** mode: "web" (local browser), "app" (inside a Claude chat) or "page" (Claude artifact). */
export const page = (mode, token = '') => get('index.html')
  .replace('/*STYLE*/', () => get('style.css'))
  .replace('/*BOOT*/', () => `window.GITLY=${JSON.stringify({ mode, token })};`)
  .replace('/*THREE*/', () => get('vendor/three.min.js').replace(/<\/script/gi, '<\\/script'))
  .replace('/*CITY*/', () => get('city.js')).replace('/*APP*/', () => get('app.js'));

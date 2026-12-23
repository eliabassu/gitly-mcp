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

/** The skill's page: it carries its data, so it has no server and no actions. The skill's script fills in the title and data. */
export const snapPage = () => get('index.html').replace(/\r\n/g, '\n')
  .replace('<title>Gitly</title>', '<title>__TITLE__</title>')
  .replace(/(<meta name="claude:search" content=")[^"]*/, (_, a) => a + 'A git repo drawn as a 3D comic-style neural city. Folders are floating districts, files are buildings and commits run on a ring rail. Browse the history, branches and files, play the history and change the colours.')
  .replace('/*STYLE*/', () => get('style.css').replace(/\r\n/g, '\n'))
  .replace('/*BOOT*/', () => 'window.GITLY={"mode":"snap","data":"__DATA__"};')
  .replace('<script>/*THREE*/</script>', '<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>')
  .replace('/*CITY*/', () => get('city.js').replace(/\r\n/g, '\n')).replace('/*APP*/', () => get('app.js').replace(/\r\n/g, '\n'));

// Writes dist/index.html (the page that talks to the Gitly server) and the files the skill in plugin/ needs from this repo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, snapPage } from './page.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), SKILL = 'plugin/skills/gitly/';
/** The skill has to work on its own, so it gets copies. A test checks that they are up to date. */
export const skillFiles = () => ({ [SKILL + 'assets/template.html']: snapPage(), [SKILL + 'scripts/git.mjs']: '// Copy of server/git.mjs. Change that file, then run: npm run build:page\n' + readFileSync(join(ROOT, 'server/git.mjs'), 'utf8').replace(/\r\n/g, '\n') });
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  for (const [f, t] of Object.entries({ 'dist/index.html': page('page'), ...skillFiles() })) { writeFileSync(join(ROOT, f), t); console.log('Wrote ' + f); }
}

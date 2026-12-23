// Writes the Claude artifact version of the page to dist/index.html.
import { mkdirSync, writeFileSync } from 'node:fs';
import { page } from './page.mjs';
mkdirSync('dist', { recursive: true }); writeFileSync('dist/index.html', page('page')); console.log('Wrote dist/index.html');

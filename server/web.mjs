// Local web page. Only reachable from this computer, and only with the secret in the link.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { read, write } from './api.mjs';
import { page } from './page.mjs';

const token = randomBytes(24).toString('hex');
const good = t => typeof t === 'string' && t.length === token.length && timingSafeEqual(Buffer.from(t), Buffer.from(token));
let url;

export function startWeb() {
  return (url ||= new Promise((ok, fail) => {
    const srv = createServer(async (q, r) => {
      const send = (code, type, body) => { r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff' }); r.end(body); };
      try {
        const port = srv.address().port, u = new URL(q.url, 'http://x');
        if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(q.headers.host)) return send(403, 'text/plain', 'Forbidden');
        if (q.method === 'GET' && u.pathname === '/') return good(u.searchParams.get('t')) ? send(200, 'text/html; charset=utf-8', page('web', token)) : send(403, 'text/plain', 'Open Gitly again to get a fresh link.');
        if (q.method !== 'POST' || u.pathname !== '/api') return send(404, 'text/plain', 'Not found');
        if (!good(q.headers['x-gitly'])) return send(403, 'text/plain', 'Forbidden');
        let body = ''; for await (const c of q) { body += c; if (body.length > 5e6) return send(413, 'text/plain', 'Too large'); }
        const { kind, op, args } = JSON.parse(body);
        try { send(200, 'application/json', JSON.stringify(await (kind === 'write' ? write : read)(op, args))); }
        catch (e) { send(422, 'application/json', JSON.stringify({ error: e.message })); }
      } catch { send(400, 'text/plain', 'Bad request'); }
    });
    const ready = () => ok(`http://127.0.0.1:${srv.address().port}/?t=${token}`);
    srv.once('error', () => { srv.once('error', fail); srv.listen(0, '127.0.0.1', ready); });
    srv.listen(+(process.env.GITLY_PORT ?? 4923) || 0, '127.0.0.1', ready);
  }));
}
export function openBrowser(u) {
  const [c, a] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]];
  const p = spawn(c, a, { stdio: 'ignore', detached: true }); p.on('error', () => {}); p.unref();
}

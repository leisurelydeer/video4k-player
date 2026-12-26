import http from 'node:http';
import { URL } from 'node:url';
import plugin from '../dist/main.js';
function requestOnce(opts) {
  return new Promise((resolve, reject) => {
    const u = new URL(opts.url);
    const headers = Object.assign({}, opts.headers || {});
    if (opts.method === 'POST') headers['Content-Length'] = opts.body != null ? Buffer.byteLength(String(opts.body)) : 0;
    const req = http.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: opts.method || 'GET', headers, timeout: opts.timeout || 20000 }, (res) => {
      const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject);
    if (opts.body) req.write(String(opts.body)); req.end();
  });
}
globalThis.host = { http: { request: requestOnce }, error: (code, msg) => { const e = new Error(msg || code); e.code = code; return e; }, log: console.log, url: { resolve: (b, r) => new URL(r, b).toString() } };
const h = await plugin.home();
console.log('categories', h.categories.map(c => c.id + ':' + c.name).join(' | '));
for (const ref of ['rank:weight', 'rank:addtime', 'rank:stars']) {
  const c = await plugin.category({ categoryRef: ref, limit: 5 });
  console.log('category', ref, c.items.length, c.items.slice(0, 3).map(x => x.title).join(' / '), 'hasMore', c.hasMore);
}
const d = await plugin.detail({ id: '181655' });
console.log('detail lines', d.lines.map(l => ({ name: l.name, qualities: l.qualities, eps: l.episodes.length })));
const d2 = await plugin.detail({ id: '196920' });
console.log('detail2 lines', d2.lines.map(l => ({ name: l.name, qualities: l.qualities, eps: l.episodes.length })));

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
const logs = [];
globalThis.host = { http: { request: requestOnce }, error: (code, msg) => { const e = new Error(msg || code); e.code = code; return e; }, log: (m) => { logs.push(String(m)); console.log('[log]', m); }, url: { resolve: (b, r) => new URL(r, b).toString() } };
const panel = await plugin.filterPanel({});
for (const row of panel.rows) {
  console.log('row', row.type, row.name, row.items.length);
  for (const it of row.items) {
    if (!/^[A-Za-z0-9_-]{1,160}$/.test(it.id)) { console.error('BAD ID', row.type, it.id); process.exitCode = 1; }
  }
}
console.log('safe ids sample', panel.rows.map(r => r.type + ':' + r.items.slice(0, 3).map(x => x.id + '=' + x.name).join(',')).join(' | '));
const filtered = await plugin.category({ id: '__filter', filters: ['ch_21', 'sort_addtime', 'area_' + '5pel5pys', 'year_2026'], offset: 0 });
console.log('filtered items', filtered.items.length, filtered.items.slice(0, 3).map(x => x.title), 'hasMore', filtered.hasMore);
const noarea = await plugin.category({ id: '__filter', filters: ['ch_all', 'sort_stars', 'area_all', 'year_all'], offset: 0 });
console.log('filter all', noarea.items.length, noarea.items.slice(0, 3).map(x => x.title));
// Fake login attempt: verifies RSA+AES request body encryption against the live API.
logs.length = 0;
const d = await plugin.detail({ id: '181655', settings: { account: 'not-a-real-user@example.com', password: 'definitely-wrong-password' } });
console.log('detail after fake login', d.title, d.lines[0].qualities);
console.log('auth logs:', logs.filter(x => x.includes('登录')));

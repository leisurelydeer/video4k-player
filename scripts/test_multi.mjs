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
globalThis.host = { http: { request: requestOnce }, error: (code, msg) => { const e = new Error(msg || code); e.code = code; return e; }, log: () => {}, url: { resolve: (b, r) => new URL(r, b).toString() } };
const d = await plugin.detail({ id: '195170' });
console.log(d.title, d.year, d.lines.map(l => l.name + ':' + l.episodes.length));
for (const line of d.lines) console.log(line.name, line.episodes[0]);
const chosen = d.lines[d.lines.length - 1];
try {
  const p = await plugin.play({ episodeId: chosen.episodes[0].id });
  console.log('play', chosen.name, p.streams.map(s => s.name + ' ' + s.format + ' ' + s.url.slice(0, 70)));
} catch (e) { console.log('play err', e.code, e.message); }
const q = await plugin.search({ keyword: '药屋少女的呢喃', page: 1 });
console.log('search', q.items.slice(0, 3).map(x => x.id + ':' + x.title + ':' + x.remarks));

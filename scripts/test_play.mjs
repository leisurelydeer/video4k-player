import http from 'node:http';
import { URL } from 'node:url';
import plugin from '../dist/main.js';
function requestOnce(opts) {
  return new Promise((resolve, reject) => {
    const u = new URL(opts.url);
    const headers = Object.assign({}, opts.headers || {});
    if (opts.method === 'POST') headers['Content-Length'] = opts.body != null ? Buffer.byteLength(String(opts.body)) : 0;
    const req = http.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: opts.method || 'GET', headers, timeout: opts.timeout || 20000 }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (opts.body) req.write(String(opts.body));
    req.end();
  });
}
globalThis.host = { http: { request: requestOnce }, error: (code, msg) => { const e = new Error(msg || code); e.code = code; return e; }, log: console.log, url: { resolve: (b, r) => new URL(r, b).toString() } };
const detail = await plugin.detail({ id: '181655' });
console.log('lines', detail.lines.map(l => l.name + ':' + l.episodes.length));
const ep = detail.lines[0].episodes[0];
const res = await plugin.play({ episodeId: ep.id });
console.log('streams', res.streams.length, 'expiresAt', res.expiresAt);
for (const s of res.streams) console.log(JSON.stringify(s));
const first = res.streams[0];
const r = await new Promise((resolve, reject) => {
  const u = new URL(first.url);
  const headers = Object.assign({ Range: 'bytes=0-1023' }, first.headers || {});
  const req = http.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: 'GET', headers, timeout: 15000 }, (resp) => {
    const chunks = [];
    resp.on('data', (c) => chunks.push(c));
    resp.on('end', () => resolve({ status: resp.statusCode, headers: resp.headers, body: Buffer.concat(chunks) }));
  });
  req.on('error', reject); req.end();
});
console.log('media fetch', r.status, 'type', r.headers['content-type'], 'len', r.body.length);
console.log('body start', r.body.slice(0, 200).toString('utf8').replace(/\n/g, '\\n'));

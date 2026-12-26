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
const d = await plugin.detail({ id: '181655' });
const ep = d.lines[0].episodes[0];
for (let i = 0; i < 6; i++) {
  try {
    const p = await plugin.play({ episodeId: ep.id });
    console.log(i, p.streams.length, p.streams.map(s => s.name + ' | ' + s.format + ' | ' + s.url.slice(0, 110)).join(' ## '));
  } catch (e) { console.log(i, 'ERR', e.code, e.message); }
  await new Promise(r => setTimeout(r, 400));
}

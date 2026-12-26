import http from 'node:http';
import https from 'node:https';
import { URL } from 'node:url';
import plugin from '../dist/main.js';
function requestOnce(opts) {
  return new Promise((resolve, reject) => {
    const u = new URL(opts.url);
    const mod = u.protocol === 'https:' ? https : http;
    const headers = Object.assign({}, opts.headers || {});
    if (opts.method === 'POST') headers['Content-Length'] = opts.body != null ? Buffer.byteLength(String(opts.body)) : 0;
    const req = mod.request({ hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname + u.search, method: opts.method || 'GET', headers, timeout: opts.timeout || 20000, rejectUnauthorized: false }, (res) => {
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
globalThis.host = { http: { request: requestOnce }, error: (code, msg) => { const e = new Error(msg || code); e.code = code; return e; }, log: () => {}, url: { resolve: (b, r) => new URL(r, b).toString() } };
const ids = ['181655', '196725', '196920', '196801', '197051', '196863'];
const domainSet = new Set();
for (const id of ids) {
  try {
    const d = await plugin.detail({ id });
    const ep = d.lines[0].episodes[0];
    const p = await plugin.play({ episodeId: ep.id });
    console.log(id, d.title, 'streams', p.streams.length, p.streams.map(s => s.name + '/' + s.format + '/' + new URL(s.url).hostname).join(' | '));
    const s0 = p.streams[0];
    if (s0.format === 'hls') {
      const r = await requestOnce({ url: s0.url, method: 'GET', headers: s0.headers });
      console.log('  m3u8', r.status, r.body.split('\n').length, 'lines');
      for (const line of r.body.split('\n')) {
        if (line && !line.startsWith('#')) {
          try { const u = new URL(line, s0.url); domainSet.add(u.hostname); } catch (e) {}
        }
      }
    }
  } catch (e) { console.log(id, 'ERR', e.code, e.message); }
}
console.log('segment/playlist domains:', [...domainSet].sort().join('\n'));

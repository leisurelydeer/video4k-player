// Local end-to-end harness for the idj1 plugin. Emulates host.http.request with Node http(s).
import http from 'node:http';
import https from 'node:https';
import { URL } from 'node:url';
import plugin from '../dist/main.js';

function requestOnce(opts) {
  return new Promise((resolve, reject) => {
    const u = new URL(opts.url);
    const mod = u.protocol === 'https:' ? https : http;
    const headers = Object.assign({}, opts.headers || {});
    let body = opts.body;
    if (body !== undefined && body !== null && body !== '') headers['Content-Length'] = Buffer.byteLength(String(body));
    else if (opts.method === 'POST') headers['Content-Length'] = '0';
    const req = mod.request({
      protocol: u.protocol,
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: opts.method || 'GET',
      headers: headers,
      timeout: opts.timeout || 20000,
      rejectUnauthorized: false,
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, headers: res.headers, body: text, text: text });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (body !== undefined && body !== null && body !== '') req.write(String(body));
    req.end();
  });
}

globalThis.host = {
  http: { request: (opts) => requestOnce(opts) },
  error: (code, message) => { const e = new Error(message || code); e.code = code; return e; },
  log: (...a) => console.error('[host.log]', ...a),
  url: { resolve: (base, rel) => new URL(rel, base).toString() },
};

function assert(cond, msg) { if (!cond) { console.error('ASSERT FAIL:', msg); process.exitCode = 1; throw new Error(msg); } }

const home = await plugin.home({});
console.log('home categories', home.categories.length, home.categories.map(c => c.id + ':' + c.name).join(','));
console.log('home items', home.items.length, home.items[0]);
assert(home.categories.length === 8, '8 channels');
assert(home.items.length > 0, 'home items non-empty');

const cat = await plugin.category({ id: '20', page: 1 });
console.log('category 20', cat.items.length, 'hasMore', cat.hasMore, cat.items[0]?.title);
assert(cat.items.length === 24, 'category page size 24');
assert(cat.hasMore === true, 'category hasMore');

const panel = await plugin.filterPanel({});
console.log('filterPanel rows', panel.rows.map(r => r.type + ':' + r.items.length).join(', '));
assert(panel.rows.length >= 3, 'filterPanel rows');

const filtered = await plugin.category({ id: '__filter', filters: ['channel:20', 'sort:addtime', 'year:2026'], offset: 0 });
console.log('filtered', filtered.items.length, 'page', filtered.page, 'hasMore', filtered.hasMore, 'nextOffset', filtered.nextOffset);
assert(filtered.items.length > 0, 'filtered items');

const search = await plugin.search({ keyword: '仙逆', page: 1 });
console.log('search 仙逆', search.items.length, search.items.slice(0, 3).map(x => x.id + ':' + x.title));
assert(search.items.length >= 3, 'search 仙逆');

const detail = await plugin.detail({ id: '181655' });
console.log('detail', detail.title, 'year', detail.year, 'cover', (detail.cover || '').slice(0, 60));
console.log('detail lines', detail.lines.map(l => l.name + ':' + l.episodes.length).join(', '));
console.log('first ep', detail.lines[0].episodes[0]);
assert(detail.title === '仙逆', 'detail title');
assert(detail.lines[0].episodes.length > 100, 'detail episodes');

try {
  const played = await plugin.play({ episodeId: detail.lines[0].episodes[0].id });
  console.log('play streams', played.streams.length, played.streams.slice(0, 3).map(s => s.name + ' ' + s.format + ' ' + s.url.slice(0, 80)));
} catch (e) {
  console.log('play error (JX may be risk-controlled from this network):', e.code, e.message);
}
console.log('DONE');

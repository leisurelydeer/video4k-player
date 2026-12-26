// ===== 多多影视 ZJ4K / CO4K 4K 画质源（移植自 kun-5201/animerep-ios DduoSource.swift） =====
// 动漫共和国 /app 回退协议目前只给 1080P；这里用公开逆向项目里的两条 4K 线路：
//   ZJ4K：App 搜索/详情 → zijian token → protobuf 解码 → 4K HEVC HLS（主选，稳定、覆盖全）
//   CO4K：App 搜索/详情 → CO4K token → App decode → 4K HEVC HLS（备选，覆盖常缺集/可能失效）
// 详情页聚合成一条「多多 4K · 最佳源」线路：每集同时保存两条源 token，播放时按 ZJ4K → CO4K
// 顺序解码并验流，选第一个可播的，实现两条 4K 源自动优选。都不可用时原有 1080P 线路仍在。

const DDUO_QUALITY_NAME = '4K · HEVC（多多自动优选）';
const DDUO_PLAY_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function dduoNormTitle(s) {
  return String(s == null ? '' : s).toLowerCase()
    .replace(/[\s\u3000·・:：,，.。!！?？\-—_/\\()（）【】\[\]"'“”‘’]/g, '');
}
function dduoRandDigits(n) {
  let s = '';
  for (let i = 0; i < n; i++) s += String(Math.floor(Math.random() * 10));
  return s;
}
function dduoRandHex(n) {
  const chars = '0123456789abcdef';
  let s = '';
  for (let i = 0; i < n; i++) s += chars.charAt(Math.floor(Math.random() * 16));
  return s;
}

function dduoAppHeaders() {
  const timeMs = String(Date.now());
  const deviceId = dduoRandHex(32);
  const nonce = sha256HexUpper(deviceId).slice(0, 8) + dduoRandDigits(8);
  const plain = 'finger=' + DDUO_APP_FINGER + '&id=' + DDUO_APP_ID +
    '&nonce=' + nonce + '&sk=' + DDUO_APP_SK +
    '&time=' + timeMs + '&v=' + DDUO_APP_VER;
  const sign = sha256HexUpper(plain);
  return {
    'x-aid': DDUO_APP_ID,
    'x-ave': DDUO_APP_VER,
    'x-time': timeMs,
    'x-nonc': nonce,
    'x-sign': sign,
    'x-device-id': deviceId,
    'x-device-brand': 'unknown',
    'x-device-model': 'unknown',
    'x-update-id': 'embedded',
    'x-avn': DDUO_APP_VER_NAME,
    'Accept': 'application/json',
    'User-Agent': 'okhttp/4.12.0'
  };
}

function dduoHeader(res, name) {
  const hs = res && res.headers;
  const want = String(name).toLowerCase();
  if (!hs) return '';
  if (typeof hs.get === 'function') {
    const v = hs.get(name) || hs.get(want);
    if (v != null) return String(Array.isArray(v) ? v[0] : v);
  }
  if (Array.isArray(hs)) {
    for (let i = 0; i < hs.length; i++) {
      const p = hs[i];
      if (p && String(p[0]).toLowerCase() === want) return String(p[1]);
    }
    return '';
  }
  if (typeof hs === 'object') {
    for (const k in hs) {
      if (!Object.prototype.hasOwnProperty.call(hs, k)) continue;
      if (String(k).toLowerCase() === want) {
        const v = hs[k];
        return String(Array.isArray(v) ? v[0] : v);
      }
    }
  }
  return '';
}

function dduoRawBytes(res) {
  let b64 = res && res.bodyBase64 != null && res.bodyBase64 !== '' ? String(res.bodyBase64) : '';
  if (!b64 && res && res.responseType === 'arraybuffer' && typeof res.body === 'string') b64 = res.body;
  if (b64) {
    try { return b64Decode(b64); } catch (e) { }
  }
  const body = res ? res.body : '';
  if (body instanceof Uint8Array) return body;
  if (typeof body === 'string') return utf8Encode(body);
  return new Uint8Array(0);
}

async function dduoHttpGetJson(path, queryPairs) {
  const enc = [];
  for (let i = 0; i < queryPairs.length; i++) {
    enc.push(encodeURIComponent(String(queryPairs[i][0])) + '=' + encodeURIComponent(String(queryPairs[i][1])));
  }
  const qs = enc.length ? '?' + enc.join('&') : '';
  for (let bi = 0; bi < DDUO_APP_BASES.length; bi++) {
    const url = DDUO_APP_BASES[bi] + path + qs;
    let res;
    try {
      res = await host.http.request({
        url: url,
        method: 'GET',
        headers: dduoAppHeaders(),
        timeout: 9000,
        responseType: 'arrayBuffer'
      });
    } catch (e) {
      continue;
    }
    const status = res && res.status !== undefined ? Number(res.status) : 0;
    if (status < 200 || status >= 300) continue;
    const raw = dduoRawBytes(res);
    let jsonText = '';
    try {
      const keyIdxText = dduoHeader(res, 'mcg821-a').trim();
      if (keyIdxText !== '') {
        const idx = parseInt(keyIdxText, 10);
        if (!(idx >= 0 && idx < DDUO_APP_KEYS_HEX.length)) continue;
        if (raw.length <= 28) continue;
        const key = hexToBytes(DDUO_APP_KEYS_HEX[idx]);
        const iv = raw.subarray(0, 12);
        const ct = raw.subarray(12, raw.length - 16);
        const tag = raw.subarray(raw.length - 16);
        const pt = aesGcmDecrypt(key, iv, ct, tag);
        jsonText = utf8Decode(pt);
      } else {
        jsonText = utf8Decode(raw);
      }
    } catch (e) {
      continue;
    }
    try {
      return JSON.parse(jsonText);
    } catch (e) {
      continue;
    }
  }
  return null;
}

function dduoDataItems(j) {
  if (!j) return [];
  const data = j.data;
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') return [data];
  return [];
}
function dduoCode(j) {
  if (!j) return null;
  const c = j.code;
  if (typeof c === 'number') return c;
  if (typeof c === 'string') return parseInt(c, 10);
  return null;
}
function dduoEpNum(name) {
  const s = String(name || '');
  let m = /第\s*(\d+)\s*[集话期]/.exec(s);
  if (m) return parseInt(m[1], 10);
  m = /^\s*(\d+)\s*$/.exec(s.trim());
  if (m) return parseInt(m[1], 10);
  m = /^\s*(\d+)\s*[集话期]/.exec(s.trim());
  if (m) return parseInt(m[1], 10);
  return 0;
}
function dduoParseEpisodes(group, requireZijian) {
  const out = [];
  const parts = String(group || '').split('#');
  for (let i = 0; i < parts.length; i++) {
    const s = parts[i];
    const d = s.indexOf('$');
    if (d <= 0) continue;
    const name = s.slice(0, d).trim();
    const token = s.slice(d + 1).trim();
    if (!token) continue;
    if (requireZijian && token.indexOf('zijian_') !== 0) continue;
    out.push({ name: name, token: token });
  }
  return out;
}

// 并行拉取候选片条目的详情，汇总两条 4K 源的可用剧集。
// 返回 { zj: {vodId, eps}|null, co: {vodId, eps}|null }；无匹配返回 null。
async function dduoFindSources(title, year, expectedCount) {
  const want = dduoNormTitle(title);
  if (!want) return null;
  // 持久缓存多多搜索结果（命中缓存可减少约 0.6–1.2 秒网络请求，auth_key 只缓存 token 不缓存解码直链）。
  const cacheKey = 'dduo_find_v1_' + want + '_' + String(year || '');
  let cached = null;
  try {
    if (host.storage && typeof host.storage.get === 'function') {
      const raw = host.storage.get(cacheKey);
      if (raw) {
        const obj = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (obj && Date.now() - Number(obj.t || 0) < 6 * 3600 * 1000 && obj.sources) return obj.sources;
      }
    }
  } catch (e) { }
  const sj = await dduoHttpGetJson('/api.php/app/search/index', [['wd', title], ['page', '1'], ['limit', '10']]);
  const code = dduoCode(sj);
  if (code !== 1 && code !== 200) return null;
  const items = dduoDataItems(sj);
  const hits = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i] || {};
    const name = str(it.vod_name);
    if (!name) continue;
    const n = dduoNormTitle(name);
    const yearStr = str(it.vod_year).trim();
    const exact = n === want;
    if (!exact && n.indexOf(want) < 0 && want.indexOf(n) < 0) continue;
    let score = exact ? 100 : 50;
    if (year && yearStr && String(year) === yearStr) score += 20;
    else if (year && yearStr && String(year) !== yearStr) score -= 15;
    const remarks = str(it.vod_remarks);
    if (/已完结|完结/.test(remarks)) score += 40;
    else if (/集全|全集/.test(remarks)) score += 35;
    else if (/HD|TC|抢先|更新/.test(remarks)) score -= 15;
    if (it.vod_id == null) continue;
    hits.push({ id: String(it.vod_id), name: name, year: yearStr, score: score });
  }
  if (!hits.length) return null;
  hits.sort(function (a, b) { return b.score - a.score; });
  const candidates = hits.slice(0, 2);
  const details = await Promise.all(candidates.map(function (hit) {
    return dduoHttpGetJson('/api.php/app/vod/get_detail', [['vod_id', hit.id]]).catch(function () { return null; });
  }));
  let bestZ = null;
  let bestC = null;
  function scoreFor(eps) {
    if (!eps || !eps.length) return -1;
    if (!expectedCount) return eps.length;
    if (eps.length === expectedCount) return 1000000 + eps.length;
    if (eps.length > expectedCount) return 900000 + eps.length;
    return eps.length;
  }
  for (let i = 0; i < details.length; i++) {
    const dj = details[i];
    if ((dduoCode(dj) !== 1 && dduoCode(dj) !== 200)) continue;
    const item = dduoDataItems(dj)[0];
    if (!item) continue;
    const froms = String(item.vod_play_from || '').split('$$$');
    const urls = String(item.vod_play_url || '').split('$$$');
    const zi = froms.indexOf(DDUO_SOURCE_NAME);
    if (zi >= 0 && zi < urls.length) {
      const eps = dduoParseEpisodes(urls[zi], true);
      const sc = scoreFor(eps);
      if (sc >= 0 && (!bestZ || sc > bestZ.score)) bestZ = { vodId: candidates[i].id, eps: eps, score: sc };
    }
    const ci = froms.indexOf('CO4K');
    if (ci >= 0 && ci < urls.length) {
      const eps = dduoParseEpisodes(urls[ci], false);
      const sc = scoreFor(eps);
      if (sc >= 0 && (!bestC || sc > bestC.score)) bestC = { vodId: candidates[i].id, eps: eps, score: sc };
    }
  }
  const result = (bestZ || bestC) ? { zj: bestZ, co: bestC } : null;
  if (result) {
    try {
      if (host.storage && typeof host.storage.set === 'function') host.storage.set(cacheKey, JSON.stringify({ t: Date.now(), sources: result }));
    } catch (e) { }
  }
  return result;
}

function dduoPickForIndex(eps, partNames, index) {
  if (!eps || !eps.length) return null;
  if (partNames && partNames.length === eps.length) {
    const byPos = eps[index];
    if (byPos) return byPos;
  }
  const wantNum = index + 1;
  for (let i = 0; i < eps.length; i++) {
    if (dduoEpNum(eps[i].name) === wantNum) return eps[i];
  }
  return null;
}

function dduoEncodeEpisodeId(tokens) {
  // tokens: [ {s:'zj'|'co', t:'token'} ... ]（按优先级排好）
  return 'dd2.' + b64UrlEncode(utf8Encode(JSON.stringify(tokens)));
}
function dduoDecodeEpisodeId(raw) {
  const s = String(raw || '');
  if (s.indexOf('dd2.') !== 0) return null;
  const rest = s.slice(4);
  const dot = rest.indexOf('.');
  const b64 = dot >= 0 ? rest.slice(0, dot) : rest;
  try {
    const j = JSON.parse(utf8Decode(b64UrlDecode(b64)));
    if (!Array.isArray(j)) return null;
    const out = [];
    for (let i = 0; i < j.length; i++) {
      const x = j[i] || {};
      if ((x.s === 'zj' || x.s === 'co') && x.t) out.push({ s: x.s, t: String(x.t) });
    }
    return out.length ? out : null;
  } catch (e) {
    return null;
  }
}

function dduoVarint(v) {
  const out = [];
  let n = typeof v === 'bigint' ? v : BigInt(v);
  while (true) {
    let b = Number(n & 0x7fn);
    n >>= 7n;
    if (n > 0n) b |= 0x80;
    out.push(b);
    if (n === 0n) break;
  }
  return out;
}
function dduoLenField(num, bytes) {
  const out = [(num << 3) | 2];
  const ln = dduoVarint(bytes.length);
  for (let i = 0; i < ln.length; i++) out.push(ln[i]);
  for (let i = 0; i < bytes.length; i++) out.push(bytes[i]);
  return out;
}
function dduoVarintField(num, value) {
  const out = [(num << 3) | 0];
  const v = dduoVarint(value);
  for (let i = 0; i < v.length; i++) out.push(v[i]);
  return out;
}
function dduoBuildDecodeRequest(token, timeMs) {
  const signPlain = 'finger=' + DDUO_WEB_FINGER + '&id=com.web.player&nonce=' + DDUO_WEB_NONCE +
    '&sk=' + DDUO_WEB_SK + '&time=' + timeMs + '&v=1';
  const sign = sha256HexUpper(signPlain);
  let out = [];
  const push = function (arr) { for (let i = 0; i < arr.length; i++) out.push(arr[i]); };
  push(dduoLenField(1, utf8Encode(token)));
  push(dduoLenField(2, utf8Encode(DDUO_SOURCE_NAME)));
  push(dduoVarintField(3, BigInt(timeMs)));
  push(dduoLenField(4, utf8Encode(DDUO_WEB_NONCE)));
  push(dduoLenField(5, utf8Encode(sign)));
  push(dduoLenField(6, utf8Encode('com.web.player')));
  push(dduoVarintField(7, 1n));
  return new Uint8Array(out);
}

function dduoReadProto(data) {
  let i = 0;
  let code = null;
  let url = '';
  function readVarint() {
    let val = 0n;
    let shift = 0n;
    while (i < data.length) {
      const b = data[i++];
      val |= BigInt(b & 0x7f) << shift;
      if (!(b & 0x80)) return val;
      shift += 7n;
      if (shift >= 64n) return null;
    }
    return null;
  }
  while (i < data.length) {
    const key = readVarint();
    if (key === null) return null;
    const num = Number(key >> 3n);
    const wire = Number(key & 7n);
    if (wire === 0) {
      const val = readVarint();
      if (val === null) return null;
      if (num === 1) code = val;
    } else if (wire === 2) {
      const ln = readVarint();
      if (ln === null || ln > BigInt(data.length - i)) return null;
      const end = i + Number(ln);
      if (num === 3) {
        try { url = utf8Decode(data.subarray(i, end)); } catch (e) { return null; }
      }
      i = end;
    } else {
      return null;
    }
  }
  if (code !== 1n || !url || !/^https?:\/\//i.test(url)) return null;
  return url;
}

// ZJ4K：POST protobuf → m3u8 URL
async function dduoDecodeZj(token) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const timeMs = Date.now();
    const body = dduoBuildDecodeRequest(token, timeMs);
    let res;
    try {
      res = await host.http.request({
        url: DDUO_DECODE_BASE + '/api.php/web/decode/url',
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-protobuf',
          'web-sign': DDUO_WEB_SIGN,
          'X-Client': DDUO_X_CLIENT
        },
        bodyBase64: b64Encode(body),
        timeout: 9000,
        responseType: 'arrayBuffer'
      });
    } catch (e) {
      res = null;
    }
    if (res) {
      const status = res.status !== undefined ? Number(res.status) : 0;
      if (status >= 200 && status < 300) {
        const raw = dduoRawBytes(res);
        try {
          const url = dduoReadProto(raw);
          if (url) return url;
        } catch (e) { }
      }
    }
  }
  return '';
}

// CO4K：GET /api.php/app/decode/url/?url=token&vodFrom=CO4K&_t=ms → data 直链
async function dduoDecodeCo(token) {
  const j = await dduoHttpGetJson('/api.php/app/decode/url/', [
    ['url', token],
    ['vodFrom', 'CO4K'],
    ['_t', String(Date.now())]
  ]);
  if (dduoCode(j) !== 1) return '';
  const url = j && typeof j.data === 'string' ? j.data : '';
  return /^https?:\/\//i.test(url) ? url : '';
}

let DDUO_LAST_REASON = '';
// Validate HLS: fetch playlist with manual redirects (max 4), verify #EXTM3U, then first segment 1KB.
function dduoAbsUrl(base, loc) {
  if (/^https?:\/\//i.test(loc)) return loc;
  const m = /^(https?:\/\/[^\/]+)/i.exec(String(base || ''));
  const origin = m ? m[1] : '';
  if (loc.charAt(0) === '/') return origin + loc;
  return String(base || '').replace(/\/[^\/]*$/, '/') + loc;
}
async function dduoGetFollow(url, headers, timeout) {
  let u = url;
  for (let hop = 0; hop < 4; hop++) {
    const r = await host.http.request({
      url: u,
      method: 'GET',
      headers: headers,
      timeout: timeout || 6500,
      responseType: 'arrayBuffer'
    });
    const st = r && r.status !== undefined ? Number(r.status) : 0;
    if (st >= 300 && st < 400) {
      const loc = dduoHeader(r, 'location');
      if (!loc) return r;
      u = dduoAbsUrl(u, loc);
      continue;
    }
    return r;
  }
  return null;
}
async function dduoStreamAlive(url) {
  try {
    const r = await dduoGetFollow(url, { 'User-Agent': DDUO_PLAY_UA, 'Accept': '*/*' }, 6500);
    const status = r && r.status !== undefined ? Number(r.status) : 0;
    if (!r || status < 200 || status >= 300) { DDUO_LAST_REASON = 'manifest-http-' + status; return false; }
    const raw = dduoRawBytes(r);
    const txt = utf8Decode(raw);
    if (txt.indexOf('#EXTM3U') < 0) { DDUO_LAST_REASON = 'manifest-not-m3u8-' + raw.length; return false; }
    const lines = txt.split(/\r?\n/);
    let seg = '';
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l && l.charAt(0) !== '#' && /^https?:\/\//i.test(l)) { seg = l; break; }
    }
    if (!seg) return true;
    const sr = await dduoGetFollow(seg, { 'User-Agent': DDUO_PLAY_UA, 'Range': 'bytes=0-1023', 'Accept': '*/*' }, 6500);
    const st = sr && sr.status !== undefined ? Number(sr.status) : 0;
    if (!sr || st < 200 || st >= 300) { DDUO_LAST_REASON = 'seg-http-' + st; return false; }
    const sb = dduoRawBytes(sr);
    if (sb.length <= 0) { DDUO_LAST_REASON = 'seg-empty'; return false; }
    DDUO_LAST_REASON = 'ok';
    return true;
  } catch (e) {
    DDUO_LAST_REASON = 'exc-' + (e && e.message ? e.message : e);
    return false;
  }
}

async function dduoBuildLine(title, year, expectedCount, partNames) {
  try {
    const sources = await dduoFindSources(title, year, expectedCount);
    if (!sources || (!sources.zj && !sources.co)) return null;
    const zjEps = sources.zj ? sources.zj.eps : [];
    const coEps = sources.co ? sources.co.eps : [];
    const count = (partNames && partNames.length) ? partNames.length : Math.max(zjEps.length, coEps.length);
    const episodes = [];
    for (let i = 0; i < count; i++) {
      const tokens = [];
      const z = dduoPickForIndex(zjEps, partNames, i);
      if (z) tokens.push({ s: 'zj', t: z.token });
      const c = dduoPickForIndex(coEps, partNames, i);
      if (c) tokens.push({ s: 'co', t: c.token });
      if (!tokens.length) continue;
      const display = (partNames && partNames.length === count && partNames[i]) ? partNames[i]
        : ((z && z.name) || (c && c.name) || ('第' + (i + 1) + '集'));
      episodes.push({ id: dduoEncodeEpisodeId(tokens), name: display });
    }
    if (!episodes.length) return null;
    let label = '多多 4K（ZJ4K）';
    if (sources.zj && sources.co) label = '多多 4K · 自动优选（ZJ4K+CO4K）';
    else if (sources.co) label = '多多 4K（CO4K）';

    return {
      name: label,
      qualities: [DDUO_QUALITY_NAME],
      episodes: episodes
    };
  } catch (e) {
    logLine('多多 4K 画质源探测失败：' + (e && e.message ? e.message : e));
    return null;
  }
}

async function dduoPlay(rawId) {
  const tokens = dduoDecodeEpisodeId(rawId);
  if (!tokens || !tokens.length) fail('E_PARSE', '非法多多 4K 播放 id');
  let last = null;
  const reasons = [];
  for (let i = 0; i < tokens.length; i++) {
    const item = tokens[i];
    let url = '';
    try {
      if (item.s === 'zj') url = await dduoDecodeZj(item.t);
      else if (item.s === 'co') url = await dduoDecodeCo(item.t);
    } catch (e) {
      last = e;
    }
    if (!url) { reasons.push(item.s + ':decode-empty'); continue; }
    DDUO_LAST_REASON = '';
    const alive = await dduoStreamAlive(url);
    if (!alive) { reasons.push(item.s + ':validate-' + DDUO_LAST_REASON); last = new Error('4K 流验流失败（' + item.s + '）'); continue; }
    const first = {
      name: DDUO_QUALITY_NAME,
      url: url,
      format: /\.m3u8(\?|$)/i.test(url) ? 'hls' : (/\.mp4/i.test(url) ? 'mp4' : 'hls'),
      headers: { 'User-Agent': DDUO_PLAY_UA }
    };
    return {
      streams: [first],
      url: first.url,
      format: first.format,
      headers: first.headers,
      expiresAt: Math.floor(Date.now() / 1000) + 600
    };
  }
  fail('E_PARSE', '多多 4K 解码/验流失败（' + reasons.join(';') + '；可切回 1080P 线路）');
}


// ===== Play resolver (mirrors the Lua parser returned by /app/video/play) =====

function regexFirst(pattern, text) {
  const m = String(text || '').match(pattern);
  return m && m.length > 1 ? m[1] : '';
}

function readLuaConstants(script) {
  const src = String(script || '');
  const c = {
    md5Key: regexFirst(/MD5_AES_KEY\s*=\s*"([^"]+)"/, src),
    md5Iv: regexFirst(/MD5_AES_IV\s*=\s*"([^"]+)"/, src),
    endpoint: regexFirst(/API_ENDPOINT\s*=\s*"([^"]+)"/, src),
    authKey: regexFirst(/API_AUTH_CONFIG\s*=\s*\{[^}]*?KEY\s*=\s*"([^"]+)"/, src),
    hKey: regexFirst(/API_HEADER_AUTH\s*=\s*\{[^}]*?KEY\s*=\s*"([^"]+)"/, src),
    extraKey: regexFirst(/EXTRA_KEY\s*=\s*"([^"]+)"/, src),
    probeKey: regexFirst(/PROBE_KEY\s*=\s*"([^"]+)"/, src),
    checkKey: regexFirst(/CHECK_KEY\s*=\s*"([^"]+)"/, src),
    authHeader: regexFirst(/(?:^|[^A-Z_])HEADER\s*=\s*"([^"]+)"/, src),
    extraHeader: regexFirst(/EXTRA_HEADER\s*=\s*"([^"]+)"/, src),
    probeHeader: regexFirst(/PROBE_HEADER\s*=\s*"([^"]+)"/, src),
    checkHeader: regexFirst(/CHECK_HEADER\s*=\s*"([^"]+)"/, src)
  };
  if (!c.md5Key || !c.md5Iv || !c.endpoint || !c.authKey || !c.hKey || !c.extraKey ||
      !c.probeKey || !c.checkKey || !c.authHeader || !c.extraHeader || !c.probeHeader || !c.checkHeader) {
    fail('E_PARSE', '播放解析脚本缺少必要常量（可能上游已改版）');
  }
  return c;
}

function decryptUrlField(value, md5Key, md5Iv) {
  const raw = String(value || '');
  if (!raw) return '';
  try {
    const ct = b64Decode(raw);
    const plain = aesCbcDecrypt(utf8Encode(md5Iv), utf8Encode(md5Key), ct);
    const text = utf8Decode(plain);
    return text || raw;
  } catch (e) {
    return raw;
  }
}

function rewritePlayUrl(url) {
  let u = String(url || '');
  // Same rewrites as URL_REWRITE_RULES in the upstream Lua parser + app fallback list.
  u = u.replace(/play\.ddmm\.hzhcbkj\.cn/g, 'm3bkbfdm.hzhcbkj.cn');
  u = u.replace(/new\.ddmm\.hzhcbkj\.cn/g, 'm3bkbfdm.hzhcbkj.cn');
  u = u.replace(/bdmov\.a\.yximgs\.com/g, 'static.yximgs.com');
  u = u.replace(/hwmov6\.a\.yximgs\.com/g, 'v4-kling.kechuangai.com');
  u = u.replace(/v[123]-ad\.video\.yximgs\.com/g, 'v1-ad.video.yximgs.com');
  u = u.replace(/sns-video-default\.xhscdn\.com/g, 'sns-video-bd.xhscdn.com');
  return u;
}

function mediaFormat(url) {
  const lower = String(url || '').toLowerCase();
  if (lower.indexOf('sns-music.xhscdn.com') >= 0) return 'mp4';
  if (lower.indexOf('.mp4') >= 0) return 'mp4';
  if (lower.indexOf('.m3u8') >= 0) return 'hls';
  if (lower.indexOf('.flv') >= 0) return 'flv';
  return 'multi';
}

function qualityRankOf(item) {
  const text = ((item && item.desc) || '') + ' ' + ((item && item.title) || '');
  const lower = text.toLowerCase();
  const table = [
    ['2160', 2160], ['4k', 2160], ['2k', 1440], ['1440', 1440],
    ['1080', 1080], ['720', 720], ['540', 540], ['480', 480], ['360', 360]
  ];
  for (let i = 0; i < table.length; i++) {
    if (lower.indexOf(table[i][0]) >= 0) return table[i][1];
  }
  const h = toInt(item && item.height, 0);
  const w = toInt(item && item.width, 0);
  return Math.max(h, w);
}

function isAvcCodec(codec) {
  const c = String(codec || '').toLowerCase();
  return c.indexOf('avc') >= 0 || c.indexOf('h264') >= 0 || c.indexOf('h.264') >= 0 || c.indexOf('x264') >= 0;
}
function isHevcCodec(codec) {
  const c = String(codec || '').toLowerCase();
  return c.indexOf('hevc') >= 0 || c.indexOf('hev') >= 0 || c.indexOf('h265') >= 0 || c.indexOf('h.265') >= 0 || c.indexOf('x265') >= 0;
}

function buildClientHeader(encMd5, authParam, key, binds, expireSeconds) {
  const nonce = randomString(20);
  const seed = ['/', encMd5, authParam];
  let expireAt = null;
  if (expireSeconds) {
    expireAt = Math.floor(Date.now() / 1000) + expireSeconds;
    seed.push(String(expireAt));
  }
  for (let i = 0; i < (binds || []).length; i++) seed.push(binds[i]);
  seed.push(nonce);
  seed.push(key);
  const digest = md5Hex(seed.join('|'));
  if (expireAt !== null) return 'v1:' + expireAt + ':' + nonce + ':' + digest;
  return 'v1:' + nonce + ':' + digest;
}

async function resolvePlaySource(source) {
  const srcObj = source || {};
  const rawUrl = str(srcObj.url);
  if (!rawUrl) fail('E_PARSE', '播放源缺少 url');
  if (/^https?:\/\//i.test(rawUrl)) {
    return [{ url: rawUrl, name: '默认', format: mediaFormat(rawUrl), headers: {} }];
  }
  const script = str(srcObj.parse);
  if (!script) fail('E_PARSE', '播放源缺少 parse 解析脚本');
  const c = readLuaConstants(script);

  const md5Source = rawUrl.indexOf('new-') === 0 ? rawUrl.slice(4) : rawUrl;
  const prefix = ('0000' + Math.floor(Math.random() * 10000)).slice(-4);
  const scrambled = md5Source.toLowerCase().split('').reverse().join('');
  const guard = md5Hex(prefix + ':' + scrambled + ':' + c.md5Key + ':' + c.md5Iv).slice(0, 2);
  const wrapped = scrambled.slice(0, 16) + guard + scrambled.slice(16);
  const toEncrypt = prefix + '-' + wrapped;
  const encMd5 = b64Encode(aesCbcEncrypt(utf8Encode(c.md5Key), utf8Encode(c.md5Iv), utf8Encode(toEncrypt)));

  const now = Math.floor(Date.now() / 1000);
  const expireAt = now + 600;
  const rand = randomString(16);
  const signDigest = md5Hex('/-' + expireAt + '-' + rand + '-0-' + c.authKey);
  const signValue = expireAt + '-' + rand + '-0-' + signDigest;
  const authParam = 'sign=' + signValue;

  const clientAuth = buildClientHeader(encMd5, authParam, c.hKey, [], 600);
  const clientExtra = buildClientHeader(encMd5, authParam, c.extraKey, [clientAuth], null);
  const clientCheck = buildClientHeader(encMd5, authParam, c.checkKey, [clientAuth, clientExtra], null);

  const endpoint = c.endpoint.split('?')[0];
  const url = endpoint + '?md5=' + encodeURIComponent(encMd5) + '&' + authParam;
  const headers = {
    'Accept': '*/*'
  };
  headers[c.authHeader] = clientAuth;
  headers[c.extraHeader] = clientExtra;
  headers[c.probeHeader] = c.probeKey;
  headers[c.checkHeader] = clientCheck;

  let res;
  try {
    res = await host.http.request({ url: url, method: 'GET', headers: headers, timeout: 12000 });
  } catch (e) {
    fail('E_NETWORK', '请求播放解析接口失败：' + (e && e.message ? e.message : e));
  }
  const status = res && res.status !== undefined ? Number(res.status) : 200;
  if (status >= 400) fail('E_HTTP', '播放解析接口 HTTP ' + status);
  const body = responseText(res);
  let jx;
  try { jx = JSON.parse(body); } catch (e) { fail('E_PARSE', '播放解析接口返回非 JSON'); }
  const code = Number(jx && jx.code);
  if (code !== 0) fail('E_PARSE', '播放解析失败：' + ((jx && jx.msg) || ('code=' + code)));
  const rows = (jx && jx.data && jx.data.playAddr) || [];
  if (!rows.length) {
    fail('E_PARSE', '播放解析返回空地址（playAddr=[]；可能被上游风控、失效或当前网络不可用）');
  }

  const collected = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] || {};
    if (!row.addr || !row.m3u8FileDomain) continue;
    const addr = decryptUrlField(row.addr, c.md5Key, c.md5Iv);
    const domain = decryptUrlField(row.m3u8FileDomain, c.md5Key, c.md5Iv);
    let playUrl = domain + addr;
    if (domain.indexOf('anixx.r2') >= 0 || addr.indexOf('anixx.r2') >= 0) {
      // anixx.r2 is the upstream guide/placeholder video, never a real episode.
      continue;
    }
    playUrl = rewritePlayUrl(playUrl);
    if (!/^https?:\/\//i.test(playUrl)) continue;
    if (playUrl.indexOf('104002e031m0qe7o84s0m6saf3o') >= 0) continue; // known guide clip
    const desc = str(row.desc).trim();
    const title = str(row.title).trim();
    const codec = str(row.vcodec).trim();
    let name = desc || title || '默认';
    if (codec && name.toUpperCase().indexOf(codec.toUpperCase()) < 0) name += ' · ' + codec;
    const fmt = mediaFormat(playUrl);
    const rank = qualityRankOf(row);
    collected.push({
      url: playUrl,
      name: name,
      format: fmt,
      headers: { 'User-Agent': '' },
      vcodec: codec,
      width: toInt(row.width, 0),
      height: toInt(row.height, 0),
      rank: rank
    });
  }
  if (!collected.length) fail('E_PARSE', '播放解析只返回了引导占位视频或无效地址（可能被上游风控或片源暂不可用）');

  // Deduplicate by URL, prefer H.264 at <=1080p as default for broad player compatibility.
  const uniq = [];
  const seen = {};
  for (let i = 0; i < collected.length; i++) {
    if (seen[collected[i].url]) continue;
    seen[collected[i].url] = 1;
    uniq.push(collected[i]);
  }
  function score(it) {
    const avc = isAvcCodec(it.vcodec);
    const hevc = isHevcCodec(it.vcodec);
    const codecScore = avc ? 2 : (hevc ? 0 : 1);
    let resScore = it.rank;
    if (resScore > 1080) resScore = 1080 - (resScore - 1080) * 0.01;
    return codecScore * 100000 + Math.round(resScore * 1000);
  }
  uniq.sort(function (a, b) { return score(b) - score(a); });
  return uniq.map(function (it) {
    return { name: it.name, url: it.url, format: it.format, headers: it.headers };
  });
}

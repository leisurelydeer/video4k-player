// ===== 巨量影视（api.juliang.live，MacCMS JSON）分类展示源 =====
// 只负责“展示页”的首页/分类/筛选：真实分类树（电影/电视剧/动漫/综艺/短剧…）+ 最新列表。
// 播放时仍优先走多多 ZJ4K/CO4K 4K 线路（dduoBuildLine），巨量自己的 HLS 直链作为 1080P 兜底。

const JL_API_BASE = 'https://api.juliang.live/api/provide/vod';
const JL_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

function jlResponseText(res) {
  if (!res) return '';
  if (typeof res.body === 'string') return res.body;
  if (res.body && res.body.byteLength !== undefined) {
    try { return utf8Decode(res.body); } catch (e) { }
  }
  if (res.text) return String(res.text);
  return '';
}

async function jlRequest(params) {
  const pairs = [];
  for (const k in params) {
    if (!Object.prototype.hasOwnProperty.call(params, k)) continue;
    const v = params[k];
    if (v === undefined || v === null || v === '') continue;
    pairs.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
  }
  const url = JL_API_BASE + (pairs.length ? '?' + pairs.join('&') : '');
  let res;
  try {
    res = await host.http.request({
      url: url,
      method: 'GET',
      headers: { 'Accept': 'application/json,text/plain,*/*', 'User-Agent': JL_UA },
      timeout: 12000
    });
  } catch (e) {
    fail('E_NETWORK', '请求巨量影视接口失败：' + (e && e.message ? e.message : e));
  }
  const status = res && res.status !== undefined ? Number(res.status) : 200;
  if (status < 200 || status >= 300) fail('E_HTTP', '巨量影视接口 HTTP ' + status);
  let data;
  try {
    // 巨量影视的 vod_id 是 18 位雪花号（> 2^53），直接 JSON.parse 会丢精度导致详情查不到。
    // 解析前把 vod_id 数字字面量转成字符串，保留原始 ID。
    const rawText = jlResponseText(res).replace(/"vod_id"\s*:\s*(\d+)/g, '"vod_id":"$1"');
    data = JSON.parse(rawText);
  } catch (e) { fail('E_PARSE', '巨量影视返回不是 JSON'); }
  if (!data || (data.code !== undefined && Number(data.code) !== 1)) {
    fail('E_API', '巨量影视接口错误：' + (data && (data.msg || data.message) ? (data.msg || data.message) : 'code=' + (data && data.code)));
  }
  return data;
}

function jlClassTree(classes) {
  const roots = [];
  const children = [];
  const list = Array.isArray(classes) ? classes : [];
  for (let i = 0; i < list.length; i++) {
    const c = list[i] || {};
    const id = str(c.type_id).trim();
    const name = cleanOneLine(c.type_name);
    if (!id || !name) continue;
    // 跳过伦理/擦边等不适合展示的细分类。
    if (/伦理|情色|福利|写真|擦边/.test(name)) continue;
    const pid = str(c.type_pid);
    if (!pid || pid === '0') roots.push({ typeId: id, name: name });
    else children.push({ typeId: id, name: name, parentId: pid });
  }
  if (!roots.length) {
    const fallback = [
      { type_id: '1', type_name: '电影' }, { type_id: '2', type_name: '电视剧' },
      { type_id: '3', type_name: '动漫' }, { type_id: '4', type_name: '综艺' },
      { type_id: '5', type_name: '短剧' }
    ];
    for (let i = 0; i < fallback.length; i++) roots.push({ typeId: fallback[i].type_id, name: fallback[i].type_name });
  }
  return { roots: roots.slice(0, 8), children: children };
}

function jlRootClasses(classes) {
  return jlClassTree(classes).roots;
}

function jlMapRow(row) {
  if (!row) return null;
  const vid = str(row.vod_id).trim();
  if (!vid) return null;
  const out = {
    id: 'jl.' + vid,
    name: cleanOneLine(row.vod_name || row.title || ''),
    pic: str(row.vod_pic),
    year: str(row.vod_year),
    area: str(row.vod_area),
    type: str(row.type_name || row.vod_class),
    continu: cleanOneLine(row.vod_remarks)
  };
  const total = toInt(row.vod_total, 0);
  if (total > 0) out.total = total;
  return out;
}

function jlMapRows(rows) {
  const out = [];
  const list = Array.isArray(rows) ? rows : [];
  for (let i = 0; i < list.length; i++) {
    const m = jlMapRow(list[i]);
    if (m) out.push(m);
  }
  return out;
}

async function jlHomeData() {
  // ac=list 同时返回 class 分类树与首页 20 条列表，一次请求即可，避免首页 5 秒超时。
  const d = await jlRequest({ ac: 'list' });
  return { classes: jlRootClasses(d.class || d.classes || []), rows: jlMapRows(d.list || []) };
}

async function jlHomeItems() {
  const d = await jlRequest({ ac: 'list' });
  return jlMapRows(d.list || []);
}

async function jlCategory(typeId, page, opts) {
  const pg = Math.max(1, toInt(page, 1));
  const params = { ac: 'videolist', t: typeId, pg: pg };
  const o = opts || {};
  if (o.year) params.year = String(o.year);
  const d = await jlRequest(params);
  const rawRows = Array.isArray(d.list) ? d.list.slice() : [];
  if (o.sort === 'stars') {
    rawRows.sort(function (a, b) { return Number(b && b.vod_score || 0) - Number(a && a.vod_score || 0); });
  }
  const rows = jlMapRows(rawRows);
  const total = toInt(d.total, 0);
  return {
    rows: rows,
    total: total,
    page: pg,
    hasMore: rows.length > 0 && (total > 0 ? pg * 20 < total : rows.length >= 20)
  };
}

async function jlSearch(keyword, page) {
  const pg = Math.max(1, toInt(page, 1));
  const d = await jlRequest({ ac: 'videolist', wd: keyword, pg: pg });
  const rows = jlMapRows(d.list || []);
  const total = toInt(d.total, 0);
  return {
    rows: rows,
    total: total,
    page: pg,
    hasMore: rows.length > 0 && (total > 0 ? pg * 20 < total : rows.length >= 20)
  };
}

function jlParseGroup(group) {
  const out = [];
  const parts = String(group || '').split('#');
  for (let i = 0; i < parts.length; i++) {
    const s = parts[i].trim();
    if (!s) continue;
    const d = s.indexOf('$');
    const name = d > 0 ? s.slice(0, d).trim() : ('第' + (i + 1) + '集');
    const url = d >= 0 ? s.slice(d + 1).trim() : s;
    if (!url) continue;
    out.push({ name: name, url: url });
  }
  return out;
}

async function jlDetail(vodId) {
  const d = await jlRequest({ ac: 'videolist', ids: String(vodId) });
  const list = Array.isArray(d.list) ? d.list : [];
  if (!list.length) fail('E_NOT_FOUND', '巨量影视没有这个条目');
  const row = list[0] || {};
  const froms = str(row.vod_play_from).split('$$$');
  const urls = str(row.vod_play_url).split('$$$');
  const groups = [];
  for (let i = 0; i < urls.length; i++) {
    const eps = jlParseGroup(urls[i]);
    if (!eps.length) continue;
    groups.push({ index: i, from: cleanOneLine(froms[i] || ('线路' + (i + 1))), episodes: eps });
  }
  let best = null;
  for (let i = 0; i < groups.length; i++) {
    if (groups[i].from === 'jlm3u8') { best = groups[i]; break; }
  }
  if (!best) {
    for (let i = 0; i < groups.length; i++) {
      let hasM3u8 = false;
      for (let j = 0; j < groups[i].episodes.length; j++) {
        if (/\.m3u8(\?|$)/i.test(groups[i].episodes[j].url)) { hasM3u8 = true; break; }
      }
      if (hasM3u8) { best = groups[i]; break; }
    }
  }
  if (!best && groups.length) best = groups[0];
  if (!best) fail('E_PARSE', '巨量影视详情里没有播放线路');
  return {
    vodId: str(row.vod_id),
    title: cleanOneLine(row.vod_name || row.title || ''),
    pic: str(row.vod_pic),
    year: str(row.vod_year),
    area: str(row.vod_area),
    typeName: str(row.type_name),
    content: cleanHtml(row.vod_content || row.vod_blurb || ''),
    remarks: cleanOneLine(row.vod_remarks),
    best: best,
    groups: groups
  };
}

function jlEncodeEpisodeId(vodId, epIndex) {
  return 'jl.' + String(vodId) + '.' + String(epIndex);
}
function jlDecodeEpisodeId(raw) {
  const s = String(raw || '');
  if (s.indexOf('jl.') !== 0) return null;
  const p = s.split('.');
  if (p.length < 3) return null;
  const vodId = p[1];
  const epIndex = parseInt(p[2], 10);
  if (!vodId || !(epIndex >= 0)) return null;
  return { vodId: vodId, epIndex: epIndex };
}

async function jlPlay(rawId) {
  const p = jlDecodeEpisodeId(rawId);
  if (!p) fail('E_PARSE', '非法巨量播放 id');
  const info = await jlDetail(p.vodId);
  const eps = info.best && info.best.episodes ? info.best.episodes : [];
  const ep = eps[p.epIndex];
  if (!ep || !ep.url) fail('E_NOT_FOUND', '巨量影视没有这一集');
  const url = ep.url;
  const format = /\.m3u8(\?|$)/i.test(url) ? 'hls' : (/\.mp4(\?|$)/i.test(url) ? 'mp4' : 'hls');
  const headers = { 'User-Agent': JL_UA };
  const first = { name: 'HLS · 直链', url: url, format: format, headers: headers };
  return {
    streams: [first],
    url: url,
    format: format,
    headers: headers,
    expiresAt: Math.floor(Date.now() / 1000) + 600
  };
}

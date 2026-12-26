// ===== 动漫共和国 idj1 在线内容源（首页/分类/筛选/搜索/详情/播放） =====

function encodeEpisode(vid, play, part) {
  return 'a1.' + encodeURIComponent(String(vid)) + '.' +
    b64UrlEncode(utf8Encode(String(play))) + '.' + b64UrlEncode(utf8Encode(String(part)));
}
function decodeEpisode(raw) {
  const s = String(raw || '');
  if (s.indexOf('a1.') === 0) {
    const p = s.split('.');
    if (p.length >= 4) {
      try {
        return {
          vid: decodeURIComponent(p[1]),
          play: utf8Decode(b64UrlDecode(p[2])),
          part: utf8Decode(b64UrlDecode(p.slice(3).join('.')))
        };
      } catch (e) { }
    }
  }
  if (s.indexOf('|') >= 0) {
    const p = s.split('|');
    if (p.length >= 3) return { vid: p[0], play: p[1], part: p.slice(2).join('|') };
  }
  return null;
}

async function fetchChannels() {
  const data = await apiData('/app/channel', { 'top-level': 'true' }, 'GET');
  return Array.isArray(data) ? data : [];
}

function channelFromRef(ref) {
  let s = String(ref == null ? '' : ref).trim();
  if (!s) return '';
  s = s.replace(/^channel:/, '').replace(/^ch:/, '');
  const m = s.match(/^(\d+)$/);
  return m ? m[1] : '';
}

function parseFilterTokens(filters) {
  const out = { channel: '', type: '', area: '', year: '', sort: 'weight' };
  const list = Array.isArray(filters) ? filters : [];
  for (let i = 0; i < list.length; i++) {
    const token = String(list[i] == null ? '' : list[i]).trim();
    if (!token) continue;
    // Safe option ids (FBZ requires ^[A-Za-z0-9_-]{1,160}$)
    if (token.indexOf('ch_') === 0 || token.indexOf('channel_') === 0) {
      const v = token.replace(/^(ch|channel)_/, '');
      out.channel = v === 'all' ? '' : v;
      continue;
    }
    if (token.indexOf('sort_') === 0) { out.sort = normalizeSort(token.slice(5)); continue; }
    if (token.indexOf('area_') === 0) {
      const v = token.slice(5);
      if (v && v !== 'all') {
        try { out.area = utf8Decode(b64UrlDecode(v)); } catch (e) { out.area = v; }
      }
      continue;
    }
    if (token.indexOf('year_') === 0) {
      const v = token.slice(5);
      out.year = v === 'all' ? '' : v;
      continue;
    }
    if (token.indexOf('type_') === 0) {
      const v = token.slice(5);
      if (v && v !== 'all') {
        try { out.type = utf8Decode(b64UrlDecode(v)); } catch (e) { out.type = v; }
      }
      continue;
    }
    // legacy colon syntax (kept for old saved filters)
    const idx = token.indexOf(':');
    if (idx <= 0) continue;
    const k = token.slice(0, idx).toLowerCase();
    const v = token.slice(idx + 1).trim();
    if (k === 'channel' || k === 'ch') out.channel = v === 'all' ? '' : channelFromRef(v);
    else if (k === 'type') out.type = v;
    else if (k === 'area') out.area = v;
    else if (k === 'year') out.year = v;
    else if (k === 'sort') out.sort = normalizeSort(v);
  }
  return out;
}

function mapVideoListResult(data, page, limit, offset) {
  const d = data || {};
  const items = mapItems(d.items || d.list || []);
  const total = toInt(d.total, items.length);
  let resultItems = items;
  let nextOffset;
  if (typeof offset === 'number') {
    const skip = offset % limit;
    resultItems = skip ? items.slice(skip) : items;
    nextOffset = offset + resultItems.length;
    return {
      items: resultItems,
      page: page,
      hasMore: resultItems.length > 0 && nextOffset < total,
      nextOffset: nextOffset
    };
  }
  return {
    items: resultItems,
    page: page,
    hasMore: resultItems.length > 0 && page * limit < total
  };
}

function refreshPanelData(channels) {
  const areaMap = {};
  const yearMap = {};
  const areas = [];
  const years = [];
  for (let i = 0; i < channels.length; i++) {
    const c = channels[i] || {};
    const ca = Array.isArray(c.areas) ? c.areas : [];
    for (let j = 0; j < ca.length; j++) {
      const v = String(ca[j] == null ? '' : ca[j]).trim();
      if (v && !areaMap[v]) { areaMap[v] = 1; areas.push(v); }
    }
    const cy = Array.isArray(c.years) ? c.years : [];
    for (let j = 0; j < cy.length; j++) {
      const v = String(cy[j] == null ? '' : cy[j]).trim();
      if (v && !yearMap[v]) { yearMap[v] = 1; years.push(v); }
    }
  }
  years.sort(function (a, b) { return Number(b) - Number(a); });
  return { areas: areas, years: years };
}

async function probeQualities(vid, playCode, firstPart) {
  const names = [];
  const seen = {};
  try {
    const data = await apiData('/app/video/play', { id: vid, play: playCode, part: firstPart }, 'POST');
    const sources = Array.isArray(data) ? data : (data ? [data] : []);
    for (let i = 0; i < sources.length; i++) {
      try {
        const streams = await resolvePlaySource(sources[i]);
        for (let j = 0; j < streams.length; j++) {
          const name = str(streams[j] && streams[j].name).trim();
          if (name && !seen[name]) { seen[name] = 1; names.push(name); }
        }
      } catch (e) { }
    }
  } catch (e) {
    logLine('动漫共和国清晰度探测失败：' + (e && e.message ? e.message : e));
  }
  return names;
}

async function detailAnimerep(id) {

    if (!/^\d+$/.test(id)) fail('E_PARSE', '非法视频 id');
    const data = await apiData('/app/video/detail', { id: id }, 'GET');
    if (!data || !data.id) fail('E_PARSE', '没有找到这部动漫');
    const vid = String(data.id);
    const lines = [];
    const parts = Array.isArray(data.parts) ? data.parts : [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i] || {};
      const playCode = str(p.play).trim();
      const eps = Array.isArray(p.part) ? p.part : [];
      if (!playCode || !eps.length) continue;
      const lineName = cleanOneLine(p.play_zh) || playCode;
      const episodes = [];
      for (let j = 0; j < eps.length; j++) {
        const epName = str(eps[j]).trim();
        if (!epName) continue;
        episodes.push({ id: encodeEpisode(vid, playCode, epName), name: epName });
      }
      if (episodes.length) {
        const qualities = await probeQualities(vid, playCode, episodes[0].name);
        lines.push({ name: '动漫共和国（源A） · ' + lineName, qualities: qualities, episodes: episodes });
      }
    }
    if (!lines.length) fail('E_PARSE', '详情里没有可播放的分集');
    const title = cleanOneLine(data.name || data.title || '');
    const desc = cleanHtml(data.content);
    // 动漫共和国旧条目：补充巨量同名 HLS 直链线路，使旧入口详情同样具备多来源切换。
    try {
      const jlR = await jlSearch(title, 1);
      const wantJ = jlNormTitle(title);
      const hitJ = (jlR.rows || []).find(function (r) { return jlNormTitle(r.title || r.name) === wantJ; });
      if (hitJ && String(hitJ.id).indexOf('jl.') === 0) {
        const jInfo = await jlDetail(String(hitJ.id).slice(3));
        const jEps = (jInfo.best && jInfo.best.episodes ? jInfo.best.episodes : []).map(function (e, idx) {
          return { id: jlEncodeEpisodeId(jInfo.vodId, idx), name: e.name };
        });
        if (jEps.length) lines.push({ name: '巨量 直链（源B）', qualities: ['HLS · 默认'], episodes: jEps });
      }
    } catch (e) { logLine('附加巨量线路失败：' + (e && e.message ? e.message : e)); }
    // 多多 ZJ4K 真 4K 补充线路（逆向仓库的 QualitySources/DduoSource 链路）。
    // 失败时只记日志，不影响原有 1080P 线路。
    try {
      const primaryNames = lines[0] && lines[0].episodes ? lines[0].episodes.map(function (e) { return e.name; }) : [];
      const expectedCount = toInt(data.total, primaryNames.length);
      const dduoLine = await dduoBuildLine(title, data.year ? String(data.year) : '', expectedCount, primaryNames);
      if (dduoLine) lines.unshift(dduoLine);
    } catch (e) {
      logLine('多多 4K 画质源附加失败：' + (e && e.message ? e.message : e));
    }
    // Also expose a flat episodes[] for the documentation-style shortdrama schema;
    // current idj1 video clients use lines[] above.
    attachEpisodeNumbers(lines);
  const flatEpisodes = [];
    let epNumber = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (let j = 0; j < line.episodes.length; j++) {
        epNumber++;
        const ep = line.episodes[j];
        flatEpisodes.push({
          id: ep.id,
          number: epNumber,
          title: lines.length > 1 ? line.name + ' · ' + ep.name : ep.name,
          name: ep.name
        });
      }
    }
    const result = {
      id: vid,
      title: title,
      cover: data.pic ? String(data.pic) : '',
      desc: desc,
      overview: desc,
      lines: lines,
      episodes: flatEpisodes
    };
    if (data.year) result.year = String(data.year);
    if (data.area) result.area = String(data.area);
    if (data.type) result.genres = String(data.type).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    if (data.total) result.totalEps = toInt(data.total, 0);
    if (data.stars) result.score = Number(data.stars) * 2;
    const badge = continuText(data);
    if (badge) result.remarks = badge;
    return result;
}

function attachEpisodeNumbers(lines) {
  // 统一用「该线路内的顺序集号（1..N）」作为 number。
  // 原因：FBZ 跨线路切换按 number 唯一匹配（必须恰好出现一次，否则判定找不到对应分集）。
  // 动漫共和国存在 “第1-2集”“抢先版”“第13.5集” 等写法，直接解析数字会产生重复号或断号（例如第1-2集与第03集解析成1和3，中间缺2；同名解析导致 number 重复）。
  // 各线路都按顺序编号 1..N 后，第 N 集在不同来源间一一对应，切线路不会因为 number 重复或解析断号而提示缺集。
  for (let i = 0; i < lines.length; i++) {
    const eps = lines[i].episodes || [];
    for (let j = 0; j < eps.length; j++) eps[j].number = j + 1;
  }
  return lines;
}
function yearClose(a, b) {
  const x = toInt(a, 0), y = toInt(b, 0);
  return x > 0 && y > 0 && Math.abs(x - y) <= 1;
}
function jlNormTitle(v) {
  return String(v || '').toLowerCase().replace(/[\s\u3000·・:：,，.。!！?？\-—_/()（）\[\]]/g, '');
}
async function findAnimerepMatch(title, year) {
  const kw = String(title || '').trim();
  if (kw.length < 2) return null;
  const queries = [kw];
  const spaced = kw.replace(/(第[一二三四五六七八九十0-9]+季|最终季|完结篇|特别篇)/, ' $1').trim();
  if (spaced && spaced !== kw) queries.push(spaced);
  if (kw.length >= 2) queries.push(kw.slice(0, 2));
  // 并发发搜索词，挑第一个能精确（去空格/标点）匹配标题的结果。
  const results = await Promise.all(queries.map(function (q) {
    return apiData('/app/video/search', { key: q, limit: 10, page: 1 }, 'GET').catch(function () { return null; });
  }));
  const want = jlNormTitle(kw);
  let fallbackOne = null;
  for (let r = 0; r < results.length; r++) {
    const cand = (((results[r] || {}).items || (results[r] || {}).list) || []).filter(function (x) {
      return x && x.id !== undefined && /^\d+$/.test(String(x.id));
    });
    for (let i = 0; i < cand.length; i++) {
      if (jlNormTitle(cand[i].name || cand[i].title) === want) return cand[i];
    }
    if (!fallbackOne && cand.length === 1 && yearClose(cand[0].year, year)) fallbackOne = cand[0];
  }
  return fallbackOne;
}
// 把动漫共和国 detail 的数据转成通用线路（剧集 id 用 a1. 编码），供合并详情使用。
async function buildAnimerepLinesFromData(data) {
  const vid = String(data.id);
  const out = [];
  const parts = Array.isArray(data.parts) ? data.parts : [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i] || {};
    const playCode = str(p.play).trim();
    const list = Array.isArray(p.part) ? p.part : [];
    if (!playCode || !list.length) continue;
    const episodes = [];
    for (let j = 0; j < list.length; j++) {
      const nm = str(list[j]).trim();
      if (nm) episodes.push({ id: encodeEpisode(vid, playCode, nm), name: nm });
    }
    if (episodes.length) {
      const q = await probeQualities(vid, playCode, episodes[0].name);
      out.push({ name: '动漫共和国 · ' + (cleanOneLine(p.play_zh) || playCode), qualities: q.length ? q : ['1080P'], episodes: episodes });
    }
  }
  return out;
}

async function detailJuliang(rawId) {
  const vodId = rawId.slice(3);
  // 先并发拉取「巨量详情」与「动漫共和国同名候选」，再并发取 4K 线路与源A详情，避免串行叠加耗时。
  const infoPromise = jlDetail(vodId);
  const cmsInfo = await infoPromise;
  const title = cleanOneLine(cmsInfo.title);
  const eps = cmsInfo.best && cmsInfo.best.episodes ? cmsInfo.best.episodes : [];
  const partNames = eps.map(function (e) { return e.name; });
  const lines = [];
  const dduoTask = dduoBuildLine(title, cmsInfo.year || '', partNames.length, partNames).catch(function (e) {
    logLine('多多 4K 画质源附加失败：' + (e && e.message ? e.message : e)); return null;
  });
  const animTask = (async function () {
    try {
      const match = await findAnimerepMatch(title, cmsInfo.year);
      if (!match || !match.id) return [];
      const ad = await apiData('/app/video/detail', { id: String(match.id) }, 'GET');
      const am = await buildAnimerepLinesFromData(ad || {});
      for (let i = 0; i < am.length; i++) am[i].name = '动漫共和国（源A） · ' + am[i].name.replace(/^.*? · /, '');
      return am;
    } catch (e) { logLine('附加动漫共和国线路失败：' + (e && e.message ? e.message : e)); return []; }
  })();
  const results = await Promise.all([dduoTask, animTask]);
  const dduoLine = results[0], amLines = results[1] || [];
  if (dduoLine) lines.push(dduoLine);
  const cmsEpisodes = [];
  for (let i = 0; i < eps.length; i++) {
    cmsEpisodes.push({ id: jlEncodeEpisodeId(vodId, i), name: eps[i].name });
  }
  if (cmsEpisodes.length) lines.push({ name: '巨量 直链（源B）', qualities: ['HLS · 默认'], episodes: cmsEpisodes });
  for (let i = 0; i < amLines.length; i++) lines.push(amLines[i]);
  if (!lines.length) fail('E_PARSE', '巨量影视详情里没有可播放的分集');
  attachEpisodeNumbers(lines);
  const flatEpisodes = [];
  let epNumber = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let j = 0; j < line.episodes.length; j++) {
      epNumber++;
      const ep = line.episodes[j];
      flatEpisodes.push({ id: ep.id, number: epNumber, title: lines.length > 1 ? line.name + ' · ' + ep.name : ep.name, name: ep.name });
    }
  }
  const result = {
    id: rawId,
    title: title,
    cover: cmsInfo.pic || '',
    desc: cmsInfo.content || '',
    overview: cmsInfo.content || '',
    lines: lines,
    episodes: flatEpisodes
  };
  if (cmsInfo.year) result.year = String(cmsInfo.year);
  if (cmsInfo.area) result.area = String(cmsInfo.area);
  if (cmsInfo.typeName) result.genres = cmsInfo.typeName.split(/[,，\/]/).map(function (x) { return x.trim(); }).filter(Boolean);
  if (cmsInfo.remarks) result.remarks = cmsInfo.remarks;
  return result;
}

export default {
  async init() { },

  async home(a) {
    setRequestSettings(a && a.settings);
    const categories = [];
    // 展示页分类与首页条目改用巨量影视（MacCMS）的真实一级分类树，
    // 不再以动漫共和国频道作为首页标签；ac=list 一次返回分类 + 20 条列表。
    let jlCats = [];
    let items = [];
    try {
      const hd = await jlHomeData();
      jlCats = hd.classes;
      items = hd.rows;
    } catch (e) { logLine('巨量影视首页加载失败：' + (e && e.message ? e.message : e)); }
    if (jlCats.length) {
      for (let i = 0; i < jlCats.length; i++) {
        const c = jlCats[i] || {};
        const cid = 'jl_' + String(c.typeId);
        categories.push({ id: cid, name: c.name, categoryRef: cid, label: c.name });
      }
    } else {
      try {
        const channels = await fetchChannels();
        for (let i = 0; i < channels.length; i++) {
          const c = channels[i] || {};
          const cid = String(c.id);
          const cname = cleanOneLine(c.name);
          categories.push({ id: cid, name: cname, categoryRef: cid, label: cname });
        }
      } catch (e) { logLine('动漫共和国频道加载失败：' + (e && e.message ? e.message : e)); }
    }
    // 榜单放在巨量分类之后：FBZ 的「猜你想看」取首页前几个 section，优先展示非动漫共和国的分类内容。
    categories.push({ id: 'rank:weight', name: '热播榜', categoryRef: 'rank:weight', label: '热播榜' });
    categories.push({ id: 'rank:addtime', name: '新剧榜', categoryRef: 'rank:addtime', label: '新剧榜' });
    categories.push({ id: 'rank:stars', name: '高分榜', categoryRef: 'rank:stars', label: '高分榜' });
    if (!items.length) {
      try {
        const data = await apiData('/app/video/list', { sort: 'addtime', limit: 30, page: 1 }, 'GET');
        items = mapItems((data && (data.items || data.list)) || []);
      } catch (e) { logLine('动漫共和国首页列表加载失败：' + (e && e.message ? e.message : e)); }
    }
    return { categories: categories, items: items };
  },

  async category(a) {
    a = a || {};
    setRequestSettings(a.settings);
    let channel = '';
    let type = str(a.type).trim();
    let area = str(a.area).trim();
    let year = str(a.year).trim();
    let sortKey = normalizeSort(a.sort);
    let offset = null;
    const catIdRaw = (a.id !== undefined && a.id !== null && a.id !== '') ? a.id : a.categoryRef;
    const hasFilters = Array.isArray(a.filters) && a.filters.length > 0;
    // 巨量影视分类：jl_<type_id> / ch_jl_<type_id> / type_jl_<type_id>；jl_all 表示全部。
    let jlType = '';
    let jlYear = str(a.year).trim();
    let jlSort = normalizeSort(a.sort);
    const rawCat = str(catIdRaw).trim();
    if (rawCat.indexOf('jl_') === 0) jlType = rawCat.slice(3);
    // 榜单也改用巨量条目，避免动漫共和国旧条目再次进入平台 refs 造成“切换季”重复。
    if (rawCat.indexOf('rank:') === 0) {
      const rk = rawCat.slice(5);
      jlSort = normalizeSort(rk);
      jlType = rk === 'stars' ? '1' : (rk === 'addtime' ? '2' : '3');
    }
    if (str(a.type).indexOf('jl_') === 0) jlType = str(a.type).slice(3);
    if (hasFilters) {
      for (let fi = 0; fi < a.filters.length; fi++) {
        const tok = str(a.filters[fi]).trim();
        if (tok.indexOf('ch_jl_') === 0) jlType = tok.slice(6);
        else if (tok.indexOf('type_jl_') === 0) jlType = tok.slice(8);
        else if (tok.indexOf('jl_') === 0) jlType = tok.slice(3);
        if (tok.indexOf('year_') === 0) jlYear = tok.slice(5);
        if (tok.indexOf('sort_') === 0) jlSort = normalizeSort(tok.slice(5));
      }
    }
    if (jlYear === 'all') jlYear = '';
    if (jlType && (jlType === 'all' || /^\d+$/.test(jlType))) {
      const jlLimit = 20;
      const jlOffset = (a.offset !== undefined && a.offset !== null && a.offset !== '') ? Math.max(0, toInt(a.offset, 0)) : null;
      const jlPage = jlOffset !== null ? (Math.floor(jlOffset / jlLimit) + 1) : Math.max(1, toInt(a.page, 1));
      const jlRes = await jlCategory(jlType === 'all' ? '' : jlType, jlPage, { year: jlYear, sort: jlSort });
      return mapVideoListResult({ items: jlRes.rows, total: jlRes.total }, jlPage, jlLimit, jlOffset);
    }
    if (catIdRaw === '__filter' || hasFilters) {
      const f = parseFilterTokens(a.filters);
      channel = f.channel || channelFromRef(catIdRaw || '');
      type = f.type || type;
      area = f.area || area;
      year = f.year || year;
      sortKey = f.sort || sortKey;
      if (catIdRaw !== '__filter' && !channel) channel = channelFromRef(catIdRaw || '');
      if (a.offset !== undefined && a.offset !== null && a.offset !== '') {
        offset = Math.max(0, toInt(a.offset, 0));
      }
    } else {
      const idStr = str(catIdRaw).trim();
      if (idStr.indexOf('rank:') === 0) {
        sortKey = normalizeSort(idStr.slice(5));
      } else if (idStr === 'latest' || idStr === '__latest' || idStr === 'addtime') {
        sortKey = 'addtime';
      } else if (idStr) {
        channel = channelFromRef(idStr);
      }
    }
    const limit = 24;
    const page = offset !== null ? (Math.floor(offset / limit) + 1) : Math.max(1, toInt(a.page, 1));
    const params = { sort: sortKey, limit: limit, page: page };
    if (channel) params.channel = channel;
    if (type) params.type = type;
    if (area) params.area = area;
    if (year) params.year = year;
    const data = await apiData('/app/video/list', params, 'GET');
    return mapVideoListResult(data, page, limit, offset);
  },

  async filterPanel(a) {
    setRequestSettings(a && a.settings);
    let jlTree = null;
    try {
      const d = await jlRequest({ ac: 'list' });
      jlTree = jlClassTree(d.class || d.classes || []);
    } catch (e) { logLine('巨量影视筛选分类加载失败：' + (e && e.message ? e.message : e)); }
    if (jlTree && jlTree.roots.length) {
      const channelItems = [{ id: 'ch_jl_all', name: '全部频道' }];
      for (let i = 0; i < jlTree.roots.length; i++) {
        channelItems.push({ id: 'ch_jl_' + String(jlTree.roots[i].typeId), name: jlTree.roots[i].name });
      }
      const typeItems = [{ id: 'type_jl_all', name: '全部类型' }];
      for (let i = 0; i < jlTree.children.length; i++) {
        typeItems.push({ id: 'type_jl_' + String(jlTree.children[i].typeId), name: jlTree.children[i].name });
      }
      const yearItems = [{ id: 'year_all', name: '全部年份' }];
      for (let y = 2026; y >= 2015; y--) yearItems.push({ id: 'year_' + y, name: String(y) });
      const sortItems = SORTS.map(function (s) { return { id: 'sort_' + s.key, name: s.name }; });
      return { rows: [
        { type: 'channel', name: '频道', selectType: 'single', items: channelItems },
        { type: 'type', name: '类型 / 地区', selectType: 'single', items: typeItems },
        { type: 'year', name: '年份', selectType: 'single', items: yearItems },
        { type: 'sort', name: '排序', selectType: 'single', items: sortItems }
      ] };
    }
    // 回退：动漫共和国频道 + 地区 + 年份 + 排序。
    let channels = [];
    try { channels = await fetchChannels(); } catch (e) { }
    const rows = [
      { type: 'sort', name: '排序', selectType: 'single',
        items: SORTS.map(function (s) { return { id: 'sort_' + s.key, name: s.name }; }) }
    ];
    const channelItems = [{ id: 'ch_all', name: '全部频道' }];
    for (let i = 0; i < channels.length; i++) channelItems.push({ id: 'ch_' + String(channels[i].id), name: cleanOneLine(channels[i].name) });
    rows.unshift({ type: 'channel', name: '频道', selectType: 'single', items: channelItems });
    const panels = refreshPanelData(channels);
    if (panels.areas.length) {
      const areaItems = [{ id: 'area_all', name: '全部地区' }];
      for (let i = 0; i < panels.areas.length; i++) areaItems.push({ id: 'area_' + b64UrlEncode(utf8Encode(panels.areas[i])), name: panels.areas[i] });
      rows.push({ type: 'area', name: '地区', selectType: 'single', items: areaItems });
    }
    if (panels.years.length) {
      const yearItems = [{ id: 'year_all', name: '全部年份' }];
      for (let i = 0; i < panels.years.length; i++) yearItems.push({ id: 'year_' + panels.years[i], name: panels.years[i] });
      rows.push({ type: 'year', name: '年份', selectType: 'single', items: yearItems });
    }
    return { rows: rows };
  },

  async search(a) {
    a = a || {};
    setRequestSettings(a.settings);
    const keyword = String(a.keyword || a.query || a.q || a.kw || '').trim();
    const page = Math.max(1, toInt(a.page, 1));
    const limit = 24;
    if (!keyword) return { items: [], page: page, hasMore: false };
    try {
      const jlRes = await jlSearch(keyword, page);
      if (jlRes.rows.length) return mapVideoListResult({ items: jlRes.rows, total: jlRes.total }, page, limit, null);
    } catch (e) { logLine('巨量影视搜索失败：' + (e && e.message ? e.message : e)); }
    const data = await apiData('/app/video/search', { key: keyword, limit: limit, page: page }, 'GET');
    return mapVideoListResult(data, page, limit, null);
  },

  async detail(a) {
    a = a || {};
    setRequestSettings(a.settings);
    const id = str(a.id).trim();
    const cacheKey = 'detail_cache_v1_' + id;
    const bypass = !!(a && (a.refresh === true || a.force === true));
    if (!bypass) {
      try {
        if (host.storage && typeof host.storage.get === 'function') {
          const raw = host.storage.get('detail_cache_map_v1');
          if (raw) {
            const map = typeof raw === 'string' ? JSON.parse(raw) : raw;
            const hit = map && map[id];
            if (hit && Date.now() - Number(hit.t || 0) < 30 * 60 * 1000 && hit.d) return hit.d;
          }
        }
      } catch (e) { }
    }
    let out;
    if (id.indexOf('jl.') === 0) out = await detailJuliang(id);
    else out = await detailAnimerep(id);
    if (out) {
      try {
        if (host.storage && typeof host.storage.set === 'function') {
          let map = {};
          try { const raw = host.storage.get('detail_cache_map_v1'); if (raw) map = JSON.parse(raw) || {}; } catch (e) { map = {}; }
          map[id] = { t: Date.now(), d: out };
          const keys = Object.keys(map);
          if (keys.length > 25) {
            keys.sort(function (a, b) { return Number(map[a].t || 0) - Number(map[b].t || 0); });
            for (let ki = 0; ki < keys.length - 25; ki++) delete map[keys[ki]];
          }
          host.storage.set('detail_cache_map_v1', JSON.stringify(map));
        }
      } catch (e) { }
    }
    return out;
  },

  async play(a) {
    a = a || {};
    setRequestSettings(a.settings);
    const rawEpisodeId = str(a.episodeId || a.epId || a.id || '');
    if (rawEpisodeId.indexOf('jl.') === 0) return await jlPlay(rawEpisodeId);
    if (rawEpisodeId.indexOf('dd.') === 0 || rawEpisodeId.indexOf('dd2.') === 0) return await dduoPlay(rawEpisodeId);
    let parsed = decodeEpisode(rawEpisodeId);
    if (!parsed && a.videoId && a.part) {
      parsed = { vid: String(a.videoId), play: str(a.play), part: str(a.part) };
    }
    if (!parsed || !parsed.vid || !parsed.play || !parsed.part) fail('E_PARSE', '非法播放 id');
    const data = await apiData('/app/video/play', {
      id: parsed.vid,
      play: parsed.play,
      part: parsed.part
    }, 'POST');
    const sources = Array.isArray(data) ? data : (data ? [data] : []);
    if (!sources.length) fail('E_PARSE', '没有返回播放源');
    let lastErr = null;
    for (let i = 0; i < sources.length; i++) {
      try {
        const streams = await resolvePlaySource(sources[i]);
        if (streams && streams.length) {
          const wanted = str(a.quality || a.qualityName || (a.settings && (a.settings.quality || a.settings.preferQuality)) || '').trim();
          if (wanted && wanted !== 'auto') {
            for (let k = 0; k < streams.length; k++) {
              if (streams[k].name === wanted && k > 0) {
                const hit = streams.splice(k, 1)[0];
                streams.unshift(hit);
                break;
              }
            }
          }
          const first = streams[0];
          return {
            streams: streams,
            url: first.url,
            format: first.format,
            headers: first.headers,
            expiresAt: Math.floor(Date.now() / 1000) + 300
          };
        }
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || (function () { fail('E_PARSE', '播放地址解析失败'); })();
  }
};

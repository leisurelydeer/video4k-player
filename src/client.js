// ===== 动漫共和国 (animerep.com) API client for the idj1 sandbox =====

function fail(code, message) {
  if (typeof host !== 'undefined' && host && typeof host.error === 'function') {
    throw host.error(code, message);
  }
  const err = new Error(message || code);
  err.code = code;
  throw err;
}
function logLine(message) {
  try { if (typeof host !== 'undefined' && host && typeof host.log === 'function') host.log(message); } catch (e) { }
}

// ---------- optional account auth (X-Token from settings / storage / login API) ----------
let CURRENT_SETTINGS = null;
let CURRENT_TOKEN = '';
let AUTH_ATTEMPTED = false;

function setRequestSettings(settings) {
  CURRENT_SETTINGS = (settings && typeof settings === 'object') ? settings : {};
  CURRENT_TOKEN = '';
  AUTH_ATTEMPTED = false;
}
function readSetting(key) {
  const a = CURRENT_SETTINGS || {};
  if (a[key] !== undefined && a[key] !== null && a[key] !== '') return String(a[key]);
  try {
    if (typeof host !== 'undefined' && host && host.settings) {
      let hs = (typeof host.settings === 'function') ? host.settings() : host.settings;
      if (hs && typeof hs.get === 'function') {
        const v = hs.get(key);
        if (v !== undefined && v !== null && v !== '') return String(v);
      }
      if (hs && hs[key] !== undefined && hs[key] !== null && hs[key] !== '') return String(hs[key]);
    }
  } catch (e) { }
  return '';
}
function storageGet(key) {
  try {
    if (typeof host !== 'undefined' && host && host.storage && typeof host.storage.get === 'function') {
      const v = host.storage.get(key);
      return v === undefined || v === null ? '' : String(v);
    }
  } catch (e) { }
  return '';
}
function storageSet(key, value) {
  try {
    if (typeof host !== 'undefined' && host && host.storage && typeof host.storage.set === 'function') {
      host.storage.set(key, String(value));
    }
  } catch (e) { }
}
function cookieGet(name) {
  try {
    if (typeof host !== 'undefined' && host && host.cookie && typeof host.cookie.get === 'function') {
      const v = host.cookie.get(name);
      return v === undefined || v === null ? '' : String(v);
    }
  } catch (e) { }
  return '';
}
function normalizeToken(raw) {
  let t = String(raw == null ? '' : raw).trim();
  if (!t) return '';
  if (t.charAt(0) === '{') {
    try {
      const o = JSON.parse(t);
      t = o.x_token || o.xToken || o.token || o.XToken || '';
    } catch (e) { }
  }
  const m = t.match(/(?:^|[;\s])x[_-]?token\s*=\s*([^;\s]+)/i);
  if (m) t = m[1];
  else t = t.replace(/^x[_-]?token\s*[:=]\s*/i, '').split(/[;\s]/)[0];
  return String(t || '').replace(/^["']|["']$/g, '').trim();
}
function apiEncryptJson(jsonText) {
  const alphabet = 'AaBbCcDdEeFfGgHhIiJjKkLlMmNnOoPpQqRrSsTtUuVvWwXxYyZz1234567890';
  let r = '';
  for (let i = 0; i < 16; i++) r += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
  const aesBytes = aesCbcEncrypt(utf8Encode(r), utf8Encode(r.split('').reverse().join('')), utf8Encode(jsonText));
  const rsaBytes = rsaPkcs1Encrypt(utf8Encode(r));
  return b64Encode(rsaBytes) + '.' + b64Encode(aesBytes);
}
async function loginWithAccount(account, password) {
  const isEmail = String(account).indexOf('@') >= 0;
  // 实测（2026-12-26）：邮箱必须用 enum=1；旧逆向文档写的 enum=0 是错的，会报 400131。
  // 手机号用 enum=0（PC 客户端一致），同时兼容 enum=2 的旧服务端。
  const enums = isEmail ? [1, 0] : [0, 2];
  let lastErr = null;
  for (let i = 0; i < enums.length; i++) {
    const body = {};
    if (isEmail) { body.email = account; body.phone = ''; body.enum = enums[i]; }
    else { body.email = ''; body.phone = account; body.enum = enums[i]; }
    body.password = password;
    body.type = 'password';
    const encrypted = apiEncryptJson(JSON.stringify(body));
    try {
      const data = await apiData('/app/users/login', {}, 'POST', encrypted, true);
      const token = data && data.token;
      if (token) return String(token);
      lastErr = new Error('登录响应缺少 token');
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('登录失败');
}
async function ensureAuth(allowLogin) {
  if (AUTH_ATTEMPTED) return;
  AUTH_ATTEMPTED = true;
  let token = normalizeToken(
    readSetting('token') || readSetting('xToken') || readSetting('x_token') ||
    readSetting('cookie') || readSetting('cookieHeader') || ''
  );
  if (!token) {
    token = normalizeToken(
      storageGet('x_token') || storageGet('token') || storageGet('cookie') ||
      cookieGet('x_token') || cookieGet('token') || ''
    );
  }
  if (!token && allowLogin !== false) {
    const account = readSetting('account');
    const emailSetting = readSetting('email');
    const password = readSetting('password');
    // 服务端只认邮箱/手机号登录，不认用户名；若 account 填用户名，可单独填 email 设置项。
    const loginAccount = (account && account.indexOf('@') >= 0) ? account : (emailSetting || account);
    if (loginAccount && password) {
      try {
        token = await loginWithAccount(loginAccount, password);
        if (token) {
          storageSet('x_token', token);
          logLine('动漫共和国账号登录成功');
        }
      } catch (e) {
        logLine('动漫共和国账号登录失败：' + (e && e.message ? e.message : e));
      }
    }
  }
  CURRENT_TOKEN = token || '';
}

function buildQuery(params) {
  const parts = [];
  const p = params || {};
  for (const k in p) {
    if (!Object.prototype.hasOwnProperty.call(p, k)) continue;
    const v = p[k];
    if (v === undefined || v === null || v === '') continue;
    parts.push(encodeURIComponent(String(k)) + '=' + encodeURIComponent(String(v)));
  }
  return parts.join('&');
}

function buildApiHeaders() {
  const ts = String(Date.now());
  const plain = INNER_VERSION + '-' + ts + '-IOS-' + CURRENT_VERSION + '-' + DEVICE_ID;
  const b64Plain = b64Encode(utf8Encode(plain));
  const encrypted = aesCbcEncrypt(utf8Encode(API_AUTH_KEY), utf8Encode(API_AUTH_IV), utf8Encode(b64Plain));
  const headers = {
    'APPID': APP_ID,
    'ts': ts,
    'Authentication': b64Encode(encrypted),
    'x-version': X_VERSION,
    'Content-Type': 'application/json; charset=utf-8'
  };
  if (CURRENT_TOKEN) headers['X-Token'] = CURRENT_TOKEN;
  return headers;
}

function responseText(res) {
  if (res === undefined || res === null) return '';
  if (typeof res === 'string') return res;
  if (res.body !== undefined && res.body !== null) return String(res.body);
  if (res.text !== undefined && res.text !== null) return String(res.text);
  return '';
}

function parseEnvelope(text) {
  const trimmed = String(text == null ? '' : text).trim();
  if (!trimmed) fail('E_API', '接口返回为空');
  if (trimmed.charAt(0) === '{') {
    try { return JSON.parse(trimmed); } catch (e) { fail('E_API', '接口返回 JSON 无法解析'); }
  }
  const dot = trimmed.indexOf('.');
  if (dot <= 0 || dot >= trimmed.length - 1) fail('E_API', '接口返回无效密文');
  const rsaB64 = trimmed.slice(0, dot);
  const aesB64 = trimmed.slice(dot + 1);
  let rBytes;
  try {
    rBytes = rsaPkcs1Decrypt(b64Decode(rsaB64));
  } catch (e) {
    fail('E_CRYPTO', '响应 RSA 解密失败：' + (e && e.message ? e.message : e));
  }
  const rText = utf8Decode(rBytes);
  const iv = rText.split('').reverse().join('');
  let plainBytes;
  try {
    plainBytes = aesCbcDecrypt(utf8Encode(rText), utf8Encode(iv), b64Decode(aesB64));
  } catch (e) {
    fail('E_CRYPTO', '响应 AES 解密失败：' + (e && e.message ? e.message : e));
  }
  const plainText = utf8Decode(plainBytes);
  try { return JSON.parse(plainText); } catch (e) { fail('E_API', '接口响应解码后不是 JSON'); }
}

async function apiData(path, params, method, bodyText, skipAuth) {
  if (!skipAuth) {
    // 目录类公开接口不触发登录，避免首次首页请求（登录+首页）叠加超过沙箱执行时限。
    // 登录只在详情/播放等确实需要账号态的接口上懒触发；token 仍优先从 storage/settings 读取。
    const publicCatalog = path.indexOf('/app/video/list') === 0 || path.indexOf('/app/video/search') === 0 ||
      path.indexOf('/app/channel') === 0 || path.indexOf('/app/banners') === 0 ||
      path.indexOf('/app/config') === 0 || path.indexOf('/app/share/domain') === 0 ||
      path.indexOf('/app/video/update_list') === 0;
    await ensureAuth(!publicCatalog);
  }
  const qs = buildQuery(params);
  const url = API_BASE + path + (qs ? '?' + qs : '');
  const m = (method || 'GET').toUpperCase();
  const opts = {
    url: url,
    method: m,
    headers: buildApiHeaders(),
    timeout: 18000
  };
  let body = bodyText;
  if (body === undefined && m === 'POST') body = '';
  if (body !== undefined) opts.body = body;
  let res;
  try {
    res = await host.http.request(opts);
  } catch (e) {
    if (m === 'POST' && opts.body !== undefined) {
      delete opts.body;
      res = await host.http.request(opts);
    } else {
      fail('E_NETWORK', '请求动漫共和国接口失败：' + (e && e.message ? e.message : e));
    }
  }
  const status = res && res.status !== undefined ? Number(res.status) : 200;
  if (status >= 400) fail('E_HTTP', '动漫共和国接口 HTTP ' + status + ' · ' + path);
  const envelope = parseEnvelope(responseText(res));
  const code = Number(envelope && envelope.code);
  if (code !== 20000) {
    const msg = (envelope && (envelope.message || envelope.msg)) || ('接口返回 code=' + code);
    if (code === 50008) {
      if (!skipAuth && CURRENT_TOKEN) {
        CURRENT_TOKEN = '';
        storageSet('x_token', '');
        return await apiData(path, params, method, bodyText, true);
      }
      fail('E_AUTH', '动漫共和国请求需要登录或登录已过期：' + msg);
    }
    fail('E_API', '动漫共和国接口错误：' + msg);
  }
  return envelope.data;
}

// ---------- small helpers ----------
function cleanHtml(input) {
  let s = String(input == null ? '' : input);
  s = s.replace(/<\s*br\s*\/?\s*>/gi, '\n');
  s = s.replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, '\n');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/&apos;/gi, "'").replace(/&amp;/gi, '&');
  return s.trim();
}
function cleanOneLine(input) {
  return cleanHtml(input).replace(/\s+/g, ' ').trim();
}
function toInt(v, def) {
  const n = Number(v);
  return isFinite(n) ? Math.floor(n) : (def || 0);
}
function str(v) { return v === undefined || v === null ? '' : String(v); }

function continuText(row) {
  const raw = cleanOneLine(row && row.continu);
  if (!raw) {
    const total = toInt(row && row.total, 0);
    if (total > 0) return Number(row && row.isend) === 1 ? '全' + total + '集' : '更新至' + total + '集';
    return '';
  }
  const parts = raw.split(/[|#]/).map(function (x) { return x.trim(); }).filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0];
  if (/^\d+$/.test(first)) {
    const n = Number(first);
    if (n > 0) return Number(row && row.isend) === 1 ? '全' + n + '集' : '更新至' + n + '集';
  }
  if (first.indexOf('集') >= 0 || first.indexOf('完结') >= 0 || first.indexOf('更新') >= 0) return first;
  const total = toInt(row && row.total, 0);
  if (total > 0) return Number(row && row.isend) === 1 ? '全' + total + '集' : '更新至' + total + '集';
  return first;
}

function mapItem(row) {
  if (!row || row.id === undefined || row.id === null || String(row.id) === '') return null;
  const item = {
    id: String(row.id),
    title: cleanOneLine(row.name || row.title || ''),
  };
  if (row.pic) item.cover = String(row.pic);
  if (row.year) item.year = String(row.year);
  if (row.area) item.area = String(row.area);
  if (row.type) item.type = String(row.type);
  const badge = continuText(row);
  if (badge) item.remarks = badge;
  return item;
}
function mapItems(rows) {
  const out = [];
  const list = rows || [];
  for (let i = 0; i < list.length; i++) {
    const it = mapItem(list[i]);
    if (it) out.push(it);
  }
  return out;
}

const SORTS = [
  { id: 'sort:weight', key: 'weight', name: '综合' },
  { id: 'sort:addtime', key: 'addtime', name: '最新' },
  { id: 'sort:stars', key: 'stars', name: '高分' }
];
function sortName(key) {
  for (let i = 0; i < SORTS.length; i++) if (SORTS[i].key === key) return SORTS[i].name;
  return key || '综合';
}
function normalizeSort(key) {
  const k = String(key || '').toLowerCase();
  if (k === 'addtime' || k === 'time' || k === 'latest' || k === 'new') return 'addtime';
  if (k === 'stars' || k === 'score' || k === 'rating') return 'stars';
  return 'weight';
}

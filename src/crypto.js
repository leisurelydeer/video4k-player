// ===== Pure-JS crypto primitives for the idj1 QuickJS sandbox =====
// No WebCrypto / Node crypto / TextEncoder is available inside the sandbox.

function utf8Encode(str) {
  const s = String(str == null ? '' : str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const c2 = s.charCodeAt(i + 1);
      if (c2 >= 0xdc00 && c2 <= 0xdfff) {
        c = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

function utf8Decode(bytes) {
  const b = bytes || [];
  let out = '';
  let i = 0;
  while (i < b.length) {
    const c = b[i++];
    if (c < 0x80) out += String.fromCharCode(c);
    else if (c >= 0xc0 && c < 0xe0 && i < b.length) {
      out += String.fromCharCode(((c & 31) << 6) | (b[i++] & 63));
    } else if (c >= 0xe0 && c < 0xf0 && i + 1 < b.length) {
      out += String.fromCharCode(((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63));
    } else if (c >= 0xf0 && i + 2 < b.length) {
      let cp = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
      cp -= 0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 1023));
    } else out += '\ufffd';
  }
  return out;
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = (function () {
  const t = {};
  for (let i = 0; i < B64_ALPHABET.length; i++) t[B64_ALPHABET.charAt(i)] = i;
  t['-'] = 62; t['_'] = 63;
  return t;
})();

function b64Encode(bytes) {
  const b = bytes || [];
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const b0 = b[i], b1 = i + 1 < b.length ? b[i + 1] : 0, b2 = i + 2 < b.length ? b[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += B64_ALPHABET.charAt((n >> 18) & 63);
    out += B64_ALPHABET.charAt((n >> 12) & 63);
    out += i + 1 < b.length ? B64_ALPHABET.charAt((n >> 6) & 63) : '=';
    out += i + 2 < b.length ? B64_ALPHABET.charAt(n & 63) : '=';
  }
  return out;
}

function b64Decode(str) {
  let s = String(str == null ? '' : str).replace(/[\r\n\t ]+/g, '');
  while (s.length % 4 !== 0) s += '=';
  const out = [];
  for (let i = 0; i < s.length; i += 4) {
    const c0 = s.charAt(i), c1 = s.charAt(i + 1), c2 = s.charAt(i + 2), c3 = s.charAt(i + 3);
    const n0 = B64_LOOKUP[c0], n1 = B64_LOOKUP[c1];
    if (n0 === undefined || n1 === undefined) break;
    const n2 = c2 === '=' ? 0 : B64_LOOKUP[c2];
    const n3 = c3 === '=' ? 0 : B64_LOOKUP[c3];
    const n = (n0 << 18) | (n1 << 12) | ((n2 === undefined ? 0 : n2) << 6) | (n3 === undefined ? 0 : n3);
    out.push((n >> 16) & 255);
    if (c2 !== '=' && c2 !== undefined) out.push((n >> 8) & 255);
    if (c3 !== '=' && c3 !== undefined) out.push(n & 255);
  }
  return Uint8Array.from(out);
}

function b64EncodeString(str) { return b64Encode(utf8Encode(str)); }
function b64DecodeString(str) { return utf8Decode(b64Decode(str)); }
function b64UrlEncode(bytes) { return b64Encode(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
function b64UrlDecode(str) { let s = String(str || '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return b64Decode(s); }

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const h = bytes[i].toString(16);
    out += h.length === 1 ? '0' + h : h;
  }
  return out;
}
function hexToBytes(hex) {
  let h = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
  if (h.length % 2) h = '0' + h;
  const out = [];
  for (let i = 0; i < h.length; i += 2) out.push(parseInt(h.slice(i, i + 2), 16));
  return Uint8Array.from(out);
}

function randomString(n) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < n; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
  return out;
}

// ---------- MD5 ----------
const MD5_K = [
  0xd76aa478, 0xe8c7b756, 0x242070db, 0xc1bdceee, 0xf57c0faf, 0x4787c62a, 0xa8304613, 0xfd469501,
  0x698098d8, 0x8b44f7af, 0xffff5bb1, 0x895cd7be, 0x6b901122, 0xfd987193, 0xa679438e, 0x49b40821,
  0xf61e2562, 0xc040b340, 0x265e5a51, 0xe9b6c7aa, 0xd62f105d, 0x02441453, 0xd8a1e681, 0xe7d3fbc8,
  0x21e1cde6, 0xc33707d6, 0xf4d50d87, 0x455a14ed, 0xa9e3e905, 0xfcefa3f8, 0x676f02d9, 0x8d2a4c8a,
  0xfffa3942, 0x8771f681, 0x6d9d6122, 0xfde5380c, 0xa4beea44, 0x4bdecfa9, 0xf6bb4b60, 0xbebfbc70,
  0x289b7ec6, 0xeaa127fa, 0xd4ef3085, 0x04881d05, 0xd9d4d039, 0xe6db99e5, 0x1fa27cf8, 0xc4ac5665,
  0xf4292244, 0x432aff97, 0xab9423a7, 0xfc93a039, 0x655b59c3, 0x8f0ccc92, 0xffeff47d, 0x85845dd1,
  0x6fa87e4f, 0xfe2ce6e0, 0xa3014314, 0x4e0811a1, 0xf7537e82, 0xbd3af235, 0x2ad7d2bb, 0xeb86d391
];
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
];

function md5Bytes(input) {
  const bytes = input instanceof Uint8Array ? input : Uint8Array.from(input || []);
  const origLen = bytes.length;
  const bitLen = origLen * 8;
  const padLen = (((origLen + 8) >> 6) + 1) * 64;
  const msg = new Uint8Array(padLen);
  msg.set(bytes);
  msg[origLen] = 0x80;
  const lo = bitLen % 0x100000000;
  const hi = Math.floor(bitLen / 0x100000000);
  msg[padLen - 8] = lo & 255;
  msg[padLen - 7] = (lo >>> 8) & 255;
  msg[padLen - 6] = (lo >>> 16) & 255;
  msg[padLen - 5] = (lo >>> 24) & 255;
  msg[padLen - 4] = hi & 255;
  msg[padLen - 3] = (hi >>> 8) & 255;
  msg[padLen - 2] = (hi >>> 16) & 255;
  msg[padLen - 1] = (hi >>> 24) & 255;
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Array(16);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      const o = off + i * 4;
      M[i] = (msg[o] | (msg[o + 1] << 8) | (msg[o + 2] << 16) | (msg[o + 3] << 24)) | 0;
    }
    let a = a0, b = b0, c = c0, d = d0;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (b & c) | (~b & d); g = i; }
      else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const tmp = d;
      d = c; c = b;
      b = (b + (((a + f + MD5_K[i] + M[g]) | 0) << MD5_S[i] | ((a + f + MD5_K[i] + M[g]) >>> (32 - MD5_S[i])))) | 0;
      a = tmp;
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  const out = new Uint8Array(16);
  const words = [a0, b0, c0, d0];
  for (let i = 0; i < 4; i++) {
    const w = words[i];
    out[i * 4] = w & 255; out[i * 4 + 1] = (w >>> 8) & 255; out[i * 4 + 2] = (w >>> 16) & 255; out[i * 4 + 3] = (w >>> 24) & 255;
  }
  return out;
}
function md5Hex(str) { return bytesToHex(md5Bytes(typeof str === 'string' ? utf8Encode(str) : str)); }

// ---------- AES (128/192/256, CBC, PKCS#7) ----------
function aesXtime(x) { return ((x << 1) ^ ((x & 0x80) ? 0x1b : 0)) & 0xff; }
function aesGmul(a, b) {
  let p = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) p ^= a;
    const hi = a & 0x80;
    a = (a << 1) & 0xff;
    if (hi) a ^= 0x1b;
    b >>= 1;
  }
  return p & 0xff;
}
const AES_SBOX = new Uint8Array(256);
const AES_INV_SBOX = new Uint8Array(256);
(function buildAesTables() {
  function invInField(a) {
    if (a === 0) return 0;
    // a^254 in GF(2^8)
    let r = 1, b = a, e = 254;
    while (e > 0) {
      if (e & 1) r = aesGmul(r, b);
      b = aesGmul(b, b);
      e >>= 1;
    }
    return r;
  }
  function rotl8(x, n) { return ((x << n) | (x >> (8 - n))) & 0xff; }
  for (let i = 0; i < 256; i++) {
    const x = invInField(i);
    const s = (x ^ rotl8(x, 1) ^ rotl8(x, 2) ^ rotl8(x, 3) ^ rotl8(x, 4) ^ 0x63) & 0xff;
    AES_SBOX[i] = s;
    AES_INV_SBOX[s] = i;
  }
})();

function aesExpandKey(key) {
  const Nk = key.length / 4;
  const Nr = Nk + 6;
  const w = new Uint8Array(16 * (Nr + 1));
  w.set(key);
  let bytes = key.length;
  let rcon = 1;
  const tmp = new Uint8Array(4);
  while (bytes < w.length) {
    for (let i = 0; i < 4; i++) tmp[i] = w[bytes - 4 + i];
    if (bytes % key.length === 0) {
      const t = tmp[0]; tmp[0] = tmp[1]; tmp[1] = tmp[2]; tmp[2] = tmp[3]; tmp[3] = t;
      for (let i = 0; i < 4; i++) tmp[i] = AES_SBOX[tmp[i]];
      tmp[0] ^= rcon;
      rcon = aesXtime(rcon);
    } else if (Nk > 6 && bytes % key.length === 16) {
      for (let i = 0; i < 4; i++) tmp[i] = AES_SBOX[tmp[i]];
    }
    for (let i = 0; i < 4; i++) w[bytes + i] = w[bytes - key.length + i] ^ tmp[i];
    bytes += 4;
  }
  return { w: w, Nr: Nr };
}

function aesEncryptBlock(block, expanded) {
  const Nr = expanded.Nr, w = expanded.w;
  const s = new Uint8Array(block);
  for (let i = 0; i < 16; i++) s[i] ^= w[i];
  for (let round = 1; round <= Nr; round++) {
    for (let i = 0; i < 16; i++) s[i] = AES_SBOX[s[i]];
    // ShiftRows
    const tmp = new Uint8Array(s);
    for (let r = 1; r < 4; r++) {
      for (let c = 0; c < 4; c++) s[c * 4 + r] = tmp[((c + r) % 4) * 4 + r];
    }
    // MixColumns (not final round)
    if (round < Nr) {
      for (let c = 0; c < 4; c++) {
        const off = c * 4;
        const a0 = s[off], a1 = s[off + 1], a2 = s[off + 2], a3 = s[off + 3];
        const t = a0 ^ a1 ^ a2 ^ a3;
        s[off] = a0 ^ t ^ aesXtime(a0 ^ a1);
        s[off + 1] = a1 ^ t ^ aesXtime(a1 ^ a2);
        s[off + 2] = a2 ^ t ^ aesXtime(a2 ^ a3);
        s[off + 3] = a3 ^ t ^ aesXtime(a3 ^ a0);
      }
    }
    const ro = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= w[ro + i];
  }
  return s;
}

function aesDecryptBlock(block, expanded) {
  const Nr = expanded.Nr, w = expanded.w;
  let s = new Uint8Array(block);
  for (let i = 0; i < 16; i++) s[i] ^= w[Nr * 16 + i];
  for (let round = Nr - 1; round >= 0; round--) {
    // InvShiftRows
    const tmp = new Uint8Array(s);
    for (let r = 1; r < 4; r++) {
      for (let c = 0; c < 4; c++) s[((c + r) % 4) * 4 + r] = tmp[c * 4 + r];
    }
    for (let i = 0; i < 16; i++) s[i] = AES_INV_SBOX[s[i]];
    const ro = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= w[ro + i];
    if (round > 0) {
      for (let c = 0; c < 4; c++) {
        const off = c * 4;
        const a0 = s[off], a1 = s[off + 1], a2 = s[off + 2], a3 = s[off + 3];
        s[off] = aesGmul(a0, 14) ^ aesGmul(a1, 11) ^ aesGmul(a2, 13) ^ aesGmul(a3, 9);
        s[off + 1] = aesGmul(a0, 9) ^ aesGmul(a1, 14) ^ aesGmul(a2, 11) ^ aesGmul(a3, 13);
        s[off + 2] = aesGmul(a0, 13) ^ aesGmul(a1, 9) ^ aesGmul(a2, 14) ^ aesGmul(a3, 11);
        s[off + 3] = aesGmul(a0, 11) ^ aesGmul(a1, 13) ^ aesGmul(a2, 9) ^ aesGmul(a3, 14);
      }
    }
  }
  return s;
}

function aesCbcEncrypt(keyBytes, ivBytes, plainBytes) {
  const key = keyBytes instanceof Uint8Array ? keyBytes : Uint8Array.from(keyBytes);
  const iv = ivBytes instanceof Uint8Array ? ivBytes : Uint8Array.from(ivBytes);
  const data = plainBytes instanceof Uint8Array ? plainBytes : Uint8Array.from(plainBytes);
  if ([16, 24, 32].indexOf(key.length) < 0) throw new Error('AES key must be 16/24/32 bytes');
  if (iv.length !== 16) throw new Error('AES IV must be 16 bytes');
  const pad = 16 - (data.length % 16);
  const padded = new Uint8Array(data.length + pad);
  padded.set(data);
  for (let i = data.length; i < padded.length; i++) padded[i] = pad;
  const expanded = aesExpandKey(key);
  const out = new Uint8Array(padded.length);
  let prev = iv;
  for (let off = 0; off < padded.length; off += 16) {
    const block = new Uint8Array(16);
    for (let i = 0; i < 16; i++) block[i] = padded[off + i] ^ prev[i];
    const enc = aesEncryptBlock(block, expanded);
    out.set(enc, off);
    prev = enc;
  }
  return out;
}

function aesCbcDecrypt(keyBytes, ivBytes, cipherBytes, allowBadPadding) {
  const key = keyBytes instanceof Uint8Array ? keyBytes : Uint8Array.from(keyBytes);
  const iv = ivBytes instanceof Uint8Array ? ivBytes : Uint8Array.from(ivBytes);
  const data = cipherBytes instanceof Uint8Array ? cipherBytes : Uint8Array.from(cipherBytes);
  if ([16, 24, 32].indexOf(key.length) < 0) throw new Error('AES key must be 16/24/32 bytes');
  if (iv.length !== 16) throw new Error('AES IV must be 16 bytes');
  if (data.length === 0 || data.length % 16 !== 0) throw new Error('AES ciphertext length invalid');
  const expanded = aesExpandKey(key);
  const out = new Uint8Array(data.length);
  let prev = iv;
  for (let off = 0; off < data.length; off += 16) {
    const ct = data.subarray(off, off + 16);
    const dec = aesDecryptBlock(ct, expanded);
    for (let i = 0; i < 16; i++) out[off + i] = dec[i] ^ prev[i];
    prev = ct;
  }
  const pad = out[out.length - 1];
  if (pad < 1 || pad > 16) {
    if (allowBadPadding) return out;
    throw new Error('AES PKCS#7 padding invalid');
  }
  for (let i = out.length - pad; i < out.length; i++) {
    if (out[i] !== pad) {
      if (allowBadPadding) return out;
      throw new Error('AES PKCS#7 padding invalid');
    }
  }
  return out.subarray(0, out.length - pad);
}

// ---------- RSA (PKCS#1 v1.5 decryption, CRT + 4-bit window) ----------
const RSA_N = BigInt('0x' + RSA_N_HEX);
const RSA_P = BigInt('0x' + RSA_P_HEX);
const RSA_Q = BigInt('0x' + RSA_Q_HEX);
const RSA_DP = BigInt('0x' + RSA_DP_HEX);
const RSA_DQ = BigInt('0x' + RSA_DQ_HEX);
const RSA_QINV = BigInt('0x' + RSA_QINV_HEX);

function bigIntFromBytes(bytes) {
  let v = 0n;
  for (let i = 0; i < bytes.length; i++) v = (v << 8n) | BigInt(bytes[i]);
  return v;
}
function bigIntToBytes(v, len) {
  const out = new Uint8Array(len);
  let x = v;
  for (let i = len - 1; i >= 0; i--) {
    out[i] = Number(x & 255n);
    x >>= 8n;
  }
  return out;
}
function modPow(base, exp, mod) {
  if (mod === 1n) return 0n;
  let b = base % mod;
  if (b < 0n) b += mod;
  const table = new Array(16);
  table[0] = 1n;
  table[1] = b;
  for (let i = 2; i < 16; i++) table[i] = (table[i - 1] * b) % mod;
  const hex = exp.toString(16);
  let res = 1n;
  for (let i = 0; i < hex.length; i++) {
    const d = parseInt(hex.charAt(i), 16);
    res = (res * res) % mod;
    res = (res * res) % mod;
    res = (res * res) % mod;
    res = (res * res) % mod;
    if (d) res = (res * table[d]) % mod;
  }
  return res;
}
function rsaPrivateDecrypt(ctBytes) {
  let c = bigIntFromBytes(ctBytes || []);
  if (c >= RSA_N) throw new Error('RSA ciphertext too large');
  // CRT
  const m1 = modPow(c % RSA_P, RSA_DP, RSA_P);
  const m2 = modPow(c % RSA_Q, RSA_DQ, RSA_Q);
  let h = (RSA_QINV * ((m1 - m2) % RSA_P)) % RSA_P;
  if (h < 0n) h += RSA_P;
  const m = m2 + h * RSA_Q;
  return bigIntToBytes(m, 256);
}
function rsaPkcs1Decrypt(ctBytes) {
  const em = rsaPrivateDecrypt(ctBytes);
  if (em[0] !== 0 || em[1] !== 2) throw new Error('RSA PKCS#1 v1.5 block type invalid');
  let sep = -1;
  for (let i = 2; i < em.length; i++) {
    if (em[i] === 0) { sep = i; break; }
  }
  if (sep < 10) throw new Error('RSA PKCS#1 v1.5 padding invalid');
  return em.subarray(sep + 1);
}

// ---------- RSA public-key PKCS#1 v1.5 encryption (login request bodies) ----------
const RSA_PUB_N = BigInt('0x' + RSA_PUB_N_HEX);
const RSA_PUB_E = BigInt('0x' + RSA_PUB_E_HEX);

function rsaPkcs1Encrypt(msgBytes) {
  const msg = msgBytes instanceof Uint8Array ? msgBytes : Uint8Array.from(msgBytes || []);
  const k = 256;
  if (msg.length > k - 11) throw new Error('RSA message too long');
  const em = new Uint8Array(k);
  em[0] = 0; em[1] = 2;
  const psLen = k - 3 - msg.length;
  for (let i = 2; i < 2 + psLen; i++) {
    let v = 0;
    while (v === 0) v = Math.floor(Math.random() * 255) + 1;
    em[i] = v;
  }
  em[2 + psLen] = 0;
  em.set(msg, 3 + psLen);
  const m = bigIntFromBytes(em);
  const c = modPow(m, RSA_PUB_E, RSA_PUB_N);
  return bigIntToBytes(c, k);
}

// ---------- SHA-256 (pure JS, QuickJS safe) ----------
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);
function sha256Bytes(input) {
  const msg = input instanceof Uint8Array ? input : utf8Encode(String(input));
  const bitLen = msg.length * 8;
  const padLen = ((msg.length + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(padLen);
  buf.set(msg);
  buf[msg.length] = 0x80;
  const hiLen = Math.floor(bitLen / 0x100000000);
  const loLen = bitLen >>> 0;
  buf[padLen - 8] = (hiLen >>> 24) & 0xff; buf[padLen - 7] = (hiLen >>> 16) & 0xff;
  buf[padLen - 6] = (hiLen >>> 8) & 0xff; buf[padLen - 5] = hiLen & 0xff;
  buf[padLen - 4] = (loLen >>> 24) & 0xff; buf[padLen - 3] = (loLen >>> 16) & 0xff;
  buf[padLen - 2] = (loLen >>> 8) & 0xff; buf[padLen - 1] = loLen & 0xff;
  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      w[i] = ((buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = ((a >>> 7) | (a << 25)) ^ ((a >>> 18) | (a << 14)) ^ (a >>> 3);
      const s1 = ((b >>> 17) | (b << 15)) ^ ((b >>> 19) | (b << 13)) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ ((~e) & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  const out = new Uint8Array(32);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (hs[i] >>> 24) & 0xff; out[i * 4 + 1] = (hs[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (hs[i] >>> 8) & 0xff; out[i * 4 + 3] = hs[i] & 0xff;
  }
  return out;
}
function sha256HexUpper(str) {
  const b = sha256Bytes(str);
  let s = '';
  for (let i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
  return s.toUpperCase();
}

// ---------- AES-GCM (128/256, 96-bit IV, no AAD) ----------
function gcmXor128(a, b) { return [a[0] ^ b[0], a[1] ^ b[1], a[2] ^ b[2], a[3] ^ b[3]]; }
function gcmGfMul(X, H) {
  const Z = [0, 0, 0, 0];
  const V = H.slice();
  for (let i = 0; i < 128; i++) {
    if ((X[i >> 5] >>> (31 - (i & 31))) & 1) {
      Z[0] ^= V[0]; Z[1] ^= V[1]; Z[2] ^= V[2]; Z[3] ^= V[3];
    }
    const lsb = V[3] & 1;
    const v3 = (V[3] >>> 1) | ((V[2] & 1) << 31);
    const v2 = (V[2] >>> 1) | ((V[1] & 1) << 31);
    const v1 = (V[1] >>> 1) | ((V[0] & 1) << 31);
    const v0 = (V[0] >>> 1) ^ (lsb ? 0xE1000000 : 0);
    V[0] = v0 >>> 0; V[1] = v1 >>> 0; V[2] = v2 >>> 0; V[3] = v3 >>> 0;
  }
  return Z;
}
function gcmWords(bytes, off) {
  return [
    ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0,
    ((bytes[off + 4] << 24) | (bytes[off + 5] << 16) | (bytes[off + 6] << 8) | bytes[off + 7]) >>> 0,
    ((bytes[off + 8] << 24) | (bytes[off + 9] << 16) | (bytes[off + 10] << 8) | bytes[off + 11]) >>> 0,
    ((bytes[off + 12] << 24) | (bytes[off + 13] << 16) | (bytes[off + 14] << 8) | bytes[off + 15]) >>> 0
  ];
}
function aesGcmDecrypt(keyBytes, ivBytes, cipherBytes, tagBytes) {
  const key = keyBytes instanceof Uint8Array ? keyBytes : utf8Encode(String(keyBytes));
  const iv = ivBytes instanceof Uint8Array ? ivBytes : utf8Encode(String(ivBytes));
  if (iv.length !== 12) throw new Error('AES-GCM IV must be 12 bytes');
  if (![16, 24, 32].indexOf(key.length) >= 0) { /* keep validation simple */ }
  if ([16, 24, 32].indexOf(key.length) < 0) throw new Error('AES-GCM key must be 16/24/32 bytes');
  const expanded = aesExpandKey(key);
  const zero = new Uint8Array(16);
  const hb = aesEncryptBlock(zero, expanded);
  const H = gcmWords(hb, 0);
  const j0 = new Uint8Array(16);
  j0.set(iv); j0[15] = 1;
  const ctr = j0.slice(); ctr[15] = 2;
  const out = new Uint8Array(cipherBytes.length);
  let pos = 0;
  while (pos < cipherBytes.length) {
    const ks = aesEncryptBlock(ctr, expanded);
    for (let i = 0; i < 16 && pos < cipherBytes.length; i++, pos++) out[pos] = cipherBytes[pos] ^ ks[i];
    let carry = 1;
    for (let i = 15; i >= 12 && carry; i--) {
      const v = ctr[i] + carry;
      ctr[i] = v & 0xff; carry = v > 0xff ? 1 : 0;
    }
  }
  let Y = [0, 0, 0, 0];
  for (let off = 0; off < cipherBytes.length; off += 16) {
    const block = new Uint8Array(16);
    const n = Math.min(16, cipherBytes.length - off);
    block.set(cipherBytes.subarray(off, off + n));
    Y = gcmGfMul(gcmXor128(Y, gcmWords(block, 0)), H);
  }
  const cBits = cipherBytes.length * 8;
  const lenBlock = [0, 0, Math.floor(cBits / 0x100000000) >>> 0, (cBits >>> 0)];
  Y = gcmGfMul(gcmXor128(Y, lenBlock), H);
  const e0 = aesEncryptBlock(j0, expanded);
  const tagExp = new Uint8Array(16);
  const e0w = gcmWords(e0, 0);
  const tw = gcmXor128(Y, e0w);
  for (let i = 0; i < 4; i++) {
    tagExp[i * 4] = (tw[i] >>> 24) & 0xff; tagExp[i * 4 + 1] = (tw[i] >>> 16) & 0xff;
    tagExp[i * 4 + 2] = (tw[i] >>> 8) & 0xff; tagExp[i * 4 + 3] = tw[i] & 0xff;
  }
  const tag = tagBytes instanceof Uint8Array ? tagBytes : utf8Encode(String(tagBytes));
  if (tag.length !== 16) throw new Error('AES-GCM tag must be 16 bytes');
  let diff = 0;
  for (let i = 0; i < 16; i++) diff |= tagExp[i] ^ tag[i];
  if (diff !== 0) throw new Error('AES-GCM tag mismatch');
  return out;
}

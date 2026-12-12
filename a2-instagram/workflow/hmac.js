// HMAC-SHA256 in plain JS (no require), so it runs inside an n8n Code node where 'crypto' may be blocked.
// Input: Uint8Array or string. Output: lowercase hex. Tested against node:crypto in tests/hmac.test.mjs.
function hmacSha256Hex(keyInput, msgInput) {
  const enc = s => (typeof s === 'string' ? Uint8Array.from(Buffer.from(s, 'utf8')) : Uint8Array.from(s));
  const primes = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every(p => n % p)) primes.push(n);
  const K = primes.map(p => Math.floor((Math.cbrt(p) % 1) * 4294967296) >>> 0);
  const H0 = primes.slice(0, 8).map(p => Math.floor((Math.sqrt(p) % 1) * 4294967296) >>> 0);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  function sha(bytes) {
    const len = bytes.length;
    const total = (((len + 9 + 63) >> 6) << 6);
    const m = new Uint8Array(total);
    m.set(bytes); m[len] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(total - 8, Math.floor((len * 8) / 4294967296)); dv.setUint32(total - 4, (len * 8) >>> 0);
    const H = H0.slice(); const w = new Array(64);
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
    }
    const out = new Uint8Array(32); const odv = new DataView(out.buffer);
    H.forEach((v, i) => odv.setUint32(i * 4, v));
    return out;
  }
  let key = enc(keyInput);
  if (key.length > 64) key = sha(key);
  const ipad = new Uint8Array(64).fill(0x36), opad = new Uint8Array(64).fill(0x5c);
  key.forEach((b, i) => { ipad[i] ^= b; opad[i] ^= b; });
  const msg = enc(msgInput);
  const inner = sha(Uint8Array.from([...ipad, ...msg]));
  const outer = sha(Uint8Array.from([...opad, ...inner]));
  return Array.from(outer, b => b.toString(16).padStart(2, '0')).join('');
}
if (typeof module !== 'undefined') module.exports = { hmacSha256Hex };

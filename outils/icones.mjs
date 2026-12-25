// Dessine l'icône (arc à pierres alternées) en PNG, sans dépendance.
import fs from 'node:fs'; import zlib from 'node:zlib';
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; };
const bloc = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8); o.writeUInt32BE(d.length); o.writeUInt32BE(crc(b), 4); return Buffer.concat([o.subarray(0, 4), b, o.subarray(4)]); };
function couleur(x, y) {
  const dx = x - .5, dy = .56 - y, d = Math.hypot(dx, dy), P = [239, 230, 211], N = [38, 41, 46], F = [11, 79, 108];
  if (dy >= 0) { if (d > .32) return F; if (d > .19) { const a = Math.PI - Math.atan2(dy, dx), k = Math.min(6, Math.floor(a / Math.PI * 7)); return k === 3 ? [207, 47, 73] : k % 2 ? P : N; } return [143, 208, 224]; }
  const ax = Math.abs(dx); if (y > .8 || ax > .32) return F; if (ax > .19) return Math.floor((y - .56) / .08) % 2 ? N : P; return [251, 227, 192];
}
fs.mkdirSync('icones', { recursive: true });
for (const n of [180, 192, 512]) {
  const l = Buffer.alloc(n * (n * 3 + 1)), S = 4;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = [0, 0, 0]; for (let i = 0; i < S * S; i++) couleur((x + (i % S + .5) / S) / n, (y + ((i / S | 0) + .5) / S) / n).forEach((v, k) => c[k] += v); c.forEach((v, k) => { l[y * (n * 3 + 1) + 1 + x * 3 + k] = v / S / S; }); }
  const h = Buffer.alloc(13); h.writeUInt32BE(n); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  fs.writeFileSync(`icones/icone-${n}.png`, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', h), bloc('IDAT', zlib.deflateSync(l)), bloc('IEND', Buffer.alloc(0))]));
}

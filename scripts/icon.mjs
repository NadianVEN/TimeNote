// Transforme les dessins de logo/final/ (faits par scripts/logo.py) en assets/icon.ico (16 à 256 px) et assets/icon.png
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const file = s => s === 20 || s === 40 ? 'icone-petite-20' : s <= 32 ? 'icone-petite' : 'icone';
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage(), imgs = [];
for (const s of [16, 20, 24, 32, 40, 48, 64, 128, 256]) {
  const svg = fs.readFileSync(`logo/final/${file(s)}.svg`, 'utf8').replace('<svg ', `<svg width="${s}" height="${s}" `);
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
  imgs.push([s, await p.screenshot({ omitBackground: true })]);
}
await b.close();
const head = Buffer.alloc(6 + 16 * imgs.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4); let off = head.length;
imgs.forEach(([s, d], i) => { const o = 6 + 16 * i; head[o] = head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(d.length, o + 8); head.writeUInt32LE(off, o + 12); off += d.length; });
fs.writeFileSync('assets/icon.ico', Buffer.concat([head, ...imgs.map(x => x[1])])); fs.writeFileSync('assets/icon.png', imgs.at(-1)[1]);

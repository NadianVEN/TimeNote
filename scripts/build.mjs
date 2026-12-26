// Fabrique l'application Windows dans dist/. Usage : npm run build
import { packager } from '@electron/packager';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const keep = ['/package.json', '/main.js', '/preload.cjs', '/src', '/assets'];
const [out] = await packager({
  dir: root, out: path.join(root, 'dist'), overwrite: true, platform: 'win32', arch: 'x64', name: 'Mon agenda',
  asar: true, prune: false, icon: path.join(root, 'assets', 'icon.ico'), electronLanguages: ['fr', 'en-US'],
  ignore: f => f !== '' && !keep.some(k => f === k || f.startsWith(k + '/')),
  win32metadata: { FileDescription: 'Mon agenda', ProductName: 'Mon agenda', CompanyName: 'Mon agenda' },
});
const loc = path.join(out, 'locales');
for (const f of fs.readdirSync(loc)) if (!/^(fr|en-US)\.pak$/.test(f)) fs.rmSync(path.join(loc, f));
console.log(out);

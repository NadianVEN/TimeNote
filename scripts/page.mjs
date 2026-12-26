// Prépare la page qui ouvre les liens partagés dans dist/page (vide de toute donnée). Usage : npm run page
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'dist', 'page');
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'page'), out, { recursive: true });
for (const f of ['lib/dates.js', 'lib/partage.js', 'fonts/LICENSE', 'fonts/bricolage-grotesque-latin-wght-normal.woff2']) fs.cpSync(path.join(root, 'src', f), path.join(out, f));
console.log(out);

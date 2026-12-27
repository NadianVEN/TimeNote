// Prépare la page à installer sur iPhone dans dist/iphone (vide de toute donnée). Usage : npm run iphone
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'dist', 'iphone');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'src'), out, { recursive: true, filter: f => !/reminder\.(js|html)$/.test(f) }); fs.cpSync(path.join(root, 'iphone'), out, { recursive: true });
const swap = (t, a, b) => { if (t.split(a).length !== 2) throw new Error('à revoir : ' + a); return t.replace(a, () => b); };
let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
html = swap(html, "form-action 'none'", "form-action 'none'; manifest-src 'self'; worker-src 'self'; connect-src 'self'");
html = swap(html, '<title>TimeNote</title>', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icone-180.png">\n<link rel="icon" href="icone-192.png">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="TimeNote">\n<meta name="description" content="Un agenda simple, sans compte, qui marche sans internet.">\n<title>TimeNote</title>');
fs.writeFileSync(path.join(out, 'index.html'), html);
// Safari d'avant iOS 17.5 ne connaît pas light-dark() : un message plutôt qu'une page sans couleurs.
fs.appendFileSync(path.join(out, 'style.css'), `\n@supports not (color: light-dark(#000, #fff)) { body > * { display: none !important; } body::before { content: "Mise à jour nécessaire. TimeNote demande iOS 17.5 ou plus récent : ouvrez Réglages, Général, puis Mise à jour logicielle."; display: block; padding: 48px 24px; font: 18px/1.5 system-ui; color: #111; } html, body { background: #fff; } }\n`);
const files = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== 'sw.js').map(f => path.relative(out, path.join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const hash = crypto.createHash('sha256'); for (const f of files) hash.update(f).update(fs.readFileSync(path.join(out, f)));
const sw = path.join(out, 'sw.js'); let t = swap(fs.readFileSync(sw, 'utf8'), '__VERSION__', 'timenote-' + hash.digest('hex').slice(0, 12));
fs.writeFileSync(sw, swap(t, '/* FICHIERS */', ['./', ...files].map(f => JSON.stringify(f)).join(', '))); fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(out, files.length + ' fichiers');

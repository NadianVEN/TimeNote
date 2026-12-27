// Fabrique l'application Android : dist/TimeNote-<version>.apk. Usage : npm run android [-- essai] [version=1.2.3]
// Sans Android Studio : il faut seulement Java (17 ou plus). Les outils libres de Google sont téléchargés une fois, puis contrôlés.
// Clé de signature : dossier donné par TIMENOTE_CLE (cle.p12 et mot-de-passe.txt). Sans elle, une clé d'essai est créée : l'apk ne doit pas être publié.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const [os, exe, aaptSha] = { win32: ['windows', '.exe', '0cca28660dd8f8ac75c28023c14e929392e6d094ddac1564945d6ceca8fc6df8'], linux: ['linux', '', 'fa1014cb1431622d292ef55ba870e75882ea19987bec541698b912f446a2d08f'] }[process.platform] || [];
if (!os) throw new Error('À lancer sous Windows ou Linux.');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), src = path.join(root, 'android'), work = path.join(root, 'dist', 'android'), tools = path.join(root, 'node_modules', '.android');
const test = process.argv.includes('essai'), version = /(?<=^version=)\d{1,2}\.\d{1,2}\.\d{1,2}$/m.exec(process.argv.join('\n'))?.[0] || JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version; // une autre version : pour essayer les mises à jour
const G = 'https://dl.google.com/dl/android/maven2/com/android/tools/', M = 'https://repo1.maven.org/maven2/org/robolectric/android-all/16-robolectric-13921718-2/';
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }).toString();
const jdk = /java\.home = (.+)/.exec(spawnSync(process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java', ['-XshowSettings:properties', '-version']).stderr.toString())[1].trim();
const bin = n => process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', n) : n;
const walk = (d, ext) => fs.readdirSync(d, { recursive: true }).filter(f => f.endsWith(ext)).map(f => path.join(d, f));

async function telecharger(url) { // un site chargé répond parfois « plus tard » (429, 5xx)
  for (let i = 1; ; i++) { const r = await fetch(url); if (r.ok) return Buffer.from(await r.arrayBuffer()); if (i === 5 || (r.status !== 429 && r.status < 500)) throw new Error(url + ' : ' + r.status); await new Promise(ok => setTimeout(ok, i * 10000)); }
}
async function tool(name, url, sha) {
  const f = path.join(tools, name, name + '.jar'), sum = () => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  if (!fs.existsSync(f)) { console.log('téléchargement :', url); const b = await telecharger(url); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); }
  if (sum() !== sha) { fs.rmSync(f); throw new Error(name + ' : fichier abîmé ou modifié, retiré. Relancez.'); }
  return f;
}
const [r8, aapt, apksig, android] = await Promise.all([
  tool('r8', G + 'r8/9.6.3/r8-9.6.3.jar', '1b6a1ae2e088c7821256c71e1e5df7b0d0b1e4ed397bede779bfe116754895ac'),
  tool('aapt2', G + 'build/aapt2/9.5.3-16666295/aapt2-9.5.3-16666295-' + os + '.jar', aaptSha),
  tool('apksig', G + 'build/apksig/9.5.3/apksig-9.5.3.jar', '7ae2e5980c77d853e3513074ee7c822bbdcdcde1668889d17faa7fe8bc8aa821'),
  tool('android', M + 'android-all-16-robolectric-13921718-2.jar', 'ead18e465e8a4c2b93a59d7d7a68c1830f3cd8f1b6bcdfd96f45d658ba979ce3')]);
const aapt2 = path.join(tools, 'aapt2', 'aapt2' + exe);
if (!fs.existsSync(aapt2)) { execFileSync(bin('jar'), ['xf', aapt, 'aapt2' + exe], { cwd: path.dirname(aapt2) }); fs.chmodSync(aapt2, 0o755); }

fs.rmSync(work, { recursive: true, force: true }); for (const d of ['gen', 'classes', 'dex', 'assets']) fs.mkdirSync(path.join(work, d), { recursive: true });
const w = (...p) => path.join(work, ...p);
fs.cpSync(path.join(root, 'src'), w('assets', 'www'), { recursive: true, filter: f => !/reminder\.(js|html)$/.test(f) });
run(aapt2, ['compile', '--dir', path.join(src, 'res'), '-o', w('res.zip')]);
if (test) run(aapt2, ['compile', '--dir', path.join(src, 'essai'), '-o', w('essai.zip')]); // les mises à jour y viennent de l'ordinateur d'essai, pas de GitHub
const [a, b, c] = version.split('.').map(Number);
run(aapt2, ['link', '-I', android, '--manifest', path.join(src, 'AndroidManifest.xml'), '-A', w('assets'), '--java', w('gen'), '--version-name', version, '--version-code', String(a * 10000 + b * 100 + c), ...(test ? ['--debug-mode', '-R', w('essai.zip')] : []), '-o', w('base.apk'), w('res.zip')]);
run(bin('javac'), ['--release', '11', '-encoding', 'UTF-8', '-Xlint:-options', '-nowarn', '-classpath', android, '-d', w('classes'), ...walk(path.join(src, 'java'), '.java'), ...walk(w('gen'), '.java')]);
run(bin('java'), ['-cp', r8, 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', android, '--lib', jdk, '--output', w('dex'), ...walk(w('classes'), '.class')]);

let key = process.env.TIMENOTE_CLE; const own = !!key; key ||= path.join(root, 'dist', 'cle-essai'); const p12 = path.join(key, 'cle.p12'), pass = path.join(key, 'mot-de-passe.txt');
if (!fs.existsSync(p12)) {
  if (own) throw new Error('clé absente : ' + p12);
  fs.mkdirSync(key, { recursive: true }); fs.writeFileSync(pass, crypto.randomBytes(24).toString('hex'));
  run(bin('keytool'), ['-genkeypair', '-keystore', p12, '-storetype', 'PKCS12', '-storepass:file', pass, '-alias', 'timenote', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '18250', '-dname', 'CN=TimeNote essai']);
}
const out = path.join(root, 'dist', `TimeNote-${version}${own && !test ? '' : '-essai'}.apk`);
console.log(run(bin('java'), ['-cp', apksig, path.join(src, 'outils', 'Emballer.java'), w('base.apk'), w('dex', 'classes.dex'), p12, pass, out]).trim());
console.log(out, (fs.statSync(out).size / 1024).toFixed(0) + ' Ko');

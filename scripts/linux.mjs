// Fabrique les fichiers Linux dans dist/ : un .deb (Ubuntu, Debian, Mint…) et un .tar.gz (les autres). Usage : npm run linux
// Écrit les archives lui-même : ça marche aussi depuis Windows, qui ne connaît pas les droits d'exécution de Linux.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist'), app = path.join(dist, 'TimeNote-linux-x64');
const { version, description } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const now = Math.floor(Date.now() / 1000);

function tar(entries) { // [chemin, contenu ou null pour un dossier, droits]
  const out = [];
  for (const [name, body, mode] of entries) {
    if (Buffer.byteLength(name) > 100) throw new Error('Chemin trop long : ' + name);
    const h = Buffer.alloc(512), oct = (n, at, len) => h.write(n.toString(8).padStart(len - 1, '0'), at);
    h.write(name, 0); oct(mode, 100, 8); oct(0, 108, 8); oct(0, 116, 8); oct(body?.length ?? 0, 124, 12); oct(now, 136, 12);
    h.fill(' ', 148, 156); h.write(body ? '0' : '5', 156); h.write('ustar\0' + '00', 257); h.write('root', 265); h.write('root', 297);
    h.write(h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148);
    out.push(h); if (body) out.push(body, Buffer.alloc((512 - body.length % 512) % 512));
  }
  return gzipSync(Buffer.concat([...out, Buffer.alloc(1024)]), { level: 9 });
}
function ar(files) {
  const out = [Buffer.from('!<arch>\n')];
  for (const [name, body] of files) out.push(Buffer.from(`${name.padEnd(16)}${String(now).padEnd(12)}${'0'.padEnd(6)}${'0'.padEnd(6)}${'100644'.padEnd(8)}${String(body.length).padEnd(10)}\`\n`), body, Buffer.alloc(body.length % 2, '\n'));
  return Buffer.concat(out);
}

// Lanceur. Sous Wayland, une application ne peut ni se placer ni rester devant les autres : les rappels passent donc par X11 quand il est là.
const launcher = Buffer.from(`#!/bin/sh
here=$(dirname "$(readlink -f "$0")")
[ -n "$DISPLAY" ] && set -- --ozone-platform=x11 "$@"
exec "$here/timenote-bin" "$@"
`);
const exec = f => /(^|\/)(timenote-bin|chrome_crashpad_handler)$|\.so(\.\d+)*$/.test(f);
function files(prefix, sandbox) {
  const list = [[prefix, null, 0o755], [prefix + 'timenote', launcher, 0o755]];
  const walk = (dir, rel) => { for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name), r = rel + f.name;
    if (f.isDirectory()) { list.push([r + '/', null, 0o755]); walk(p, r + '/'); }
    else list.push([r, fs.readFileSync(p), f.name === 'chrome-sandbox' ? sandbox : exec(r) ? 0o755 : 0o644]);
  } };
  walk(app, prefix); return list;
}
const icon = fs.readFileSync(path.join(root, 'assets', 'icon.png'));
const desktop = Buffer.from(`[Desktop Entry]
Type=Application
Name=TimeNote
GenericName=Agenda
Comment=${description}
Exec=/opt/TimeNote/timenote
Icon=timenote
Terminal=false
Categories=Office;Calendar;
Keywords=agenda;calendrier;rappel;rendez-vous;
StartupWMClass=TimeNote
Actions=quitter;

[Desktop Action quitter]
Name=Quitter (coupe les rappels)
Exec=/opt/TimeNote/timenote --quit
`);

const dirs = (...d) => d.map(x => [x, null, 0o755]);
const data = [
  ...dirs('./', './opt/'), ...files('./opt/TimeNote/', 0o4755), // chrome-sandbox : le bac à sable de Chromium demande ces droits, et sans lui Ubuntu refuse d'ouvrir l'application
  ...dirs('./usr/', './usr/share/', './usr/share/applications/'), ['./usr/share/applications/timenote.desktop', desktop, 0o644],
  ...dirs('./usr/share/icons/', './usr/share/icons/hicolor/', './usr/share/icons/hicolor/256x256/', './usr/share/icons/hicolor/256x256/apps/'), ['./usr/share/icons/hicolor/256x256/apps/timenote.png', icon, 0o644],
];
const control = Buffer.from(`Package: timenote
Version: ${version}
Architecture: amd64
Maintainer: NadianVEN <NadianVEN@users.noreply.github.com>
Installed-Size: ${Math.ceil(data.reduce((n, [, b]) => n + (b?.length ?? 0), 0) / 1024)}
Depends: libgtk-3-0t64 | libgtk-3-0, libnss3, libasound2t64 | libasound2, libgbm1, libxtst6, libatspi2.0-0t64 | libatspi2.0-0, libnotify4, xdg-utils
Section: utils
Priority: optional
Homepage: https://github.com/NadianVEN/TimeNote
Description: ${description}
`);
const save = (name, buf) => { fs.writeFileSync(path.join(dist, name), buf); console.log(name, (buf.length / 1e6).toFixed(1) + ' Mo'); };
save(`TimeNote-${version}-linux.deb`, ar([['debian-binary', Buffer.from('2.0\n')], ['control.tar.gz', tar([['./', null, 0o755], ['./control', control, 0o644]])], ['data.tar.gz', tar(data)]]));
save(`TimeNote-${version}-linux.tar.gz`, tar(files('TimeNote/', 0o755)));

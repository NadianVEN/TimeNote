// Fabrique le .exe d'installation dans dist/. Usage : npm run build, puis npm run installeur (il faut Inno Setup 6)
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'));
const iscc = [process.env.LOCALAPPDATA + '\\Programs', process.env['ProgramFiles(x86)'], process.env.ProgramFiles]
  .map(d => path.join(d, 'Inno Setup 6', 'ISCC.exe')).find(f => fs.existsSync(f));
if (!iscc) throw new Error('Inno Setup 6 est introuvable : https://jrsoftware.org/isdl.php');
execFileSync(iscc, ['/Qp', `/DVersion=${version}`, path.join(here, 'installeur.iss')], { stdio: 'inherit' });

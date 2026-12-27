// Lance la vraie application sur un dossier de données jetable
import { _electron } from 'playwright-core'; import path from 'node:path'; import fs from 'node:fs';
export async function launch(dir, args = [], exe) {
  fs.mkdirSync(dir, { recursive: true });
  const env = { ...process.env, AGENDA_DATA: dir }; delete env.ELECTRON_RUN_AS_NODE;
  const app = await _electron.launch(exe ? { executablePath: exe, args, env, colorScheme: 'no-override' } : { executablePath: path.resolve('node_modules/electron/dist/electron' + (process.platform === 'win32' ? '.exe' : '')), args: ['.', ...args], env, colorScheme: 'no-override' });
  const page = await app.firstWindow(), errors = [];
  page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.waitForLoadState('load'); await page.waitForTimeout(900);
  return { app, page, errors, data: () => JSON.parse(fs.readFileSync(path.join(dir, 'agenda.json'), 'utf8')) };
}
export const size = (app, w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => { const b = BrowserWindow.getAllWindows().find(x => x.getTitle() !== 'Rappel'); b.setMinimumSize(200, 200); b.setContentSize(w, h); }, [w, h]);

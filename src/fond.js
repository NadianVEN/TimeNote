// Arrière-plan de l'agenda : un décor de saison (decors.js), ou l'image, le GIF ou la vidéo de l'utilisateur. Une seule couche, derrière tout le reste.
// Le fichier choisi reste sur l'appareil, à part de l'agenda : il n'est ni dans les sauvegardes, ni dans les semaines partagées.
import { S, h, api, setSetting } from './state.js';
import { THEMES } from './lib/model.js';
import { paint, flying } from './decors.js';

const root = document.documentElement, box = h('div', { id: 'fond', 'aria-hidden': 'true' }), calm = matchMedia('(prefers-reduced-motion: reduce)');
const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', heic: 'image/heic', mp4: 'video/mp4', webm: 'video/webm' };
let key = '', scene = null, mine = null, shown = true, W = 0, H = 0;
document.body.prepend(box);

const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const tone = name => { const i = h('i', { style: { color: `var(--${name})` } }); document.body.append(i); dot.clearRect(0, 0, 1, 1); dot.fillStyle = getComputedStyle(i).color; i.remove(); dot.fillRect(0, 0, 1, 1); return [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3); };
const tones = () => { const desk = tone('desk'); return { desk, accent: tone('accent'), deep: desk[0] * .3 + desk[1] * .59 + desk[2] * .11 < 128 }; };

// Le genre d'un fichier se lit dans ses premiers octets, jamais dans son nom.
export function kindOf(b) {
  const text = (from, to) => String.fromCharCode(...b.subarray(from, to));
  if (text(0, 4) === 'GIF8') return 'gif'; if (text(1, 4) === 'PNG') return 'png'; if (b[0] === 0xff && b[1] === 0xd8) return 'jpg';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp'; if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  if (text(4, 8) === 'ftyp') return /^avi/.test(text(8, 12)) ? 'avif' : /^(hei|hev|mif|msf)/.test(text(8, 12)) ? 'heic' : 'mp4';
  return null;
}
async function open(bytes) {
  const kind = kindOf(bytes); if (!kind) throw new Error('fichier inconnu');
  const blob = new Blob([bytes], { type: TYPES[kind] }), url = URL.createObjectURL(blob), video = TYPES[kind].startsWith('video'), node = document.createElement(video ? 'video' : 'img');
  if (video) Object.assign(node, { muted: true, loop: true, playsInline: true, preload: 'auto' }); else node.alt = '';
  try {
    await new Promise((ok, no) => { const late = setTimeout(no, 15000); node.addEventListener(video ? 'loadeddata' : 'load', () => { clearTimeout(late); ok(); }); node.addEventListener('error', () => { clearTimeout(late); no(new Error('illisible')); }); node.src = url; if (video) node.load(); });
    if (video && !node.videoWidth) throw new Error('vidéo sans image');
    let fixed = null; // première image d'un GIF : montrée quand rien ne doit bouger
    if (['gif', 'webp', 'png', 'avif'].includes(kind)) { const m = await createImageBitmap(blob); fixed = document.createElement('canvas'); fixed.width = m.width; fixed.height = m.height; fixed.getContext('2d').drawImage(m, 0, 0); m.close(); }
    return { node, video, fixed, close() { if (video) { node.pause(); node.removeAttribute('src'); node.load(); } URL.revokeObjectURL(url); } };
  } catch (e) { URL.revokeObjectURL(url); throw e; }
}
// L'image gardée est lue une seule fois ; false : il n'y en a pas, ou elle est illisible.
const load = () => mine ??= (async () => { try { const b = await api.fond(); return b ? await open(new Uint8Array(b)) : false; } catch { return false; } })();

function decor(kind) {
  const t = tones(), back = document.createElement('canvas'), front = document.createElement('canvas'), dpr = devicePixelRatio || 1, fine = Math.min(dpr, 1.5), c = front.getContext('2d'), fly = flying(kind, W, H, t);
  paint(kind, back, W, H, Math.min(dpr, 2), t); front.width = Math.round(W * fine); front.height = Math.round(H * fine); c.scale(fine, fine); box.replaceChildren(back, front);
  let frame = 0, last = 0, time = 40; const draw = () => { c.clearRect(0, 0, W, H); fly(c, time); }; draw();
  const step = now => { frame = requestAnimationFrame(step); if (now - last < 31) return; time += Math.min(.1, (now - last) / 1000); last = now; draw(); }; // 30 images par seconde suffisent, et ménagent la batterie
  return { play(on) { if (on === !!frame) return; if (on) { last = performance.now(); frame = requestAnimationFrame(step); } else { cancelAnimationFrame(frame); frame = 0; } } };
}
function picture(m) {
  box.replaceChildren(...[m.node, m.fixed].filter(Boolean));
  return { play(on) { if (m.video) on ? m.node.play().catch(() => {}) : m.node.pause(); else if (m.fixed) { m.node.hidden = !on; m.fixed.hidden = on; } } };
}
const play = () => scene?.play(S.data.settings.fondAnime && !calm.matches && shown && !document.hidden);

export const current = () => { const s = S.data.settings; return s.fond === 'auto' ? THEMES[s.theme]?.[4] || 'none' : s.fond; };
// Appelé à chaque affichage : ne refait le fond que s'il a changé.
export async function renderFond() {
  const kind = current(), next = kind === 'none' || kind === 'image' ? kind : kind + tone('desk') + W + 'x' + H;
  root.dataset.vu = S.data.settings.fondVu;
  if (next !== key) {
    key = next; const m = kind === 'image' && await load(); if (key !== next) return;
    scene?.play(false); scene = kind === 'image' ? m ? picture(m) : null : kind === 'none' ? null : decor(kind);
    if (scene) root.dataset.fond = kind; else { delete root.dataset.fond; box.replaceChildren(); }
  }
  play();
}

// Petite image d'un fond, pour les réglages.
export async function thumb(canvas, kind) {
  const w = 120, hh = 52, c = canvas.getContext('2d');
  if (kind !== 'image') { if (kind !== 'none') { paint(kind, canvas, w, hh, 2, tones()); c.setTransform(2, 0, 0, 2, 0, 0); flying(kind, w * 3, hh * 3, tones())(Object.assign(c, {}), 40); } return kind !== 'none'; }
  const m = await load(); if (!m) return false;
  const src = m.fixed || m.node, a = src.videoWidth || src.naturalWidth || src.width, b = src.videoHeight || src.naturalHeight || src.height, k = Math.max(w / a, hh / b); canvas.width = w * 2; canvas.height = hh * 2;
  c.drawImage(src, (w - a * k), (hh - b * k), a * k * 2, b * k * 2); return true;
}
// Rend un message si le fichier ne convient pas.
export async function chooseFond() {
  const r = await api.pickFond(); if (!r) return; if (r.error) return r.error;
  const bytes = new Uint8Array(r.data); let m;
  try { m = await open(bytes); } catch { return 'Ce fichier ne peut pas être affiché. Essayez une image JPG ou PNG, un GIF, ou une vidéo MP4.'; }
  try { await api.keepFond(kindOf(bytes), bytes); } catch { m.close(); return "Cette image n'a pas pu être enregistrée. Vérifiez qu'il reste de la place."; }
  const old = await mine; mine = Promise.resolve(m); key = ''; setSetting({ fond: 'image' }); if (old) old.close();
}

let wait; const size = () => { const w = innerWidth, t = innerHeight; if (api.phone && w === W && t < H) return; [W, H] = [w, t]; if (api.phone) box.style.height = t + 'px'; }; size(); // au téléphone, le clavier qui s'ouvre ne déforme pas le fond
addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { size(); renderFond(); }, 160); });
document.addEventListener('visibilitychange', play); calm.addEventListener('change', play);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => renderFond());
api.on('visible', v => { shown = v; play(); }); // sur ordinateur, la page ne sait pas que sa fenêtre est cachée

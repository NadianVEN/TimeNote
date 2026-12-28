// Les trois décors de saison, dessinés à la main : un paysage fixe (paint) et ce qui bouge devant (flying). Leurs teintes partent du thème, pour aller avec tous.
const WHITE = [255, 255, 255], BLACK = [0, 0, 0], TAU = Math.PI * 2;
export const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c, a = 1) => `rgb(${c.join(' ')} / ${a})`;
const dice = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647; // hasard toujours identique : le paysage ne change pas d'un jour à l'autre
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

function sky(c, w, h, ...stops) { const g = c.createLinearGradient(0, 0, 0, h); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), css(s))); c.fillStyle = g; c.fillRect(0, 0, w, h); }
function glow(c, x, y, r, col, a) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, css(col, a)); g.addColorStop(1, css(col, 0)); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
function disc(c, x, y, r, fill) { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
// Une colline ; rend la hauteur du sol à chaque endroit, pour y poser un arbre.
function hill(c, w, h, base, amp, phase, col) {
  const y = x => h * base + h * amp * (Math.sin(x / w * 4.2 + phase) + .45 * Math.sin(x / w * 9.7 + phase * 2.3));
  c.fillStyle = css(col); c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, y(x)); c.lineTo(w + 8, h); c.fill(); return y;
}
function fir(c, x, y, s, col, snow, lamps, r) {
  c.fillStyle = css(mix(col, BLACK, .45)); c.fillRect(x - s * .035, y - s * .12, s * .07, s * .14);
  for (let i = 0; i < 4; i++) {
    const b = y - s * (.08 + i * .2), t = b - s * (.42 - i * .05), k = s * (.34 - i * .066), at = p => t + (b - t) * p;
    c.fillStyle = css(mix(col, BLACK, .16 - i * .05)); c.beginPath(); c.moveTo(x, t); c.quadraticCurveTo(x + k * .35, at(.6), x + k, b); c.quadraticCurveTo(x, b + s * .075, x - k, b); c.quadraticCurveTo(x - k * .35, at(.6), x, t); c.fill();
    if (snow) { c.fillStyle = css(snow, .92); c.beginPath(); c.moveTo(x, t); c.quadraticCurveTo(x + k * .3, at(.55), x + k * .62, at(.76)); c.quadraticCurveTo(x + k * .38, at(.66), x + k * .22, at(.72)); c.quadraticCurveTo(x + k * .06, at(.5), x - k * .12, at(.68)); c.quadraticCurveTo(x - k * .3, at(.6), x - k * .62, at(.76)); c.quadraticCurveTo(x - k * .3, at(.55), x, t); c.fill(); }
    if (lamps) for (let j = -1; j <= 1; j++) { const lx = x + j * k * .55 + (r() - .5) * k * .2, ly = b - s * .015 - Math.abs(j) * s * .012, l = lamps[Math.floor(r() * lamps.length)]; glow(c, lx, ly, s * .06, l, .75); disc(c, lx, ly, Math.max(1, s * .014), css(l)); }
  }
  if (lamps) { const t = y - s * 1.0; glow(c, x, t, s * .13, lamps[0], .8); c.fillStyle = css(lamps[0]); c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = s * (i % 2 ? .018 : .045); c.lineTo(x + Math.cos(a) * q, t + Math.sin(a) * q); } c.fill(); }
}
function branch(c, x, y, len, a, thick, r) {
  const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; c.lineWidth = thick; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + .35) * len * .5, y + Math.sin(a + .35) * len * .5, x2, y2); c.stroke();
  if (len < 5 || thick < .7) return; for (const d of [-.55 - r() * .3, .2 + r() * .5]) branch(c, x2, y2, len * (.62 + r() * .16), a + d, thick * .62, r);
}
function pumpkin(c, x, y, s, lit) {
  const o = [240, 118, 28]; if (lit) glow(c, x, y - s * .4, s * 1.5, [255, 150, 40], .38);
  c.fillStyle = css([92, 120, 52]); c.beginPath(); c.moveTo(x - s * .05, y - s * .72); c.quadraticCurveTo(x - s * .02, y - s * .95, x + s * .16, y - s * .98); c.lineTo(x + s * .2, y - s * .9); c.quadraticCurveTo(x + s * .08, y - s * .85, x + s * .08, y - s * .7); c.fill();
  for (const [d, k] of [[-.36, .3], [.36, .3], [-.2, .15], [.2, .15], [0, 0]]) { c.fillStyle = css(mix(o, BLACK, k)); c.beginPath(); c.ellipse(x + d * s, y - s * .38, s * .27, s * .4, 0, 0, TAU); c.fill(); }
  c.fillStyle = css(lit ? [255, 226, 120] : [60, 22, 10]); c.beginPath();
  for (const m of [-1, 1]) { c.moveTo(x + m * s * .1, y - s * .42); c.lineTo(x + m * s * .34, y - s * .42); c.lineTo(x + m * s * .22, y - s * .62); }
  c.moveTo(x - s * .4, y - s * .32); c.quadraticCurveTo(x, y - s * .2, x + s * .4, y - s * .32); c.quadraticCurveTo(x + s * .22, y - s * .04, x + s * .1, y - s * .06); c.lineTo(x + s * .06, y - s * .14); c.lineTo(x - s * .06, y - s * .14); c.lineTo(x - s * .1, y - s * .06); c.quadraticCurveTo(x - s * .24, y - s * .05, x - s * .4, y - s * .32); c.fill();
}
function house(c, x, y, s, col) {
  c.fillStyle = css(col); c.beginPath(); c.moveTo(x - s * .3, y + s * .1); c.lineTo(x - s * .27, y - s * .5); c.lineTo(x - s * .37, y - s * .48); c.lineTo(x - s * .06, y - s * .84); c.lineTo(x + s * .1, y - s * .62); c.lineTo(x + s * .1, y - s * .92); c.lineTo(x + s * .05, y - s * .92); c.lineTo(x + s * .21, y - s * 1.3); c.lineTo(x + s * .37, y - s * .9); c.lineTo(x + s * .31, y - s * .9); c.lineTo(x + s * .32, y + s * .1); c.fill();
  c.fillStyle = css([255, 190, 80]); for (const [a, b, k, l] of [[-.17, -.42, .11, .16], [.02, -.42, .1, .16], [.17, -.8, .08, .14], [-.07, -.66, .07, .08]]) c.fillRect(x + a * s, y + b * s, k * s, l * s);
}
function roundTree(c, x, y, s, col, r) {
  c.strokeStyle = css([92, 58, 34]); c.lineCap = 'round'; c.lineWidth = s * .07; c.beginPath(); c.moveTo(x, y + s * .03); c.lineTo(x, y - s * .55); c.moveTo(x, y - s * .3); c.lineTo(x + s * .15, y - s * .5); c.moveTo(x, y - s * .36); c.lineTo(x - s * .14, y - s * .54); c.stroke();
  for (let i = 0; i < 15; i++) { const a = r() * TAU, d = Math.sqrt(r()) * .26, k = i / 14; disc(c, x + Math.cos(a) * d * s, y - s * .7 + Math.sin(a) * d * s * .85, s * (.17 - k * .05), css(mix(mix(col, BLACK, .2), mix(col, [255, 214, 110], .35), k))); }
}

/* ---------- Paysages. o : largeur, hauteur, couleurs du thème, thème sombre ou non ---------- */
const PAINT = {
  neige(c, w, h, { deep, desk, accent }, r) {
    const u = Math.min(h, w * 1.25) / 100, snow = deep ? [240, 246, 255] : WHITE, green = deep ? [30, 88, 66] : [104, 152, 142], cold = deep ? [70, 92, 140] : [150, 184, 226];
    if (deep) sky(c, w, h, mix(desk, BLACK, .4), mix(desk, cold, .3), mix(mix(desk, accent, .42), WHITE, .08)); else sky(c, w, h, mix(desk, cold, .5), mix(desk, cold, .22), WHITE);
    if (deep) for (let i = 0; i < 70; i++) disc(c, r() * w, r() * h * .6, .5 + r() * 1.1, css(WHITE, .25 + r() * .6));
    glow(c, w * .72, h * .36, u * 34, deep ? [255, 236, 200] : WHITE, .42); disc(c, w * .72, h * .36, u * 6, css(deep ? [255, 243, 218] : WHITE));
    const far = hill(c, w, h, .66, .035, .6, deep ? mix(desk, cold, .55) : mix(WHITE, cold, .42)); for (let x = u * 2; x < w; x += u * (3 + r() * 5)) fir(c, x, far(x) + u, u * (8 + r() * 8), deep ? mix(green, desk, .5) : mix(green, WHITE, .5));
    const mid = hill(c, w, h, .77, .03, 2.7, deep ? mix(mix(cold, snow, .45), desk, .2) : mix(WHITE, cold, .24)); for (let x = u * 5; x < w; x += u * (11 + r() * 15)) fir(c, x, mid(x) + u, u * (17 + r() * 11), mix(green, desk, .18), snow);
    const near = hill(c, w, h, .9, .022, 4.6, snow); for (const p of w > h ? [.05, .13, .87, .95] : [.1, .9]) fir(c, w * p, near(w * p) + u * 1.5, u * (34 + r() * 14), green, snow, deep ? [[255, 206, 92], [255, 92, 84], [255, 244, 220]] : [[214, 150, 20], [205, 50, 56], [40, 92, 190]], r);
  },
  citrouilles(c, w, h, { deep, desk }, r) {
    const u = Math.min(h, w * 1.25) / 100, orange = [255, 122, 28], plum = [74, 40, 104], land = deep ? mix(desk, BLACK, .55) : mix(desk, plum, .72), x = w * .74, y = h * .3;
    if (deep) sky(c, w, h, mix(desk, BLACK, .3), mix(desk, plum, .75), mix(desk, orange, .72)); else sky(c, w, h, mix(desk, plum, .3), mix(desk, orange, .22), mix(WHITE, orange, .5));
    if (deep) for (let i = 0; i < 60; i++) disc(c, r() * w, r() * h * .5, .5 + r(), css(WHITE, .2 + r() * .5));
    glow(c, x, y, u * 46, [255, 190, 96], .55); disc(c, x, y, u * 15, css(deep ? [255, 220, 156] : [255, 246, 222])); for (const [a, b, k] of [[-.4, -.25, .2], [.3, .3, .26], [.1, -.5, .12], [-.2, .45, .14]]) disc(c, x + a * u * 15, y + b * u * 15, k * u * 15, css([220, 150, 80], .28));
    const far = hill(c, w, h, .72, .04, 1.4, mix(land, plum, .5)); house(c, w * .3, far(w * .3) + u * 1.5, u * 24, mix(land, plum, .18));
    c.lineCap = 'round'; const mid = hill(c, w, h, .83, .03, 3.4, mix(land, plum, .2)); c.strokeStyle = css(mix(land, BLACK, .15)); for (const [p, s] of w > h ? [[.09, 14], [.55, 9], [.92, 16]] : [[.06, 11], [.93, 13]]) branch(c, w * p, mid(w * p) + u * 2, u * s, -Math.PI / 2 + (p < .5 ? .08 : -.12), u * 1.9, r);
    const near = hill(c, w, h, .925, .014, 5.2, land); for (const [p, s] of w > h ? [[.045, 11], [.125, 7.5], [.2, 5], [.68, 6], [.8, 9], [.9, 13], [.975, 8]] : [[.14, 12], [.36, 7], [.72, 8], [.88, 13]]) pumpkin(c, w * p, near(w * p) + u * 2.4, u * s, true);
  },
  feuilles(c, w, h, { deep, desk }, r) {
    const u = Math.min(h, w * 1.25) / 100, cols = [[222, 98, 30], [196, 58, 34], [236, 160, 44], [168, 84, 34]], dim = (k, t = .3) => deep ? mix(k, desk, t) : k, sun = [255, 196, 92];
    if (deep) sky(c, w, h, mix(desk, BLACK, .25), mix(desk, [150, 70, 40], .4), mix(desk, sun, .55)); else sky(c, w, h, mix(desk, [250, 206, 150], .6), mix(WHITE, sun, .42), mix(WHITE, [255, 150, 70], .5));
    glow(c, w * .7, h * .44, u * 55, sun, .75); disc(c, w * .7, h * .44, u * 9, css(deep ? [255, 206, 130] : [255, 244, 214]));
    const far = hill(c, w, h, .64, .04, .9, dim(mix([232, 156, 92], WHITE, .28), .5)); for (let x = u * 2; x < w; x += u * (4 + r() * 5)) disc(c, x, far(x), u * (2.4 + r() * 2.6), css(dim(mix(cols[Math.floor(r() * 4)], [246, 190, 130], .55), .5)));
    const mid = hill(c, w, h, .77, .034, 2.9, dim([214, 132, 58])); for (let x = u * 4; x < w; x += u * (13 + r() * 14)) roundTree(c, x, mid(x) + u, u * (19 + r() * 10), dim(cols[Math.floor(r() * 4)]), r);
    const near = hill(c, w, h, .905, .02, 4.9, dim([166, 84, 34], .35)); for (const p of w > h ? [.05, .16, .88, .97] : [.08, .93]) roundTree(c, w * p, near(w * p) + u, u * (40 + r() * 12), dim(cols[Math.floor(r() * 3)], .12), r);
    for (let i = 0; i < w / 9; i++) { const x = r() * w; c.save(); c.translate(x, near(x) + r() * h * .09); c.rotate(r() * TAU); c.fillStyle = css(dim(cols[i % 4], .1)); c.beginPath(); c.ellipse(0, 0, u * 1.1, u * .5, 0, 0, TAU); c.fill(); c.restore(); }
  }
};
export function paint(kind, canvas, w, h, scale, tones) { canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale); const c = canvas.getContext('2d'); c.scale(scale, scale); PAINT[kind](c, w, h, tones, dice(20261227)); }

/* ---------- Ce qui bouge : flocons, chauves-souris et braises, feuilles. t en secondes ---------- */
function flakes({ deep }) { return [1, .6].map(soft => { const s = sheet(32, 32), c = s.getContext('2d'), g = c.createRadialGradient(16, 16, 0, 16, 16, 16), col = deep ? WHITE : [126, 160, 214]; g.addColorStop(0, css(col)); g.addColorStop(.45 * soft, css(col, .9)); g.addColorStop(1, css(col, 0)); c.fillStyle = g; c.fillRect(0, 0, 32, 32); return s; }); }
function leaves() {
  return [[226, 92, 26], [198, 52, 34], [242, 170, 48], [160, 80, 32]].flatMap(col => [0, 1].map(maple => {
    const s = sheet(64, 64), c = s.getContext('2d'); c.translate(32, 32); c.fillStyle = css(col); c.beginPath();
    if (maple) for (const [x, y] of [[0, -28], [6, -15], [13, -18], [12, -8], [27, -10], [20, 0], [24, 6], [10, 9], [11, 16], [2, 13], [0, 14], [-2, 13], [-11, 16], [-10, 9], [-24, 6], [-20, 0], [-27, -10], [-12, -8], [-13, -18], [-6, -15]]) c.lineTo(x, y);
    else { c.moveTo(0, -27); c.bezierCurveTo(20, -14, 16, 12, 0, 18); c.bezierCurveTo(-16, 12, -20, -14, 0, -27); }
    c.fill(); c.strokeStyle = css(mix(col, BLACK, .35)); c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -18); c.lineTo(0, 28); if (maple) { c.moveTo(0, 8); c.lineTo(17, -5); c.moveTo(0, 8); c.lineTo(-17, -5); } else { c.moveTo(0, 0); c.lineTo(9, -8); c.moveTo(0, 0); c.lineTo(-9, -8); c.moveTo(0, 9); c.lineTo(8, 2); c.moveTo(0, 9); c.lineTo(-8, 2); } c.stroke(); return s;
  }));
}
function bat(c, x, y, s, flap, col) {
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, s * .11, s * .2, 0, 0, TAU); c.moveTo(x - s * .1, y - s * .12); c.lineTo(x - s * .08, y - s * .32); c.lineTo(x, y - s * .18); c.lineTo(x + s * .08, y - s * .32); c.lineTo(x + s * .1, y - s * .12);
  for (const m of [-1, 1]) { const t = y - flap * s * .42; c.moveTo(x, y - s * .1); c.quadraticCurveTo(x + m * s * .4, t - s * .22, x + m * s, t); c.quadraticCurveTo(x + m * s * .8, t + s * .1, x + m * s * .72, y + s * .16 - flap * s * .1); c.quadraticCurveTo(x + m * s * .55, y, x + m * s * .42, y + s * .2); c.quadraticCurveTo(x + m * s * .28, y + s * .04, x, y + s * .14); }
  c.fill();
}
export function flying(kind, w, h, tones) {
  const r = dice(4242), area = w * h, many = (lo, hi, per) => Array.from({ length: Math.round(Math.min(hi, Math.max(lo, area / per))) }, () => ({ x: r(), y: r(), z: r(), p: r() * TAU, k: r() })), wrap = (v, size, m) => ((v % (size + m * 2)) + size + m * 2) % (size + m * 2) - m;
  if (kind === 'neige') {
    const S = flakes(tones), all = many(45, 130, 10500);
    return (c, t) => { for (const f of all) { const s = 4 + f.z * f.z * 15; c.globalAlpha = .55 + f.z * .45; c.drawImage(S[f.k > .5 ? 1 : 0], wrap(f.x * w + Math.sin(t * .5 + f.p) * (12 + f.z * 22) + t * 6, w, 24), wrap(f.y * h + t * (16 + f.z * 40), h, 24), s, s); } c.globalAlpha = 1; };
  }
  if (kind === 'feuilles') {
    const S = leaves(), all = many(16, 42, 34000);
    return (c, t) => { for (const f of all) { const s = 13 + f.z * 22, turn = t * (.5 + f.k * .9) + f.p; c.save(); c.translate(wrap(f.x * w + Math.sin(t * .7 + f.p) * 46 + t * 14, w, 40), wrap(f.y * h + t * (20 + f.z * 34), h, 40)); c.rotate(Math.sin(turn) * 1.3 + f.p); c.scale(.35 + .65 * Math.abs(Math.cos(turn * .8)), 1); c.drawImage(S[Math.floor(f.k * 7.99)], -s / 2, -s / 2, s, s); c.restore(); } };
  }
  const bats = many(5, 9, 150000), sparks = many(14, 34, 42000), col = css(tones.deep ? [10, 5, 14] : [58, 32, 78]), light = tones.deep ? [255, 168, 70] : [214, 98, 12];
  return (c, t) => {
    for (const f of sparks) { const y = wrap(f.y * h - t * (8 + f.z * 16), h, 10); c.globalAlpha = (.35 + .5 * Math.abs(Math.sin(t * (.6 + f.k) + f.p))) * Math.min(1, y / h + .25); disc(c, wrap(f.x * w + Math.sin(t * .6 + f.p) * 18, w, 10), y, 1 + f.z * 1.9, css(light)); } c.globalAlpha = 1;
    for (const f of bats) { const s = 13 + f.z * 26, way = f.k > .5 ? 1 : -1; bat(c, wrap(f.x * w + way * t * (22 + f.z * 40), w, 60), h * (.08 + f.y * .5) + Math.sin(t * (.8 + f.k) + f.p) * 22, s, Math.sin(t * (7 + f.k * 4) + f.p), col); }
  };
}

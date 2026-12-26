# Dessine tous les fichiers du logo « Le jour entouré » dans logo/final/ (lancé depuis la racine du projet).
# Usage : python scripts/logo.py [dossier contenant fonttools]
import sys, math, os
sys.path[:0] = sys.argv[1:2]
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
BLEU, ROUGE, CLAIR, CORAIL = '#2348b8', '#c2283a', '#ffffff', '#ff8f96'
n = lambda v: f'{v:.2f}'.rstrip('0').rstrip('.')
# Boucle : centre 112,132, rayons 93 et 63. Barre : x 175 à 205. Queue : rayons 45 et 15 autour de 220,176.
cx, cy, R, r, qx, qy, Q = 112, 132, 93, 63, 220, 176, 45
d = math.hypot(qx-cx, qy-cy); a = (R*R-Q*Q+d*d)/(2*d); k = math.sqrt(R*R-a*a)
ux, uy = (qx-cx)/d, (qy-cy)/d
jx, jy = max([(cx+a*ux-k*uy, cy+a*uy+k*ux), (cx+a*ux+k*uy, cy+a*uy-k*ux)], key=lambda p: p[1])
t = math.radians(-66); c, s = math.cos(t), math.sin(t)
LETTRE = (f'M175 132V60A15 15 0 0 1 205 60V176A15 15 0 0 0 220 191A15 15 0 0 1 220 221A45 45 0 0 1 {n(jx)} {n(jy)}'
          f'A93 93 0 1 1 {n(cx+R*c)} {n(cy+R*s)}A15 15 0 0 1 {n(cx+r*c)} {n(cy+r*s)}A63 63 0 1 0 175 132Z')
def symbole(l, j): return f'<path fill="{l}" d="{LETTRE}"/><rect fill="{j}" x="88" y="108" width="48" height="48" rx="10"/>'
def petit(o, e, j, l, p):   # o : marge, e : côté, j : côté du jour, l : trait ; boucle fermée, barre droite, sans queue
    m, f, q = o+e/2, o+e, e/2
    i = q-l
    return (f'<path fill="{CLAIR}" fill-rule="evenodd" d="M{n(m)} {n(o)}A{n(q)} {n(q)} 0 0 1 {n(f-l)} {n(m-math.sqrt(q*q-(q-l)**2))}V{n(o)}H{n(f)}V{n(f)}H{n(f-l)}V{n(m+math.sqrt(q*q-(q-l)**2))}'
            f'A{n(q)} {n(q)} 0 1 1 {n(m)} {n(o)}ZM{n(m)} {n(o+l)}A{n(i)} {n(i)} 0 1 0 {n(m)} {n(f-l)}A{n(i)} {n(i)} 0 1 0 {n(m)} {n(o+l)}Z"/>'
            f'<rect fill="{CORAIL}" x="{n(m-j/2)}" y="{n(m-j/2)}" width="{n(j)}" height="{n(j)}" rx="{p}"/>')
f = instantiateVariableFont(TTFont('src/fonts/bricolage-grotesque-latin-wght-normal.woff2'), {'wght': 700})
gs, cm, upm = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm
def mot(texte, x, base, corps, serre=-0.015):
    e, out = corps/upm, []
    for ch in texte:
        g = cm[ord(ch)]; p = SVGPathPen(gs, ntos=n); gs[g].draw(TransformPen(p, (e, 0, 0, -e, x, base))); out.append(p.getCommands()); x += gs[g].width*e + serre*corps
    return ''.join(out), x
NOM, fin = mot('Mon agenda', 276, 180, 150)
def ecrire(nom, vb, corps):
    open(f'logo/final/{nom}.svg', 'w', encoding='utf8', newline='\n').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><title>Mon agenda</title>{corps}</svg>\n')
os.makedirs('logo/final', exist_ok=True)
for suffixe, l, j, t in (('couleur', BLEU, ROUGE, '#1a2238'), ('fond-sombre', CLAIR, CORAIL, CLAIR), ('noir', '#000000', '#000000', '#000000'), ('blanc', CLAIR, CLAIR, CLAIR)):
    ecrire(f'symbole-{suffixe}', '0 0 256 256', f'<g transform="translate(1 -4)">{symbole(l, j)}</g>')
    ecrire(f'avec-nom-{suffixe}', f'0 0 {round(fin)+20} 256', symbole(l, j) + f'<path fill="{t}" d="{NOM}"/>')
ecrire('icone', '0 0 256 256', f'<rect x="5.333" y="5.333" width="245.333" height="245.333" rx="56" fill="{BLEU}"/><g transform="translate(128 128) scale(.8) translate(-124 -132)">{symbole(CLAIR, CORAIL)}</g>')
ecrire('icone-petite', '0 0 16 16', f'<rect width="16" height="16" rx="3.5" fill="{BLEU}"/>' + petit(2, 12, 4, 2, .75))
ecrire('icone-petite-20', '0 0 20 20', f'<rect width="20" height="20" rx="4.5" fill="{BLEU}"/>' + petit(3, 14, 4, 3, .75))

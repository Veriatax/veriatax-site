#!/usr/bin/env python3
"""Bilder fuer die Songs erzeugen (braucht Python 3 mit Pillow und numpy).

Neuer Song, aus dem Original-Cover (quadratisch, moeglichst gross):
    python3 _src/bilder.py <slug> <cover-datei>
  schreibt
    images/<slug>.jpg          600 px  (Vorschau in Suchmaschinen, strukturierte Daten)
    images/<slug>.webp         600 px  (grosses Cover auf der Songseite)
    images/<slug>-400.webp     400 px  (Karten auf Start- und Musikseite)
    images/thumbs/<slug>.webp  144 px  (kleine Vorschaubilder)
    images/share/<slug>.jpg    1200x630 (Vorschau beim Teilen, z. B. WhatsApp)

Fehlende WebP-Fassungen fuer alle Songs aus den vorhandenen 600-px-JPGs erzeugen:
    python3 _src/bilder.py --webp
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, 'images')

# Teilen-Bild: dunkler Grund, darauf das Cover stark weichgezeichnet als Leuchten,
# in der Mitte das Cover (500 px, runde Ecken) mit leichtem Schatten.
W, H = 1200, 630
GRUND = np.array([5, 8, 15], np.float32)
LEUCHT_GROESSE, LEUCHT_RADIUS, LEUCHT_STAERKE = 820, 60, 0.1739
SCHATTEN_RADIUS, SCHATTEN_RAND, SCHATTEN_STAERKE = 16, 12, 0.295
COVER, COVER_X, COVER_Y, ECKE = 500, 350, 65, 10


def abgerundet(x, y, w, h, r, k=4):
    """Maske eines abgerundeten Rechtecks (0..1), kantenglatt durch Vergroesserung."""
    m = Image.new('L', (W * k, H * k), 0)
    ImageDraw.Draw(m).rounded_rectangle([x * k, y * k, (x + w) * k - 1, (y + h) * k - 1], radius=r * k, fill=255)
    return np.asarray(m.resize((W, H), Image.LANCZOS), np.float32) / 255


def teilen_bild(cover):
    c = cover.convert('RGB')
    gross = c.resize((LEUCHT_GROESSE, LEUCHT_GROESSE), Image.LANCZOS)
    flaeche = Image.new('RGB', (W, H), (0, 0, 0))
    flaeche.paste(gross, ((W - LEUCHT_GROESSE) // 2, (H - LEUCHT_GROESSE) // 2))
    leuchten = np.asarray(flaeche.filter(ImageFilter.GaussianBlur(LEUCHT_RADIUS)), np.float32)
    grund = GRUND + LEUCHT_STAERKE * leuchten
    s = COVER + 2 * SCHATTEN_RAND
    schatten = Image.fromarray((abgerundet(COVER_X - SCHATTEN_RAND, COVER_Y - SCHATTEN_RAND, s, s, ECKE) * 255).astype(np.uint8))
    schatten = np.asarray(schatten.filter(ImageFilter.GaussianBlur(SCHATTEN_RADIUS)), np.float32) / 255
    grund = grund * (1 - SCHATTEN_STAERKE * schatten[..., None])
    vorne = np.zeros((H, W, 3), np.float32)
    vorne[COVER_Y:COVER_Y + COVER, COVER_X:COVER_X + COVER] = np.asarray(c.resize((COVER, COVER), Image.LANCZOS), np.float32)
    maske = abgerundet(COVER_X, COVER_Y, COVER, COVER, ECKE)[..., None]
    return Image.fromarray(np.clip(grund * (1 - maske) + vorne * maske + 0.5, 0, 255).astype(np.uint8))


def jpg(im, pfad, q):
    im.save(pfad, 'JPEG', quality=q, progressive=True, optimize=True)


def webp(im, pfad, q=80):
    im.save(pfad, 'WEBP', quality=q, method=6)


def webp_fassungen(slug, quelle):
    q = quelle.convert('RGB')
    webp(q.resize((600, 600), Image.LANCZOS), os.path.join(IMG, f'{slug}.webp'))
    webp(q.resize((400, 400), Image.LANCZOS), os.path.join(IMG, f'{slug}-400.webp'))
    webp(q.resize((144, 144), Image.LANCZOS), os.path.join(IMG, 'thumbs', f'{slug}.webp'))


def neuer_song(slug, datei):
    im = Image.open(datei).convert('RGB')
    if im.size[0] != im.size[1]:
        sys.exit(f'Cover ist nicht quadratisch: {im.size}')
    for d in ('thumbs', 'share'):
        os.makedirs(os.path.join(IMG, d), exist_ok=True)
    jpg(im.resize((600, 600), Image.LANCZOS), os.path.join(IMG, f'{slug}.jpg'), 82)
    webp_fassungen(slug, im)
    jpg(teilen_bild(im.resize((1000, 1000), Image.LANCZOS)), os.path.join(IMG, 'share', f'{slug}.jpg'), 85)
    print(slug, 'fertig')


def fehlende_webp():
    songs = json.load(open(os.path.join(ROOT, '_src', 'musik.json'), encoding='utf-8'))
    for s in songs:
        slug = s['slug']
        ziele = [f'{slug}.webp', f'{slug}-400.webp', f'thumbs/{slug}.webp']
        if all(os.path.exists(os.path.join(IMG, z)) for z in ziele):
            continue
        webp_fassungen(slug, Image.open(os.path.join(IMG, f'{slug}.jpg')))
        print(slug, 'WebP erzeugt')


if __name__ == '__main__':
    if sys.argv[1:] == ['--webp']:
        fehlende_webp()
    elif len(sys.argv) == 3:
        neuer_song(sys.argv[1], sys.argv[2])
    else:
        sys.exit(__doc__)

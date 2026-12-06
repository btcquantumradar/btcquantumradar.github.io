"""Regenerate assets/og/*.png and assets/og.png (no network, no site build).

From the repo root on macOS with system fonts and ImageMagick 7 (`magick`):
  python3 -m venv /tmp/btc-og-env
  /tmp/btc-og-env/bin/pip install Pillow==10.4.0 fonttools==4.57.0
  /tmp/btc-og-env/bin/python scripts/generate-og.py
  node --test test/og.test.mjs

Copy comes from i18n (brand + hero.tagline, with an English card-specific question); artwork from assets/logo.svg.
The face indices select regional glyphs, not OS fallback fonts. For identical
pixels use matching system fonts and renderer versions (ImageMagick 7.1.1-47).
"""
import json
import subprocess
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONTS = Path('/System/Library/Fonts')
LATIN = (FONTS / 'Supplemental/Arial Bold.ttf', 0)
FACES = {
    'en': LATIN, 'es': LATIN, 'ru': LATIN,
    'zh-Hans': (FONTS / 'STHeiti Medium.ttc', 1),
    'zh-Hant': (FONTS / 'STHeiti Medium.ttc', 0),
    'ja': (FONTS / 'ヒラギノ角ゴシック W6.ttc', 0),
    'ko': (FONTS / 'AppleSDGothicNeo.ttc', 6),
}
PAPER, INK, SUN, ALERT = '#FFF6E4', '#21170F', '#FBD440', '#F65226'
MUTED = '#6F6052'


def font(face, size):
    path, index = face
    return ImageFont.truetype(str(path), size, index=index)


def card(locale, logo):
    lang, title, subtitle = locale['lang'], locale['brand'], locale['hero']['tagline']
    if lang == 'en':
        subtitle = 'Is your address at risk of a quantum attack?'
    face = FACES[lang]
    with TTFont(face[0], fontNumber=face[1]) as tt:
        missing = set(map(ord, title + subtitle)) - tt.getBestCmap().keys()
        if missing:
            raise ValueError(f'{lang}: font lacks {sorted(map(chr, missing))}')

    im = Image.new('RGB', (1200, 630), PAPER)
    d = ImageDraw.Draw(im)
    small = font(LATIN, 22)
    d.ellipse((64, 65, 79, 80), fill=ALERT)
    d.text((96, 73), 'BTC QUANTUM RADAR', font=small, anchor='lm', fill=INK)
    d.line((64, 109, 1136, 109), fill=INK, width=2)
    d.text((1136, 73), lang.upper(), font=small, anchor='rm', fill=MUTED)

    # Keep every localized headline on one line, clear of the orbital mark.
    for size in range(76, 35, -1):
        heading = font(face, size)
        if heading.getlength(title) <= 719:
            break
    else:
        raise ValueError(f'{lang}: headline too long')
    d.text((64, 254), title, font=heading, anchor='lm', fill=INK)
    d.line((64, 318, 141, 318), width=5, fill=SUN)
    body = font(face, 33)
    joiner = '' if lang in ('ja', 'zh-Hans', 'zh-Hant') else ' '
    tokens = list(subtitle) if not joiner else subtitle.split()
    lines = ['']
    for token in tokens:
        candidate = joiner.join(filter(None, [lines[-1], token]))
        if body.getlength(candidate) > 715:
            lines.append(token)
        else:
            lines[-1] = candidate
    if len(lines) > 3:
        raise ValueError(f'{lang}: subtitle too long')
    for n, line in enumerate(lines):
        d.text((64, 370 + n * 49), line, font=body, anchor='lm', fill=INK)

    im.paste(logo, (798, 160), logo)
    d.line((64, 520, 1136, 520), fill=INK, width=2)
    d.text((64, 566), 'btcquantumradar.com', font=small, anchor='lm', fill=MUTED)
    return im


if __name__ == '__main__':
    logo = Image.open(BytesIO(subprocess.check_output([
        'magick', '-background', 'none', '-density', '576', str(ROOT / 'assets/logo.svg'),
        '-resize', '342x342', 'png:-',
    ]))).convert('RGBA')
    out = ROOT / 'assets/og'
    out.mkdir(exist_ok=True)
    for path in sorted((ROOT / 'i18n').glob('*.json')):
        locale = json.loads(path.read_text(encoding='utf-8'))
        card(locale, logo).save(out / (locale['lang'] + '.png'), optimize=True)
    (out.parent / 'og.png').write_bytes((out / 'en.png').read_bytes())

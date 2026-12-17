"""Render original PokerCircle ceramic chips and a scale inspection plate (Pillow)."""
from math import cos, sin, tau
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'apps/web/public/game-assets/chips'
PALETTE = {
    '1': (192, 179, 147), '5': (159, 61, 53), '25': (49, 110, 90),
    '100': (52, 66, 87), '500': (111, 69, 120), '1K': (153, 106, 48),
    '5K': (54, 111, 130), '25K': (139, 77, 91),
}


def tint(color, factor):
    return tuple(int(min(255, channel * factor)) for channel in color)


def chip(label, base):
    w, h = 256, 200
    cx, cy, r, depth, perspective = 128, 84, 108, 23, .64
    ceramic = (226, 209, 172)
    image = Image.new('RGBA', (w, h))
    shadow = Image.new('RGBA', (w, h))
    ImageDraw.Draw(shadow).ellipse((17, 95, 243, 185), fill=(0, 0, 0, 150))
    image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(9)))
    d = ImageDraw.Draw(image)

    def point(angle, radius, shift=0):
        return (cx + cos(angle) * radius, cy + sin(angle) * radius * perspective + shift)

    # Each visible vertical surface receives its own lighting and edge inlay.
    for i in range(180):
        angle, end = i * tau / 360, (i + 1.25) * tau / 360
        stripe = abs(((i + 13) % 45) - 22) < 5
        shade = .75 - .24 * sin(angle + .45)
        d.polygon([point(angle, r), point(end, r), point(end, r, depth - 3),
                   point(angle, r, depth - 3)], fill=tint(ceramic if stripe else base, shade))
        d.line([point(angle, r, depth - 3), point(end, r, depth - 3)],
               fill=tint(ceramic if stripe else base, shade * .70), width=3)

    face = Image.new('RGBA', (256, 256))
    f = ImageDraw.Draw(face)
    f.ellipse((20, 20, 236, 236), fill=tint(base, 1.23))
    f.ellipse((24, 24, 232, 232), fill=base)
    for i in range(8):
        start = 45 * i + 4
        f.arc((25, 25, 231, 231), start, start + 11, fill=ceramic, width=23)
    ink = (35, 31, 27) if label == '1' else (249, 233, 199)
    for inset, color, width in [(52, tint(base, .69), 3), (57, tint(ceramic, .81), 2),
                                (63, tint(base, 1.09), 1)]:
        f.ellipse((inset, inset, 256 - inset, 256 - inset), outline=color, width=width)
    rng = Random(89)
    pixels = face.load()
    for y in range(20, 237):
        for x in range(20, 237):
            red, green, blue, alpha = pixels[x, y]
            if alpha:
                variation = rng.gauss(0, 3.3) + (127 - x) * .075 + (127 - y) * .05
                pixels[x, y] = tuple(max(0, min(255, round(c + variation)))
                                     for c in (red, green, blue)) + (alpha,)
    font = ImageFont.load_default(size=51 if len(label) < 3 else 43)
    f.text((128, 127), label, fill=ink, font=font, anchor='mm', stroke_width=1)
    f.text((128, 160), 'POKER CIRCLE', fill=ink, font=ImageFont.load_default(size=10), anchor='mm')
    f.polygon([(128, 83), (135, 90), (128, 97), (121, 90)], outline=ink, width=2)
    image.alpha_composite(face.resize((256, 164), Image.Resampling.LANCZOS), (0, 2))
    return image


if __name__ == '__main__':
    OUTPUT.mkdir(parents=True, exist_ok=True)
    sprites = {}
    for name, color in PALETTE.items():
        sprites[name] = chip(name, color)
        sprites[name].save(OUTPUT / f'{name.lower()}.webp', lossless=True, method=6)
    plate = Image.new('RGBA', (820, 320), '#173b32')
    draw = ImageDraw.Draw(plate)
    font = ImageFont.load_default(size=15)
    for index, (name, sprite) in enumerate(sprites.items()):
        x = 16 + 100 * index
        plate.alpha_composite(sprite.resize((74, 58), Image.Resampling.LANCZOS), (x, 45))
        draw.text((x + 35, 119), name, fill='#f0dec0', font=font, anchor='mm')
        plate.alpha_composite(sprite.resize((28, 22), Image.Resampling.LANCZOS), (x + 22, 143))
    for x, group in [(100, ['5']), (245, ['25'] * 3), (385, ['100'] * 5),
                     (525, ['500', '100', '25']), (675, ['1K', '500', '100', '25'] * 2)]:
        for i, name in enumerate(group):
            column, layer = divmod(i, 5)
            plate.alpha_composite(sprites[name].resize((40, 31), Image.Resampling.LANCZOS),
                                  (x + column * 31, 250 - layer * 4))
    draw.text((16, 12), 'PokerCircle ceramic chips', fill='#f0dec0', font=font)
    draw.text((16, 185), 'Gameplay scale · single, short, medium, mixed and pot', fill='#f0dec0', font=font)
    plate.convert('RGB').save('/tmp/pokercircle-chip-inspection.png')

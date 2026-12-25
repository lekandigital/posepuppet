#!/usr/bin/env python3
# bay-sheet.py: contact sheets of a folder of stills, so that a run can be looked at without
# copying every picture off the machine that made it (Tidewater 08, 2026-12-25).
#
#   python3 tools/playtest/policies/bay-sheet.py <run folder> [--cols=3] [--width=640] [--rows=4] [--only=<prefix>]
#
# Reads <run folder>/*.jpg (sorted by name), writes <run folder>/sheets/<set>-<nn>.jpg, one series
# of sheets per set (the part of a still's name before its first dash), each still under its own
# name. Also writes <run folder>/sheets/colours.json: the mean colour of each still as a whole and
# of its middle third (sRGB 0..255, and hue, saturation, value), for comparing pictures by number.
# Never writes over a sheet: a folder that has sheets is left alone.
import sys, os, json, colorsys
from PIL import Image, ImageDraw

args = [a for a in sys.argv[1:] if not a.startswith('--')]
opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
if not args:
    sys.exit('usage: bay-sheet.py <run folder> [--cols=3] [--width=640] [--rows=4] [--only=<prefix>]')
run = args[0]
cols, width, rows = int(opts.get('cols', 3)), int(opts.get('width', 640)), int(opts.get('rows', 4))
only = opts.get('only', '')
out = os.path.join(run, 'sheets' + ('-' + only if only else ''))
if os.path.exists(out):
    sys.exit(f'bay-sheet: {out} exists: sheets are never written over')
names = sorted(n for n in os.listdir(run) if n.lower().endswith('.jpg') and n.startswith(only))
if not names:
    sys.exit(f'bay-sheet: no stills in {run}')
os.makedirs(out)
sets = {}
for n in names:
    sets.setdefault(n.split('-', 1)[0], []).append(n)
colours = {}
cap = 18
for s, files in sets.items():
    per = cols * rows
    for k in range(0, len(files), per):
        chunk = files[k:k + per]
        first = Image.open(os.path.join(run, chunk[0]))
        th = round(width * first.height / first.width)
        r = (len(chunk) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * width, r * (th + cap)), (24, 24, 24))
        d = ImageDraw.Draw(sheet)
        for i, n in enumerate(chunk):
            im = Image.open(os.path.join(run, n)).convert('RGB')
            w, h = im.size
            def mean(box):
                c = im.crop(box).resize((1, 1), Image.BOX).getpixel((0, 0))
                hh, ss, vv = colorsys.rgb_to_hsv(c[0] / 255, c[1] / 255, c[2] / 255)
                return {'rgb': list(c), 'hueDeg': round(hh * 360), 'sat': round(ss, 2), 'val': round(vv, 2)}
            colours[n] = {'whole': mean((0, 0, w, h)), 'middle': mean((w // 3, h // 3, 2 * w // 3, 2 * h // 3)), 'top': mean((0, 0, w, h // 4)), 'bottom': mean((0, 3 * h // 4, w, h))}
            x, y = (i % cols) * width, (i // cols) * (th + cap)
            sheet.paste(im.resize((width, th), Image.LANCZOS), (x, y))
            d.text((x + 4, y + th + 3), n[:-4][:100], fill=(230, 230, 230))
        name = f'{s}-{k // per + 1:02d}.jpg'
        sheet.save(os.path.join(out, name), quality=88)
        print(f'[bay-sheet] {name}: {len(chunk)} stills')
with open(os.path.join(out, 'colours.json'), 'w') as f:
    json.dump(colours, f, indent=1)
print(f'[bay-sheet] {len(names)} stills on sheets in {out}')

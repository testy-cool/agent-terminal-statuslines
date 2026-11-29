"""Draw a status line's coloured text as a picture, one terminal cell at a time."""
import re, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
from wcwidth import wcwidth

FAMILIES = ['JetBrainsMono Nerd Font Mono', 'DejaVu Sans Mono', 'FreeMono', 'DejaVu Sans']
PX, SCALE, PAD = 14, 2, 20
CARD_WIDTH = 620  # an 80-column picture is never shown narrower, so its text stays at 12px
SIZE = PX * SCALE
CW, CH = round(SIZE * 0.6), round(SIZE * 1.32)
BG, FG = (13, 13, 15), (200, 200, 200)
EIGHTHS = '▁▂▃▄▅▆▇█'
def font_file(family):
    out = subprocess.run(['fc-match', '-f', '%{family}|%{file}', f'{family}:style=Regular,Book'], capture_output=True, text=True).stdout
    if family not in out.split('|')[0]: raise SystemExit(f'font not installed: {family}')
    return out.split('|')[1]

FONTS = [font_file(f) for f in FAMILIES]
CMAPS = [set(TTFont(f).getBestCmap()) for f in FONTS]
LOADED = [ImageFont.truetype(f, SIZE) for f in FONTS]
BASE = round((CH - SIZE) / 2 + LOADED[0].getmetrics()[0] * SIZE / sum(LOADED[0].getmetrics()))

def cells(line):
    fg, bg, bold, out = FG, None, False, []
    for part in re.split(r'(\x1b\[[0-9;]*m)', line):
        m = re.fullmatch(r'\x1b\[([0-9;]*)m', part)
        if not m:
            out += [(ch, fg, bg, bold) for ch in part]; continue
        c = [int(x or 0) for x in m[1].split(';')]
        if c[0] == 0: fg, bg, bold = FG, None, False
        elif c[0] == 1: bold = True
        elif c[:2] == [38, 2]: fg = tuple(c[2:5])
        elif c[:2] == [48, 2]: bg = tuple(c[2:5])
    return out

def glyph(ch, fg, width, bold):
    """The character on its own transparent tile, scaled down when its ink is wider than the cell."""
    i = next((i for i, m in enumerate(CMAPS) if ord(ch) in m), None)
    if i is None: raise SystemExit(f'no font has U+{ord(ch):04X} {ch}')
    l, t, r, b = LOADED[i].getbbox(ch, anchor='ls')
    font = LOADED[i]
    if r - l > width and not 0x2500 <= ord(ch) <= 0x259F:
        font = ImageFont.truetype(FONTS[i], int(SIZE * width / (r - l)))
        l, t, r, b = font.getbbox(ch, anchor='ls')
    tile = Image.new('RGBA', (width, CH), (0, 0, 0, 0))
    x = max(0, (width - (r - l)) // 2 - l) if l < 0 or r > width else 0
    ImageDraw.Draw(tile).text((x, BASE), ch, font=font, fill=fg, anchor='ls', stroke_width=1 if bold and (ch.isalnum() or ch in '%-/') else 0, stroke_fill=fg)
    return tile

def box(d, x, y, ch, fg):
    """Box lines are drawn as lines, so borders join at every size."""
    cx, cy, w = x + CW // 2, y + CH // 2, SCALE
    n, s, e, o = {'─': '0011', '│': '1100', '├': '1110', '┤': '1101', '╷': '0100', '┃': '1100'}[ch] if ch in '─│├┤╷┃' else (0,) * 4
    if ch == '┃': w = SCALE * 2
    if ch in '╭╮╰╯':
        r, k = CW // 2, {'╭': (0, 1), '╮': (1, 1), '╰': (0, 0), '╯': (1, 0)}[ch]
        ox, oy = (cx - 2 * r if k[0] else cx), (cy if k[1] else cy - 2 * r)
        d.arc([ox, oy, ox + 2 * r + w - 1, oy + 2 * r + w - 1], {(0, 1): 180, (1, 1): 270, (0, 0): 90, (1, 0): 0}[k], {(0, 1): 270, (1, 1): 360, (0, 0): 180, (1, 0): 90}[k], fill=fg, width=w)
        d.rectangle([cx, cy + r, cx + w - 1, y + CH] if k[1] else [cx, y, cx + w - 1, cy - r], fill=fg)
        return
    if n == '1': d.rectangle([cx, y, cx + w - 1, cy + w - 1], fill=fg)
    if s == '1': d.rectangle([cx, cy, cx + w - 1, y + CH], fill=fg)
    if e == '1': d.rectangle([cx, cy, x + CW, cy + w - 1], fill=fg)
    if o == '1': d.rectangle([x, cy, cx, cy + w - 1], fill=fg)

def draw(text, columns):
    lines = [cells(l) for l in text.rstrip('\n').split('\n')]
    img = Image.new('RGB', (columns * CW + 2 * PAD * SCALE, len(lines) * CH + 2 * PAD * SCALE), BG)
    d = ImageDraw.Draw(img)
    for r, line in enumerate(lines):
        col, y = 0, PAD * SCALE + r * CH
        for ch, fg, bg, bold in line:
            w, x = max(1, wcwidth(ch)), PAD * SCALE + col * CW
            if bg: d.rectangle([x, y + 3, x + CW * w, y + CH - 4], fill=bg)
            if ch in '─│├┤╷┃╭╮╰╯': box(d, x, y, ch, fg)
            elif ch in EIGHTHS: d.rectangle([x, y + CH - round(CH * (EIGHTHS.index(ch) + 1) / 8), x + CW - 1, y + CH - 1], fill=fg)  # filled blocks meet
            elif ch != ' ':
                g = glyph(ch, fg, CW * w, bold); img.paste(g, (x, y), g)
            col += w
    return img

if __name__ == '__main__':
    draw(sys.stdin.read(), int(sys.argv[1])).save(sys.argv[2])

"""Draw an animated look as a GIF: one picture for each second, or the dancer beside the pot."""
import json, os, subprocess, sys
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import draw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
START = 1796040000000

def pi_text(look, width, step):
    usage = '{"tokens":97400,"contextWindow":200000,"percent":48.7}'
    code = f'const m = await import({json.dumps(os.path.join(ROOT, "looks", look, "pi.ts"))}); console.log(m.draw({usage}, {width}, {step}, {{ working: true }}, ["Model high 200K", "Input 12K output 3K", "~/projects/storefront"]).join("\\n"))'
    out = subprocess.run(['node', '--no-warnings', '--experimental-strip-types', '--input-type=module', '-e', code], capture_output=True, text=True)
    if out.returncode: raise SystemExit(out.stderr)
    return out.stdout

def claude_text(look, frame, columns):
    env = {**os.environ, 'TZ': 'UTC', 'COLUMNS': str(columns + 4), 'STATUSLINE_NOW': str(START + frame * 1000)}
    sample = open(os.path.join(ROOT, 'sample-session.json')).read()
    out = subprocess.run(['node', os.path.join(ROOT, 'looks', look, 'statusline.mjs')], input=sample, env=env, capture_output=True, text=True)
    if out.returncode: raise SystemExit(out.stderr)
    return out.stdout

def save(frames, delays, target):
    """One palette for all frames, so still parts stay still."""
    w, h = frames[0].size
    strip = Image.new('RGB', (w, h * min(len(frames), 12)))
    for i, f in enumerate(frames[:: max(1, len(frames) // 12)][:12]): strip.paste(f, (0, i * h))
    palette = strip.quantize(255, dither=Image.Dither.NONE)
    out = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
    out[0].save(target, save_all=True, append_images=out[1:], duration=delays, loop=0, optimize=False, disposal=1)

def still_look(look, columns, count):
    frames = [draw.draw(claude_text(look, i, columns), columns) for i in range(count)]
    save(frames, [1000] * count, os.path.join(ROOT, 'looks', look, 'preview.gif'))
    frames[0].save(os.path.join(ROOT, 'looks', look, 'preview.png'))

def geddan(columns, count=72, first=311):
    """The dancer at 12 frames a second, beside the pot, which moves every 350 ms."""
    folder = os.path.join(ROOT, 'looks', 'geddan', 'frames', 'tool')
    names = sorted(os.listdir(folder))
    side, frames, texts = draw.CW * 11 + 20, [], {}
    for i in range(count):
        step = (i * 1000 // 12) // 350
        if step not in texts: texts[step] = draw.draw(pi_text('geddan', columns - 14, step), columns - 14)
        dancer = Image.open(os.path.join(folder, names[first + i])).convert('RGB').resize((side, side), Image.Resampling.LANCZOS)
        pad = draw.PAD * draw.SCALE
        img = Image.new('RGB', (columns * draw.CW + 2 * pad, 2 * pad + side), draw.BG)
        img.paste(dancer, (pad, pad))
        text = texts[step]; img.paste(text, (pad + side + 20, (img.height - text.height) // 2))
        frames.append(img)
    delays = [80, 80, 90] * (count // 3)
    save(frames, delays, os.path.join(ROOT, 'looks', 'geddan', 'preview.gif'))
    frames[0].save(os.path.join(ROOT, 'looks', 'geddan', 'preview.png'))

if __name__ == '__main__':
    look, columns = sys.argv[1], int(sys.argv[2])
    geddan(columns) if look == 'geddan' else still_look(look, columns, int(sys.argv[3]))

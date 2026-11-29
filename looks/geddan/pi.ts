// Geddan for Pi: a copper pot whose broth rises with the context, beside four lines of facts.
// Call draw() again with a higher step to get the next frame.

export interface Usage { tokens: number | null; contextWindow: number; percent: number | null }
type Colorize = (text: string, color: string) => string;
const colorize: Colorize = (text, color) => `\x1b[38;2;${[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(";")}m${text}\x1b[0m`;
const clipTo = (text: string, width: number) => {
  let out = "", n = 0;
  for (const part of text.split(/(\x1b\[[0-9;]*m)/)) {
    if (part.startsWith("\x1b[")) { out += part; continue; }
    for (const ch of part) { if (n >= width) return out + "\x1b[0m"; out += ch; n++; }
  }
  return out;
};
export interface CookingVisual {
  working: boolean;
  steamPhase: number;
  /** The dish has been served: the work finished and nothing new started. */
  served?: boolean;
}

type Clip = (text: string, width: number) => string;
const INNER = 10;
const POT_WIDTH = INNER + 4;
/** Broth rises through two rows of eighths, so 16 steps from empty to full. */
const BROTH_STEPS = 16;
const FILL = [" ", "▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];
// A wisp rises through these glyphs, then the column rests for a beat.
const WISP = [" ", "·", "∘", "°", "˚", " ", " "];
const WISP_COLORS = ["#c9bca6", "#d8cdb9", "#e8e0d2", "#f4efe6", "#ffffff"];
// A bubble grows on the surface and pops.
const BUBBLE = ["∘", "o", "O", "°", "·"];
const FLAME = ["▲", "▴", "▲", "^", "▴"];
const FLAME_COLORS = ["#ff4d2e", "#ff7a1a", "#ffa62b", "#ffd23f"];
const FOAM = ["≈", "~", "∽", "~"];

function percentOf(usage: Usage | undefined): number | null {
  return typeof usage?.percent === "number" && Number.isFinite(usage.percent)
    ? Math.max(0, Math.min(100, usage.percent)) : null;
}

function tokens(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return "?";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1000)}K`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return `${Math.floor(value)}`;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;
// Cheap repeatable scatter, so bubbles and flames look random but tests stay stable.
function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12;
  return (h >>> 0) % 9973;
}

/** Broth height encodes actual context usage, never task progress. */
function brothLevel(percent: number | null | undefined): number {
  return typeof percent === "number" && Number.isFinite(percent)
    ? Math.round(Math.max(0, Math.min(100, percent)) * BROTH_STEPS / 100) : 0;
}

function cookingContextLabel(usage: Usage | undefined): string {
  const percent = percentOf(usage);
  return `${percent === null ? "?" : percent.toFixed(1)}% context ${tokens(usage?.tokens)}/${tokens(usage?.contextWindow)}`;
}

/**
 * A four-row pot beside the unchanged model, context, cost and folder lines.
 *   row 0  steam while working, "ding!" once served
 *   row 1  rim with handles, and the top half of the broth
 *   row 2  bottom half of the broth
 *   row 3  the base, with flames under it while working
 */
function renderCookingMeter(
  usage: Usage | undefined,
  width: number,
  visual: CookingVisual,
  info: string[],
  colorize: Colorize,
  clip: Clip,
): string[] {
  width = Math.max(0, Math.floor(width));
  // Keep the numbers readable when there isn't space for a pot and metadata.
  if (width < 34) return info.slice(0, 4).map((line) => clip(line, width));
  const percent = percentOf(usage);
  const level = brothLevel(percent);
  const hot = (percent ?? 0) >= 90, warm = (percent ?? 0) >= 75;
  const boilingOver = visual.working && (percent ?? 0) >= 95;
  const soupTop = percent === null ? "#85725d" : hot ? "#f08080" : warm ? "#ffad66" : "#efc36c";
  const soupBottom = percent === null ? "#6b5c4a" : hot ? "#d65f5f" : warm ? "#e8904a" : "#d9a441";
  const border = "#b8825b";
  const phase = Number.isFinite(visual.steamPhase) ? Math.floor(visual.steamPhase) : 0;

  // Broth: the bottom row fills first, then the top row.
  const lowerFill = Math.min(8, level), upperFill = Math.max(0, level - 8);
  const lower: string[] = Array(INNER).fill(colorize(FILL[lowerFill]!, soupBottom));
  const upper: string[] = Array(INNER).fill(upperFill ? colorize(FILL[upperFill]!, soupTop) : " ");

  if (visual.working) {
    // More context means a harder boil: more bubbles at once.
    const count = hot ? 4 : warm ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const life = phase + k * 2;
      const cycle = Math.floor(life / BUBBLE.length);
      const col = hash(cycle, k) % INNER;
      const glyph = BUBBLE[mod(life, BUBBLE.length)]!;
      // A bubble sits on the surface: inside the top row once broth reaches it,
      // otherwise floating just above the bottom row.
      upper[col] = colorize(glyph, upperFill ? "#fff3c4" : soupTop);
    }
  }

  let steam = " ".repeat(POT_WIDTH);
  if (visual.served) {
    steam = colorize("  ✧ ding! ✧   ", "#ffd23f");
  } else if (visual.working) {
    const columns = hot ? [2, 5, 8, 11] : warm ? [3, 6, 10] : [4, 9];
    const cells = Array<string>(POT_WIDTH).fill(" ");
    columns.forEach((c, i) => {
      const step = mod(phase + i * 3, WISP.length);
      const drift = hash(Math.floor((phase + i * 3) / WISP.length), i) % 3 - 1;
      const at = Math.max(0, Math.min(POT_WIDTH - 1, c + drift));
      if (WISP[step] !== " ") cells[at] = colorize(WISP[step]!, WISP_COLORS[Math.min(step, WISP_COLORS.length - 1)]!);
    });
    steam = cells.join("");
  }

  const foamL = boilingOver ? colorize(FOAM[mod(phase, FOAM.length)]!, "#fff3c4") : colorize("═", border);
  const foamR = boilingOver ? colorize(FOAM[mod(phase + 2, FOAM.length)]!, "#fff3c4") : colorize("═", border);
  const rim = foamL + colorize("╡", border) + upper.join("") + colorize("╞", border) + foamR;
  const body = colorize(" │", border) + lower.join("") + colorize("│ ", border);

  let base: string;
  if (visual.working) {
    const flames = Array.from({ length: INNER }, (_, i) => {
      const h = hash(phase, i);
      return colorize(FLAME[h % FLAME.length]!, FLAME_COLORS[(h >> 3) % FLAME_COLORS.length]!);
    }).join("");
    base = colorize(" ╰", border) + flames + colorize("╯ ", border);
  } else {
    base = colorize(` ╰${"─".repeat(INNER)}╯ `, border);
  }

  const prefixes = [steam, rim, body, base];
  const remaining = width - POT_WIDTH - 2;
  return prefixes.map((pot, i) => `${pot}  ${clip(info[i] ?? "", remaining)}`);
}

/** Four lines: the pot, and up to four facts beside it. Raise step by one for each frame. */
export function draw(usage: Usage | undefined, width: number, step: number, visual: { working?: boolean; served?: boolean } = { working: true }, facts: string[] = []): string[] {
  const info = [facts[0] ?? "", cookingContextLabel(usage), ...facts.slice(1)];
  return renderCookingMeter(usage, width, { working: visual.working ?? false, served: visual.served, steamPhase: step }, info, colorize, clipTo);
}

// Moonlit for Pi: a rose to lilac context bar with a crescent moon at its edge, and stars that come and go.
// Call draw() again with a higher step to get the next frame.

export interface Usage { tokens: number | null; contextWindow: number; percent: number | null }
type Colorize = (text: string, color: string) => string;
const colorize: Colorize = (text, color) => `\x1b[38;2;${[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(";")}m${text}\x1b[0m`;
const MOON = "☾";
const ROSE = [0xe8, 0xa0, 0xbf];
const LILAC = [0xb9, 0xa0, 0xe8];

function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 10_000) return `${Math.round(count / 1000)}K`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return `${count}`;
}

/** Each cell's fill in halves, 0 to 2. */
function fillHalves(percent: number | null | undefined, length: number): number[] {
  const finite = typeof percent === "number" && Number.isFinite(percent);
  const ratio = finite ? Math.max(0, Math.min(100, percent)) / 100 : 0;
  const halves = Math.round(ratio * length * 2);
  return Array.from({ length }, (_, i) => Math.max(0, Math.min(2, halves - i * 2)));
}

function blend(t: number): string {
  return "#" + ROSE.map((v, i) => Math.round(v + (LILAC[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

// Each sky cell keeps its own slow rhythm, so stars light up one at a time
// rather than in a wave.
function star(i: number, phase: number): [string, string] {
  const beat = Math.floor(phase / 4 + ((i * 7) % 5) / 5);
  const h = Math.sin((i + 1) * 12.9898 + beat * 78.233) * 43758.5453;
  const r = h - Math.floor(h);
  if (r > 0.92) return ["✧", "#d9c6f0"];
  if (r > 0.8) return ["⋆", "#8f74a8"];
  return ["·", "#3f2f4d"];
}

function renderMoonlit(
  usage: Usage | undefined,
  width: number,
  phase: number,
  colorize: Colorize,
): string {
  width = Math.max(0, Math.floor(width));
  const known = usage?.percent != null && Number.isFinite(usage.percent);
  const percent = known ? Math.max(0, Math.min(100, usage!.percent!)) : null;
  const pct = percent === null ? "?%" : `${percent.toFixed(1)}%`;
  const tokens = usage?.tokens != null ? formatTokens(usage.tokens) : "?";
  const window = usage?.contextWindow ? formatTokens(usage.contextWindow) : "?";
  const fullSuffix = `${pct} · ${tokens}/${window}`;
  const suffix = width >= fullSuffix.length + 6 ? fullSuffix : pct;
  if (width < suffix.length + 3) return colorize(suffix.slice(0, width), "#d8c3e8");
  const length = Math.min(24, width - suffix.length - 2);
  const fill = fillHalves(percent, length);
  const used = fill.filter((h) => h > 0).length;
  const warm = (percent ?? 0) >= 90 ? "#ffb24a" : (percent ?? 0) >= 75 ? "#c77dba" : null;
  const step = Math.max(0, phase);
  // The moon sits in the first empty cell; a full bar has no room for it.
  const moonAt = used < length ? used : -1;
  const bar = fill.map((h, i) => {
    const color = warm ?? blend(used > 1 ? i / (used - 1) : 0);
    if (h === 2) return colorize("━", color);
    if (h === 1) return colorize("╸", color);
    if (i === moonAt) return colorize(MOON, "#f3e6ff");
    const [glyph, c] = star(i, step);
    return colorize(glyph, c);
  }).join("");
  return `${bar}  ${colorize(suffix, "#d8c3e8")}`;
}

/** One line for a widget of this width. Raise step by one for each frame. */
export function draw(usage: Usage | undefined, width: number, step: number): string[] {
  return [renderMoonlit(usage, width, step, colorize)];
}

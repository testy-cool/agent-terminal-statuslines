// Timeblock for Pi: a context bar of slots in blocks of four, and one silver slot that drifts toward the fill.
// Call draw() again with a higher step to get the next frame.

export interface Usage { tokens: number | null; contextWindow: number; percent: number | null }
type Colorize = (text: string, color: string) => string;
const colorize: Colorize = (text, color) => `\x1b[38;2;${[1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).join(";")}m${text}\x1b[0m`;
const BLOCK = 4;

function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 10_000) return `${Math.round(count / 1000)}K`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return `${count}`;
}

/** How many slots are filled. */
function filledSlots(percent: number | null | undefined, length: number): number {
  const finite = typeof percent === "number" && Number.isFinite(percent);
  const ratio = finite ? Math.max(0, Math.min(100, percent)) / 100 : 0;
  return Math.round(ratio * length);
}

function renderTimeblock(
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
  if (width < suffix.length + 3) return colorize(suffix.slice(0, width), "#f4f7ff");
  const length = Math.min(24, width - suffix.length - 2);
  const filled = filledSlots(percent, length);
  const warm = (percent ?? 0) >= 90 ? "#ff6b4a" : (percent ?? 0) >= 75 ? "#ff9f6e" : null;
  const open = length - filled;
  // The grain starts at the far end and falls one slot at a time to the fill.
  const step = Math.floor(Math.max(0, phase) / 2);
  const grainAt = open > 0 ? length - 1 - (step % open) : -1;
  const bar = Array.from({ length }, (_, i) => {
    if (i < filled) {
      const color = warm ?? (Math.floor(i / BLOCK) % 2 ? "#2f4aa8" : "#4a6fd6");
      return colorize("▰", color);
    }
    return i === grainAt ? colorize("▱", "#dfe8ff") : colorize("▱", "#26346e");
  }).join("");
  return `${bar}  ${colorize(suffix, "#f4f7ff")}`;
}

/** One line for a widget of this width. Raise step by one for each frame. */
export function draw(usage: Usage | undefined, width: number, step: number): string[] {
  return [renderTimeblock(usage, width, step, colorize)];
}

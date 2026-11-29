// Plays the dancer frames in the Pi portrait. It is written for the pi-agent-portrait package.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { CookingVisual } from "./pi.js";

// The parts of the portrait package that this file calls.
interface Renderer {
  setTui(tui: TUI | null): void;
  loadFrames(emoteSetDir: string, extDir: string): void;
  getRenderedFrame(): unknown;
  showFrame(state: "tool" | "success", name: string, force?: boolean): boolean;
  listFrames(state: "tool" | "success"): string[];
  dispose(): void;
}

export const COOKING_FPS = 12;
/**
 * Dances from the cooking loop that play while context compacts, taking turns:
 * the hands-behind-the-head hip sway, then the arms-up V sway.
 */
export const COMPACTION_DANCES = [
  { name: "hips", first: 345, last: 368 },
  { name: "arms up", first: 146, last: 156 },
];
export type PortraitOverride = Pick<Renderer, "getRenderedFrame" | "setTui"> & {
  getCookingStatus?(): CookingVisual | null;
};

export interface CookingClock {
  now(): number;
  every(callback: () => void, ms: number): unknown;
  cancel(handle: unknown): void;
}

const clock: CookingClock = {
  now: () => Date.now(),
  every: (fn, ms) => { const timer = setInterval(fn, ms); timer.unref(); return timer; },
  cancel: (timer) => clearInterval(timer as ReturnType<typeof setInterval>),
};

/** A silent loop and a separate, once-only ending. It never calls a model. */
export class CookingPlayer implements PortraitOverride {
  private phase: "idle" | "working" | "finish" | "done" = "idle";
  private paused = false;
  private compacting = false;
  private compactStarted = 0;
  private disposed = false;
  private attached = false;
  private tui: TUI | null = null;
  private elapsed = 0;
  private started = 0;
  private timer: unknown = null;
  private work: string[];
  private finish: string[];
  private dances: string[][];
  private dance: string[] = [];
  private renderer: Renderer;
  private time: CookingClock;
  private visible: () => boolean;

  constructor(renderer: Renderer, time: CookingClock = clock, visible: () => boolean = () => true) {
    this.renderer = renderer;
    this.time = time;
    this.visible = visible;
    this.work = renderer.listFrames("tool");
    this.finish = renderer.listFrames("success");
    if (!this.work.length || !this.finish.length) throw new Error("The cooking loop or ending is missing");
    this.dances = COMPACTION_DANCES.map(({ first, last }) => {
      const frames = this.work.slice(first - 1, last);
      return frames.length ? frames : this.work;
    });
  }

  getRenderedFrame() { return this.renderer.getRenderedFrame(); }

  getCookingStatus(): CookingVisual | null {
    if (this.disposed) return null;
    const elapsed = this.compacting ? this.time.now() - this.compactStarted
      : this.elapsed + (this.paused ? 0 : this.time.now() - this.started);
    const served = this.phase === "finish" || this.phase === "done";
    return { working: this.compacting || (this.phase === "working" && !this.paused), steamPhase: Math.floor(elapsed / 350), ...(served ? { served } : {}) };
  }

  setTui(tui: TUI | null) {
    this.tui = tui;
    this.attached = tui !== null;
    this.renderer.setTui(tui);
    this.stopTimer();
    if (this.attached && !this.disposed) {
      this.draw();
      this.schedule();
    }
  }

  startWork() {
    if (this.disposed) return;
    this.phase = "working";
    this.elapsed = 0;
    this.started = this.time.now();
    this.stopTimer();
    this.draw();
    this.schedule();
  }

  complete() {
    if (this.disposed || this.phase !== "working") return;
    this.phase = "finish";
    this.elapsed = 0;
    this.started = this.time.now();
    this.stopTimer();
    this.draw();
    this.schedule();
  }

  setPaused(paused: boolean) {
    if (this.disposed || this.paused === paused) return;
    if (paused) this.elapsed += this.time.now() - this.started;
    else this.started = this.time.now();
    this.paused = paused;
    this.stopTimer();
    if (!paused) { this.draw(); this.schedule(); }
    this.tui?.requestRender?.();
  }

  /** While context compacts, only the hip dance plays. Afterwards the portrait returns to where it was. */
  setCompacting(compacting: boolean, turn = 0) {
    if (this.disposed || this.compacting === compacting) return;
    this.compacting = compacting;
    if (compacting) this.dance = this.dances[turn % this.dances.length]!;
    this.compactStarted = this.time.now();
    this.stopTimer();
    this.draw();
    this.schedule();
    this.tui?.requestRender?.();
  }

  stop() { this.setPaused(true); }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stopTimer();
    this.tui = null;
    this.renderer.setTui(null);
    this.renderer.dispose();
  }

  private stopTimer() {
    if (this.timer !== null) this.time.cancel(this.timer);
    this.timer = null;
  }

  private schedule() {
    if (!this.attached || this.disposed) return;
    // Compaction dances even after an aborted turn paused the cooking.
    if (!this.compacting && (this.paused || (this.phase !== "working" && this.phase !== "finish"))) return;
    this.timer = this.time.every(() => {
      if (this.visible()) this.draw();
    }, 1000 / COOKING_FPS);
  }

  private draw() {
    if (this.disposed || !this.attached || (!this.compacting && this.paused && this.phase === "finish")) return;
    const elapsed = this.elapsed + (this.paused ? 0 : this.time.now() - this.started);
    const index = Math.max(0, Math.floor(elapsed * COOKING_FPS / 1000));
    if (this.compacting) {
      const at = Math.max(0, Math.floor((this.time.now() - this.compactStarted) * COOKING_FPS / 1000));
      this.renderer.showFrame("tool", this.dance[at % this.dance.length]!);
    } else if (this.phase === "finish" || this.phase === "done") {
      const last = this.finish.length - 1;
      this.renderer.showFrame("success", this.finish[Math.min(index, last)]!);
      if (index >= last) {
        this.phase = "done";
        this.stopTimer();
      }
    } else {
      this.renderer.showFrame("tool", this.work[this.phase === "idle" ? 0 : index % this.work.length]!);
    }
  }
}

export function findCookingAssets(cwd: string, extDir: string): string {
  const home = process.env.HOME ?? process.env.USERPROFILE ?? "";
  const roots = [
    join(cwd, ".pi/extensions/pi-emote/cooking"),
    join(home, ".pi/agent/extensions/pi-emote/cooking"),
    join(extDir, "cooking"),
  ];
  for (const root of roots) {
    const manifest = join(root, "clip.json");
    if (!existsSync(manifest)) continue;
    const clip = JSON.parse(readFileSync(manifest, "utf8"));
    if (clip.fps !== COOKING_FPS) throw new Error(`Cooking assets must be ${COOKING_FPS} fps`);
    return root;
  }
  throw new Error("Cooking assets are missing; install the prepared clip first");
}

interface CookingDeps {
  extDir: string;
  createRenderer(): Renderer;
  ready(): boolean;
  hideBelow(): number;
  clock?: CookingClock;
  animator: { setFrameOverride(frame: PortraitOverride | null): void };
}

/** Register controls separately from playback, so lifecycle behavior can be tested. */
export function registerCooking(pi: ExtensionAPI, deps: CookingDeps) {
  let player: CookingPlayer | null = null;
  let busy = false;
  let prompts = 0;
  let outcome: "completed" | "aborted" | "error" = "completed";

  function disable() {
    deps.animator.setFrameOverride(null);
    player?.dispose();
    player = null;
  }

  pi.registerCommand("cooking", {
    description: "Toggle the cooking portrait, or use /cooking on, off or status",
    getArgumentCompletions: (prefix) => ["on", "off", "status"].filter((s) => s.startsWith(prefix)).map((s) => ({ value: s, label: s })),
    handler: async (args, ctx) => {
      const option = args.trim().toLowerCase();
      if (!["", "on", "off", "status"].includes(option)) {
        ctx.ui.notify("Use /cooking, /cooking on, /cooking off or /cooking status.", "warning");
        return;
      }
      if (option === "status") {
        ctx.ui.notify(`Cooking mode is ${player ? "on" : "off"}.`, "info");
        return;
      }
      if (option === "off" || (!option && player)) {
        disable();
        ctx.ui.notify("Cooking mode is off. Your normal portrait is back.", "info");
        return;
      }
      if (player) return;
      if (ctx.mode !== "tui" || !deps.ready()) {
        ctx.ui.notify("Cooking mode needs the interactive portrait.", "warning");
        return;
      }
      let renderer: Renderer | null = null;
      try {
        const assets = findCookingAssets(ctx.cwd, deps.extDir);
        renderer = deps.createRenderer();
        renderer.loadFrames(assets, deps.extDir);
        player = new CookingPlayer(renderer, deps.clock ?? clock, () => (process.stdout.columns ?? Infinity) >= deps.hideBelow());
        if (prompts) player.setPaused(true);
        if (busy || !ctx.isIdle()) { busy = true; player.startWork(); }
        deps.animator.setFrameOverride(player);
        ctx.ui.notify("Cooking mode is on. The ending plays only after work finishes.", "info");
      } catch (error) {
        const failed = player;
        player = null;
        // Attachment can fail after the override was stored. Unmount it before
        // discarding the player, and keep cleanup errors from hiding the cause.
        try { deps.animator.setFrameOverride(null); } catch { /* best effort */ }
        try { if (failed) failed.dispose(); else renderer?.dispose(); } catch { /* best effort */ }
        ctx.ui.notify(`Could not enable cooking mode: ${error instanceof Error ? error.message : String(error)}`, "error");
      }
    },
  });

  pi.on("agent_start", () => {
    busy = true;
    outcome = "completed";
    player?.setPaused(prompts > 0);
    player?.startWork();
  });
  // agent_end can precede a retry or a queued continuation. Only final settlement
  // may show the ending, and an abort or error must never show it.
  pi.on("agent_before_settle", (event) => { outcome = event.outcome; });
  pi.on("agent_settled", (event) => {
    const hadWork = busy;
    busy = false;
    if (!hadWork) return;
    if (event.aborted) outcome = "aborted";
    if (outcome !== "completed") player?.stop();
    else player?.complete();
  });
  // Round robin over the dances, one per compaction.
  let compactions = 0;
  pi.on("session_before_compact", () => { if (player) player.setCompacting(true, compactions++); });
  pi.on("session_compact", () => { player?.setCompacting(false); });
  pi.on("session_compact_failed", () => { player?.setCompacting(false); });
  pi.on("ui_prompt_start", () => { prompts++; player?.setPaused(true); });
  pi.on("ui_prompt_end", () => { prompts = Math.max(0, prompts - 1); if (!prompts && (busy || outcome === "completed")) player?.setPaused(false); });

  function reset() { disable(); busy = false; prompts = 0; outcome = "completed"; }
  pi.on("session_start", reset);
  pi.on("session_tree", reset);
  pi.on("session_shutdown", reset);
}

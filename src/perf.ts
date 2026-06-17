/**
 * Lightweight performance instrumentation.
 *
 * Each measured segment is emitted via the User Timing API, so when you record
 * in the Chrome DevTools "Performance" panel the segments show up in the
 * "Timings" track (e.g. detect, flux-submit, render, frame). A rolling summary
 * (avg / max / count per segment) is also printed to the console once a second.
 *
 * Toggle logging at runtime from the console: `__perf.enabled = false`.
 */

interface Stat {
  sum: number;
  count: number;
  max: number;
}

const stats = new Map<string, Stat>();
let lastFlush = performance.now();

const state = { enabled: true, intervalMs: 1000 };

function record(label: string, durationMs: number): void {
  const stat = stats.get(label) ?? { sum: 0, count: 0, max: 0 };
  stat.sum += durationMs;
  stat.count += 1;
  stat.max = Math.max(stat.max, durationMs);
  stats.set(label, stat);
}

/** Record a measured span between two `performance.now()` timestamps. */
export function measure(label: string, start: number, end = performance.now()): void {
  if (!state.enabled) return;
  const duration = end - start;
  // Shows up in the DevTools Performance panel's "Timings" track.
  try {
    performance.measure(label, { start, end });
  } catch {
    // Some browsers reject the object form; the console summary still works.
  }
  record(label, duration);
}

/** Time a synchronous block and record it under `label`. */
export function time<T>(label: string, fn: () => T): T {
  if (!state.enabled) return fn();
  const start = performance.now();
  try {
    return fn();
  } finally {
    measure(label, start);
  }
}

/**
 * Print a per-segment summary if at least `intervalMs` has elapsed. Call once
 * per frame; it self-throttles.
 */
export function flush(now = performance.now()): void {
  if (!state.enabled) return;
  if (now - lastFlush < state.intervalMs) return;
  const elapsed = now - lastFlush;
  lastFlush = now;
  if (stats.size === 0) return;

  const table: Record<string, { avgMs: number; maxMs: number; count: number; perSec: number }> = {};
  for (const [label, stat] of stats) {
    table[label] = {
      avgMs: +(stat.sum / stat.count).toFixed(2),
      maxMs: +stat.max.toFixed(2),
      count: stat.count,
      perSec: Math.round((stat.count * 1000) / elapsed),
    };
  }
  console.table(table);
  stats.clear();
}

// Expose a runtime handle so you can flip logging on/off from the console.
(globalThis as Record<string, unknown>).__perf = state;

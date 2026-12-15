/**
 * Single source of truth for "now" (Section 0.1 #5). Mirrors SQL `effective_now()`.
 * effective = base + (realNow - realStart) * multiplier   (multiplier 1 + no base => real time)
 * Never call `new Date()` / `Date.now()` directly for domain logic — use getEffectiveNow().
 */
export type TimeState = {
  multiplier: number;
  realStart: string | null; // real instant when the machine was last set
  base: string | null; // effective instant at realStart
};

export const REAL_TIME: TimeState = { multiplier: 1, realStart: null, base: null };
export const DAY_MS = 86_400_000;

let state: TimeState = REAL_TIME;
const listeners = new Set<() => void>();

export function computeEffectiveNow(s: TimeState, realNowMs: number): number {
  if (!s.realStart || !s.base) return realNowMs;
  const elapsed = realNowMs - new Date(s.realStart).getTime();
  return new Date(s.base).getTime() + elapsed * s.multiplier;
}

export function getTimeState(): TimeState {
  return state;
}

export function setTimeState(next: TimeState): void {
  state = next;
  listeners.forEach((l) => l());
}

export function subscribeTime(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getEffectiveNow(): Date {
  return new Date(computeEffectiveNow(state, Date.now()));
}

/** Human label for the multiplier, e.g. 720 => "1 day = 2 min". */
export function describeMultiplier(m: number): string {
  if (m <= 1) return 'Real time';
  const realMinPerDay = 1440 / m;
  if (realMinPerDay < 1) return `1 day = ${Math.round(realMinPerDay * 60)} sec`;
  return `1 day = ${Number(realMinPerDay.toFixed(1))} min`;
}

/** Multiplier such that one simulated day lasts `minutes` real minutes. */
export const multiplierForDayMinutes = (minutes: number): number => 1440 / minutes;

/** Circle day number: day 1 is the day the circle started. */
export function dayNumber(startedAt: string | Date | null | undefined, now: Date = getEffectiveNow()): number {
  if (!startedAt) return 0;
  const diff = now.getTime() - new Date(startedAt).getTime();
  if (diff < 0) return 0;
  return Math.floor(diff / DAY_MS) + 1;
}

export function msUntil(target: string | Date | null | undefined, now: Date = getEffectiveNow()): number {
  if (!target) return 0;
  return Math.max(0, new Date(target).getTime() - now.getTime());
}

export function formatCountdown(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d > 0) return `${d}d ${pad(h)}h ${pad(m)}m`;
  if (h > 0) return `${h}h ${pad(m)}m ${pad(s)}s`;
  return `${pad(m)}m ${pad(s)}s`;
}

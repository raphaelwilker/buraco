/** URL parameters shared by the scenes: `?seed=N`, `?fast=1`, `?autostart=1`, `?bots=all`. */
function param(name: string): string | null {
  return new URLSearchParams(window.location.search).get(name);
}

function flag(name: string): boolean {
  const v = param(name);
  return v !== null && v !== '' && v !== '0' && v !== 'false';
}

/** `?fast=1` zeroes every animation duration and delay (used by tests). */
export function isFastMode(): boolean {
  return flag('fast');
}

/** `?autostart=1` skips the menu and goes straight to the table (used by tests). */
export function isAutostart(): boolean {
  return flag('autostart');
}

/** Match seed: `?seed=N` overrides, otherwise random. */
export function newMatchSeed(): number {
  const raw = param('seed');
  const n = raw === null ? NaN : Number(raw);
  if (Number.isFinite(n)) return n >>> 0;
  return Math.floor(Math.random() * 0x7fffffff) >>> 0;
}

/** `?target=N` ends the match at N points instead of 3000 (dev checks reach the match end quickly). */
export function matchTarget(): number | undefined {
  const n = Number(param('target'));
  return param('target') !== null && Number.isFinite(n) && n > 0 ? n : undefined;
}

/** `?bots=all` puts bots in every seat (the table shows seat 0's view); used by dev checks. */
export function isAllBots(): boolean {
  return param('bots') === 'all';
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameEvent, PlayerView } from '@buraco/engine';
import { LocalTransport } from '../src/localTransport';

type Update = { view: PlayerView; events: GameEvent[] };

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'debug').mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup(opts: Partial<ConstructorParameters<typeof LocalTransport>[0]> = {}) {
  const t = new LocalTransport({ seed: 1, botDelayMs: 100, nextHandDelayMs: 50, ...opts });
  const updates: Update[] = [];
  t.onUpdate((u) => updates.push(u));
  t.start();
  return { t, updates };
}

/** Human (seat 0) draws and discards their first card, passing the turn to seat 1. */
async function humanTurn(t: LocalTransport, updates: Update[]): Promise<void> {
  await t.send({ type: 'draw', seat: 0 });
  const view = updates[updates.length - 1]!.view;
  await t.send({ type: 'discard', seat: 0, cardId: view.hand[0]!.id });
}

describe('LocalTransport', () => {
  it('start() delivers handStarted with only the human hand visible', () => {
    const { updates } = setup();
    expect(updates).toHaveLength(1);
    const started = updates[0]!.events[0]!;
    if (started.type !== 'handStarted') throw new Error('unreachable');
    expect(started.hands[0]).toHaveLength(11);
    expect(started.hands.slice(1)).toEqual([null, null, null]);
    expect(updates[0]!.view.turn).toBe(0);
  });

  it('refuses illegal actions without changing state', async () => {
    const { t, updates } = setup();
    await expect(t.send({ type: 'discard', seat: 0, cardId: 0 })).resolves.toEqual({ ok: false, reason: 'ação ilegal' });
    await expect(t.send({ type: 'draw', seat: 1 })).resolves.toMatchObject({ ok: false });
    await expect(t.send({ type: 'nextHand' } as never)).resolves.toMatchObject({ ok: false });
    await expect(t.send({ type: 'bogus' } as never)).resolves.toMatchObject({ ok: false });
    await expect(t.send(null as never)).resolves.toMatchObject({ ok: false });
    expect(updates).toHaveLength(1);
  });

  it('delivers the update before the send promise resolves', async () => {
    const { t, updates } = setup();
    const p = t.send({ type: 'draw', seat: 0 });
    expect(updates).toHaveLength(2);
    await expect(p).resolves.toEqual({ ok: true });
    expect(updates[1]!.view.hand).toHaveLength(12);
  });

  it('bots play after botDelayMs when it is their turn', async () => {
    const { t, updates } = setup();
    await humanTurn(t, updates);
    const n = updates.length;
    vi.advanceTimersByTime(99);
    expect(updates).toHaveLength(n);
    vi.advanceTimersByTime(1);
    expect(updates).toHaveLength(n + 1);
    expect(updates[n]!.events[0]).toMatchObject({ seat: 1 });
    expect(['drew', 'discardTaken']).toContain(updates[n]!.events[0]!.type);
    vi.advanceTimersByTime(100 * 20);
    expect(updates.length).toBeGreaterThan(n + 3);
  });

  it('stop() prevents further deliveries and refuses sends', async () => {
    const { t, updates } = setup();
    await humanTurn(t, updates);
    t.stop();
    const n = updates.length;
    vi.advanceTimersByTime(10_000);
    expect(updates).toHaveLength(n);
    await expect(t.send({ type: 'draw', seat: 0 })).resolves.toEqual({ ok: false, reason: 'partida encerrada' });
  });

  it('listeners cannot mutate engine state through delivered objects', async () => {
    const { t, updates } = setup();
    updates[0]!.view.hand.length = 0;
    (updates[0]!.events[0] as { hands: unknown[] }).hands.length = 0;
    await expect(t.send({ type: 'draw', seat: 0 })).resolves.toEqual({ ok: true });
    expect(updates[1]!.view.hand).toHaveLength(12);
  });

  it('humanSeat null: bots play every seat, human sends are refused', async () => {
    const { t, updates } = setup({ humanSeat: null });
    await expect(t.send({ type: 'draw', seat: 0 })).resolves.toMatchObject({ ok: false });
    vi.advanceTimersByTime(100 * 10);
    expect(updates.length).toBeGreaterThan(5);
  });

  it('plays on to the next hand automatically after handOver, and ends at matchOver', () => {
    const { updates } = setup({ humanSeat: null, botDelayMs: 0, nextHandDelayMs: 10, target: 3000 });
    vi.advanceTimersByTime(10_000_000);
    const evs = updates.flatMap((u) => u.events);
    const over = evs.findIndex((e) => e.type === 'handEnded');
    expect(over).toBeGreaterThan(0);
    expect(evs.slice(over + 1).some((e) => e.type === 'handStarted')).toBe(true);
    expect(updates[updates.length - 1]!.view.phase).toBe('matchOver');
    expect(evs.some((e) => e.type === 'matchEnded')).toBe(true);
  });
});

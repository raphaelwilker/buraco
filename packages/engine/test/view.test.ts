import { describe, expect, it } from 'vitest';
import { canTakeDiscard } from '../src/hand';
import { createMatch, isLegal, reduce, type MatchState } from '../src/match';
import { mulberry32 } from '../src/rng';
import type { Card, GameEvent, PlayerAction, Rng, Seat } from '../src/types';
import { filterEvent, isLegalForView, viewFor } from '../src/view';
import { makeHand, parse } from './helpers';

const SEATS: Seat[] = [0, 1, 2, 3];
const pick = <T>(rng: Rng, xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)]!;

/** Mixed bag of plausible and junk actions for `seat` (most are illegal, some legal). */
function candidates(state: MatchState, seat: Seat, rng: Rng): PlayerAction[] {
  const h = state.hand;
  const hand = h.hands[seat]!;
  const out: PlayerAction[] = [{ type: 'draw', seat }];
  const byRank = new Map<string, Card[]>();
  for (const c of hand) byRank.set(c.rank, [...(byRank.get(c.rank) ?? []), c]);
  for (const cs of byRank.values()) {
    if (cs.length >= 3) out.push({ type: 'meld', seat, cardIds: cs.slice(0, 3).map((c) => c.id) });
    if (cs.length >= 2) out.push({ type: 'takeDiscard', seat, use: { newMeld: cs.slice(0, 2).map((c) => c.id) } });
  }
  for (let i = 0; i < 6 && hand.length >= 3; i++) {
    const ids = [pick(rng, hand), pick(rng, hand), pick(rng, hand)].map((c) => c.id);
    out.push({ type: 'meld', seat, cardIds: ids });
    out.push({ type: 'takeDiscard', seat, use: { newMeld: ids.slice(0, 2) } });
  }
  for (const m of h.melds) {
    out.push({ type: 'takeDiscard', seat, use: { extendMeld: m.id } });
    if (hand.length) out.push({ type: 'extend', seat, meldId: m.id, cardIds: [pick(rng, hand).id] });
  }
  out.push({ type: 'extend', seat, meldId: 999, cardIds: [1] });
  for (const c of hand) out.push({ type: 'discard', seat, cardId: c.id });
  out.push({ type: 'discard', seat, cardId: 9999 });
  return out;
}

/** Random legal playout; returns every state with the events that led to it. */
function playout(seed: number, maxSteps = 400): { state: MatchState; events: GameEvent[] }[] {
  const rng = mulberry32(seed);
  let { state, events } = createMatch({ seed });
  const trace = [{ state, events }];
  for (let i = 0; i < maxSteps && state.phase === 'inHand'; i++) {
    const seat = state.hand.turn;
    const cands = candidates(state, seat, rng);
    const legal = cands.filter((a) => isLegal(state, a));
    const stage = state.hand.stage;
    let pool = legal;
    if (stage === 'draw') {
      const takes = legal.filter((a) => a.type === 'takeDiscard');
      pool = takes.length && rng() < 0.4 ? takes : legal.filter((a) => a.type === 'draw');
      if (!pool.length) pool = legal;
    } else {
      const builds = legal.filter((a) => a.type === 'meld' || a.type === 'extend');
      pool = builds.length && rng() < 0.6 ? builds : legal.filter((a) => a.type === 'discard');
      if (!pool.length) pool = legal;
    }
    if (!pool.length) break;
    const r = reduce(state, pick(rng, pool));
    state = r.state;
    trace.push({ state, events: r.events });
  }
  return trace;
}

/** Ids of every card object (has `rank`) found anywhere in a JSON string. */
function cardIdsIn(json: string): Set<number> {
  const found = new Set<number>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if ('rank' in o && typeof o.id === 'number') found.add(o.id);
      Object.values(o).forEach(walk);
    }
  };
  walk(JSON.parse(json));
  return found;
}

function hiddenFrom(state: MatchState, seat: Seat): number[] {
  const h = state.hand;
  return [
    ...h.hands.flatMap((hand, i) => (i === seat ? [] : hand)),
    ...h.stock,
    ...h.mortos.flat(),
  ].map((c) => c.id);
}

const traces = [1, 2, 3].map((s) => playout(s));

describe('viewFor', () => {
  it('shows the opening deal: own hand, sizes 11, stock 38, 2 mortos', () => {
    const { state } = createMatch({ seed: 5 });
    const v = viewFor(state, 2);
    expect(v.seat).toBe(2);
    expect(v.hand).toEqual(state.hand.hands[2]);
    expect(v.handSizes).toEqual([11, 11, 11, 11]);
    expect(v.stockCount).toBe(38);
    expect(v.mortoPiles).toBe(2);
    expect(v.turn).toBe(0);
    expect(v.phase).toBe('inHand');
    expect(v.winner).toBeNull();
    expect(v.lastResult).toBeNull();
  });

  it('plays long enough to be a meaningful sample', () => {
    for (const t of traces) expect(t.length).toBeGreaterThan(60);
    const all = traces.flat();
    expect(all.some((x) => x.state.hand.melds.length > 0)).toBe(true);
  });

  it('never contains a card id from another hand, the stock or a morto', () => {
    let checked = 0;
    for (const t of traces)
      for (const { state } of t)
        for (const seat of SEATS) {
          const json = JSON.stringify(viewFor(state, seat));
          const seen = cardIdsIn(json);
          for (const id of hiddenFrom(state, seat)) expect(seen.has(id)).toBe(false);
          for (const c of state.hand.hands[seat]!) expect(seen.has(c.id)).toBe(true);
          checked++;
        }
    expect(checked).toBeGreaterThan(400);
  });

  it('turn is null outside inHand and canTakeDiscard matches the engine', () => {
    for (const t of traces)
      for (const { state } of t)
        for (const seat of SEATS) {
          const v = viewFor(state, seat);
          expect(v.canTakeDiscard).toBe(canTakeDiscard(state.hand, seat));
          expect(v.turn).toBe(state.phase === 'inHand' ? state.hand.turn : null);
          expect(v.stage).toBe(state.hand.stage);
        }
    const last = traces.map((t) => t[t.length - 1]!.state).find((s) => s.phase !== 'inHand');
    if (last) {
      const v = viewFor(last, 1);
      expect(v.turn).toBeNull();
      expect(v.lastResult).toEqual(last.hand.result);
    }
  });

  it('exposes the last result and winner when the hand/match ends', () => {
    const base = createMatch({ seed: 1 }).state;
    const ended: MatchState = {
      ...base,
      phase: 'matchOver',
      winner: 1,
      hand: makeHand({ result: { reason: 'stockOut', seat: null, scores: [zero(), zero()] } }),
    };
    const v = viewFor(ended, 0);
    expect(v.winner).toBe(1);
    expect(v.turn).toBeNull();
    expect(v.lastResult?.reason).toBe('stockOut');
  });
});

function zero() {
  return { cards: 0, canastras: 0, bater: 0, hands: 0, morto: 0, total: 0 };
}

describe('filterEvent', () => {
  const [a, b] = parse('5H KS');
  const meld = { id: 1, team: 0 as const, cards: [a!], canastra: null } as never;

  it('hides drew.card from other seats only', () => {
    const e: GameEvent = { type: 'drew', seat: 1, card: a! };
    expect(filterEvent(e, 0)).toEqual({ type: 'drew', seat: 1, card: null });
    expect(filterEvent(e, 1)).toEqual(e);
  });

  it('hides mortoTaken.cards from other seats only', () => {
    const e: GameEvent = { type: 'mortoTaken', seat: 2, cards: [a!, b!] };
    expect(filterEvent(e, 3)).toEqual({ type: 'mortoTaken', seat: 2, cards: null });
    expect(filterEvent(e, 2)).toEqual(e);
  });

  it('keeps only the viewer hand in handStarted', () => {
    const hands = [[a!], [b!], null, null];
    const e: GameEvent = { type: 'handStarted', dealer: 3, turn: 0, hands, scores: [0, 0] };
    const f = filterEvent(e, 0);
    expect(f.type === 'handStarted' && f.hands).toEqual([[a!], null, null, null]);
    const g = filterEvent(e, 1);
    expect(g.type === 'handStarted' && g.hands).toEqual([null, [b!], null, null]);
  });

  it('passes public events through intact', () => {
    const events: GameEvent[] = [
      { type: 'discardTaken', seat: 1, cards: [a!, b!] },
      { type: 'melded', seat: 1, meld },
      { type: 'extended', seat: 1, meld, added: [a!] },
      { type: 'discarded', seat: 1, card: a! },
      { type: 'handEnded', result: { reason: 'stockOut', seat: null, scores: [zero(), zero()] }, scores: [0, 0] },
      { type: 'matchEnded', winner: 0 },
    ];
    for (const e of events) expect(filterEvent(e, 0)).toEqual(e);
  });

  it('never mutates its input', () => {
    const evs: GameEvent[] = [
      { type: 'drew', seat: 1, card: a! },
      { type: 'mortoTaken', seat: 1, cards: [a!, b!] },
      { type: 'handStarted', dealer: 3, turn: 0, hands: [[a!], [b!], null, null], scores: [0, 0] },
    ];
    for (const e of evs) {
      const before = structuredClone(e);
      const out = filterEvent(e, 3);
      expect(e).toEqual(before);
      expect(out).not.toBe(e);
    }
  });

  it('leaks no hidden card id across whole playouts', () => {
    let hidden = 0;
    for (const t of traces)
      for (const { state, events } of t)
        for (const e of events)
          for (const seat of SEATS) {
            const before = structuredClone(e);
            const out = filterEvent(e, seat);
            expect(e).toEqual(before);
            if (e.type !== 'drew' && e.type !== 'mortoTaken' && e.type !== 'handStarted') continue;
            const seen = cardIdsIn(JSON.stringify(out));
            for (const id of hiddenFrom(state, seat)) expect(seen.has(id)).toBe(false);
            hidden++;
          }
    expect(hidden).toBeGreaterThan(300);
  });
});

describe('isLegalForView', () => {
  it('agrees with isLegal on 100+ legal and illegal actions', () => {
    const rng = mulberry32(99);
    let legal = 0;
    let illegal = 0;
    let n = 0;
    for (const t of traces)
      for (const { state } of t) {
        if (rng() > 0.35) continue;
        const pool = SEATS.flatMap((s) => candidates(state, s, rng));
        for (let i = 0; i < 6; i++) {
          const a = pick(rng, pool);
          const want = isLegal(state, a);
          expect(isLegalForView(viewFor(state, a.seat), a)).toBe(want);
          want ? legal++ : illegal++;
          n++;
        }
        for (const a of candidates(state, state.hand.turn, rng).filter((x) => isLegal(state, x)).slice(0, 3)) {
          expect(isLegalForView(viewFor(state, a.seat), a)).toBe(true);
          legal++;
          n++;
        }
      }
    expect(n).toBeGreaterThanOrEqual(100);
    expect(legal).toBeGreaterThanOrEqual(20);
    expect(illegal).toBeGreaterThanOrEqual(20);
  });

  it('draw is legal iff the stock is not empty; false outside inHand', () => {
    const { state } = createMatch({ seed: 4 });
    const v = viewFor(state, 0);
    const draw: PlayerAction = { type: 'draw', seat: 0 };
    expect(isLegalForView(v, draw)).toBe(true);
    expect(isLegalForView({ ...v, stockCount: 0 }, draw)).toBe(false);
    expect(isLegalForView({ ...v, phase: 'handOver' }, draw)).toBe(false);
    expect(isLegalForView(viewFor(state, 1), { type: 'draw', seat: 1 })).toBe(false);
  });
});

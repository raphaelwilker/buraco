import { describe, expect, it } from 'vitest';
import {
  chooseAction,
  createMatch,
  filterEvent,
  mulberry32,
  reduce,
  viewFor,
  type GameEvent,
  type MatchState,
} from '@buraco/engine';
import { applyEvent, emptyDisplay, fromView, matchesView } from '../src/displayState';
import { parse } from './helpers';

describe('applyEvent', () => {
  it('discarding one of two identical cards removes only that copy', () => {
    const [a, b, c] = parse("7H 7H' 9S") as [ReturnType<typeof parse>[0], ReturnType<typeof parse>[0], ReturnType<typeof parse>[0]];
    const s = { ...emptyDisplay(), hands: [[a, b, c], null, null, null], handSizes: [3, 11, 11, 11], turn: 0, stage: 'play' as const };
    const next = applyEvent(s, { type: 'discarded', seat: 0, card: a });
    expect(next.hands[0]!.map((x) => x.id)).toEqual([b.id, c.id]);
    expect(next.handSizes[0]).toBe(2);
    expect(next.discard.map((x) => x.id)).toEqual([a.id]);
    expect(next.turn).toBe(1);
    expect(next.stage).toBe('draw');
    // the input state is untouched
    expect(s.hands[0]).toHaveLength(3);
  });

  it('melded removes cards by id only, keeping the duplicate copy', () => {
    const cards = parse("7H 7H' 7S 7C");
    const s = { ...emptyDisplay(), hands: [cards, null, null, null], handSizes: [4, 11, 11, 11] };
    const meld = { id: 1, team: 0 as const, kind: 'set' as const, cards: [cards[0]!, cards[2]!, cards[3]!], wildId: null, canastra: null };
    const next = applyEvent(s, { type: 'melded', seat: 0, meld });
    expect(next.hands[0]!.map((x) => x.id)).toEqual([cards[1]!.id]);
    expect(next.melds).toHaveLength(1);
  });
});

function playMatch(seed: number, target: number, onAction: (state: MatchState, events: GameEvent[]) => void): void {
  const rng = mulberry32(seed ^ 0x51ed);
  const m = createMatch({ seed, target });
  let state = m.state;
  onAction(state, m.events);
  for (let i = 0; i < 20000 && state.phase !== 'matchOver'; i++) {
    const action =
      state.phase === 'handOver' ? ({ type: 'nextHand' } as const) : chooseAction(state.hand, state.hand.turn, rng);
    const r = reduce(state, action);
    state = r.state;
    onAction(state, r.events);
  }
  expect(state.phase).toBe('matchOver');
}

describe('display state follows the engine', () => {
  it('matchesView after every action of whole bot matches (all seats)', () => {
    for (const seed of [1, 2, 3]) {
      let display = emptyDisplay();
      let actions = 0;
      playMatch(seed, 600, (state, events) => {
        for (const e of events) display = applyEvent(display, filterEvent(e, 0));
        const view = viewFor(state, 0);
        expect(matchesView(display, view)).toBe(true);
        actions++;
      });
      expect(actions).toBeGreaterThan(50);
    }
  });

  it('fromView matches its own view and a stale display does not', () => {
    const { state, events } = createMatch({ seed: 5 });
    const view = viewFor(state, 0);
    const built = fromView(view);
    expect(matchesView(built, view)).toBe(true);
    let display = emptyDisplay();
    for (const e of events) display = applyEvent(display, filterEvent(e, 0));
    expect(matchesView(display, view)).toBe(true);
    const r = reduce(state, { type: 'draw', seat: state.hand.turn });
    expect(matchesView(display, viewFor(r.state, 0))).toBe(false);
  });
});

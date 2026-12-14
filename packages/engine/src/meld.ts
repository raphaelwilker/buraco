import type { Card, Rank, Suit, Team } from './types';

export interface Meld {
  id: number;
  team: Team;
  kind: 'run' | 'set';
  /** Runs: ordered low to high, the wild in the position it fills. */
  cards: Card[];
  wildId: number | null;
  /** null below 7 cards. */
  canastra: 'clean' | 'dirty' | 'real' | null;
}
export type ResolvedMeld = Omit<Meld, 'id' | 'team'>;

const CANASTRA = 7;
const POS: Record<Rank, number> = {
  A: 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13,
};

function classify(kind: 'run' | 'set', cards: Card[], wildId: number | null): ResolvedMeld {
  let canastra: ResolvedMeld['canastra'] = null;
  if (cards.length >= CANASTRA)
    canastra = wildId !== null ? 'dirty' : kind === 'run' && cards.length === 14 ? 'real' : 'clean';
  return { kind, cards, wildId, canastra };
}

function resolveSet(cards: readonly Card[]): ResolvedMeld | null {
  const twos = cards.filter((c) => c.rank === '2');
  const naturals = cards.filter((c) => c.rank !== '2');
  const first = naturals[0];
  if (!first) return classify('set', [...cards], null); // set of 2s: all natural
  if (naturals.some((c) => c.rank !== first.rank) || twos.length > 1) return null;
  return classify('set', [...naturals, ...twos], twos[0]?.id ?? null);
}

/** Place naturals (with fixed positions) plus at most one wild on the 1..14 line. */
function placeRun(placed: { card: Card; pos: number }[], wild: Card | null): ResolvedMeld | null {
  const sorted = [...placed].sort((a, b) => a.pos - b.pos);
  const pos = sorted.map((p) => p.pos);
  for (let i = 1; i < pos.length; i++) if (pos[i] === pos[i - 1]) return null;
  const lo = pos[0]!;
  const hi = pos[pos.length - 1]!;
  const gaps = hi - lo + 1 - pos.length;
  const out = sorted.map((p) => p.card);
  if (!wild) return gaps === 0 ? classify('run', out, null) : null;
  if (gaps > 1) return null;
  if (gaps === 1) {
    const at = pos.findIndex((p, i) => i > 0 && p !== pos[i - 1]! + 1);
    out.splice(at, 0, wild);
  } else if (lo > 1) out.unshift(wild); // prefer extending the low end
  else if (hi < 14) out.push(wild);
  else return null;
  return classify('run', out, wild.id);
}

function resolveRun(cards: readonly Card[]): ResolvedMeld | null {
  const others = cards.filter((c) => c.rank !== '2');
  const twos = cards.filter((c) => c.rank === '2');
  if (!others[0]) return null;
  const suit: Suit = others[0].suit;
  if (others.some((c) => c.suit !== suit)) return null;
  const aces = others.filter((c) => c.rank === 'A');
  const rest = others.filter((c) => c.rank !== 'A');
  if (aces.length > 2) return null;
  // Ace readings: one ace at 1 or 14; two aces at 1 and 14.
  const aceReadings: number[][] = aces.length === 0 ? [[]] : aces.length === 1 ? [[1], [14]] : [[1, 14]];
  // 2 readings: one 2 of the run's suit natural at position 2 (tried first), others wild.
  const twoReadings: (Card | null)[] = [...twos.filter((c) => c.suit === suit), null];

  let best: ResolvedMeld | null = null;
  for (const natural2 of twoReadings) {
    const wilds = twos.filter((c) => c !== natural2);
    if (wilds.length > 1) continue;
    for (const acePos of aceReadings) {
      const placed = [
        ...rest.map((card) => ({ card, pos: POS[card.rank] })),
        ...aces.map((card, i) => ({ card, pos: acePos[i]! })),
        ...(natural2 ? [{ card: natural2, pos: 2 }] : []),
      ];
      const r = placeRun(placed, wilds[0] ?? null);
      if (r && r.wildId === null) return r; // a clean reading always wins
      if (r && !best) best = r;
    }
  }
  return best;
}

/** Resolve a whole meld from scratch (new meld or extension). Pure. */
export function resolveMeld(cards: readonly Card[]): ResolvedMeld | null {
  if (cards.length < 3) return null;
  if (new Set(cards.map((c) => c.id)).size !== cards.length) return null;
  return resolveSet(cards) ?? resolveRun(cards);
}

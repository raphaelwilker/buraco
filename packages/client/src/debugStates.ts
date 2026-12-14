import type { MatchState } from '@buraco/engine';

/**
 * Dev-only forced states for browser checks (`?debug=bighand`). Imported only behind `import.meta.env.DEV`,
 * so production builds drop it.
 */
export function debugSetup(name: string | null): ((s: MatchState) => MatchState) | undefined {
  if (name === 'bighand') return bigHand;
  return undefined;
}

/**
 * Seat 0 holds 60 cards in the play stage: its 11, the whole stock (38) and its team's morto (11). The other morto
 * becomes the stock, so the table can still go on; the other seats keep 11 each.
 */
function bigHand(s: MatchState): MatchState {
  const h = structuredClone(s.hand);
  const [mortoA, mortoB] = h.mortos;
  h.hands[0] = [...h.hands[0]!, ...h.stock, ...mortoA!];
  h.stock = mortoB!;
  h.mortos = [];
  h.mortoTaken = [true, true];
  h.turn = 0;
  h.stage = 'play';
  return { ...s, hand: h };
}

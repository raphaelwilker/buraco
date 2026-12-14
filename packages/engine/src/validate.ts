import { teamOf } from './cards';
import { resolveMeld, type ResolvedMeld } from './meld';
import type { Card, HandState, PlayerAction, Seat } from './types';

export type Validation = { ok: true } | { ok: false; reason: string };

const refuse = (reason: string): Validation => ({ ok: false, reason });

/** Picks cards from `hand` by id; null if any id is missing or repeated. */
export function pickById(hand: readonly Card[], cardIds: readonly number[]): Card[] | null {
  if (new Set(cardIds).size !== cardIds.length) return null;
  const out: Card[] = [];
  for (const id of cardIds) {
    const c = hand.find((x) => x.id === id);
    if (!c) return null;
    out.push(c);
  }
  return out;
}

/** The meld that results from using the discard top as `use`, or a refusal reason. */
export function resolveTopUse(
  state: HandState,
  seat: Seat,
  use: { newMeld: number[] } | { extendMeld: number },
): { meld: ResolvedMeld; handCards: Card[] } | { reason: string } {
  const top = state.discard[state.discard.length - 1];
  if (!top) return { reason: 'O lixo está vazio.' };
  if (top.rank === '2') return { reason: 'Não se pega o lixo com um 2 no topo.' };
  if ('newMeld' in use) {
    if (use.newMeld.length < 2) return { reason: 'Use ao menos 2 cartas da mão com o topo do lixo.' };
    const cards = pickById(state.hands[seat]!, use.newMeld);
    if (!cards) return { reason: 'Cartas que não estão na sua mão.' };
    const meld = resolveMeld([...cards, top]);
    if (!meld) return { reason: 'O topo do lixo não forma jogo com essas cartas.' };
    return { meld, handCards: cards };
  }
  const target = state.melds.find((m) => m.id === use.extendMeld);
  if (!target) return { reason: 'Jogo inexistente.' };
  if (target.team !== teamOf(seat)) return { reason: 'Só se acrescenta a jogos da sua dupla.' };
  const meld = resolveMeld([...target.cards, top]);
  if (!meld) return { reason: 'O topo do lixo não entra nesse jogo.' };
  return { meld, handCards: [] };
}

/** Checks the action's own rules; returns the acting hand size after it, or a refusal. */
function check(state: HandState, seat: Seat, action: PlayerAction): Validation | number {
  const hand = state.hands[seat]!;
  switch (action.type) {
    case 'draw':
      if (state.stage !== 'draw') return refuse('Você já comprou nesta vez.');
      if (state.stock.length === 0) return refuse('O monte acabou.');
      return hand.length + 1;
    case 'takeDiscard': {
      if (state.stage !== 'draw') return refuse('Você já comprou nesta vez.');
      const r = resolveTopUse(state, seat, action.use);
      if ('reason' in r) return refuse(r.reason);
      return hand.length + state.discard.length - 1 - r.handCards.length;
    }
    case 'meld': {
      if (state.stage !== 'play') return refuse('Compre antes de baixar.');
      if (action.cardIds.length < 3) return refuse('Um jogo precisa de ao menos 3 cartas.');
      const cards = pickById(hand, action.cardIds);
      if (!cards) return refuse('Cartas que não estão na sua mão.');
      if (!resolveMeld(cards)) return refuse('Essas cartas não formam um jogo.');
      return hand.length - cards.length;
    }
    case 'extend': {
      if (state.stage !== 'play') return refuse('Compre antes de baixar.');
      const target = state.melds.find((m) => m.id === action.meldId);
      if (!target) return refuse('Jogo inexistente.');
      if (target.team !== teamOf(seat)) return refuse('Só se acrescenta a jogos da sua dupla.');
      if (action.cardIds.length === 0) return refuse('Escolha cartas para acrescentar.');
      const cards = pickById(hand, action.cardIds);
      if (!cards) return refuse('Cartas que não estão na sua mão.');
      if (!resolveMeld([...target.cards, ...cards])) return refuse('Essas cartas não entram nesse jogo.');
      return hand.length - cards.length;
    }
    case 'discard':
      if (state.stage !== 'play') return refuse('Compre antes de descartar.');
      if (!hand.some((c) => c.id === action.cardId)) return refuse('Carta que não está na sua mão.');
      return hand.length - 1;
  }
}

export function validateAction(state: HandState, seat: Seat, action: PlayerAction): Validation {
  if (state.result) return refuse('A mão já terminou.');
  if (action.seat !== seat) return refuse('Ação de outro jogador.');
  if (state.turn !== seat) return refuse('Não é a sua vez.');
  const r = check(state, seat, action);
  if (typeof r !== 'number') return r;
  // Task 6: emptying-hand rule
  if (r === 0) return refuse('Você não pode ficar sem cartas na mão.');
  return { ok: true };
}

import { teamOf } from './cards';
import { resolveMeld, type Meld, type ResolvedMeld } from './meld';
import { teamHasCanastra } from './scoring';
import type { Card, HandState, PlayerAction, Seat, Team } from './types';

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

/** A team may empty a hand while its morto is still on the table, or to bater (canastra in `meldsAfter`). */
export function canEmptyHand(state: HandState, team: Team, meldsAfter: readonly Meld[]): boolean {
  return !state.mortoTaken[team] || teamHasCanastra(meldsAfter, team);
}

/** Melds after replacing (or adding) one with `resolved`; ids of new melds are irrelevant here. */
function meldsWith(state: HandState, seat: Seat, resolved: ResolvedMeld, replaceId: number | null): Meld[] {
  const team = teamOf(seat);
  if (replaceId === null) return [...state.melds, { id: -1, team, ...resolved }];
  return state.melds.map((m) => (m.id === replaceId ? { ...m, ...resolved } : m));
}

/**
 * Emptying-hand rule, with `k` cards left in the actor's hand after the action: a discard needs
 * k >= 1, meld/extend/takeDiscard need k >= 2 (so a legal discard always remains), unless the
 * team can empty its hand (takes the morto or bates).
 */
function emptyingRule(
  state: HandState,
  seat: Seat,
  kind: 'discard' | 'play',
  k: number,
  meldsAfter: readonly Meld[],
): Validation {
  if (k >= (kind === 'discard' ? 1 : 2)) return { ok: true };
  if (canEmptyHand(state, teamOf(seat), meldsAfter)) return { ok: true };
  return refuse(
    kind === 'discard'
      ? 'Para descartar a última carta sua dupla precisa de um buraco.'
      : 'Essa jogada deixaria você sem descarte: sua dupla já pegou o morto e não tem buraco.',
  );
}

/** Whether taking the discard with `use` is legal now (ignoring turn and stage). */
export function checkTakeDiscard(
  state: HandState,
  seat: Seat,
  use: { newMeld: number[] } | { extendMeld: number },
): Validation {
  const r = resolveTopUse(state, seat, use);
  if ('reason' in r) return refuse(r.reason);
  const k = state.hands[seat]!.length + state.discard.length - 1 - r.handCards.length;
  const after = meldsWith(state, seat, r.meld, 'extendMeld' in use ? use.extendMeld : null);
  return emptyingRule(state, seat, 'play', k, after);
}

/** Checks the action's own rules plus the emptying-hand rule. */
function check(state: HandState, seat: Seat, action: PlayerAction): Validation {
  const hand = state.hands[seat]!;
  switch (action.type) {
    case 'draw':
      if (state.stage !== 'draw') return refuse('Você já comprou nesta vez.');
      if (state.stock.length === 0) return refuse('O monte acabou.');
      return { ok: true };
    case 'takeDiscard':
      if (state.stage !== 'draw') return refuse('Você já comprou nesta vez.');
      return checkTakeDiscard(state, seat, action.use);
    case 'meld': {
      if (state.stage !== 'play') return refuse('Compre antes de baixar.');
      if (action.cardIds.length < 3) return refuse('Um jogo precisa de ao menos 3 cartas.');
      const cards = pickById(hand, action.cardIds);
      if (!cards) return refuse('Cartas que não estão na sua mão.');
      const resolved = resolveMeld(cards);
      if (!resolved) return refuse('Essas cartas não formam um jogo.');
      return emptyingRule(state, seat, 'play', hand.length - cards.length, meldsWith(state, seat, resolved, null));
    }
    case 'extend': {
      if (state.stage !== 'play') return refuse('Compre antes de baixar.');
      const target = state.melds.find((m) => m.id === action.meldId);
      if (!target) return refuse('Jogo inexistente.');
      if (target.team !== teamOf(seat)) return refuse('Só se acrescenta a jogos da sua dupla.');
      if (action.cardIds.length === 0) return refuse('Escolha cartas para acrescentar.');
      const cards = pickById(hand, action.cardIds);
      if (!cards) return refuse('Cartas que não estão na sua mão.');
      const resolved = resolveMeld([...target.cards, ...cards]);
      if (!resolved) return refuse('Essas cartas não entram nesse jogo.');
      const after = meldsWith(state, seat, resolved, target.id);
      return emptyingRule(state, seat, 'play', hand.length - cards.length, after);
    }
    case 'discard':
      if (state.stage !== 'play') return refuse('Compre antes de descartar.');
      if (!hand.some((c) => c.id === action.cardId)) return refuse('Carta que não está na sua mão.');
      return emptyingRule(state, seat, 'discard', hand.length - 1, state.melds);
    default:
      return refuse('Ação desconhecida.');
  }
}

export function validateAction(state: HandState, seat: Seat, action: PlayerAction): Validation {
  if (state.result) return refuse('A mão já terminou.');
  if (action.seat !== seat) return refuse('Ação de outro jogador.');
  if (state.turn !== seat) return refuse('Não é a sua vez.');
  return check(state, seat, action);
}

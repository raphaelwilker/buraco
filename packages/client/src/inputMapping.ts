import { isLegalForView, type PlayerAction, type PlayerView } from '@buraco/engine';

/** Clicks and selections turned into actions. Every function returns null unless the action is legal for `view.seat`. */

const legal = <A extends PlayerAction>(view: PlayerView, action: A): A | null => (isLegalForView(view, action) ? action : null);

/** Click on the stock. */
export function drawAction(view: PlayerView): PlayerAction | null {
  return legal(view, { type: 'draw', seat: view.seat });
}

/**
 * Click on the lixo. With 2+ selected cards the top forms a new meld with them; with no selection the top goes
 * onto the first meld of the player's team that accepts it. One selected card is never a valid use.
 */
export function takeDiscardAction(view: PlayerView, selected: number[]): PlayerAction | null {
  if (selected.length >= 2) return legal(view, { type: 'takeDiscard', seat: view.seat, use: { newMeld: [...selected] } });
  if (selected.length === 1) return null;
  const team = view.seat % 2;
  for (const m of view.melds) {
    if (m.team !== team) continue;
    const a = legal(view, { type: 'takeDiscard', seat: view.seat, use: { extendMeld: m.id } });
    if (a) return a;
  }
  return null;
}

/** "Baixar": the selection as a new meld. */
export function meldAction(view: PlayerView, selected: number[]): PlayerAction | null {
  if (selected.length === 0) return null;
  return legal(view, { type: 'meld', seat: view.seat, cardIds: [...selected] });
}

/** Click on a meld of the player's team: the selection is added to it. */
export function extendAction(view: PlayerView, selected: number[], meldId: number): PlayerAction | null {
  if (selected.length === 0) return null;
  return legal(view, { type: 'extend', seat: view.seat, meldId, cardIds: [...selected] });
}

/** "Descartar": exactly one selected card. */
export function discardAction(view: PlayerView, selected: number[]): PlayerAction | null {
  if (selected.length !== 1) return null;
  return legal(view, { type: 'discard', seat: view.seat, cardId: selected[0]! });
}

export interface ButtonStates {
  draw: boolean;
  takeDiscard: boolean;
  meld: boolean;
  discard: boolean;
}

/** Which targets are active right now (stock, lixo, "Baixar", "Descartar"). */
export function buttonStates(view: PlayerView, selected: number[]): ButtonStates {
  return {
    draw: drawAction(view) !== null,
    takeDiscard: takeDiscardAction(view, selected) !== null,
    meld: meldAction(view, selected) !== null,
    discard: discardAction(view, selected) !== null,
  };
}

import { describe, expect, it } from 'vitest';
import { resolveMeld, type Card, type HandState, type Meld, type Team } from '@buraco/engine';
import { buttonStates, discardAction, drawAction, extendAction, meldAction, takeDiscardAction } from '../src/inputMapping';
import { makeHand, parse, viewOf } from './helpers';

const ids = (cards: readonly Card[]): number[] => cards.map((c) => c.id);

function meld(id: number, team: Team, spec: string): Meld {
  const r = resolveMeld(parse(spec));
  if (!r) throw new Error(`not a meld: ${spec}`);
  return { id, team, ...r };
}

const HAND = parse('5H 6H 7H 9C KD');
const RUN = ids(parse('5H 6H 7H'));
const STOCK = parse('QS QD JC');

const state = (partial: Partial<HandState> = {}): HandState =>
  makeHand({ hands: [HAND, parse('3C 4C'), parse('3D 4D'), parse('3S 4S')], stock: STOCK, ...partial });

describe('meldAction', () => {
  it('null without a selection', () => {
    expect(meldAction(viewOf(state({ stage: 'play' })), [])).toBeNull();
  });
  it('5H 6H 7H on my turn in stage play is a meld', () => {
    expect(meldAction(viewOf(state({ stage: 'play' })), RUN)).toEqual({ type: 'meld', seat: 0, cardIds: RUN });
  });
  it('2 selected cards: null', () => {
    expect(meldAction(viewOf(state({ stage: 'play' })), RUN.slice(0, 2))).toBeNull();
  });
  it('null in stage draw', () => {
    expect(meldAction(viewOf(state()), RUN)).toBeNull();
  });
});

describe('discardAction', () => {
  const nine = parse('9C')[0]!.id;
  it('null without a selection', () => {
    expect(discardAction(viewOf(state({ stage: 'play' })), [])).toBeNull();
  });
  it('one card in stage play discards it', () => {
    expect(discardAction(viewOf(state({ stage: 'play' })), [nine])).toEqual({ type: 'discard', seat: 0, cardId: nine });
  });
  it('one card in stage draw: null', () => {
    expect(discardAction(viewOf(state()), [nine])).toBeNull();
  });
  it('two cards: null', () => {
    expect(discardAction(viewOf(state({ stage: 'play' })), [nine, RUN[0]!])).toBeNull();
  });
});

describe('drawAction', () => {
  it('stage draw with a stock: draw', () => {
    expect(drawAction(viewOf(state()))).toEqual({ type: 'draw', seat: 0 });
  });
  it('stage play: null', () => {
    expect(drawAction(viewOf(state({ stage: 'play' })))).toBeNull();
  });
  it('empty stock: null', () => {
    expect(drawAction(viewOf(state({ stock: [] })))).toBeNull();
  });
});

describe('extendAction', () => {
  const melds = [meld(1, 0, '8H 9H 10H'), meld(2, 1, '4H 5H 6H')];
  const sevenH = parse('7H')[0]!.id;
  it('adds the selection to a meld of my team', () => {
    const v = viewOf(state({ stage: 'play', melds }));
    expect(extendAction(v, [sevenH], 1)).toEqual({ type: 'extend', seat: 0, meldId: 1, cardIds: [sevenH] });
  });
  it("null on the opponents' meld", () => {
    expect(extendAction(viewOf(state({ stage: 'play', melds })), [sevenH], 2)).toBeNull();
  });
  it('null without a selection', () => {
    expect(extendAction(viewOf(state({ stage: 'play', melds })), [], 1)).toBeNull();
  });
});

describe('takeDiscardAction', () => {
  // My team: meld 1 (KS KH KC) rejects 8H; meld 3 (9H 10H JH) accepts it. Meld 2 (opponents) also accepts 8H.
  const melds = [meld(1, 0, 'KS KH KC'), meld(2, 1, "5H' 6H' 7H'"), meld(3, 0, '9H 10H JH')];
  const top = parse("8H'");
  it('without a selection extends the first meld of my team that accepts the top', () => {
    const v = viewOf(state({ melds, discard: [...parse('4C'), ...top] }));
    expect(takeDiscardAction(v, [])).toEqual({ type: 'takeDiscard', seat: 0, use: { extendMeld: 3 } });
  });
  it('without a selection and no meld accepting the top: null', () => {
    const v = viewOf(state({ melds: [melds[0]!, melds[1]!], discard: top }));
    expect(takeDiscardAction(v, [])).toBeNull();
  });
  it('with 2 selected cards forms a new meld with the top', () => {
    const v = viewOf(state({ discard: parse("4H'") }));
    const sel = ids(parse('5H 6H'));
    expect(takeDiscardAction(v, sel)).toEqual({ type: 'takeDiscard', seat: 0, use: { newMeld: sel } });
  });
  it('with 2 selected cards that do not fit the top: null', () => {
    const v = viewOf(state({ discard: parse('QC') }));
    expect(takeDiscardAction(v, ids(parse('5H 6H')))).toBeNull();
  });
  it('exactly 1 selected card: null', () => {
    const v = viewOf(state({ melds, discard: top }));
    expect(takeDiscardAction(v, ids(parse('9C')))).toBeNull();
  });
  it('top 2D: null with and without a selection', () => {
    const v = viewOf(state({ melds, discard: parse('2D') }));
    expect(takeDiscardAction(v, [])).toBeNull();
    expect(takeDiscardAction(v, ids(parse('5H 6H')))).toBeNull();
  });
  it('empty discard: null', () => {
    expect(takeDiscardAction(viewOf(state({ melds })), [])).toBeNull();
  });
  it('stage play: null', () => {
    expect(takeDiscardAction(viewOf(state({ stage: 'play', melds, discard: top })), [])).toBeNull();
  });
});

describe('buttonStates', () => {
  it('stage draw, nothing selected, lixo usable: draw and takeDiscard only', () => {
    const v = viewOf(state({ melds: [meld(3, 0, '9H 10H JH')], discard: parse("8H'") }));
    expect(buttonStates(v, [])).toEqual({ draw: true, takeDiscard: true, meld: false, discard: false });
  });
  it('stage play with a meld selected: meld only', () => {
    expect(buttonStates(viewOf(state({ stage: 'play' })), RUN)).toEqual({ draw: false, takeDiscard: false, meld: true, discard: false });
  });
  it('stage play with one card selected: discard only', () => {
    expect(buttonStates(viewOf(state({ stage: 'play' })), ids(parse('9C')))).toEqual({
      draw: false,
      takeDiscard: false,
      meld: false,
      discard: true,
    });
  });
});

describe("not view.seat's turn", () => {
  it('every function returns null (and every button is off)', () => {
    const melds = [meld(1, 0, '8H 9H 10H')];
    const sevenH = parse('7H')[0]!.id;
    const draw = viewOf(state({ turn: 1, melds, discard: parse("JH'") }));
    const play = viewOf(state({ turn: 1, stage: 'play', melds }));
    expect(drawAction(draw)).toBeNull();
    expect(takeDiscardAction(draw, [])).toBeNull();
    expect(meldAction(play, RUN)).toBeNull();
    expect(extendAction(play, [sevenH], 1)).toBeNull();
    expect(discardAction(play, [sevenH])).toBeNull();
    expect(buttonStates(draw, [])).toEqual({ draw: false, takeDiscard: false, meld: false, discard: false });
    expect(buttonStates(play, RUN)).toEqual({ draw: false, takeDiscard: false, meld: false, discard: false });
  });
  it('a sanity check: the same states are legal on my turn', () => {
    expect(drawAction(viewOf(state({ melds: [meld(1, 0, '8H 9H 10H')], discard: parse("JH'") })))).not.toBeNull();
    expect(takeDiscardAction(viewOf(state({ melds: [meld(1, 0, '8H 9H 10H')], discard: parse("JH'") })), [])).not.toBeNull();
  });
});

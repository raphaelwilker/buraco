import { describe, expect, it } from 'vitest';
import { resolveMeld } from '../src/meld';
import { parse, ids } from './helpers';

const one = (spec: string) => parse(spec)[0]!;

describe('resolveMeld: valid melds', () => {
  const valid: [string, 'run' | 'set', string, string | null][] = [
    // spec, kind, expected order, wild card
    ['3H 4H 5H', 'run', '3H 4H 5H', null],
    ['AH 2H 3H', 'run', 'AH 2H 3H', null],
    ['2H 3H 4H', 'run', '2H 3H 4H', null],
    ['2S 3H 4H', 'run', '2S 3H 4H', '2S'],
    ['2H 2S 3H 4H', 'run', '2S 2H 3H 4H', '2S'],
    ['KH AH 2S', 'run', '2S KH AH', '2S'],
    ['QH KH AH 2H', 'run', '2H QH KH AH', '2H'],
    ['3H 4H 2S 6H', 'run', '3H 4H 2S 6H', '2S'],
    ['7H 7S 7D', 'set', '7H 7S 7D', null],
    ['7H 7S 2C', 'set', '7H 7S 2C', '2C'],
    ['2H 2S 2C', 'set', '2H 2S 2C', null],
    ["7H 7H' 7S", 'set', "7H 7H' 7S", null],
  ];
  it.each(valid)('%s -> %s', (spec, kind, order, wild) => {
    const r = resolveMeld(parse(spec));
    expect(r).not.toBeNull();
    expect(r!.kind).toBe(kind);
    expect(ids(r!.cards)).toEqual(ids(parse(order)));
    expect(r!.wildId).toBe(wild === null ? null : one(wild).id);
    expect(r!.canastra).toBeNull();
  });
});

describe('resolveMeld: canastra', () => {
  it('clean run of 7', () => {
    const r = resolveMeld(parse('AH 2H 3H 4H 5H 6H 7H'))!;
    expect(r.kind).toBe('run');
    expect(r.wildId).toBeNull();
    expect(r.canastra).toBe('clean');
  });
  it('dirty run of 7 (2S as wild)', () => {
    const r = resolveMeld(parse('AH 2S 3H 4H 5H 6H 7H'))!;
    expect(r.kind).toBe('run');
    expect(r.wildId).toBe(one('2S').id);
    expect(ids(r.cards)).toEqual(ids(parse('AH 2S 3H 4H 5H 6H 7H')));
    expect(r.canastra).toBe('dirty');
  });
  it("real: AH 2H ... KH AH'", () => {
    const spec = "AH 2H 3H 4H 5H 6H 7H 8H 9H 10H JH QH KH AH'";
    const r = resolveMeld(parse(spec))!;
    expect(r.kind).toBe('run');
    expect(r.wildId).toBeNull();
    expect(ids(r.cards)).toEqual(ids(parse(spec)));
    expect(r.canastra).toBe('real');
  });
  it('clean set of 7 sevens', () => {
    const r = resolveMeld(parse("7H 7S 7D 7C 7H' 7S' 7D'"))!;
    expect(r.kind).toBe('set');
    expect(r.canastra).toBe('clean');
  });
  it('seven 2s: a set of 2s has no wild, so it is a clean canastra', () => {
    const r = resolveMeld(parse("2H 2S 2D 2C 2H' 2S' 2D'"))!;
    expect(r.kind).toBe('set');
    expect(r.wildId).toBeNull();
    expect(r.canastra).toBe('clean');
  });
});

describe('resolveMeld: invalid melds', () => {
  it.each([
    '3H 3S', // 2 cards
    '3H 3S 4H',
    '3H 4H 6H', // gap without wild
    '3H 2S 2C', // two wilds
    '7H 7S 2C 2D',
    '7H 7S 8D',
    'KH AH 2H 3H', // wraps K-A-2
    '3H 4S 5H', // suits
  ])('%s -> null', (spec) => {
    expect(resolveMeld(parse(spec))).toBeNull();
  });
});

describe('resolveMeld: extension re-resolves from scratch', () => {
  it('3H 4H 5H + 6H is valid', () => {
    const r = resolveMeld([...parse('3H 4H 5H'), ...parse('6H')]);
    expect(r).not.toBeNull();
    expect(ids(r!.cards)).toEqual(ids(parse('3H 4H 5H 6H')));
  });
  it('3H 4H 5H + 7H is null', () => {
    expect(resolveMeld([...parse('3H 4H 5H'), ...parse('7H')])).toBeNull();
  });
});

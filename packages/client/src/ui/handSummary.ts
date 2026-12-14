import Phaser from 'phaser';
import type { HandResult, HandScore, Team } from '@buraco/engine';
import { OVERLAY_DEPTH, STAGE } from '../layout';
import { makeText } from './text';

const PANEL = { width: 440, height: 318 } as const;

export interface SummaryRow {
  label: string;
  /** [Nós, Eles] */
  values: [number, number];
}

const LINES: Array<{ label: string; key: keyof HandScore }> = [
  { label: 'Cartas nos jogos', key: 'cards' },
  { label: 'Buracos', key: 'canastras' },
  { label: 'Batida', key: 'bater' },
  { label: 'Cartas na mão', key: 'hands' },
  { label: 'Morto', key: 'morto' },
  { label: 'Total da mão', key: 'total' },
];

/** The hand's score breakdown as [Nós, Eles] rows (`myTeam` is the viewer's team), plus the match score. */
export function handSummaryRows(result: HandResult, matchScores: readonly [number, number], myTeam: Team): SummaryRow[] {
  const other = (1 - myTeam) as Team;
  const rows = LINES.map(({ label, key }) => ({ label, values: [result.scores[myTeam][key], result.scores[other][key]] as [number, number] }));
  rows.push({ label: 'Placar', values: [matchScores[myTeam], matchScores[other]] });
  return rows;
}

export function handSummaryTitle(result: HandResult): string {
  return result.reason === 'bater' ? 'Fim da mão: bateu' : 'Fim da mão: monte acabou';
}

/** Centred panel with both teams' breakdown. The caller destroys it (the table keeps it up until the next deal). */
export function showHandSummary(
  scene: Phaser.Scene,
  result: HandResult,
  matchScores: readonly [number, number],
  myTeam: Team,
): Phaser.GameObjects.Container {
  const { width: w, height: h } = PANEL;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.4).fillRoundedRect(-w / 2 + 4, -h / 2 + 6, w, h, 16);
  g.fillStyle(0x10261a, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16);
  g.lineStyle(2, 0xd9b45a, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 16);
  const items: Phaser.GameObjects.GameObject[] = [g];
  const top = -h / 2;
  items.push(makeText(scene, 0, top + 26, handSummaryTitle(result), 22, '#ffd24a'));
  const colMine = 90;
  const colTheirs = 175;
  items.push(makeText(scene, colMine, top + 60, 'Nós', 17, '#f7f1df'), makeText(scene, colTheirs, top + 60, 'Eles', 17, '#f7f1df'));
  const rows = handSummaryRows(result, matchScores, myTeam);
  rows.forEach((r, i) => {
    const last = i >= rows.length - 2; // hand total and match score stand out
    const y = top + 92 + i * 30 + (i === rows.length - 1 ? 8 : 0);
    if (i === rows.length - 1) g.lineStyle(1, 0xd9e8c8, 0.4).lineBetween(-w / 2 + 20, y - 19, w / 2 - 20, y - 19);
    const color = last ? '#ffffff' : '#d9e8c8';
    items.push(makeText(scene, -w / 2 + 24, y, r.label, 16, color).setOrigin(0, 0.5));
    for (const [k, x] of [colMine, colTheirs].entries()) items.push(makeText(scene, x, y, String(r.values[k]), last ? 18 : 16, color));
  });
  return scene.add.container(STAGE.width / 2, STAGE.height / 2, items).setDepth(OVERLAY_DEPTH.summary);
}

import Phaser from 'phaser';
import type { Team } from '@buraco/engine';
import { HelpPanel } from './HelpPanel';
import { applySoundSetting } from './sfx';
import { isSoundOn, toggleSound } from './SoundToggle';
import { makeText } from './text';

export const TEAM_COLOR: Record<Team, number> = { 0: 0xd8322f, 1: 0x2f6fe0 };

const DEPTH = 450;
/** Score panel in the top-left corner, between seat 3's badge and the partner's hand. */
const PANEL = { x: 108, y: 8, width: 226, height: 134 } as const;

/** Score panel ("Nós" x "Eles") with a status line, plus the top-right icons (sound, help, chat). */
export class Hud {
  private readonly scores: [Phaser.GameObjects.Text, Phaser.GameObjects.Text];
  private readonly status: Phaser.GameObjects.Text;
  readonly help: HelpPanel;

  /** `myTeam` is the viewer's team: its score is "Nós". */
  constructor(private readonly scene: Phaser.Scene, private readonly myTeam: Team) {
    const { x, y, width: w, height: h } = PANEL;
    const g = scene.add.graphics().setDepth(DEPTH);
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 3, y + 5, w, h, 14);
    g.fillStyle(0x10261a, 0.92).fillRoundedRect(x, y, w, h, 14);
    g.lineStyle(2, 0x2f6b46, 1).strokeRoundedRect(x, y, w, h, 14);
    const row = (team: Team, label: string, by: number): Phaser.GameObjects.Text => {
      g.fillStyle(TEAM_COLOR[team], 1).fillRoundedRect(x + 12, by - 15, w - 24, 30, 8);
      g.lineStyle(2, 0xffffff, 0.3).strokeRoundedRect(x + 12, by - 15, w - 24, 30, 8);
      makeText(scene, x + 24, by, label, 17, '#ffffff').setOrigin(0, 0.5).setDepth(DEPTH);
      return makeText(scene, x + w - 24, by, '0', 19, '#ffffff').setOrigin(1, 0.5).setDepth(DEPTH);
    };
    const other = (1 - myTeam) as Team;
    const mine = row(myTeam, 'Nós', y + 26);
    const theirs = row(other, 'Eles', y + 62);
    this.scores = myTeam === 0 ? [mine, theirs] : [theirs, mine];
    this.status = makeText(scene, x + w / 2, y + 106, '', 14, '#f7f1df', {
      align: 'center',
      wordWrap: { width: w - 20 },
    }).setDepth(DEPTH);
    this.help = new HelpPanel(scene);
    this.icons();
  }

  setScores(scores: readonly [number, number]): void {
    this.scores[0].setText(String(scores[0]));
    this.scores[1].setText(String(scores[1]));
  }

  setStatus(text: string): void {
    if (this.status.text !== text) this.status.setText(text);
  }

  /** Debug/tests: the texts shown as [Nós, Eles]. */
  scoreTexts(): string[] {
    const mine = this.scores[this.myTeam].text;
    const theirs = this.scores[(1 - this.myTeam) as Team].text;
    return [mine, theirs];
  }

  statusText(): string {
    return this.status.text;
  }

  private icons(): void {
    const y = 40;
    const xs = [1138, 1186, 1234];
    const g = this.scene.add.graphics().setDepth(DEPTH);
    xs.forEach((x, i) => {
      g.fillStyle(0x000000, 0.4).fillCircle(x + 1, y + 3, 19);
      g.fillStyle(i === 2 ? 0x4a4038 : 0xf0ece2, 1).fillCircle(x, y, 19);
    });
    const dark = 0x2c1b10;
    // sound: speaker + waves
    g.fillStyle(dark, 1).fillRect(xs[0]! - 9, y - 4, 5, 8).fillTriangle(xs[0]! - 4, y - 4, xs[0]! + 4, y - 10, xs[0]! + 4, y + 10);
    g.fillTriangle(xs[0]! - 4, y + 4, xs[0]! - 4, y - 4, xs[0]! + 4, y + 10);
    g.lineStyle(2, dark, 1).beginPath().arc(xs[0]! + 4, y, 7, -0.9, 0.9).strokePath();
    // help: "?"
    makeText(this.scene, xs[1]!, y + 1, '?', 26, '#2c1b10').setDepth(DEPTH);
    // chat (inactive in phase 1): bubble
    g.fillStyle(0x8f857a, 1).fillRoundedRect(xs[2]! - 11, y - 9, 22, 15, 5).fillTriangle(xs[2]! - 5, y + 5, xs[2]! - 2, y + 5, xs[2]! - 7, y + 11);
    this.behaviours(xs, y);
  }

  /** Click targets: sound toggles the global flag, help opens the panel, chat is disabled with a tooltip. */
  private behaviours(xs: number[], y: number): void {
    const s = this.scene;
    const slash = s.add.graphics().setDepth(DEPTH);
    const drawSlash = (): void => {
      slash.clear();
      if (isSoundOn()) return;
      slash.lineStyle(7, 0xf0ece2, 1).lineBetween(xs[0]! - 11, y + 11, xs[0]! + 11, y - 11);
      slash.lineStyle(3, 0xd8322f, 1).lineBetween(xs[0]! - 11, y + 11, xs[0]! + 11, y - 11);
    };
    drawSlash();
    const zone = (x: number, pointer: boolean): Phaser.GameObjects.Zone =>
      s.add.zone(x, y, 44, 44).setDepth(DEPTH).setInteractive({ useHandCursor: pointer });
    zone(xs[0]!, true).on('pointerdown', () => {
      toggleSound();
      applySoundSetting(s);
      drawSlash();
    });
    zone(xs[1]!, true).on('pointerdown', () => this.help.toggle());
    const tip = makeText(s, xs[2]! + 28, y + 36, 'disponível no multiplayer', 14, '#f7f1df', {
      backgroundColor: '#000000cc',
      padding: { x: 8, y: 4 },
    })
      .setOrigin(1, 0.5)
      .setDepth(DEPTH + 1)
      .setVisible(false);
    const chat = zone(xs[2]!, false);
    chat.on('pointerover', () => tip.setVisible(true));
    chat.on('pointerout', () => tip.setVisible(false));
  }
}

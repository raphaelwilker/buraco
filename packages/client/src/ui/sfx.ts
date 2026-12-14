import Phaser from 'phaser';
import dealUrl from '../assets/audio/card-deal.mp3?url';
import playUrl from '../assets/audio/card-play.mp3?url';
import { isSoundOn } from './SoundToggle';

export type SfxKey = 'cardDeal' | 'cardPlay';

const AUDIO_FILES: Record<SfxKey, string> = {
  cardDeal: dealUrl,
  cardPlay: playUrl,
};

/** Queues every sound file on the scene's loader; call from a scene's preload(). */
export function loadAudio(scene: Phaser.Scene): void {
  for (const [key, url] of Object.entries(AUDIO_FILES)) scene.load.audio(key, url);
}

/** Plays a sound effect unless the speaker icon is muted. */
export function playSfx(scene: Phaser.Scene, key: SfxKey): void {
  if (isSoundOn()) scene.sound.play(key);
}

/** Mirrors the speaker icon onto the global sound manager. */
export function applySoundSetting(scene: Phaser.Scene): void {
  scene.sound.mute = !isSoundOn();
}

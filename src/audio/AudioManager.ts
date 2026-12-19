import type { WeaponId } from '../game/types';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer = 0;
  private musicStep = 0;
  private muted = false;
  private musicVol = 0.42;
  private sfxVol = 0.65;
  private playingMusic = false;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain.connect(this.ctx.destination);
      this.sfxGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setSettings(muted: boolean, musicVol: number, sfxVol: number): void {
    this.muted = muted;
    this.musicVol = musicVol;
    this.sfxVol = sfxVol;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.muted ? 0 : this.musicVol * 0.22, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVol * 0.35, t, 0.03);
  }

  setMusicPlaying(active: boolean): void {
    this.playingMusic = active;
    if (!active && this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = 0;
    }
    if (active && !this.musicTimer) {
      this.musicTimer = window.setInterval(() => this.tickMusic(), 220);
    }
  }

  private tickMusic(): void {
    if (!this.playingMusic || this.muted || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const bassNotes = [55, 55, 65.41, 55, 49, 49, 55, 73.42];
    const leadNotes = [220, 0, 261.63, 293.66, 0, 246.94, 220, 329.63];

    const step = this.musicStep % bassNotes.length;
    this.musicStep++;

    // Tight sci-fi pulse bass
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(bassNotes[step], now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 0.19);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.21);

    // Subtle arpeggio synth lead every alternating phrase
    const lead = leadNotes[step];
    if (lead > 0 && this.musicStep % 2 === 0) {
      const lOsc = this.ctx.createOscillator();
      const lGain = this.ctx.createGain();
      lOsc.type = 'triangle';
      lOsc.frequency.setValueAtTime(lead, now);
      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.11, now + 0.01);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      lOsc.connect(lGain);
      lGain.connect(this.musicGain);
      lOsc.start(now);
      lOsc.stop(now + 0.19);
    }
  }

  private playTone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume = 0.4,
    jitter = 0.06,
  ): void {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pitchMod = 1 + (Math.random() - 0.5) * jitter * 2;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart * pitchMod), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd * pitchMod), now + duration);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playNoise(duration: number, cutoff: number, volume = 0.4): void {
    if (this.muted || !this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const size = Math.max(256, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, now);
    filter.frequency.exponentialRampToValueAtTime(80, now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration);
  }

  playWeapon(id: WeaponId): void {
    switch (id) {
      case 'machine_gun':
        this.playTone('square', 680, 190, 0.075, 0.14, 0.09);
        break;
      case 'laser':
        this.playTone('sawtooth', 1240, 320, 0.19, 0.24, 0.05);
        break;
      case 'homing':
        this.playNoise(0.2, 1600, 0.22);
        this.playTone('sawtooth', 260, 520, 0.22, 0.18);
        break;
      case 'plasma':
        this.playTone('sine', 420, 95, 0.24, 0.34);
        this.playTone('triangle', 840, 160, 0.16, 0.16);
        break;
      case 'spread':
        this.playTone('square', 520, 150, 0.12, 0.22, 0.08);
        break;
      case 'electric':
        this.playTone('sawtooth', 1480, 420, 0.13, 0.2, 0.15);
        this.playNoise(0.09, 3200, 0.16);
        break;
      case 'nova':
        this.playNoise(0.75, 2200, 0.55);
        this.playTone('sine', 180, 38, 0.72, 0.5);
        break;
    }
  }

  playEnemyShot(): void {
    this.playTone('triangle', 360, 150, 0.08, 0.08, 0.1);
  }

  playHit(): void {
    this.playTone('square', 240, 90, 0.045, 0.12, 0.12);
  }

  playExplosion(large = false): void {
    this.playNoise(large ? 0.58 : 0.24, large ? 980 : 1200, large ? 0.5 : 0.32);
    this.playTone('sawtooth', large ? 130 : 170, 38, large ? 0.5 : 0.22, large ? 0.42 : 0.26);
  }

  playShieldHit(): void {
    this.playTone('sine', 780, 340, 0.12, 0.24);
  }

  playPlayerHurt(): void {
    this.playNoise(0.28, 700, 0.38);
    this.playTone('sawtooth', 190, 62, 0.24, 0.32);
  }

  playPickup(): void {
    this.playTone('triangle', 520, 780, 0.09, 0.22, 0.02);
    window.setTimeout(() => this.playTone('triangle', 780, 1040, 0.12, 0.22, 0.02), 65);
  }

  playBossWarning(): void {
    this.playTone('sawtooth', 140, 110, 0.42, 0.32, 0.01);
    window.setTimeout(() => this.playTone('sawtooth', 140, 95, 0.46, 0.34, 0.01), 460);
  }

  playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone('triangle', n, n * 1.01, 0.26, 0.28, 0.01), i * 110);
    });
  }

  playGameOver(): void {
    const notes = [293.66, 261.63, 220, 164.81];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone('sawtooth', n, n * 0.94, 0.3, 0.25, 0.01), i * 150);
    });
  }

  dispose(): void {
    if (this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = 0;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

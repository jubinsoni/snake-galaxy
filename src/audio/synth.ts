export class RetroSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private paused = false;
  private audioEnabled = true;
  private userInteracted = false;
  private boostCooldown = 0;

  public get isSoundActive(): boolean {
    return !this.paused && this.audioEnabled && this.userInteracted;
  }

  public unlockFromGesture(): void {
    this.userInteracted = true;
    this.ensureContext();
    this.syncGate();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.syncGate();
  }

  public setAudioEnabled(enabled: boolean): void {
    this.audioEnabled = enabled;
    this.syncGate();
  }

  private ensureContext(): void {
    if (this.ctx) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isSoundActive ? 0.22 : 0;
      this.masterGain.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
      this.masterGain = null;
    }
  }

  private syncGate(): void {
    if (!this.ctx || !this.masterGain) return;
    const active = this.isSoundActive;
    try {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(active ? 0.22 : 0, now, 0.015);
      if (active && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      } else if (!active && this.ctx.state === 'running') {
        void this.ctx.suspend();
      }
    } catch {
      // Ignore audio state transition errors
    }
  }

  public tick(dt: number): void {
    if (this.boostCooldown > 0) {
      this.boostCooldown = Math.max(0, this.boostCooldown - dt);
    }
  }

  public playTurn(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    this.tone(420, 560, 0.045, 'triangle', 0.12);
  }

  public playCrystal(comboStep: number): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    const base = 520 + Math.min(comboStep, 12) * 55;
    this.tone(base, base * 1.25, 0.09, 'square', 0.16);
  }

  public playPathComplete(multiplier: number): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    const root = 440 + Math.min(multiplier, 12) * 28;
    this.tone(root, root, 0.09, 'square', 0.18, 0);
    this.tone(root * 1.25, root * 1.25, 0.1, 'square', 0.18, 0.06);
    this.tone(root * 1.5, root * 1.5, 0.16, 'triangle', 0.22, 0.12);
  }

  public playLetterPickup(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.tone(freq, freq * 1.03, 0.15, 'sawtooth', 0.16, i * 0.055);
    });
  }

  public playRoomTransition(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    this.tone(240, 720, 0.32, 'sawtooth', 0.16);
    this.tone(360, 960, 0.28, 'triangle', 0.12, 0.05);
  }

  public playBoostPulse(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain || this.boostCooldown > 0) return;
    this.boostCooldown = 0.12;
    this.tone(180, 260, 0.08, 'sawtooth', 0.08);
  }

  public playCrash(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    this.tone(220, 55, 0.38, 'sawtooth', 0.28);
    this.tone(160, 40, 0.42, 'square', 0.2, 0.04);
  }

  public playMenuMove(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    this.tone(620, 740, 0.04, 'triangle', 0.12);
  }

  public playPowerUp(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    this.tone(440, 660, 0.09, 'triangle', 0.16, 0);
    this.tone(660, 880, 0.11, 'square', 0.14, 0.06);
  }

  public playShieldBreak(): void {
    if (!this.isSoundActive || !this.ctx || !this.masterGain) return;
    this.tone(480, 140, 0.22, 'sawtooth', 0.22, 0);
    this.tone(320, 90, 0.24, 'square', 0.16, 0.03);
  }

  private tone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(startFreq, now);
      if (endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // Ignore Web Audio transient errors
    }
  }
}

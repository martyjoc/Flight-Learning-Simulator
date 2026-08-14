/**
 * Procedural stall-warning horn (Web Audio).
 * Reed-like continuous tone with a fast pulse — close to a light-trainer horn,
 * not a siren. Browsers keep AudioContext suspended until a user gesture.
 */
export class StallHorn {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null;
  private pulse: OscillatorNode | null = null;
  private gain: GainNode | null = null;
  private playing = false;

  /** Call from a click (Start flying) so the browser allows sound. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") void ctx.resume();
  }

  setActive(on: boolean): void {
    if (on) this.start();
    else this.stop();
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
    }
    return this.ctx;
  }

  private start(): void {
    if (this.playing) return;
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") void ctx.resume();

    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 1750;

    const pulse = ctx.createOscillator();
    pulse.type = "square";
    pulse.frequency.value = 6;

    const pulseGain = ctx.createGain();
    pulseGain.gain.value = 0.09;
    pulse.connect(pulseGain);
    pulseGain.connect(gain.gain);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2100;
    filter.Q.value = 3.2;
    osc.connect(filter);
    filter.connect(gain);

    osc.start();
    pulse.start();
    gain.gain.setTargetAtTime(0.11, ctx.currentTime, 0.03);

    this.osc = osc;
    this.pulse = pulse;
    this.gain = gain;
    this.playing = true;
  }

  private stop(): void {
    if (!this.playing) return;
    const ctx = this.ctx;
    const osc = this.osc;
    const pulse = this.pulse;
    const gain = this.gain;
    this.osc = null;
    this.pulse = null;
    this.gain = null;
    this.playing = false;
    if (!ctx || !osc || !gain) return;
    try {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      const stopAt = ctx.currentTime + 0.08;
      osc.stop(stopAt);
      pulse?.stop(stopAt);
    } catch {
      /* already stopped */
    }
  }
}

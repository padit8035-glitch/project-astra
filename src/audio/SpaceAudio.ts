import type { FlightTelemetry, PlayerControlMode } from '../core/types';

export interface AudioUpdateContext {
  telemetry: FlightTelemetry;
  playerMode: PlayerControlMode;
  elapsedSec: number;
}

/**
 * Multi-Bus Vacuum-Aware Procedural Sci-Fi Audio Engine (Phase 2).
 * Pure Web Audio API synthesis (zero external assets, guarded against restricted AudioContexts):
 *  - Continuous buses: Fusion Engines + Turbine, RCS/Brake thrusters, Cabin Life-Support,
 *    Spatialized Engineering Fusion Reactor Hum, and EVA Helmet Breathing.
 *  - One-shot SFX: Boost ignition, metallic mag-boot footsteps, pilot seat transition,
 *    pneumatic sliding bulkhead doors, airlock depressurization/klaxon, diagnostic scan, hull impact.
 */
export class SpaceAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Bus 1: Main Fusion Engine + Turbine
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private turbineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private turbineGain: GainNode | null = null;

  // Bus 2: RCS & Space Brake Thrusters
  private rcsFilter: BiquadFilterNode | null = null;
  private rcsGain: GainNode | null = null;

  // Bus 3: Pressurized Cabin Life-Support & Spatial Reactor Core Hum
  private cabinGain: GainNode | null = null;
  private reactorOscA: OscillatorNode | null = null;
  private reactorOscB: OscillatorNode | null = null;
  private reactorGain: GainNode | null = null;

  // Bus 4: Exterior EVA Helmet Breathing
  private evaBreathGain: GainNode | null = null;

  // Bus 5: Planetary Atmospheric Wind & Re-Entry Roar
  private atmoWindFilter: BiquadFilterNode | null = null;
  private atmoWindGain: GainNode | null = null;

  private started = false;
  private muted = false;
  private masterVolume = 0.28;

  public isMuted(): boolean {
    return this.muted;
  }

  public getMasterVolume(): number {
    return this.masterVolume / 0.28;
  }

  public setMasterVolume(normVolume: number): void {
    const clamped = Math.max(0, Math.min(1, normVolume));
    this.masterVolume = clamped * 0.45;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.04
      );
    }
    return this.muted;
  }

  public unlock(): void {
    try {
      if (this.started) {
        if (this.ctx?.state === 'suspended') {
          void this.ctx.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      // Shared 2-second white noise buffer
      const bufferSize = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // 1. Fusion Engine + Turbine Whine
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 140;
      this.engineFilter.Q.value = 2.0;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.06;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 46;

      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = 'triangle';
      this.engineSubOsc.frequency.value = 28;

      this.turbineOsc = this.ctx.createOscillator();
      this.turbineOsc.type = 'sine';
      this.turbineOsc.frequency.value = 175;
      this.turbineGain = this.ctx.createGain();
      this.turbineGain.gain.value = 0.012;

      this.engineOsc.connect(this.engineFilter);
      this.engineSubOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.turbineOsc.connect(this.turbineGain);
      this.turbineGain.connect(this.masterGain);

      this.engineOsc.start();
      this.engineSubOsc.start();
      this.turbineOsc.start();

      // 2. RCS Cold-Gas & Space Brake Noise
      const rcsSrc = this.ctx.createBufferSource();
      rcsSrc.buffer = this.noiseBuffer;
      rcsSrc.loop = true;

      this.rcsFilter = this.ctx.createBiquadFilter();
      this.rcsFilter.type = 'bandpass';
      this.rcsFilter.frequency.value = 460;
      this.rcsFilter.Q.value = 1.4;

      this.rcsGain = this.ctx.createGain();
      this.rcsGain.gain.value = 0.0;

      rcsSrc.connect(this.rcsFilter);
      this.rcsFilter.connect(this.rcsGain);
      this.rcsGain.connect(this.masterGain);
      rcsSrc.start();

      // 3. Cabin Air Circulation + Spatial Engineering Fusion Reactor Hum
      const cabinSrc = this.ctx.createBufferSource();
      cabinSrc.buffer = this.noiseBuffer;
      cabinSrc.loop = true;

      const cabinFilter = this.ctx.createBiquadFilter();
      cabinFilter.type = 'bandpass';
      cabinFilter.frequency.value = 270;
      cabinFilter.Q.value = 0.9;

      this.cabinGain = this.ctx.createGain();
      this.cabinGain.gain.value = 0.025;

      cabinSrc.connect(cabinFilter);
      cabinFilter.connect(this.cabinGain);
      this.cabinGain.connect(this.masterGain);
      cabinSrc.start();

      this.reactorOscA = this.ctx.createOscillator();
      this.reactorOscA.type = 'sine';
      this.reactorOscA.frequency.value = 54;

      this.reactorOscB = this.ctx.createOscillator();
      this.reactorOscB.type = 'triangle';
      this.reactorOscB.frequency.value = 108;

      const reactorFilter = this.ctx.createBiquadFilter();
      reactorFilter.type = 'lowpass';
      reactorFilter.frequency.value = 220;

      this.reactorGain = this.ctx.createGain();
      this.reactorGain.gain.value = 0.02;

      this.reactorOscA.connect(reactorFilter);
      this.reactorOscB.connect(reactorFilter);
      reactorFilter.connect(this.reactorGain);
      this.reactorGain.connect(this.masterGain);
      this.reactorOscA.start();
      this.reactorOscB.start();

      // 4. Exterior EVA Helmet Breathing Bus
      const evaSrc = this.ctx.createBufferSource();
      evaSrc.buffer = this.noiseBuffer;
      evaSrc.loop = true;

      const evaFilter = this.ctx.createBiquadFilter();
      evaFilter.type = 'bandpass';
      evaFilter.frequency.value = 620;
      evaFilter.Q.value = 2.2;

      this.evaBreathGain = this.ctx.createGain();
      this.evaBreathGain.gain.value = 0.0;

      evaSrc.connect(evaFilter);
      evaFilter.connect(this.evaBreathGain);
      this.evaBreathGain.connect(this.masterGain);
      evaSrc.start();

      // 5. Planetary Atmospheric Wind & Re-Entry Roar Bus
      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;

      this.atmoWindFilter = this.ctx.createBiquadFilter();
      this.atmoWindFilter.type = 'bandpass';
      this.atmoWindFilter.frequency.value = 320;
      this.atmoWindFilter.Q.value = 0.85;

      this.atmoWindGain = this.ctx.createGain();
      this.atmoWindGain.gain.value = 0.0;

      windSrc.connect(this.atmoWindFilter);
      this.atmoWindFilter.connect(this.atmoWindGain);
      this.atmoWindGain.connect(this.masterGain);
      windSrc.start();

      this.started = true;
    } catch {
      // Ignore restricted AudioContext errors cleanly
    }
  }

  public update(context: AudioUpdateContext): void {
    if (
      !this.started ||
      !this.ctx ||
      !this.engineOsc ||
      !this.engineSubOsc ||
      !this.turbineOsc ||
      !this.engineGain ||
      !this.turbineGain ||
      !this.engineFilter ||
      !this.rcsGain ||
      !this.rcsFilter ||
      !this.cabinGain ||
      !this.reactorGain ||
      !this.evaBreathGain
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const t = context.telemetry;
    const thrust = Math.abs(t.throttleOutput);
    const boostAdd = t.boostActive ? 1.0 : 0.0;

    // Vacuum attenuation: full conduction inside cockpit, muffled outside in hard vacuum
    const isPressurized =
      context.playerMode === 'station-docked' ||
      (context.playerMode === 'pilot' && t.cameraMode === 'cockpit');
    const vacFilterScale = isPressurized ? 1.0 : 0.62;

    const targetFreq = 44 + thrust * 46 + boostAdd * 28;
    const targetSub = 26 + thrust * 20 + boostAdd * 12;
    const targetCutoff = (120 + thrust * 380 + boostAdd * 360) * vacFilterScale;
    const targetGain = this.muted ? 0 : 0.055 + thrust * 0.2 + boostAdd * 0.14;

    this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(targetSub, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(targetCutoff, now, 0.08);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.08);

    this.turbineOsc.frequency.setTargetAtTime(170 + thrust * 180 + boostAdd * 90, now, 0.09);
    this.turbineGain.gain.setTargetAtTime(
      this.muted ? 0 : (0.008 + thrust * 0.025 + boostAdd * 0.02) * vacFilterScale,
      now,
      0.08
    );

    const brakeBoost = t.brakeActive && t.speed > 1 ? 0.24 : 0;
    const rcsLevel = this.muted
      ? 0
      : (t.rcsActivity * 0.11 + (t.boostActive ? 0.12 : 0) + brakeBoost) * vacFilterScale;
    this.rcsGain.gain.setTargetAtTime(rcsLevel, now, 0.05);
    this.rcsFilter.frequency.setTargetAtTime(
      t.brakeActive ? 310 : t.boostActive ? 740 : 450,
      now,
      0.06
    );

    const cabinLevel = this.muted || !isPressurized ? 0 : 0.028;
    const reactorLevel = this.muted ? 0 : 0.015;
    this.cabinGain.gain.setTargetAtTime(cabinLevel, now, 0.1);
    this.reactorGain.gain.setTargetAtTime(reactorLevel, now, 0.1);
    this.evaBreathGain.gain.setTargetAtTime(0, now, 0.08);

    if (this.atmoWindGain && this.atmoWindFilter) {
      const p = t.planetary;
      let windTarget = 0;
      let windFreq = 260;
      if (!this.muted && p.inSOI && p.atmoDensity > 0.01) {
        const airSpeedFactor = Math.min(1, t.speed / 120);
        windTarget = p.atmoDensity * (0.03 + airSpeedFactor * 0.13) + p.reentryHeat * 0.18;
        windFreq = 240 + airSpeedFactor * 480 + p.reentryHeat * 560;
      }
      this.atmoWindGain.gain.setTargetAtTime(windTarget, now, 0.08);
      this.atmoWindFilter.frequency.setTargetAtTime(windFreq, now, 0.08);
    }
  }

  public playUiBeep(freq = 680, duration = 0.065): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  /** Deep sub-bass ignition punch + plasma rise when Boost engages */
  public playBoostIgnition(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.28);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);

    g.gain.setValueAtTime(0.20, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  /** Metallic mag-boot deck footstep tap */
  public playFootstep(sprinting: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    // Resonant metallic deck thud
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((sprinting ? 175 : 145) * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.075);
    oscGain.gain.setValueAtTime(sprinting ? 0.15 : 0.10, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);

    // Crisp boot sole click
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150 * pitchJitter;
    bp.Q.value = 2.0;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(sprinting ? 0.08 : 0.05, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.05);
  }

  /** Seat harness latch + cockpit avionics chime */
  public playSeatTransition(entering: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = entering ? [440, 660, 880] : [720, 480];
    freqs.forEach((f, i) => {
      const t0 = now + i * 0.065;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.08, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.1);
    });
  }

  /** Pneumatic airlock bulkhead sliding door servo + hiss */
  public playDoorSlide(opening: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(opening ? 900 : 620, now);
    bp.Q.value = 1.6;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.11, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.38);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(opening ? 110 : 175, now);
    osc.frequency.linearRampToValueAtTime(opening ? 175 : 95, now + 0.32);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 340;
    og.gain.setValueAtTime(0.08, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(lp);
    lp.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  /** Airlock pressure cycle whoosh + 3 amber klaxon pulses */
  public playAirlockCycle(depressurizing: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(depressurizing ? 1400 : 380, now);
    bp.frequency.exponentialRampToValueAtTime(depressurizing ? 280 : 1300, now + 0.75);
    bp.Q.value = 1.2;

    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.80);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.82);

    // 2 crisp airlock cycle warning chimes
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.22;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(depressurizing ? 540 : 720, t0);
      g.gain.setValueAtTime(0.09, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    }
  }

  /** Engineering console diagnostic & hull repair arpeggio */
  public playDiagnosticScan(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [520, 650, 780, 1040];
    notes.forEach((f, idx) => {
      const t0 = now + idx * 0.07;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.09, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  /** Heavy hull impact thud on asteroid collision */
  public playHullImpact(intensity = 1.0): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const gainScale = Math.min(0.28, 0.12 + intensity * 0.14);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.25);
    g.gain.setValueAtTime(gainScale, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.30);
  }

  /** Hydraulic landing gear deploy / retract servo + lock clunk */
  public playGearToggle(deployed: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(deployed ? 140 : 95, now);
    osc.frequency.linearRampToValueAtTime(deployed ? 85 : 155, now + 0.32);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.37);

    // Mechanical lock chime
    const lockOsc = this.ctx.createOscillator();
    const lg = this.ctx.createGain();
    lockOsc.type = 'sine';
    lockOsc.frequency.setValueAtTime(deployed ? 580 : 420, now + 0.28);
    lg.gain.setValueAtTime(0.07, now + 0.28);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    lockOsc.connect(lg);
    lg.connect(this.masterGain);
    lockOsc.start(now + 0.28);
    lockOsc.stop(now + 0.40);
  }

  /** Solid hydraulic gear touchdown thump + confirmation chord */
  public playTouchdown(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const thump = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(84, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    tg.gain.setValueAtTime(0.24, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    thump.connect(tg);
    tg.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.26);

    [523, 784].forEach((freq, idx) => {
      const t0 = now + 0.12 + idx * 0.08;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.08, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  /** Vertical thruster spool-up on planetary takeoff */
  public playTakeoff(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(62, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.42);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 460;
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.48);
  }

  /** Crunchier gravel/soil astronaut boot step on planetary surface */
  public playSurfaceFootstep(sprinting: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const jitter = 0.90 + Math.random() * 0.20;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (sprinting ? 680 : 520) * jitter;
    bp.Q.value = 1.1;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(sprinting ? 0.12 : 0.08, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playFlashlightClick(): void {
    this.playUiBeep(980, 0.04);
  }

  public playJump(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.12);
    g.gain.setValueAtTime(0.10, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playHypoxiaAlarm(): void {
    this.playUiBeep(380, 0.18);
  }

  public playScannerPing(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.35);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  public playWelderArc(): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playSupercruiseEngage(on: boolean): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(on ? 85 : 320, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 420 : 75, now + 0.38);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 720;
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.42);
  }

  public playDockingClamp(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    [330, 440, 660].forEach((f, idx) => {
      const t0 = this.ctx!.currentTime + idx * 0.08;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.09, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    });
  }

  public playPurchaseSuccess(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    [587, 880].forEach((f, idx) => {
      const t0 = this.ctx!.currentTime + idx * 0.06;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.09, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.11);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t0);
      osc.stop(t0 + 0.12);
    });
  }

  public playHyperjump(): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.65);
    osc.frequency.exponentialRampToValueAtTime(95, now + 1.15);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);

    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.22);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.started = false;
  }
}

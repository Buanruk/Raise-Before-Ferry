import { Injectable, signal } from '@angular/core';
import { EndingType } from '../models/game.models';

export type VoiceClipId =
  | 'voice_close_call_1'
  | 'voice_close_call_2'
  | 'voice_close_call_3'
  | 'voice_transform_1'
  | 'voice_transform_2'
  | 'voice_lunge_1'
  | 'voice_lunge_2'
  | 'voice_blackout'
  | 'voice_behind'
  | 'voice_hallucination'
  | 'voice_scream'
  | 'ghost_whisper_1'
  | 'ghost_whisper_2'
  | 'ghost_whisper_3';

const ALL_VOICE_CLIPS: VoiceClipId[] = [
  'voice_close_call_1',
  'voice_close_call_2',
  'voice_close_call_3',
  'voice_transform_1',
  'voice_transform_2',
  'voice_lunge_1',
  'voice_lunge_2',
  'voice_blackout',
  'voice_behind',
  'voice_hallucination',
  'voice_scream',
  'ghost_whisper_1',
  'ghost_whisper_2',
  'ghost_whisper_3',
];

@Injectable({ providedIn: 'root' })
export class AudioService {
  readonly isMuted = signal(false);

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Ambient nodes
  private windSource: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private waterSource: AudioBufferSourceNode | null = null;
  private waterGain: GainNode | null = null;
  private ambienceMode: 'none' | 'intro' | 'game' = 'none';

  // Danger proximity drone
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneScreechOsc: OscillatorNode | null = null;
  private droneScreechGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
  private currentDanger = 0;

  // Preloaded real Thai neural voice MP3 AudioBuffers
  private voiceBuffers = new Map<VoiceClipId, AudioBuffer>();
  private voicePreloadStarted = false;
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private lastSpokenAt = 0;

  constructor() {}

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Master compressor keeps loud horror impacts punchy without digital clipping
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 14;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.18;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted() ? 0 : 0.86;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
      this.noiseBuffer = this.createBrownNoiseBuffer(4);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.voicePreloadStarted && this.ctx) {
      this.voicePreloadStarted = true;
      this.preloadVoiceClips();
    }
  }

  private preloadVoiceClips(): void {
    if (!this.ctx || typeof fetch === 'undefined') return;
    for (const id of ALL_VOICE_CLIPS) {
      fetch(`assets/audio/${id}.mp3`)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => (buf && this.ctx ? this.ctx.decodeAudioData(buf) : null))
        .then((decoded) => {
          if (decoded) this.voiceBuffers.set(id, decoded);
        })
        .catch(() => {});
    }
  }

  toggleMute(): void {
    this.unlock();
    const next = !this.isMuted();
    this.isMuted.set(next);
    if (next) {
      this.stopSpeech();
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(next ? 0 : 0.86, this.ctx.currentTime, 0.06);
    }
  }

  stopSpeech(): void {
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {}
      this.activeVoiceSource = null;
    }
    if (this.activeHtmlAudio) {
      this.activeHtmlAudio.pause();
      this.activeHtmlAudio.currentTime = 0;
      this.activeHtmlAudio = null;
    }
  }

  /**
   * Plays a pre-generated real Thai neural voice clip (.mp3) routed through Web Audio
   * with subtle wooden-boat ambience + adrenaline gasp sting. Works 100% on all browsers/OS!
   */
  playVoiceClip(
    clipId: VoiceClipId,
    mood: 'panic' | 'dread' | 'scream' = 'panic',
    force = false,
  ): void {
    if (this.isMuted()) return;
    const nowMs = Date.now();
    if (!force && nowMs - this.lastSpokenAt < 2200) return;
    this.lastSpokenAt = nowMs;

    this.unlock();
    if (mood === 'panic') {
      this.playGaspSting();
    }

    if (force) {
      this.stopSpeech();
    }

    const buffer = this.voiceBuffers.get(clipId);
    if (this.ctx && this.masterGain && buffer) {
      const now = this.ctx.currentTime;
      // Delay voice 0.08s after sharp gasp inhale for natural breathless panic cadence
      const startAt = mood === 'panic' ? now + 0.08 : now;

      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const baseRate = mood === 'scream' ? 1.12 : mood === 'dread' ? 0.9 : 1.05;
      src.playbackRate.setValueAtTime(baseRate, startAt);

      // Subtle emotional pitch tremor (shaky fearful voice, NOT flat robotic TTS!)
      const tremolo = this.ctx.createOscillator();
      tremolo.type = 'sine';
      tremolo.frequency.value = mood === 'scream' ? 14 : mood === 'panic' ? 7.2 : 4.8;
      const tremoloDepth = this.ctx.createGain();
      tremoloDepth.gain.value = mood === 'scream' ? 38 : mood === 'panic' ? 22 : 16; // cents detune
      tremolo.connect(tremoloDepth);
      tremoloDepth.connect(src.detune);
      tremolo.start(startAt);
      tremolo.stop(startAt + buffer.duration / baseRate + 0.25);

      // Slight proximity warmth & vocal grit EQ
      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowshelf';
      warmth.frequency.value = 240;
      warmth.gain.value = mood === 'dread' ? 5 : 2.5;

      const dryGain = this.ctx.createGain();
      dryGain.gain.value = mood === 'scream' ? 1.18 : 1.08;

      // Subtle dark night river slapback echo
      const delay = this.ctx.createDelay(0.4);
      delay.delayTime.value = 0.13;
      const echoFilter = this.ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 1350;
      const echoGain = this.ctx.createGain();
      echoGain.gain.value = mood === 'dread' ? 0.36 : 0.22;

      src.connect(warmth);
      warmth.connect(dryGain);
      dryGain.connect(this.masterGain);

      warmth.connect(delay);
      delay.connect(echoFilter);
      echoFilter.connect(echoGain);
      echoGain.connect(this.masterGain);

      this.activeVoiceSource = src;
      src.onended = () => {
        if (this.activeVoiceSource === src) this.activeVoiceSource = null;
      };
      src.start(startAt);

      // Follow panic lines with a ragged breathless exhale ("เฮ้อ...") so it feels alive!
      if (mood === 'panic') {
        this.playBreathExhale(startAt + buffer.duration / baseRate - 0.06);
      }
      return;
    }

    // Fallback: HTMLAudioElement if Web Audio buffer is still decoding
    try {
      const audio = new Audio(`assets/audio/${clipId}.mp3`);
      audio.volume = 0.95;
      this.activeHtmlAudio = audio;
      void audio.play().catch(() => {});
    } catch {}
  }

  /**
   * Plays a spine-chilling Thai ghost whisper ("ไปกับกูเถอะ...", "หันหลังมาสิ...", "อย่าเพิ่งออกเรือ...")
   * panned hard left/right with eerie spectral bandpass + haunting feedback echo.
   */
  playGhostWhisperClip(clipId?: 'ghost_whisper_1' | 'ghost_whisper_2' | 'ghost_whisper_3'): void {
    if (this.isMuted()) return;
    this.unlock();
    const pool: Array<'ghost_whisper_1' | 'ghost_whisper_2' | 'ghost_whisper_3'> = [
      'ghost_whisper_1',
      'ghost_whisper_2',
      'ghost_whisper_3',
    ];
    const picked = clipId ?? pool[Math.floor(Math.random() * pool.length)];
    const buffer = this.voiceBuffers.get(picked);

    if (this.ctx && this.masterGain && buffer) {
      const now = this.ctx.currentTime;

      // 1. Pre-whisper Reverse-Reverb breath swell (classic horror movie lead-in!)
      const preSwell = this.ctx.createBufferSource();
      preSwell.buffer = this.createWhiteNoiseBuffer(0.36);
      const preBp = this.ctx.createBiquadFilter();
      preBp.type = 'bandpass';
      preBp.frequency.setValueAtTime(520, now);
      preBp.frequency.exponentialRampToValueAtTime(1650, now + 0.34);
      preBp.Q.value = 4.5;
      const preGain = this.ctx.createGain();
      preGain.gain.setValueAtTime(0.001, now);
      preGain.gain.exponentialRampToValueAtTime(0.22, now + 0.32);
      preGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      preSwell.connect(preBp);
      preBp.connect(preGain);
      preGain.connect(this.masterGain);
      preSwell.start(now);
      preSwell.stop(now + 0.36);

      const whisperStart = now + 0.22;

      // Hard stereo pan sweeping across the back of the head
      const startPan = Math.random() < 0.5 ? -0.95 : 0.95;
      const pan = this.ctx.createStereoPanner();
      pan.pan.setValueAtTime(startPan, whisperStart);
      pan.pan.linearRampToValueAtTime(-startPan * 0.4, whisperStart + 1.8);
      pan.connect(this.masterGain);

      // 2. Primary ghostly breathy spectral voice
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = 0.86 + Math.random() * 0.05;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1120;
      bp.Q.value = 1.9;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.88;

      // 3. Demonic low-pitch undertone layered underneath (0.66x speed!)
      const lowSrc = this.ctx.createBufferSource();
      lowSrc.buffer = buffer;
      lowSrc.playbackRate.value = 0.66;
      const lowLp = this.ctx.createBiquadFilter();
      lowLp.type = 'lowpass';
      lowLp.frequency.value = 540;
      const lowGain = this.ctx.createGain();
      lowGain.gain.value = 0.55;

      // Haunting ghostly echo tail
      const delay = this.ctx.createDelay(0.6);
      delay.delayTime.value = 0.25;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.42;
      const echoWet = this.ctx.createGain();
      echoWet.gain.value = 0.5;

      src.connect(bp);
      bp.connect(gain);
      gain.connect(pan);

      lowSrc.connect(lowLp);
      lowLp.connect(lowGain);
      lowGain.connect(pan);

      bp.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(echoWet);
      echoWet.connect(this.masterGain);

      src.start(whisperStart);
      lowSrc.start(whisperStart + 0.04);
      return;
    }

    // Fallback to synthesized stereo whisper if buffer still loading
    this.playStereoWhisper();
  }

  private playGaspSting(): void {
    if (!this.ctx || !this.masterGain || this.isMuted()) return;
    const now = this.ctx.currentTime;

    // Sharp breathy adrenaline gasp
    const src = this.ctx.createBufferSource();
    src.buffer = this.createWhiteNoiseBuffer(0.24);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1050, now);
    bp.frequency.exponentialRampToValueAtTime(2100, now + 0.16);
    bp.Q.value = 3.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.24);
  }

  private playBreathExhale(startAt: number): void {
    if (!this.ctx || !this.masterGain || this.isMuted()) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.createWhiteNoiseBuffer(0.45);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(880, startAt);
    bp.frequency.exponentialRampToValueAtTime(360, startAt + 0.4);
    bp.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(0.18, startAt + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.42);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(startAt);
    src.stop(startAt + 0.45);
  }

  startAmbience(mode: 'intro' | 'game'): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = this.ctx.currentTime;
    const targetWind = mode === 'intro' ? 0.09 : 0.16;
    const targetWater = mode === 'intro' ? 0.065 : 0.125;

    if (!this.windSource || !this.waterSource) {
      // Wind layer (bandpass swept slowly by LFO)
      this.windSource = this.ctx.createBufferSource();
      this.windSource.buffer = this.noiseBuffer;
      this.windSource.loop = true;

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 320;
      windFilter.Q.value = 2.4;

      const windLfo = this.ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.value = 0.13;
      const windLfoDepth = this.ctx.createGain();
      windLfoDepth.gain.value = 155;
      windLfo.connect(windLfoDepth);
      windLfoDepth.connect(windFilter.frequency);
      windLfo.start(now);

      this.windGain = this.ctx.createGain();
      this.windGain.gain.setValueAtTime(0.001, now);
      this.windSource.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      this.windSource.start(now);

      // River water lapping layer
      this.waterSource = this.ctx.createBufferSource();
      this.waterSource.buffer = this.noiseBuffer;
      this.waterSource.loop = true;

      const waterFilter = this.ctx.createBiquadFilter();
      waterFilter.type = 'lowpass';
      waterFilter.frequency.value = 390;

      const waterLfo = this.ctx.createOscillator();
      waterLfo.type = 'sine';
      waterLfo.frequency.value = 0.24;
      const waterLfoGain = this.ctx.createGain();
      waterLfoGain.gain.value = 0.04;
      this.waterGain = this.ctx.createGain();
      this.waterGain.gain.setValueAtTime(0.001, now);
      waterLfo.connect(waterLfoGain);
      waterLfoGain.connect(this.waterGain.gain);
      waterLfo.start(now);

      this.waterSource.connect(waterFilter);
      waterFilter.connect(this.waterGain);
      this.waterGain.connect(this.masterGain);
      this.waterSource.start(now);
    }

    this.ambienceMode = mode;
    this.windGain?.gain.setTargetAtTime(targetWind, now, 0.55);
    this.waterGain?.gain.setTargetAtTime(targetWater, now, 0.55);

    if (mode === 'game') {
      this.ensureDangerDrone();
    } else {
      this.setDangerProximity(0);
    }
  }

  stopAmbience(): void {
    this.ambienceMode = 'none';
    this.setDangerProximity(0);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.windGain?.gain.setTargetAtTime(0.0001, now, 0.35);
    this.waterGain?.gain.setTargetAtTime(0.0001, now, 0.35);
  }

  private ensureDangerDrone(): void {
    if (!this.ctx || !this.masterGain || this.droneOsc1) return;
    const now = this.ctx.currentTime;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 125;

    this.droneGain = this.ctx.createGain();
    this.droneGain.gain.setValueAtTime(0.0001, now);

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc1.frequency.value = 39;

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 42.2; // Deeper unsettling sub-bass beating

    this.droneOsc1.connect(filter);
    this.droneOsc2.connect(filter);
    filter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOsc1.start(now);
    this.droneOsc2.start(now);

    // Eerie bowed-metal horror overtone that creeps in at high danger
    this.droneScreechOsc = this.ctx.createOscillator();
    this.droneScreechOsc.type = 'sawtooth';
    this.droneScreechOsc.frequency.value = 311.13; // Eb4 dissonant over low sub

    const screechBp = this.ctx.createBiquadFilter();
    screechBp.type = 'bandpass';
    screechBp.frequency.value = 1240;
    screechBp.Q.value = 9.0;

    this.droneScreechGain = this.ctx.createGain();
    this.droneScreechGain.gain.setValueAtTime(0.0001, now);

    this.droneScreechOsc.connect(screechBp);
    screechBp.connect(this.droneScreechGain);
    this.droneScreechGain.connect(this.masterGain);
    this.droneScreechOsc.start(now);
  }

  setDangerProximity(level: number): void {
    const clamped = Math.max(0, Math.min(1, level));
    this.currentDanger = clamped;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.droneGain) {
      this.droneGain.gain.setTargetAtTime(clamped * 0.36, now, 0.16);
    }
    if (this.droneScreechGain) {
      const screechLevel = clamped > 0.42 ? (clamped - 0.42) * 0.14 : 0.0001;
      this.droneScreechGain.gain.setTargetAtTime(screechLevel, now, 0.22);
    }
    if (clamped > 0.45 && !this.heartbeatTimer && this.ambienceMode === 'game') {
      this.scheduleNextHeartbeat();
    } else if (clamped <= 0.4 && this.heartbeatTimer) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleNextHeartbeat(): void {
    if (this.currentDanger <= 0.4 || this.ambienceMode !== 'game') {
      this.heartbeatTimer = null;
      return;
    }
    if (!this.isMuted()) {
      this.playHeartbeat();
    }
    // Tempo accelerates from 680ms down to 350ms as terror peaks!
    const intervalMs = Math.round(700 - Math.min(1, this.currentDanger) * 350);
    this.heartbeatTimer = setTimeout(() => this.scheduleNextHeartbeat(), intervalMs);
  }

  private playHeartbeat(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.36, Math.max(0.08, (this.currentDanger - 0.25) * 0.48));
    [0, 0.17].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 70 : 54, now + offset);
      osc.frequency.exponentialRampToValueAtTime(26, now + offset + 0.15);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(idx === 0 ? vol : vol * 0.78, now + offset + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    });
  }

  playDockBell(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const partials: Array<[number, number, number]> = [
      [438, 0.28, 2.7],
      [882, 0.16, 2.2],
      [1185, 0.1, 1.8],
      [1764, 0.06, 1.3],
      [2610, 0.03, 0.9],
    ];
    partials.forEach(([freq, peak, decay]) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    });
  }

  playGangplankCreak(durationMs: number): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(0.45, durationMs / 1000);

    // Timber groan oscillator
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(148, now);
    osc.frequency.linearRampToValueAtTime(102, now + dur * 0.45);
    osc.frequency.linearRampToValueAtTime(126, now + dur * 0.65);
    osc.frequency.exponentialRampToValueAtTime(76, now + dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(255, now);
    bp.Q.value = 4.2;

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.22, now + 0.08);
    oscGain.gain.setValueAtTime(0.18, now + dur * 0.72);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(bp);
    bp.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.05);

    // Rope friction noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(520, now);
    nFilter.frequency.linearRampToValueAtTime(340, now + dur);
    nFilter.Q.value = 2.2;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.12, now + 0.06);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + dur + 0.05);
  }

  playRopeUntie(durationMs: number): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = Math.max(0.5, durationMs / 1000);

    // Taut hemp rope creak + timber stress
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(118, now + dur * 0.42);
    osc.frequency.linearRampToValueAtTime(142, now + dur * 0.68);
    osc.frequency.exponentialRampToValueAtTime(68, now + dur);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(290, now);
    bp.Q.value = 4.6;

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.22, now + 0.06);
    oscGain.gain.setValueAtTime(0.18, now + dur * 0.72);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(bp);
    bp.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.06);

    // Rope fiber friction noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nFilter = this.ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.setValueAtTime(640, now);
    nFilter.frequency.linearRampToValueAtTime(380, now + dur);
    nFilter.Q.value = 2.0;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.16, now + 0.05);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + dur + 0.06);
  }

  playWoodFootstep(loudness = 0.5): void {
    if (!this.ctx || !this.masterGain || this.isMuted() || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const vol = Math.min(0.24, Math.max(0.03, loudness * 0.2));

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const baseFreq = 92 + Math.random() * 28;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playGangplankLock(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playRowingStroke(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // 1. Subtle wooden oarlock creak
    const creak = this.ctx.createOscillator();
    creak.type = 'triangle';
    creak.frequency.setValueAtTime(175, now);
    creak.frequency.exponentialRampToValueAtTime(112, now + 0.16);
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(0.001, now);
    cGain.gain.linearRampToValueAtTime(0.08, now + 0.03);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    creak.connect(cGain);
    cGain.connect(this.masterGain);
    creak.start(now);
    creak.stop(now + 0.2);

    // 2. Oar dipping & sweeping through dark river water
    const splash = this.ctx.createBufferSource();
    splash.buffer = this.noiseBuffer;
    splash.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now + 0.06);
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.34);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.68);
    bp.Q.value = 1.3;

    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now + 0.05);
    sGain.gain.linearRampToValueAtTime(0.24, now + 0.22);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

    splash.connect(bp);
    bp.connect(sGain);
    sGain.connect(this.masterGain);
    splash.start(now + 0.05);
    splash.stop(now + 0.75);
  }

  playDockBump(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Soft muffled wooden hull bumping against the pier pilings
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.24);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playWaterParting(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Low sweeping rush simulating ferry pulling away through dark river water
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(210, now);
    filter.frequency.exponentialRampToValueAtTime(620, now + 0.45);
    filter.frequency.exponentialRampToValueAtTime(190, now + 1.25);
    filter.Q.value = 1.1;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.35);

    // Subtle wooden hull rumble
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(58, now);
    sub.frequency.linearRampToValueAtTime(42, now + 1.1);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.14, now + 0.22);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.2);
  }

  playHullKnock(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 3 eerie hollow wooden knocks under the boat hull ("ก๊อก... ก๊อก... ก๊อก")
    [0, 0.28, 0.56].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const freq = idx === 2 ? 128 : 148;
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(52, now + offset + 0.12);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.32, now + offset + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    });
  }

  playMonkChantDrone(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Deep eerie dissonant chant-like throat drone
    [96, 142, 193].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.92, now + 1.35);
      filter.type = 'bandpass';
      filter.frequency.value = 280;
      filter.Q.value = 3.2;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.08, now + 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.5);
    });
  }

  playVhsStaticBlip(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.createWhiteNoiseBuffer(0.2);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    noise.connect(hp);
    hp.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.21);
  }

  playAcousticDrop(dropSec = 0.35): void {
    if (!this.ctx || this.isMuted()) return;
    const now = this.ctx.currentTime;
    // Drop ambient wind & water to near-silence right before a scare for maximum contrast!
    this.windGain?.gain.cancelScheduledValues(now);
    this.waterGain?.gain.cancelScheduledValues(now);
    this.windGain?.gain.setTargetAtTime(0.002, now, 0.04);
    this.waterGain?.gain.setTargetAtTime(0.002, now, 0.04);
    // Smoothly restore ambience after the scare hits
    this.windGain?.gain.setTargetAtTime(0.16, now + dropSec + 0.45, 0.38);
    this.waterGain?.gain.setTargetAtTime(0.125, now + dropSec + 0.45, 0.38);
  }

  playBreathingBehind(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    this.playAcousticDrop(1.3);
    const now = this.ctx.currentTime;

    // Stereo-panned heavy wet breathing right behind the player's ear
    const pan = this.ctx.createStereoPanner();
    pan.pan.setValueAtTime(Math.random() < 0.5 ? -0.78 : 0.78, now);
    pan.connect(this.masterGain);

    [0, 0.62].forEach((offset, idx) => {
      if (!this.ctx) return;
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.createWhiteNoiseBuffer(0.58);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 740 : 620, now + offset);
      bp.frequency.linearRampToValueAtTime(280, now + offset + 0.52);
      bp.Q.value = 3.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.42, now + offset + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.55);

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(pan);
      noise.start(now + offset);
      noise.stop(now + offset + 0.58);
    });

    // Ominous sub-bass dread swell
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(48, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 1.25);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.32, now + 0.25);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
    sub.connect(sGain);
    sGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.35);
  }

  playCloseWoodCreak(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Sharp close-up wooden deck board creak right next to camera during fake blackout
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.32);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 340;
    bp.Q.value = 5.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playDistantCry(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Haunting distant echoing call from deep inside the mist (Rule Breaker pier)
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.linearRampToValueAtTime(530, now + 0.25);
    osc.frequency.exponentialRampToValueAtTime(340, now + 1.15);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 600;
    bp.Q.value = 2.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.3);
  }

  playStereoWhisper(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.isMuted()) return;
    const now = this.ctx.currentTime;

    // Sweeps from one ear across the back of the head like an unseen ghost whispering
    const startPan = Math.random() < 0.5 ? -0.95 : 0.95;
    const pan = this.ctx.createStereoPanner();
    pan.pan.setValueAtTime(startPan, now);
    pan.pan.linearRampToValueAtTime(startPan * 0.2, now + 0.95);
    pan.connect(this.masterGain);

    // Two breathy formant syllables ("ชู่... ชู่...")
    [0, 0.42].forEach((offset, idx) => {
      if (!this.ctx) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.createWhiteNoiseBuffer(0.45);

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(idx === 0 ? 1450 : 1120, now + offset);
      bp.frequency.exponentialRampToValueAtTime(640, now + offset + 0.38);
      bp.Q.value = 6.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.24, now + offset + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.42);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(pan);
      src.start(now + offset);
      src.stop(now + offset + 0.45);
    });
  }

  playLungeShriek(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    this.playAcousticDrop(0.32);
    const now = this.ctx.currentTime;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.makeDistortionCurve(240);
    const outGain = this.ctx.createGain();
    outGain.gain.value = 0.82;
    shaper.connect(outGain);
    outGain.connect(this.masterGain);

    // 1. Sub-bass terror slam
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.68, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.52);

    // 2. Visceral guttural FM shriek
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.55);

    const mod = this.ctx.createOscillator();
    mod.type = 'square';
    mod.frequency.setValueAtTime(52, now);
    const modGain = this.ctx.createGain();
    modGain.gain.value = 135;
    mod.connect(modGain);
    modGain.connect(osc.frequency);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + 0.55);
    filter.Q.value = 2.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.46, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(shaper);
    osc.start(now);
    mod.start(now);
    osc.stop(now + 0.62);
    mod.stop(now + 0.62);

    // 3. High dissonant metallic horror scrape
    const scrape = this.ctx.createOscillator();
    scrape.type = 'sawtooth';
    scrape.frequency.setValueAtTime(1180, now);
    scrape.frequency.exponentialRampToValueAtTime(840, now + 0.42);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.16, now + 0.02);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    scrape.connect(sGain);
    sGain.connect(shaper);
    scrape.start(now);
    scrape.stop(now + 0.48);

    // 4. Harsh static hiss burst
    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.createWhiteNoiseBuffer(0.36);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2100;
    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.001, now);
    hGain.gain.linearRampToValueAtTime(0.32, now + 0.015);
    hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    hiss.connect(hp);
    hp.connect(hGain);
    hGain.connect(shaper);
    hiss.start(now);
    hiss.stop(now + 0.36);
  }

  playCloseCallSnap(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. Loud taut rope whip-snap
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.createWhiteNoiseBuffer(0.18);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.16);
    bp.Q.value = 1.6;
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.55, now);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    snap.connect(bp);
    bp.connect(sGain);
    sGain.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.18);

    // 2. Heavy adrenaline double chest-thump
    [0, 0.22].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const thump = this.ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(idx === 0 ? 120 : 88, now + offset);
      thump.frequency.exponentialRampToValueAtTime(28, now + offset + 0.24);
      const tGain = this.ctx.createGain();
      tGain.gain.setValueAtTime(idx === 0 ? 0.56 : 0.38, now + offset);
      tGain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.28);
      thump.connect(tGain);
      tGain.connect(this.masterGain);
      thump.start(now + offset);
      thump.stop(now + offset + 0.3);
    });
  }

  playRadioStaticBurst(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Short eerie radio static crackle + harsh glitch drop
    const white = this.ctx.createBufferSource();
    white.buffer = this.createWhiteNoiseBuffer(0.34);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(750, now + 0.3);
    bp.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.015);
    gain.gain.setValueAtTime(0.04, now + 0.11);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    white.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    white.start(now);
    white.stop(now + 0.34);

    // Metallic dissonant pitch drop
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.28);
    const oGain = this.ctx.createGain();
    oGain.gain.setValueAtTime(0.001, now);
    oGain.gain.linearRampToValueAtTime(0.11, now + 0.02);
    oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(oGain);
    oGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playAnomalySting(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    [740, 792].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.36);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.4);
    });

    const hiss = this.ctx.createBufferSource();
    hiss.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.001, now);
    hGain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    hiss.connect(hp);
    hp.connect(hGain);
    hGain.connect(this.masterGain);
    hiss.start(now);
    hiss.stop(now + 0.28);
  }

  playSurvivorBoarded(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Two soft wooden footsteps
    [0, 0.16].forEach((offset) => {
      if (!this.ctx || !this.masterGain) return;
      const step = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      step.type = 'sine';
      step.frequency.setValueAtTime(140, now + offset);
      step.frequency.exponentialRampToValueAtTime(55, now + offset + 0.08);
      sGain.gain.setValueAtTime(0.18, now + offset);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.09);
      step.connect(sGain);
      sGain.connect(this.masterGain);
      step.start(now + offset);
      step.stop(now + offset + 0.11);
    });

    // Warm subtle safe chime
    [523.25, 659.25].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + 0.12 + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + 0.12 + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.14 + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85 + idx * 0.08);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + 0.12 + idx * 0.08);
      osc.stop(now + 0.95 + idx * 0.08);
    });
  }

  playTypeTick(): void {
    if (!this.ctx || !this.masterGain || this.isMuted() || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1120 + Math.random() * 180, now);
    gain.gain.setValueAtTime(0.022, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.022);
  }

  playJumpScare(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    this.setDangerProximity(0);
    this.playAcousticDrop(0.24);
    // 0.12s dead-silent vacuum right before the violent hit for maximum jump-out-of-chair shock!
    const now = this.ctx.currentTime + 0.12;

    // Heavy distortion waveshaper bus
    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this.makeDistortionCurve(420);
    const limiter = this.ctx.createGain();
    limiter.gain.value = 0.82;
    shaper.connect(limiter);
    limiter.connect(this.masterGain);

    // 1. Dissonant Horror Tritone Screech Cluster (violin/brass terror sting)
    [622.25, 880.0, 932.33].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * (idx === 1 ? 0.58 : 0.72), now + 1.18);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.015);
      g.gain.setValueAtTime(0.26, now + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.32);
      osc.connect(g);
      g.connect(shaper);
      osc.start(now);
      osc.stop(now + 1.36);
    });

    // 2. Inhuman FM Formant Scream
    const carrier = this.ctx.createOscillator();
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(760, now);
    carrier.frequency.exponentialRampToValueAtTime(165, now + 1.15);

    const mod = this.ctx.createOscillator();
    mod.type = 'square';
    mod.frequency.setValueAtTime(92, now);
    const modGain = this.ctx.createGain();
    modGain.gain.setValueAtTime(520, now);
    modGain.gain.exponentialRampToValueAtTime(110, now + 1.15);
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const formant = this.ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1850, now);
    formant.frequency.exponentialRampToValueAtTime(420, now + 1.1);
    formant.Q.value = 2.2;

    const shriekGain = this.ctx.createGain();
    shriekGain.gain.setValueAtTime(0.001, now);
    shriekGain.gain.linearRampToValueAtTime(0.68, now + 0.02);
    shriekGain.gain.setValueAtTime(0.54, now + 0.58);
    shriekGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.32);

    carrier.connect(formant);
    formant.connect(shriekGain);
    shriekGain.connect(shaper);
    carrier.start(now);
    mod.start(now);
    carrier.stop(now + 1.36);
    mod.stop(now + 1.36);

    // 3. Violent White Noise Rip
    const white = this.ctx.createBufferSource();
    white.buffer = this.createWhiteNoiseBuffer(1.4);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1950, now);
    bp.Q.value = 0.85;
    const wGain = this.ctx.createGain();
    wGain.gain.setValueAtTime(0.001, now);
    wGain.gain.linearRampToValueAtTime(0.62, now + 0.012);
    wGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
    white.connect(bp);
    bp.connect(wGain);
    wGain.connect(shaper);
    white.start(now);
    white.stop(now + 1.28);

    // 4. Massive Sub-Bass Chest Slam
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 1.05);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.95, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.3);

    // 5. Post-Scare Piercing Ear-Ringing Tinnitus Tail
    const ring = this.ctx.createOscillator();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(3420, now + 0.15);
    const rGain = this.ctx.createGain();
    rGain.gain.setValueAtTime(0.0001, now + 0.15);
    rGain.gain.linearRampToValueAtTime(0.055, now + 0.35);
    rGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.45);
    ring.connect(rGain);
    rGain.connect(this.masterGain);
    ring.start(now + 0.15);
    ring.stop(now + 2.5);
  }

  playEerieWindWhistle(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    // Low eerie wind howl + hollow dissonant undertone for 0-survivor ending
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(210, now + 1.6);
    bp.Q.value = 6.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.9);

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(62, now);
    sub.frequency.exponentialRampToValueAtTime(41, now + 1.5);
    const sGain = this.ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.22, now + 0.12);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.65);
    sub.connect(sGain);
    sGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 1.7);
  }

  playEndingSound(ending: EndingType): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    this.setDangerProximity(0);
    const now = this.ctx.currentTime;

    if (ending === 'all_saved' || ending === 'escaped') {
      // Calm gentle morning river waves
      this.windGain?.gain.setTargetAtTime(0.035, now, 1.0);
      this.waterGain?.gain.setTargetAtTime(0.08, now, 1.0);

      // Peaceful docking bell
      this.playDockBell();

      // Warm morning dawn chord pad
      const notes =
        ending === 'all_saved'
          ? [261.63, 329.63, 392.0, 493.88, 523.25]
          : [220.0, 293.66, 329.63, 440.0];

      notes.forEach((freq, i) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + 0.25 + i * 0.16);
        gain.gain.setValueAtTime(0.0001, now + 0.25 + i * 0.16);
        gain.gain.linearRampToValueAtTime(0.07, now + 0.75 + i * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.8);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now + 0.25 + i * 0.16);
        osc.stop(now + 5.0);
      });

      // Soft distant morning bird chirps (two gentle high sine glides)
      [1.4, 2.35, 3.6].forEach((offset, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const chirp = this.ctx.createOscillator();
        const cGain = this.ctx.createGain();
        chirp.type = 'sine';
        const fStart = idx % 2 === 0 ? 2250 : 2580;
        chirp.frequency.setValueAtTime(fStart, now + offset);
        chirp.frequency.exponentialRampToValueAtTime(fStart * 1.24, now + offset + 0.08);
        chirp.frequency.exponentialRampToValueAtTime(fStart * 0.96, now + offset + 0.17);
        cGain.gain.setValueAtTime(0.0001, now + offset);
        cGain.gain.linearRampToValueAtTime(0.025, now + offset + 0.03);
        cGain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.2);
        chirp.connect(cGain);
        cGain.connect(this.masterGain);
        chirp.start(now + offset);
        chirp.stop(now + offset + 0.22);
      });
    }
  }

  private createBrownNoiseBuffer(seconds: number): AudioBuffer {
    const sampleRate = this.ctx!.sampleRate;
    const len = sampleRate * seconds;
    const buffer = this.ctx!.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.028 * white) / 1.028;
      lastOut = data[i];
      data[i] *= 3.2;
    }
    return buffer;
  }

  private createWhiteNoiseBuffer(seconds: number): AudioBuffer {
    const sampleRate = this.ctx!.sampleRate;
    const len = Math.floor(sampleRate * seconds);
    const buffer = this.ctx!.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(samples) as Float32Array<ArrayBuffer>;
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }
}

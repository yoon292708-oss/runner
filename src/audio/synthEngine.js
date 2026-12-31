/**
 * Web Audio API 절차적 신스 & 드럼 엔진.
 * 외부 음원 없이 100% 오리지널 비트/처형 드롭 에너지와 타격 SFX를 합성한다.
 */
export class SynthEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.volume = 0.65;
    this.muted = false;
    this.lastWarningMs = 0;
  }

  attach(audioCtx) {
    if (!audioCtx) return;
    if (this.ctx === audioCtx && this.master) return;
    try {
      this.ctx = audioCtx;

      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      this.master = audioCtx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;

      this.master.connect(compressor);
      compressor.connect(audioCtx.destination);

      this.noiseBuffer = this.#createNoiseBuffer(audioCtx);
    } catch {
      this.master = null;
    }
  }

  #createNoiseBuffer(ctx) {
    const length = ctx.sampleRate * 0.6;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  /**
   * 오디오 클록이 선행 스케줄한 정확한 audioTime에 1박자 분량의 리듬을 예약한다.
   * 섹션별 코드 진행, 드롭 직전 브레이크(정적), 피날레 엔딩 화음을 지원한다.
   */
  scheduleBeat(beatIndex, sectionName, audioTime, secPerBeat, trackBeatMeta = null) {
    if (!this.ctx || !this.master) return;
    const step = beatIndex % 4;
    const barIndex = Math.floor(beatIndex / 4);
    const barStep = beatIndex % 8;
    const isDrop = sectionName === 'drop';
    const isBuildup = sectionName === 'buildup';
    const isIntro = sectionName === 'intro';
    const isFinale = sectionName === 'finale';
    const isBreathBeat = Boolean(trackBeatMeta && trackBeatMeta.isBreathBeat);
    const isEndingBar = Boolean(trackBeatMeta && trackBeatMeta.isEndingBar);

    // 엔딩 마지막 마디: 깔끔한 해결 화음 후 페이드아웃
    if (isEndingBar) {
      if (step === 0) {
        this.#padChord(audioTime, [146.83, 220.00, 293.66, 349.23], secPerBeat * 3.8, 0.14);
        this.#kick(audioTime, 0.85);
        this.playDropImpact();
      }
      return;
    }

    // 드롭 직전 1박 숨 참기 브레이크 (폭발 직전 긴장감 극대화!)
    if (isBreathBeat) {
      this.#riserPing(audioTime, secPerBeat);
      return;
    }

    // 킥 드럼
    if (isIntro) {
      if (step === 0 || step === 2) this.#kick(audioTime, 0.65);
    } else {
      this.#kick(audioTime, isDrop || isFinale ? 0.94 : 0.78);
    }

    // 스네어 / 클랩
    if (!isIntro && (step === 1 || step === 3)) {
      this.#snare(audioTime, isDrop || isFinale ? 0.54 : 0.36);
    }

    // 하이햇 (오프비트 8분음표)
    const halfBeat = audioTime + secPerBeat * 0.5;
    this.#hihat(audioTime, isDrop || isFinale ? 0.16 : 0.09);
    if (!isIntro) {
      this.#hihat(halfBeat, isDrop || isFinale ? 0.22 : 0.14);
    }

    // 빌드업 후반 16분음표 스네어 롤
    if (isBuildup && step >= 2) {
      this.#snare(audioTime + secPerBeat * 0.25, 0.16);
      this.#snare(audioTime + secPerBeat * 0.5, 0.22);
      this.#snare(audioTime + secPerBeat * 0.75, 0.28);
    }

    // 4마디 코드 진행 (Dm - Bb - C - A 계열 오리지널)
    const roots = [73.42, 58.27, 65.41, 55.00];
    const barRoot = roots[barIndex % roots.length];
    const bassFreq = barStep % 4 === 3 ? barRoot * 1.189 : barRoot;
    this.#bass(audioTime, bassFreq, secPerBeat * 0.48, isDrop || isFinale ? 0.38 : 0.24);
    if (isDrop || isFinale) {
      this.#bass(halfBeat, barRoot * 2, secPerBeat * 0.36, 0.25);
    }

    // 인트로/빌드업 은은한 코드 패드 (마디 첫 박)
    if (step === 0 && (isIntro || isBuildup || sectionName === 'verse')) {
      this.#padChord(audioTime, [barRoot * 2, barRoot * 2.378, barRoot * 2.997], secPerBeat * 3.6, isBuildup ? 0.08 : 0.055);
    }

    // 드롭/피날레 리드 신스 아르페지오 ("처형 비트" 에너지)
    if (isDrop || isFinale) {
      const motifs = [
        [293.66, 349.23, 440.00, 523.25], // Dm
        [233.08, 293.66, 349.23, 466.16], // Bb
        [261.63, 329.63, 392.00, 523.25], // C
        [220.00, 277.18, 329.63, 440.00], // A
      ];
      const chord = motifs[barIndex % motifs.length];
      const f1 = chord[step];
      const f2 = chord[(step + 2) % chord.length] * (isFinale ? 1.5 : 1);
      this.#lead(audioTime, f1, secPerBeat * 0.42, isFinale ? 0.19 : 0.16);
      this.#lead(halfBeat, f2, secPerBeat * 0.28, isFinale ? 0.13 : 0.11);
    } else if (sectionName === 'verse') {
      if (step === 0 || step === 2) {
        this.#lead(audioTime, barRoot * 4, secPerBeat * 0.30, 0.08);
      }
    } else if (isBuildup) {
      // 점진적으로 올라가는 빌드업 펄스
      const rise = 260 + (beatIndex % 16) * 24;
      this.#lead(audioTime, rise, secPerBeat * 0.26, 0.09);
    }
  }

  playClearFanfare() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const notes = [293.66, 440.00, 587.33, 739.99, 880.00];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.065;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.16, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.52);
      osc.connect(g);
      g.connect(this.master);
      osc.start(st);
      osc.stop(st + 0.55);
    });
  }

  playCounterBeam() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    // 강한 역타격 임팩트 + 올라가는 하모닉 코드
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(110, t);
    sub.frequency.exponentialRampToValueAtTime(420, t + 0.09);
    sub.frequency.exponentialRampToValueAtTime(48, t + 0.38);
    sg.gain.setValueAtTime(0.30, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    sub.connect(sg);
    sg.connect(this.master);
    sub.start(t);
    sub.stop(t + 0.44);

    [440, 587.33, 880].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.03;
      osc.frequency.setValueAtTime(freq, st);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.32);
      osc.connect(g);
      g.connect(this.master);
      osc.start(st);
      osc.stop(st + 0.35);
    });
  }

  playWarning() {
    if (!this.ctx || !this.master) return;
    // 동일 프레임 중복 경고음 스태킹 방지
    const nowMs = performance.now();
    if (nowMs - this.lastWarningMs < 45) return;
    this.lastWarningMs = nowMs;

    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.06);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  playStep() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(170, t + 0.032);
    g.gain.setValueAtTime(0.065, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.042);
  }

  playBombFire() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.22);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.26);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.16);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.18, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.master);
    src.start(t);
    src.stop(t + 0.19);
  }

  playWallStep() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.20, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  playDeathShatter() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 0.34);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.38);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600, t);
    filter.frequency.exponentialRampToValueAtTime(260, t + 0.28);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.26, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.master);
    src.start(t);
    src.stop(t + 0.31);
  }

  playLaserFire() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.19);
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, t);
    filter.frequency.exponentialRampToValueAtTime(240, t + 0.2);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.23);
  }

  playDash(isPerfect = false) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(isPerfect ? 2600 : 1200, t);
    filter.frequency.exponentialRampToValueAtTime(420, t + 0.13);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(isPerfect ? 0.25 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.15);

    if (isPerfect) {
      [587.33, 880.0].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + idx * 0.025);
        og.gain.setValueAtTime(0.14, t + idx * 0.025);
        og.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.025 + 0.16);
        osc.connect(og);
        og.connect(this.master);
        osc.start(t + idx * 0.025);
        osc.stop(t + idx * 0.025 + 0.18);
      });
    }
  }

  playGraze(combo = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const pitch = 780 + Math.min(20, combo) * 28;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.25, t + 0.05);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.075);
  }

  playHit() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    // 낮은 충격음 + 노이즈 크런치
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.24);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.28);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.22, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(ng);
    ng.connect(this.master);
    src.start(t);
    src.stop(t + 0.19);
  }

  playDropImpact() {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2200, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.46);
  }

  #kick(t, vol) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  #snare(t, vol) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1850, t);
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.14);
  }

  #hihat(t, vol) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6800, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.055);
  }

  #bass(t, freq, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  #lead(t, freq, dur, vol) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, t);
    filter.frequency.exponentialRampToValueAtTime(700, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  #padChord(t, freqs, dur, vol) {
    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(680, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol / freqs.length, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  #riserPing(t, dur) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(1320, t + dur * 0.92);
    g.gain.setValueAtTime(0.04, t);
    g.gain.exponentialRampToValueAtTime(0.20, t + dur * 0.85);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

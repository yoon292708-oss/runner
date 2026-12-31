/**
 * AudioContext.currentTime 기반 고정밀 비트/박자 클록.
 * - AudioContext가 없거나 suspend 상태에서 resume()이 지연/차단돼도
 *   절대 멈추지 않고 performance.now() 폴백 클록으로 부드럽게 동작한다.
 * - 오디오가 실행 상태(running)로 전환되는 순간 현재 비트를 유지하며 재동기화한다.
 */
export class AudioClock {
  constructor(bpm = 120, offsetMs = 0) {
    this.ctx = null;
    this.bpm = bpm;
    this.offsetSec = offsetMs / 1000;

    this.running = false;
    this.paused = false;

    this.useAudioTime = false;
    this.startTime = 0;        // beat 0에 해당하는 기준 시각(초)
    this.pausedAtBeat = 0;
    this.lastScheduledBeat = -1;
    this.lastVisualBeat = -1;

    this.lookaheadSec = 0.12;
    this.onScheduleBeat = null;
    this.onVisualBeat = null;
  }

  #perfNowSec() {
    return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
  }

  #hasRunningAudio() {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  #getActiveNow() {
    const audioRunning = this.#hasRunningAudio();
    if (this.running && !this.paused && audioRunning !== this.useAudioTime) {
      // 클록 소스 전환 시 현재 비트 위치 유지 (점프/밀림 방지)
      const currentBeat = this.#readRawBeat(this.useAudioTime);
      this.useAudioTime = audioRunning;
      const now = audioRunning ? this.ctx.currentTime : this.#perfNowSec();
      this.startTime = now - currentBeat * this.secPerBeat - this.offsetSec;
      return now;
    }
    this.useAudioTime = audioRunning;
    return audioRunning ? this.ctx.currentTime : this.#perfNowSec();
  }

  #readRawBeat(useAudio) {
    const now = useAudio && this.ctx ? this.ctx.currentTime : this.#perfNowSec();
    return (now - this.startTime - this.offsetSec) / this.secPerBeat;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  /**
   * 오디오 잠금 해제. 일부 환경에서 resume()이 영원히 pending 되는 걸 막기 위해
   * 최대 180ms만 기다리고 즉시 반환한다(성공 시 나중에 자동으로 오디오 클록 전환).
   */
  async unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try {
        const resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.then === 'function') {
          await Promise.race([
            resumePromise.catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, 180)),
          ]);
        }
      } catch {
        // 폴백 클록으로 계속 진행
      }
    }
    return ctx;
  }

  get secPerBeat() {
    return 60 / Math.max(20, this.bpm);
  }

  setBpm(bpm) {
    if (!this.running) {
      this.bpm = bpm;
      return;
    }
    const currentBeat = this.getExactBeat();
    this.bpm = bpm;
    const now = this.#getActiveNow();
    this.startTime = now - currentBeat * this.secPerBeat - this.offsetSec;
  }

  setOffsetMs(offsetMs) {
    const nextOffset = Number(offsetMs) / 1000;
    const delta = nextOffset - this.offsetSec;
    this.offsetSec = nextOffset;
    if (this.running) {
      this.startTime -= delta;
    }
  }

  start(fromBeat = 0) {
    this.ensureContext();
    this.running = true;
    this.paused = false;
    this.useAudioTime = this.#hasRunningAudio();
    const now = this.useAudioTime ? this.ctx.currentTime : this.#perfNowSec();
    this.startTime = now + 0.06 - fromBeat * this.secPerBeat - this.offsetSec;
    this.lastScheduledBeat = Math.floor(fromBeat) - 1;
    this.lastVisualBeat = Math.floor(fromBeat) - 1;
  }

  /**
   * 실제 MP3 음원 재생 시점(audioStartWhen)과 정확히 1:1로 맞물려 박자를 시작한다.
   * audioStartWhen = 음원 재생이 실제로 시작되는 audioCtx.currentTime
   */
  startSynced(audioStartWhen, fromBeat = 0) {
    this.ensureContext();
    this.running = true;
    this.paused = false;
    if (this.#hasRunningAudio()) {
      this.useAudioTime = true;
      this.startTime = audioStartWhen - fromBeat * this.secPerBeat;
    } else {
      this.useAudioTime = false;
      this.startTime = this.#perfNowSec() + 0.06 - fromBeat * this.secPerBeat;
    }
    this.pausedAtBeat = fromBeat;
    this.lastScheduledBeat = Math.floor(fromBeat) - 1;
    this.lastVisualBeat = Math.floor(fromBeat) - 1;
  }

  pause() {
    if (!this.running || this.paused) return;
    this.pausedAtBeat = this.getExactBeat();
    this.paused = true;
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  async resume() {
    if (!this.running || !this.paused) return;
    await this.unlock();
    this.paused = false;
    this.useAudioTime = this.#hasRunningAudio();
    const now = this.useAudioTime ? this.ctx.currentTime : this.#perfNowSec();
    this.startTime = now - this.pausedAtBeat * this.secPerBeat - this.offsetSec;
    const floorBeat = Math.floor(this.pausedAtBeat);
    this.lastScheduledBeat = Math.max(this.lastScheduledBeat, floorBeat - 1);
    this.lastVisualBeat = Math.max(this.lastVisualBeat, floorBeat - 1);
  }

  stop() {
    this.running = false;
    this.paused = false;
    this.pausedAtBeat = 0;
    this.lastScheduledBeat = -1;
    this.lastVisualBeat = -1;
  }

  seekToBeat(targetBeat) {
    const safeBeat = Math.max(0, targetBeat);
    if (!this.running) {
      this.pausedAtBeat = safeBeat;
      this.lastScheduledBeat = Math.floor(safeBeat) - 1;
      this.lastVisualBeat = Math.floor(safeBeat) - 1;
      return;
    }
    const now = this.#getActiveNow();
    this.startTime = now + 0.02 - safeBeat * this.secPerBeat - this.offsetSec;
    this.pausedAtBeat = safeBeat;
    this.lastScheduledBeat = Math.floor(safeBeat) - 1;
    this.lastVisualBeat = Math.floor(safeBeat) - 1;
  }

  getExactBeat() {
    if (!this.running) return 0;
    if (this.paused) return this.pausedAtBeat;
    const now = this.#getActiveNow();
    return (now - this.startTime - this.offsetSec) / this.secPerBeat;
  }

  tick() {
    if (!this.running || this.paused) return;

    const now = this.#getActiveNow();
    const exactBeat = (now - this.startTime - this.offsetSec) / this.secPerBeat;

    // 1) 오디오 선행 스케줄링 (AudioContext running 상태일 때만 실행)
    if (this.onScheduleBeat && this.useAudioTime && this.ctx) {
      const horizonBeat = (now + this.lookaheadSec - this.startTime - this.offsetSec) / this.secPerBeat;
      const targetMax = Math.floor(horizonBeat);
      while (this.lastScheduledBeat < targetMax) {
        const nextBeat = this.lastScheduledBeat + 1;
        this.lastScheduledBeat = nextBeat;
        if (nextBeat < 0) continue;
        const beatTime = this.startTime + this.offsetSec + nextBeat * this.secPerBeat;
        if (beatTime >= now - 0.04) {
          this.onScheduleBeat(nextBeat, Math.max(now, beatTime));
        }
      }
    }

    // 2) 비주얼/패턴 비트 이벤트
    if (this.onVisualBeat) {
      const visualFloor = Math.floor(exactBeat);
      while (this.lastVisualBeat < visualFloor) {
        const nextBeat = this.lastVisualBeat + 1;
        this.lastVisualBeat = nextBeat;
        if (nextBeat >= 0) {
          this.onVisualBeat(nextBeat);
        }
      }
    }
  }

  getSnapshot() {
    const exactBeat = this.getExactBeat();
    const clamped = Math.max(0, exactBeat);
    const beatIndex = Math.floor(clamped);
    const beatPhase = clamped - beatIndex;
    return {
      running: this.running,
      paused: this.paused,
      usingAudioClock: this.useAudioTime,
      bpm: this.bpm,
      exactBeat: clamped,
      beat: beatIndex,
      beatPhase,
      bar: Math.floor(beatIndex / 4),
      beatInBar: beatIndex % 4,
      timeSec: clamped * this.secPerBeat,
    };
  }
}

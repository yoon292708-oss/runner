import { analyzeAudioBuffer } from '../core/audioAnalyzer.js';

/**
 * 실제 오디오 파일(MP3/WAV/OGG) Web Audio 재생기.
 * - AudioBufferSourceNode로 샘플 단위 정밀 재생/일시정지/구간 점프 지원
 * - AnalyserNode로 실시간 저역 베이스 에너지를 추출해 그리드/연출이 음원에 맞춰 뛴다
 */
export class MusicPlayer {
  constructor() {
    this.ctx = null;
    this.gainNode = null;
    this.analyser = null;
    this.freqData = null;

    this.source = null;
    this.buffer = null;
    this.loadedUrl = '';
    this.analysis = null;

    this.volume = 0.72;
    this.muted = false;
    this.playing = false;
    this.onEnded = null;
    this.playToken = 0;
  }

  attach(audioCtx) {
    if (!audioCtx) return;
    if (this.ctx === audioCtx && this.gainNode) return;
    try {
      this.ctx = audioCtx;
      this.gainNode = audioCtx.createGain();
      this.gainNode.gain.value = this.muted ? 0 : this.volume;

      this.analyser = audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.72;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.gainNode.connect(this.analyser);
      this.analyser.connect(audioCtx.destination);
    } catch {
      this.gainNode = null;
      this.analyser = null;
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  async load(url, audioCtx) {
    if (audioCtx) this.attach(audioCtx);
    if (!this.ctx || !url) return null;
    if (this.loadedUrl === url && this.buffer) {
      return { buffer: this.buffer, analysis: this.analysis };
    }

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`음원 로드 실패 (${res.status}): ${url}`);
    }
    const arr = await res.arrayBuffer();
    const decoded = await this.ctx.decodeAudioData(arr);
    this.buffer = decoded;
    this.loadedUrl = url;
    this.analysis = analyzeAudioBuffer(decoded);
    return { buffer: decoded, analysis: this.analysis };
  }

  startAt(offsetSec = 0, delaySec = 0.06) {
    this.stop();
    if (!this.ctx || !this.buffer || !this.gainNode) return null;
    const safeOffset = Math.max(0, Math.min(this.buffer.duration - 0.05, offsetSec));
    const token = ++this.playToken;

    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.gainNode);
    src.onended = () => {
      if (token === this.playToken && this.playing) {
        this.playing = false;
        if (this.onEnded) this.onEnded();
      }
    };

    const when = this.ctx.currentTime + Math.max(0, delaySec);
    src.start(when, safeOffset);
    this.source = src;
    this.playing = true;
    return when;
  }

  stop() {
    this.playToken += 1;
    if (this.source) {
      try {
        this.source.onended = null;
        this.source.stop();
        this.source.disconnect();
      } catch {
        // 이미 종료된 소스 무시
      }
      this.source = null;
    }
    this.playing = false;
  }

  /** 실시간 저역 베이스 에너지(0..1) 반환 — 그리드·배경 연출 반응용 */
  getBassEnergy() {
    if (!this.playing || !this.analyser || !this.freqData) return 0;
    this.analyser.getByteFrequencyData(this.freqData);
    let sum = 0;
    const bins = 8; // 저역 킥/서브베이스
    for (let i = 0; i < bins; i++) {
      sum += this.freqData[i];
    }
    return Math.min(1, sum / (bins * 255));
  }
}

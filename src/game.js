import { AudioClock } from './core/audioClock.js';
import { Arena } from './core/arena.js';
import { Player } from './core/player.js';
import { BossEntity } from './core/bossEntity.js';
import { spawnPattern } from './engine/patternRegistry.js';
import { SynthEngine } from './audio/synthEngine.js';
import { MusicPlayer } from './audio/musicPlayer.js';
import './content/patterns/index.js';
import { TRACKS, getSectionAtBeat, getTrackBeatMeta, computeRank } from './content/tracks/index.js';

function safeGetTrackRecord(trackId) {
  try {
    const raw = localStorage.getItem(`beatbox_rec_${trackId}`)
      || localStorage.getItem(`beatbox_rec_${trackId}_EASY`);
    if (raw) return JSON.parse(raw);
  } catch {
    // 저장소 차단 환경 무시
  }
  return { bestScore: 0, bestRank: '' };
}

function safeSetTrackRecord(trackId, rec) {
  try {
    localStorage.setItem(`beatbox_rec_${trackId}`, JSON.stringify(rec));
  } catch {
    // 저장소 차단 환경 무시
  }
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

class BeatBoxGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');

    this.vw = Math.max(320, window.innerWidth || 1280);
    this.vh = Math.max(240, window.innerHeight || 720);

    this.track = TRACKS[0];
    this.clock = new AudioClock(this.track.bpm, 0);
    this.synth = new SynthEngine();
    this.music = new MusicPlayer();
    this.music.onEnded = () => {
      if (this.state === 'PLAYING' && this.track.audioUrl && !this.track.loop) {
        this.#triggerClear();
      }
    };
    this.startToken = 0;
    this.masterVolume = 0.65;
    this.bassEnergy = 0;

    // 전체화면 5x5 그리드 아레나
    this.arena = new Arena(this.vw / 2, this.vh / 2, this.vw * 0.83, this.vh * 0.77, 5, 5);
    this.arena.setViewport(this.vw, this.vh, 30, true);

    this.player = new Player(2, 2);
    this.player.reset(this.arena);
    this.boss = new BossEntity();

    this.state = 'TITLE'; // TITLE | PLAYING | PAUSED | DYING | GAMEOVER
    this.hazards = [];
    this.particles = [];
    this.popups = [];
    this.shockwaves = [];

    this.score = 0;
    this.bestScore = safeGetTrackRecord(this.track.id).bestScore;
    this.combo = 0;
    this.maxCombo = 0;
    this.grazeCount = 0;
    this.perfectDashCount = 0;
    this.loopCount = 0;
    this.cleared = false;
    this.progressPct = 0;
    this.currentSection = this.track.sections[0];
    this.lastSectionName = '';

    this.hitstopTimer = 0;
    this.screenFlash = 0;
    this.invertFlashTimer = 0;
    this.zoomPulse = 0;
    this.dyingTimer = 0;
    this.isInverted = false;
    // 화려한 동적 카메라 리그 (뒤집힘 없이 틸트·줌·돌리·반동)
    this.camZoom = 1;
    this.camBaseZoom = 1;
    this.camAngle = 0;
    this.camSwayAmp = 0;
    this.camSwayTarget = 0;
    this.camTiltKick = 0;
    this.camKickX = 0;
    this.camKickY = 0;
    this.camPanX = 0;
    this.camPanY = 0;
    this.camBeatDir = 1;
    this.camEchoAlpha = 0;
    this.counterCount = 0;
    this.counterFlashTimer = 0;
    this.titleTime = 0;
    this.lastFrameTime = 0;
    this.rafId = 0;

    this.#bindClockCallbacks();
    this.#bindUI();
    this.#bindInputs();
    this.#resizeCanvas();
    this.#syncHUD();
    this.#exposeDebug();
    this.#preloadCurrentTrack();

    window.addEventListener('resize', () => this.#resizeCanvas());
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame((now) => this.#loop(now));
  }

  #bindClockCallbacks() {
    this.clock.onScheduleBeat = (beatIndex, audioTime) => {
      if (this.track.audioUrl) return; // 실제 MP3 음원 재생 시 자체 합성 BGM 비활성화 (SFX만 유지)
      if (!this.track.loop && beatIndex >= this.track.totalBeats) return;
      const section = getSectionAtBeat(this.track, beatIndex);
      const beatMeta = getTrackBeatMeta(this.track, beatIndex);
      this.synth.scheduleBeat(beatIndex, section.name, audioTime, this.clock.secPerBeat, beatMeta);
    };

    this.clock.onVisualBeat = (beatIndex) => {
      if (this.state !== 'PLAYING') return;

      // 비루프 완결 곡 클리어 판정
      if (!this.track.loop && beatIndex >= this.track.totalBeats) {
        this.#triggerClear();
        return;
      }

      const localBeat = this.track.loop ? beatIndex % this.track.loopBeats : beatIndex;
      if (this.track.loop && beatIndex > 0 && localBeat === 0) {
        this.loopCount += 1;
        this.score += 500;
        this.#spawnPopup(this.vw / 2, this.vh * 0.2, `LOOP ${this.loopCount + 1}! +500`, 24);
      }

      const section = getSectionAtBeat(this.track, beatIndex);
      this.currentSection = section;

      if (section.name !== this.lastSectionName) {
        this.#onSectionChange(section);
        this.lastSectionName = section.name;
      }

      const isHigh = section.name === 'drop' || section.name === 'finale';
      const isFinale = section.name === 'finale';
      const isDownbeat = beatIndex % 4 === 0;
      this.arena.pulse(isHigh ? (isDownbeat ? 1.25 : 0.85) : (isDownbeat ? 0.65 : 0.3));

      // 박자 맞춤 카메라 틸트 휩 / 줌 펌프 / 잔상 프레임
      if (isFinale) {
        this.camBeatDir *= -1;
        this.camTiltKick = this.camBeatDir * (isDownbeat ? 0.062 : 0.036);
        this.zoomPulse = Math.max(this.zoomPulse, isDownbeat ? 0.048 : 0.026);
        this.camEchoAlpha = isDownbeat ? 0.55 : 0.28;
        this.camKickX = this.camBeatDir * (isDownbeat ? 10 : 5);
        this.camKickY = isDownbeat ? -8 : 4;
      } else if (section.name === 'drop') {
        this.camBeatDir *= -1;
        this.camTiltKick = this.camBeatDir * (isDownbeat ? 0.03 : 0.016);
        this.zoomPulse = Math.max(this.zoomPulse, isDownbeat ? 0.034 : 0.018);
        this.camEchoAlpha = isDownbeat ? 0.32 : 0.14;
      } else if (section.name === 'glitch') {
        this.camBeatDir *= -1;
        this.camTiltKick = this.camBeatDir * 0.02;
        this.zoomPulse = Math.max(this.zoomPulse, isDownbeat ? 0.022 : 0.01);
      } else if (section.name === 'buildup' && isDownbeat) {
        this.zoomPulse = Math.max(this.zoomPulse, 0.018);
      } else if (section.name === 'verse' && isDownbeat) {
        this.zoomPulse = Math.max(this.zoomPulse, 0.012);
      }

      if (isHigh && isDownbeat) {
        this.arena.shake(6);
      }

      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.score += isHigh ? 25 : 10;
      this.player.addCharge(2); // 생존 박자마다 자연 충전 → 매 곡 1~2회 처형 반격 가능!

      const patternCtx = this.#createPatternContext(beatIndex);
      for (const ev of this.track.events) {
        if (ev.beat === localBeat) {
          spawnPattern(ev.pattern, patternCtx, ev.params);
        }
      }
    };
  }

  #setInverted(on) {
    this.isInverted = Boolean(on);
    if (this.elGameRoot) {
      this.elGameRoot.classList.toggle('theme-inverted', this.isInverted);
    }
  }

  #onSectionChange(section) {
    this.boss.setPhase(section.name);
    this.arena.setAccent('#ffffff');
    this.arena.flash(section.name === 'drop' || section.name === 'finale' ? 1.4 : 0.75);

    if (section.name === 'drop') {
      // 하이라이트 1: 전체 색 반전 + 묵직한 줌 & 미세 스웨이
      this.#setInverted(true);
      this.camBaseZoom = 1.04;
      this.camSwayTarget = 0.036;
      this.arena.setTargetMargin(10);
      this.screenFlash = 0.22;
      this.zoomPulse = 0.042;
      this.camEchoAlpha = 0.5;
      this.arena.shake(12);
      this.synth.playDropImpact();
      this.#spawnPopup(this.vw / 2, this.vh * 0.18, 'INVERT!', 36);
    } else if (section.name === 'finale') {
      // 하이라이트 2: 뒤집기 없이 화려한 카메라 틸트·줌·돌리 연출!
      this.#setInverted(false);
      this.camBaseZoom = 1.058;
      this.camSwayTarget = 0.088;
      this.camTiltKick = 0.075;
      this.camEchoAlpha = 0.7;
      this.arena.setTargetMargin(10);
      this.screenFlash = 0.26;
      this.invertFlashTimer = 0.055;
      this.zoomPulse = 0.065;
      this.arena.shake(14);
      this.synth.playDropImpact();
      this.#spawnPopup(this.vw / 2, this.vh * 0.18, 'OVERDRIVE!!', 36);
    } else if (section.name === 'glitch') {
      this.#setInverted(false);
      this.camBaseZoom = 1.02;
      this.camSwayTarget = 0.018;
      this.arena.setTargetMargin(26);
      this.#spawnPopup(this.vw / 2, this.vh * 0.18, section.label, 26);
    } else if (section.name === 'buildup') {
      this.#setInverted(false);
      this.camBaseZoom = 1.026;
      this.camSwayTarget = 0.022;
      this.arena.setTargetMargin(20);
      this.#spawnPopup(this.vw / 2, this.vh * 0.18, section.label, 26);
    } else if (section.name === 'verse') {
      this.#setInverted(false);
      this.camBaseZoom = 1.01;
      this.camSwayTarget = 0.01;
      this.arena.setTargetMargin(30);
      this.#spawnPopup(this.vw / 2, this.vh * 0.18, section.label, 24);
    } else {
      this.#setInverted(false);
      this.camBaseZoom = 1.0;
      this.camSwayTarget = 0;
      this.arena.setTargetMargin(30);
      if (section.name !== 'intro' || this.loopCount > 0) {
        this.#spawnPopup(this.vw / 2, this.vh * 0.18, section.label, 24);
      }
    }
  }

  #createPatternContext(beatIndex) {
    return {
      beat: beatIndex,
      secPerBeat: this.clock.secPerBeat,
      hazards: this.hazards,
      arena: this.arena,
      player: this.player,
      addHazard: (hazard) => this.hazards.push(hazard),
      playWarning: () => this.synth.playWarning(),
      onLaserFire: (laser) => {
        this.synth.playLaserFire();
        this.boss.triggerAttackFlare(0.65);
        this.zoomPulse = Math.max(this.zoomPulse, 0.015);
        this.camKickX += -Math.cos(laser.angle) * 6;
        this.camKickY += -Math.sin(laser.angle) * 6;
        this.camTiltKick += (this.camBeatDir * 0.014);
        this.arena.shake(laser.width >= 60 ? 9 : 6.5);
        this.arena.flash(0.55);
      },
      onBombFire: (bomb) => {
        this.synth.playBombFire();
        this.boss.triggerAttackFlare(0.85);
        this.zoomPulse = Math.max(this.zoomPulse, 0.022);
        this.camTiltKick += this.camBeatDir * 0.018;
        this.camEchoAlpha = Math.max(this.camEchoAlpha, 0.25);
        this.arena.shake(9.5);
        this.arena.flash(0.75);
        const b = this.arena.getPlayBounds();
        for (const c of bomb.cells.slice(0, 8)) {
          const p = this.arena.getCellCenter(c.col, c.row, b);
          this.#spawnBurst(p.x, p.y, 4, 170);
        }
      },
      onCrossFire: (cross) => {
        this.synth.playBombFire();
        this.boss.triggerAttackFlare(1.0);
        this.zoomPulse = Math.max(this.zoomPulse, 0.026);
        this.camTiltKick += -this.camBeatDir * 0.024;
        this.camEchoAlpha = Math.max(this.camEchoAlpha, 0.35);
        this.arena.shake(10);
        this.arena.flash(0.8);
        const p = this.arena.getCellCenter(cross.col, cross.row);
        this.shockwaves.push({ x: p.x, y: p.y, r: 16, maxR: 130, life: 0.3 });
      },
      onWallStep: (wall) => {
        this.synth.playWallStep();
        this.boss.triggerAttackFlare(0.5);
        this.zoomPulse = Math.max(this.zoomPulse, 0.012);
        if (wall && wall.side === 'left') this.camKickX += 9;
        else if (wall && wall.side === 'right') this.camKickX -= 9;
        else if (wall && wall.side === 'top') this.camKickY += 9;
        else if (wall && wall.side === 'bottom') this.camKickY -= 9;
        this.arena.shake(4.5);
      },
      onOrbLaunch: (orb) => {
        this.#spawnBurst(orb.startX, orb.startY, 5, 130);
      },
    };
  }

  #bindUI() {
    this.elGameRoot = document.getElementById('gameRoot');
    this.elScore = document.getElementById('hudScore');
    this.elCombo = document.getElementById('hudCombo');
    this.elHp = document.getElementById('hudHp');
    this.elChargeBox = document.getElementById('chargeBox');
    this.elCharge = document.getElementById('hudChargeFill');
    this.elChargeText = document.getElementById('hudChargeText');
    this.elSection = document.getElementById('hudSection');
    this.elGodBadge = document.getElementById('hudGodBadge');
    this.elTime = document.getElementById('hudTime');
    this.elProgressFill = document.getElementById('hudProgressFill');
    this.elTrackList = document.getElementById('trackList');

    this.elOverlayTitle = document.getElementById('overlayTitle');
    this.elOverlayPause = document.getElementById('overlayPause');
    this.elOverlayGameOver = document.getElementById('overlayGameOver');
    this.elSettingsPop = document.getElementById('settingsPopover');
    this.elAudioInfoRow = document.getElementById('audioInfoRow');
    this.elAudioInfoText = document.getElementById('audioInfoText');
    this.elBtnApplyAnalysis = document.getElementById('btnApplyAnalysis');
    this.elBtnStart = document.getElementById('btnStart');

    this.elEndEyebrow = document.getElementById('endEyebrow');
    this.elEndTitle = document.getElementById('endTitle');
    this.elEndRankBadge = document.getElementById('endRankBadge');
    this.elFinalScore = document.getElementById('finalScore');
    this.elFinalBest = document.getElementById('finalBest');
    this.elFinalProgress = document.getElementById('finalProgress');
    this.elFinalCombo = document.getElementById('finalCombo');
    this.elFinalGraze = document.getElementById('finalGraze');
    this.elFinalPerfect = document.getElementById('finalPerfect');

    document.getElementById('btnStart').addEventListener('click', () => this.startGame());
    document.getElementById('btnResume').addEventListener('click', () => this.togglePause());
    document.getElementById('btnRestartPause').addEventListener('click', () => this.startGame());
    document.getElementById('btnRestartOver').addEventListener('click', () => this.startGame());
    document.getElementById('btnToTitle').addEventListener('click', () => this.goToTitle());
    document.getElementById('btnTitleFromOver').addEventListener('click', () => this.goToTitle());
    this.#renderTrackList();
    document.getElementById('btnFullscreen').addEventListener('click', () => this.#toggleFullscreen());
    document.getElementById('btnSettings').addEventListener('click', () => {
      this.elSettingsPop.classList.toggle('hidden');
    });

    const volSlider = document.getElementById('volumeSlider');
    const volLabel = document.getElementById('volumeValue');
    volSlider.addEventListener('input', () => {
      const val = Number(volSlider.value);
      this.masterVolume = val / 100;
      volLabel.textContent = `${val}%`;
      this.#applyAudioVolumes();
    });

    const offsetSlider = document.getElementById('offsetSlider');
    const offsetLabel = document.getElementById('offsetValue');
    offsetSlider.addEventListener('input', () => {
      const val = Number(offsetSlider.value);
      offsetLabel.textContent = `${val >= 0 ? '+' : ''}${val}ms`;
      this.clock.setOffsetMs(val);
    });

    this.elBtnApplyAnalysis.addEventListener('click', () => {
      const a = this.music.analysis;
      if (!a || !this.track.audioUrl) return;
      this.#applyAudioAnalysis(a);
      if (this.state === 'PLAYING') {
        const snap = this.clock.getSnapshot();
        const atSec = snap.exactBeat * this.clock.secPerBeat + (this.track.audioOffsetSec || 0);
        const when = this.music.startAt(atSec, 0.02);
        if (when !== null) this.clock.startSynced(when, snap.exactBeat);
      }
    });

    document.getElementById('btnMute').addEventListener('click', () => this.#toggleMute());
  }

  #applyAudioAnalysis(analysis) {
    if (!analysis || !this.track.audioUrl) return;
    if (typeof this.track.rebuildForAudio === 'function') {
      this.track.rebuildForAudio(analysis);
    } else {
      this.track.bpm = analysis.bpm;
      this.track.audioOffsetSec = analysis.offsetSec || 0;
    }
    this.clock.setBpm(this.track.bpm);
    this.currentSection = this.track.sections[0];
    const offsetMs = Math.round((this.track.audioOffsetSec || 0) * 1000);
    this.elAudioInfoText.textContent = `자동 박자 맞춤: ${this.track.bpm} BPM (실측 ${analysis.rawBpm}) · +${offsetMs}ms`;
    this.#renderTrackList();
  }

  #applyAudioVolumes() {
    this.music.setVolume(this.masterVolume);
    this.synth.setVolume(this.track.audioUrl ? this.masterVolume * 0.52 : this.masterVolume);
  }

  #preloadCurrentTrack() {
    this.#applyAudioVolumes();
    if (!this.track.audioUrl) {
      this.elAudioInfoRow.classList.add('hidden');
      if (this.elBtnStart) this.elBtnStart.textContent = 'PLAY · 시작하기';
      return;
    }
    this.elAudioInfoRow.classList.remove('hidden');
    this.elAudioInfoText.textContent = '음원 박자 분석 중...';
    const ctx = this.clock.ensureContext();
    if (!ctx) return;
    const loadingTrack = this.track;
    this.music.load(loadingTrack.audioUrl, ctx).then((loaded) => {
      if (!loaded || this.track !== loadingTrack) return;
      if (loaded.analysis && loadingTrack.autoSyncBpm) {
        this.#applyAudioAnalysis(loaded.analysis);
      } else if (loaded.analysis) {
        const a = loaded.analysis;
        this.elAudioInfoText.textContent = `현재 ${loadingTrack.bpm} BPM · 감지 ${a.bpm} BPM (${a.rawBpm}) · +${Math.round(a.offsetSec * 1000)}ms`;
      } else {
        this.elAudioInfoText.textContent = '음원 준비 완료';
      }
      if (this.elBtnStart) this.elBtnStart.textContent = 'PLAY · 시작하기';
    }).catch((err) => {
      this.elAudioInfoText.textContent = `음원 로드 오류: ${err.message}`;
    });
  }

  #bindInputs() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }

      if (code === 'KeyM' && !e.repeat) {
        this.#toggleMute();
        return;
      }

      if (code === 'KeyF' && !e.repeat) {
        this.#toggleFullscreen();
        return;
      }

      if (code === 'KeyG' && !e.repeat && this.state === 'PLAYING') {
        this.player.godMode = !this.player.godMode;
        this.#spawnPopup(this.player.x, this.player.y - 36, this.player.godMode ? 'GOD MODE ON' : 'GOD MODE OFF', 16);
        this.#syncHUD();
        return;
      }

      if (this.state === 'PLAYING' && !e.repeat && ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(code)) {
        const idx = Number(code.replace('Digit', '')) - 1;
        const sec = this.track.sections[idx];
        if (sec) {
          this.hazards = [];
          this.lastSectionName = '';
          this.clock.seekToBeat(sec.startBeat);
          if (this.track.audioUrl) {
            const targetSec = sec.startBeat * this.clock.secPerBeat + (this.track.audioOffsetSec || 0);
            const when = this.music.startAt(targetSec, 0.02);
            if (when !== null) this.clock.startSynced(when, sec.startBeat);
          }
        }
        return;
      }

      if ((this.state === 'TITLE' || this.state === 'GAMEOVER' || this.state === 'DYING') && !e.repeat && (code === 'Space' || code === 'Enter')) {
        this.startGame();
        return;
      }

      if (code === 'KeyR' && !e.repeat && (this.state === 'PLAYING' || this.state === 'PAUSED' || this.state === 'DYING' || this.state === 'GAMEOVER')) {
        this.startGame();
        return;
      }

      if ((code === 'KeyP' || code === 'Escape') && !e.repeat && (this.state === 'PLAYING' || this.state === 'PAUSED')) {
        this.togglePause();
        return;
      }

      // WASD / 방향키 1회 입력당 정확히 1칸 이동 (전체화면 CSS 180° 뒤집힘 그대로 플레이!)
      if (this.state === 'PLAYING' && !e.repeat) {
        let dx = 0;
        let dy = 0;
        if (code === 'KeyA' || code === 'ArrowLeft') dx = -1;
        else if (code === 'KeyD' || code === 'ArrowRight') dx = 1;
        else if (code === 'KeyW' || code === 'ArrowUp') dy = -1;
        else if (code === 'KeyS' || code === 'ArrowDown') dy = 1;

        if (dx !== 0 || dy !== 0) {
          const moved = this.player.step(dx, dy, this.arena);
          if (moved) {
            this.synth.playStep();
            this.#spawnBurst(this.player.x, this.player.y, 4, 110);
          }
          return;
        }
      }

      if (this.state === 'PLAYING' && !e.repeat && (code === 'KeyE' || code === 'Enter')) {
        this.tryCounterAttack();
        return;
      }

      if (this.state === 'PLAYING' && !e.repeat && (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight')) {
        const snap = this.clock.getSnapshot();
        this.player.tryDash(snap.beatPhase, this.arena, (isPerfect) => {
          this.synth.playDash(isPerfect);
          if (isPerfect) {
            this.perfectDashCount += 1;
            this.score += 75;
            this.arena.pulse(0.75);
            this.zoomPulse = Math.max(this.zoomPulse, 0.02);
            this.invertFlashTimer = 0.035;
            this.shockwaves.push({ x: this.player.x, y: this.player.y, r: 12, maxR: 88, life: 0.3 });
            this.#spawnPopup(this.player.x, this.player.y - 36, 'PERFECT!', 20);
          } else {
            this.shockwaves.push({ x: this.player.x, y: this.player.y, r: 10, maxR: 48, life: 0.18 });
          }
        });
      }
    });

    // 클릭/터치 시 누른 칸 방향으로 1칸 이동 (현재 카메라 줌/틸트 역보정 포함)
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'PLAYING') return;
      const rect = this.canvas.getBoundingClientRect();
      let x = e.clientX - rect.left - this.vw / 2 - this.camPanX - this.camKickX;
      let y = e.clientY - rect.top - this.vh / 2 - this.camPanY - this.camKickY;
      const invZ = 1 / Math.max(0.5, this.camZoom + this.zoomPulse);
      const ca = Math.cos(-this.camAngle);
      const sa = Math.sin(-this.camAngle);
      const wx = (x * ca - y * sa) * invZ + this.vw / 2;
      const wy = (x * sa + y * ca) * invZ + this.vh / 2;
      const cell = this.arena.getCellFromPoint(wx, wy);
      if (!cell) return;
      const diffX = cell.col - this.player.col;
      const diffY = cell.row - this.player.row;
      if (diffX === 0 && diffY === 0) return;
      const moved = Math.abs(diffX) >= Math.abs(diffY)
        ? this.player.step(Math.sign(diffX), 0, this.arena)
        : this.player.step(0, Math.sign(diffY), this.arena);
      if (moved) {
        this.synth.playStep();
        this.#spawnBurst(this.player.x, this.player.y, 4, 110);
      }
    });

    // 우클릭으로 OVERDRIVE 처형 반격 발동
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.state === 'PLAYING') {
        this.tryCounterAttack();
      }
    });
  }

  /**
   * OVERDRIVE 게이지 100% 처형 반격:
   * 현재 화면의 공격을 전부 분쇄하고 보스에게 균열·반동 타격 + 0.7초 무적 + +500점.
   */
  tryCounterAttack() {
    if (this.state !== 'PLAYING' || this.player.charge < 100) return false;
    this.player.charge = 0;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.72);
    this.counterCount += 1;
    this.score += 500;
    this.hazards = [];

    this.counterFlashTimer = 0.36;
    this.hitstopTimer = 0.065;
    this.invertFlashTimer = 0.075;
    this.screenFlash = 0.42;
    this.zoomPulse = 0.068;
    this.camEchoAlpha = 0.9;
    this.camTiltKick = this.camBeatDir * 0.08;
    this.arena.shake(22);

    this.boss.triggerHurt();
    this.synth.playCounterBeam();
    this.shockwaves.push({ x: this.player.x, y: this.player.y, r: 16, maxR: Math.max(this.vw, this.vh) * 0.55, life: 0.45 });
    this.#spawnBurst(this.player.x, this.player.y, 32, 360);
    this.#spawnPopup(this.vw / 2, this.vh * 0.24, 'COUNTER! +500', 38);
    this.#syncHUD();
    return true;
  }

  #toggleMute() {
    const next = !this.synth.muted;
    this.synth.setMuted(next);
    this.music.setMuted(next);
    document.getElementById('btnMute').textContent = next ? '🔇' : '🔊';
  }

  #toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  startGame() {
    const token = ++this.startToken;
    this.music.stop();

    const audioCtx = this.clock.ensureContext();
    this.synth.attach(audioCtx);
    this.music.attach(audioCtx);
    this.#applyAudioVolumes();
    this.clock.setBpm(this.track.bpm);

    this.hazards = [];
    this.particles = [];
    this.popups = [];
    this.shockwaves = [];
    this.arena.setViewport(this.vw, this.vh, 30, true);
    this.arena.setAccent('#ffffff');
    this.player.reset(this.arena);

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.grazeCount = 0;
    this.perfectDashCount = 0;
    this.loopCount = 0;
    this.cleared = false;
    this.progressPct = 0;
    this.bassEnergy = 0;
    this.bestScore = safeGetTrackRecord(this.track.id).bestScore;
    this.hitstopTimer = 0;
    this.screenFlash = 0;
    this.invertFlashTimer = 0;
    this.zoomPulse = 0;
    this.dyingTimer = 0;
    this.counterCount = 0;
    this.counterFlashTimer = 0;
    this.boss.reset();
    this.#setInverted(false);
    this.#resetCamera();
    this.currentSection = this.track.sections[0];
    this.lastSectionName = '';

    this.elSettingsPop.classList.add('hidden');
    this.state = 'PLAYING';
    this.#updateOverlays();
    this.#syncHUD();
    this.clock.start(0);

    // 비동기 오디오 잠금 해제 + 실제 MP3 음원 재생 동기화
    this.clock.unlock().then(async (ctx) => {
      if (token !== this.startToken || this.state !== 'PLAYING') return;
      if (ctx) {
        this.synth.attach(ctx);
        this.music.attach(ctx);
      }
      if (!this.track.audioUrl) return;
      const wasLoaded = this.music.loadedUrl === this.track.audioUrl && this.music.buffer;
      let loaded = null;
      try {
        loaded = await this.music.load(this.track.audioUrl, ctx);
      } catch {
        return;
      }
      if (token !== this.startToken || this.state !== 'PLAYING') return;

      // 실제 음원 BPM/오프셋 자동 반영 (매번 정확한 박자 위에서 시작)
      if (loaded && loaded.analysis && this.track.autoSyncBpm) {
        this.#applyAudioAnalysis(loaded.analysis);
      }
      const offsetSec = this.track.audioOffsetSec || 0;
      const startWhen = this.music.startAt(offsetSec, 0.06);
      if (!wasLoaded) {
        this.hazards = [];
        this.lastSectionName = '';
      }
      if (startWhen !== null) {
        this.clock.startSynced(startWhen, 0);
      } else {
        this.clock.start(0);
      }
    }).catch(() => {});
  }

  togglePause() {
    if (this.state === 'PLAYING') {
      this.state = 'PAUSED';
      this.clock.pause();
      this.music.stop();
    } else if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
      this.elSettingsPop.classList.add('hidden');
      this.clock.resume().then(() => {
        if (this.state === 'PLAYING' && this.track.audioUrl) {
          const atBeat = this.clock.pausedAtBeat;
          const atSec = atBeat * this.clock.secPerBeat + (this.track.audioOffsetSec || 0);
          const when = this.music.startAt(atSec, 0.02);
          if (when !== null) this.clock.startSynced(when, atBeat);
        }
      });
    }
    this.#updateOverlays();
  }

  #resetCamera() {
    this.camZoom = 1;
    this.camBaseZoom = 1;
    this.camAngle = 0;
    this.camSwayAmp = 0;
    this.camSwayTarget = 0;
    this.camTiltKick = 0;
    this.camKickX = 0;
    this.camKickY = 0;
    this.camPanX = 0;
    this.camPanY = 0;
    this.camEchoAlpha = 0;
  }

  goToTitle() {
    this.startToken += 1;
    this.clock.stop();
    this.music.stop();
    this.hazards = [];
    this.particles = [];
    this.popups = [];
    this.shockwaves = [];
    this.arena.setViewport(this.vw, this.vh, 30, true);
    this.arena.setAccent('#ffffff');
    this.player.reset(this.arena);
    this.elSettingsPop.classList.add('hidden');
    this.boss.reset();
    this.#setInverted(false);
    this.#resetCamera();
    this.state = 'TITLE';
    this.#renderTrackList();
    this.#updateOverlays();
    this.#syncHUD();
  }

  #renderTrackList() {
    if (!this.elTrackList) return;
    this.elTrackList.innerHTML = '';
    for (const t of TRACKS) {
      const rec = safeGetTrackRecord(t.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `track-item${t.id === this.track.id ? ' selected' : ''}`;
      const badgeText = rec.bestRank ? `BEST ${rec.bestRank}` : (t.isMain ? 'MAIN' : 'BEST');
      const mainTag = t.isMain ? ' ★ MAIN' : '';
      btn.innerHTML = `
        <div>
          <div class="track-item-title">${t.title}${mainTag}</div>
          <div class="track-item-meta">${t.subtitle}</div>
        </div>
        <div class="track-item-best">
          <span>${badgeText}</span>
          <strong>${Number(rec.bestScore || 0).toLocaleString()}</strong>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.music.stop();
        this.track = t;
        this.clock.setBpm(t.bpm);
        this.currentSection = t.sections[0];
        this.bestScore = safeGetTrackRecord(t.id).bestScore;
        this.#renderTrackList();
        this.#syncHUD();
        this.#preloadCurrentTrack();
      });
      this.elTrackList.appendChild(btn);
    }
  }

  #triggerClear() {
    this.startToken += 1;
    this.clock.stop();
    this.music.stop();
    this.hazards = [];
    this.cleared = true;
    this.progressPct = 100;
    this.score += 1000; // 완주 보너스
    this.boss.setPhase('clear');
    this.invertFlashTimer = 0.08;
    this.screenFlash = 0.35;
    this.zoomPulse = 0.04;
    this.synth.playClearFanfare();
    this.shockwaves.push({ x: this.player.x, y: this.player.y, r: 14, maxR: 260, life: 0.5 });
    this.#spawnBurst(this.player.x, this.player.y, 40, 320);

    const rank = computeRank({
      cleared: true,
      perfectDashCount: this.perfectDashCount,
      grazeCount: this.grazeCount,
      score: this.score,
    });
    this.#finishRun(true, rank);
  }

  #startDeathSequence() {
    this.startToken += 1;
    const snap = this.clock.getSnapshot();
    const total = this.track.totalBeats || this.track.loopBeats || 1;
    this.progressPct = this.track.loop ? 0 : Math.min(99, Math.round((snap.exactBeat / total) * 100));
    this.clock.stop();
    this.music.stop();
    this.state = 'DYING';
    this.dyingTimer = 0.28;
    this.invertFlashTimer = 0.06;
    this.zoomPulse = 0.04;
    this.screenFlash = 0.4;
    this.arena.shake(22);
    this.synth.playDeathShatter();
    this.shockwaves.push({ x: this.player.x, y: this.player.y, r: 10, maxR: 170, life: 0.34 });
    this.#spawnBurst(this.player.x, this.player.y, 34, 340);
    this.#spawnPopup(this.player.x, this.player.y - 34, 'SHATTER!', 26);
  }

  #triggerGameOver() {
    this.clock.stop();
    this.cleared = false;
    this.#finishRun(false, '');
  }

  #finishRun(isClear, rank) {
    this.#setInverted(false);
    this.#resetCamera();
    this.state = 'GAMEOVER';
    const prev = safeGetTrackRecord(this.track.id);
    const rankOrder = { '': 0, B: 1, A: 2, S: 3, 'S+': 4 };
    const nextBestScore = Math.max(prev.bestScore || 0, this.score);
    const nextBestRank = (rankOrder[rank] || 0) > (rankOrder[prev.bestRank] || 0) ? rank : (prev.bestRank || '');
    safeSetTrackRecord(this.track.id, { bestScore: nextBestScore, bestRank: nextBestRank });
    this.bestScore = nextBestScore;

    this.elEndEyebrow.textContent = isClear ? `${this.track.title} · COMPLETE!` : 'OUT OF BEAT';
    this.elEndTitle.textContent = isClear ? 'STAGE CLEAR' : 'GAME OVER';
    this.elEndRankBadge.textContent = rank;
    this.elEndRankBadge.classList.toggle('hidden', !isClear);

    this.elFinalScore.textContent = this.score.toLocaleString();
    this.elFinalBest.textContent = this.bestScore.toLocaleString();
    this.elFinalProgress.textContent = this.track.loop ? `LOOP ${this.loopCount + 1}` : `${this.progressPct}%`;
    this.elFinalCombo.textContent = String(this.maxCombo);
    this.elFinalGraze.textContent = String(this.grazeCount);
    this.elFinalPerfect.textContent = String(this.perfectDashCount);
    this.#renderTrackList();
    this.#updateOverlays();
    this.#syncHUD();
  }

  #updateOverlays() {
    this.elOverlayTitle.classList.toggle('hidden', this.state !== 'TITLE');
    this.elOverlayPause.classList.toggle('hidden', this.state !== 'PAUSED');
    this.elOverlayGameOver.classList.toggle('hidden', this.state !== 'GAMEOVER');
    if (this.elGameRoot) {
      const showEffects = this.state === 'PLAYING' || this.state === 'DYING';
      this.elGameRoot.classList.toggle('theme-inverted', showEffects && this.isInverted);
    }
  }

  #resizeCanvas() {
    this.vw = Math.max(320, window.innerWidth || 1280);
    this.vh = Math.max(240, window.innerHeight || 720);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.vw * dpr);
    this.canvas.height = Math.round(this.vh * dpr);
    this.canvas.style.width = `${this.vw}px`;
    this.canvas.style.height = `${this.vh}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const margin = this.currentSection.name === 'drop' ? 10 : (this.currentSection.name === 'buildup' ? 20 : 30);
    this.arena.setViewport(this.vw, this.vh, margin, true);
  }

  #loop(now) {
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (this.state === 'TITLE') {
      this.titleTime += dt;
      const fakeBeatPhase = (this.titleTime * 2) % 1;
      if (fakeBeatPhase < 0.03) this.arena.pulse(0.42);
      this.arena.update(dt);
      this.boss.update(dt, 0, 0, Math.floor(this.titleTime * 2));
      this.#render(fakeBeatPhase, false, true);
    } else if (this.state === 'PLAYING') {
      this.clock.tick();

      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        this.arena.update(dt * 0.25);
      } else {
        this.#updatePlaying(dt);
      }

      const snap = this.clock.getSnapshot();
      const isHigh = this.currentSection.name === 'drop' || this.currentSection.name === 'finale';
      this.#render(snap.beatPhase, isHigh, false);
      this.#syncHUD();
    } else if (this.state === 'DYING') {
      this.dyingTimer -= dt;
      this.arena.update(dt);
      this.screenFlash = Math.max(0, this.screenFlash - dt * 2.2);
      this.invertFlashTimer = Math.max(0, this.invertFlashTimer - dt);
      this.zoomPulse = Math.max(0, this.zoomPulse - dt * 0.14);
      this.#updateEffects(dt);
      const isHigh = this.currentSection.name === 'drop' || this.currentSection.name === 'finale';
      this.#render(0, isHigh, false);
      if (this.dyingTimer <= 0) {
        this.#triggerGameOver();
      }
    } else {
      this.invertFlashTimer = Math.max(0, this.invertFlashTimer - dt);
      this.zoomPulse = Math.max(0, this.zoomPulse - dt * 0.18);
      const snap = this.clock.getSnapshot();
      const isHigh = this.currentSection.name === 'drop' || this.currentSection.name === 'finale';
      this.#render(snap.beatPhase, isHigh, false);
    }

    this.rafId = requestAnimationFrame((t) => this.#loop(t));
  }

  #updatePlaying(dt) {
    const snap = this.clock.getSnapshot();
    if (this.track.audioUrl) {
      const bEnergy = this.music.getBassEnergy();
      this.bassEnergy = bEnergy;
      if (bEnergy > 0.62) {
        this.arena.pulse(Math.min(0.9, (bEnergy - 0.5) * 1.4));
        this.zoomPulse = Math.max(this.zoomPulse, (bEnergy - 0.6) * 0.025);
      }
    }
    this.arena.update(dt);
    this.screenFlash = Math.max(0, this.screenFlash - dt * 2.4);
    this.invertFlashTimer = Math.max(0, this.invertFlashTimer - dt);
    this.zoomPulse = Math.max(0, this.zoomPulse - dt * 0.16);

    // 화려한 카메라 리그 보간 (뒤집힘 없이 스웨이·틸트 휩·줌 펌프·돌리)
    const camSmooth = 1 - Math.exp(-8 * dt);
    this.camZoom += (this.camBaseZoom - this.camZoom) * camSmooth;
    this.camSwayAmp += (this.camSwayTarget - this.camSwayAmp) * camSmooth;
    this.camTiltKick *= Math.exp(-7.5 * dt);
    this.camKickX *= Math.exp(-9 * dt);
    this.camKickY *= Math.exp(-9 * dt);
    this.camEchoAlpha = Math.max(0, this.camEchoAlpha - dt * 2.2);
    this.counterFlashTimer = Math.max(0, this.counterFlashTimer - dt);

    // 보스 시선 추적 & 표정/애니메이션 업데이트
    const pNormX = (this.player.col - 2) / 2;
    const pNormY = (this.player.row - 2) / 2;
    this.boss.update(dt, pNormX, pNormY, snap.beat);

    const swayPhase = snap.exactBeat * Math.PI * 0.5; // 4박 1주기 부드러운 카메라 스웨이
    const swayAngle = Math.sin(swayPhase) * this.camSwayAmp;
    this.camAngle = Math.max(-0.15, Math.min(0.15, swayAngle + this.camTiltKick));

    const isFinale = this.currentSection.name === 'finale';
    const panAmpX = isFinale ? 18 : (this.currentSection.name === 'drop' ? 8 : 0);
    const panAmpY = isFinale ? 10 : (this.currentSection.name === 'drop' ? 4 : 0);
    const targetPanX = Math.sin(swayPhase) * panAmpX;
    const targetPanY = Math.sin(swayPhase * 2) * panAmpY;
    this.camPanX += (targetPanX - this.camPanX) * camSmooth;
    this.camPanY += (targetPanY - this.camPanY) * camSmooth;

    this.player.update(dt, this.arena);

    const pCtx = this.#createPatternContext(snap.beat);
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.update(dt, snap.exactBeat, pCtx);

      const res = h.checkPlayer(this.player, this.arena);
      if (res.graze) {
        this.grazeCount += 1;
        this.score += 35;
        this.player.addCharge(6);
        this.synth.playGraze(this.combo);
        this.#spawnBurst(this.player.x, this.player.y, 7, 150);
        this.#spawnPopup(this.player.x, this.player.y - 32, 'GRAZE +35', 14);
      } else if (res.hit && this.player.damage(1)) {
        this.combo = 0;
        if (this.player.hp <= 0) {
          this.#startDeathSequence();
          return;
        }
        this.hitstopTimer = 0.055;
        this.arena.shake(18);
        this.screenFlash = 0.34;
        this.synth.playHit();
        this.#spawnBurst(this.player.x, this.player.y, 20, 260);
        this.#spawnPopup(this.player.x, this.player.y - 34, 'HIT!', 24);
      }

      if (h.isDead()) {
        this.hazards.splice(i, 1);
      }
    }

    this.#updateEffects(dt);
  }

  #updateEffects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-3.5 * dt);
      p.vy *= Math.exp(-3.5 * dt);
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      sw.r += (sw.maxR - sw.r) * (1 - Math.exp(-14 * dt));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 40 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  #spawnBurst(x, y, count = 8, speed = 150) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.7);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 3 + Math.random() * 4,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5,
      });
    }
  }

  #spawnPopup(x, y, text, size = 16) {
    this.popups.push({
      x,
      y,
      text,
      size,
      life: 0.72,
      maxLife: 0.72,
    });
  }

  #syncHUD() {
    this.elScore.textContent = this.score.toLocaleString();
    this.elCombo.textContent = `${this.combo}`;

    let pips = '<span class="label" style="margin-right:3px;">1-HIT</span>';
    for (let i = 0; i < this.player.maxHp; i++) {
      pips += `<span class="hp-pip ${i < this.player.hp ? 'on' : 'off'}"></span>`;
    }
    this.elHp.innerHTML = pips;

    const pct = Math.round(this.player.charge);
    this.elCharge.style.width = `${pct}%`;
    this.elChargeText.textContent = pct >= 100 ? 'READY [E]' : `${pct}%`;
    if (this.elChargeBox) {
      this.elChargeBox.classList.toggle('charge-ready', pct >= 100 && this.state === 'PLAYING');
    }

    this.elSection.textContent = this.currentSection.label;
    this.elGodBadge.classList.toggle('hidden', !this.player.godMode);

    if (this.elTime && this.elProgressFill) {
      const snap = this.clock.getSnapshot();
      if (this.track.loop) {
        const local = snap.exactBeat % this.track.loopBeats;
        const lp = Math.round((local / this.track.loopBeats) * 100);
        this.elTime.textContent = `LOOP ${this.loopCount + 1}`;
        this.elProgressFill.style.width = `${lp}%`;
      } else {
        const totalBeats = this.track.totalBeats || 160;
        const totalSec = totalBeats * (60 / this.track.bpm);
        const curSec = this.cleared ? totalSec : Math.min(totalSec, snap.timeSec);
        const pp = this.cleared ? 100 : Math.min(100, (snap.exactBeat / totalBeats) * 100);
        this.elTime.textContent = `${formatTime(curSec)} / ${formatTime(totalSec)}`;
        this.elProgressFill.style.width = `${pp.toFixed(1)}%`;
      }
    }
  }

  #render(beatPhase, isDrop, isTitle) {
    const ctx = this.ctx;
    ctx.save();

    // 1) 순흑 배경
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.vw, this.vh);

    // 월드 레이어: 화려한 동적 카메라(줌 펌프 · 틸트 스웨이 · 돌리 · 반동 킥)
    ctx.save();
    const totalZoom = Math.max(0.95, this.camZoom + this.zoomPulse);
    const totalTx = this.camPanX + this.camKickX;
    const totalTy = this.camPanY + this.camKickY;
    if (Math.abs(totalZoom - 1) > 0.0005 || Math.abs(this.camAngle) > 0.0005 || Math.abs(totalTx) > 0.2 || Math.abs(totalTy) > 0.2) {
      ctx.translate(this.vw / 2 + totalTx, this.vh / 2 + totalTy);
      if (Math.abs(this.camAngle) > 0.0005) ctx.rotate(this.camAngle);
      ctx.scale(totalZoom, totalZoom);
      ctx.translate(-this.vw / 2, -this.vh / 2);
    }

    // 드롭/피날레 강타 시 격자 뒤로 퍼지는 흑/백 에코 프레임 잔상
    if (!isTitle && this.camEchoAlpha > 0.02) {
      const eb = this.arena.getBounds();
      const spread = (1 - this.camEchoAlpha) * 34 + 12;
      ctx.save();
      ctx.globalAlpha = this.camEchoAlpha * 0.5;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(eb.left - spread, eb.top - spread, eb.w + spread * 2, eb.h + spread * 2);
      ctx.globalAlpha = this.camEchoAlpha * 0.25;
      ctx.strokeRect(eb.left - spread * 1.9, eb.top - spread * 1.9, eb.w + spread * 3.8, eb.h + spread * 3.8);
      ctx.restore();
    }

    // 보스 & 사이드 이퀄라이저 (아레나 뒤/바깥 여백에 배치해 판독성 100% 보존)
    const abForBoss = this.arena.getBounds();
    if (!isTitle) {
      this.#drawSideEqualizer(ctx, beatPhase, isDrop);
    }
    if (this.currentSection.name === 'glitch' && !isTitle) {
      this.#drawGlitchOverlay(ctx, beatPhase);
    }
    this.boss.draw(ctx, this.vw, this.vh, abForBoss, beatPhase, this.bassEnergy);

    // 2) 전체화면 5x5 네모칸 아레나
    const activeCell = isTitle ? null : { col: this.player.col, row: this.player.row };
    this.arena.draw(ctx, beatPhase, isDrop, activeCell);

    // 처형 반격(COUNTER) 빔 폭발 연출
    if (this.counterFlashTimer > 0) {
      const ca = this.counterFlashTimer / 0.36;
      ctx.save();
      ctx.globalAlpha = ca;
      ctx.fillStyle = '#ffffff';
      const bw = 54 * ca + 12;
      ctx.fillRect(0, this.player.y - bw / 2, this.vw, bw);
      ctx.fillRect(this.player.x - bw / 2, 0, bw, this.vh);
      ctx.restore();
    }

    // 3) 드롭 집중선 (순백 · 전체화면)
    if (isDrop) {
      this.#drawSpeedlines(ctx, beatPhase);
    }

    // 4) 공격 패턴들
    const ab = this.arena.getBounds();
    for (const h of this.hazards) {
      h.draw(ctx, ab);
    }

    // 5) 충격파 & 플레이어
    for (const sw of this.shockwaves) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = Math.max(0, sw.life / 0.28);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (!isTitle && this.state !== 'DYING' && this.state !== 'GAMEOVER') {
      this.player.draw(ctx, beatPhase);
    }

    // 6) 파티클 (월드 좌표 기준)
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }
    ctx.restore(); // 월드 레이어 회전/줌 해제 (UI 텍스트·박자 바는 항상 정방향!)

    // 7) 상단 플로팅 박자 바 & 팝업 텍스트 (항상 똑바로 표시)
    if (!isTitle) {
      this.#drawBeatBar(ctx, beatPhase, isDrop);
    }

    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.font = `900 ${pop.size}px "Segoe UI", "Malgun Gothic", sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 6;
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }

    // 8) 피격/드롭 플래시 + 찰나의 흑/백 반전 임팩트
    if (this.screenFlash > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.screenFlash;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, this.vw, this.vh);
      ctx.restore();
    }

    if (this.invertFlashTimer > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, this.vw, this.vh);
      ctx.restore();
    }

    ctx.restore();
  }

  #drawSpeedlines(ctx, beatPhase) {
    ctx.save();
    const cx = this.vw / 2;
    const cy = this.vh / 2;
    const maxR = Math.hypot(this.vw, this.vh) * 0.65;
    const minR = Math.min(this.vw, this.vh) * 0.34;
    const count = 32;
    const pulse = (1 - beatPhase) * 0.16;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.floor(performance.now() / 80) * 0.07;
      const r1 = minR + (i % 3) * 32;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.08 + pulse).toFixed(3)})`;
      ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
      ctx.stroke();
    }
    ctx.restore();
  }

  #drawBeatBar(ctx, beatPhase, isDrop) {
    const cx = this.vw / 2;
    const y = 36;
    const halfSpan = Math.min(130, this.vw * 0.18);

    ctx.save();
    // 얇은 검은 배경 알약으로 격자 위에서도 완벽 가독성
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(cx - halfSpan - 16, y - 14, (halfSpan + 16) * 2, 28);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(cx - halfSpan - 16, y - 14, (halfSpan + 16) * 2, 28);

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - halfSpan, y);
    ctx.lineTo(cx + halfSpan, y);
    ctx.stroke();

    const nodeR = (isDrop ? 6 : 5) + (1 - beatPhase) * 4.5;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, y, nodeR, 0, Math.PI * 2);
    ctx.fill();

    for (let k = 0; k < 2; k++) {
      const dist = (1 - ((beatPhase + k * 0.5) % 1)) * halfSpan;
      const alpha = 0.25 + (1 - dist / halfSpan) * 0.75;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = alpha;
      ctx.fillRect(cx - dist - 2, y - 8, 4, 16);
      ctx.fillRect(cx + dist - 2, y - 8, 4, 16);
    }

    ctx.restore();
  }

  #drawSideEqualizer(ctx, beatPhase, isDrop) {
    const bars = 14;
    const stepY = this.vh / bars;
    const maxLen = Math.max(14, Math.min(48, this.vw * 0.032));
    const energy = Math.max(1 - beatPhase, this.bassEnergy);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < bars; i++) {
      const wave = 0.28 + Math.abs(Math.sin(performance.now() * 0.008 + i * 0.65)) * 0.72;
      const len = maxLen * wave * (isDrop ? 1.25 : 0.75) * (0.45 + energy * 0.65);
      const y = i * stepY + stepY * 0.2;
      const h = stepY * 0.56;
      ctx.globalAlpha = isDrop ? 0.36 : 0.16;
      ctx.fillRect(0, y, len, h);
      ctx.fillRect(this.vw - len, y, len, h);
    }
    ctx.restore();
  }

  #drawGlitchOverlay(ctx, beatPhase) {
    ctx.save();
    // 미세 스캔라인
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let y = 0; y < this.vh; y += 6) {
      ctx.fillRect(0, y, this.vw, 1);
    }
    // 박자마다 1~2줄 순간 수평 슬라이스 글리치 바
    if (beatPhase < 0.22) {
      const seed = Math.floor(performance.now() / 60);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (let i = 0; i < 3; i++) {
        const gy = ((seed * 97 + i * 211) % Math.max(1, this.vh - 12));
        const gh = 3 + ((seed + i) % 8);
        ctx.fillRect(0, gy, this.vw, gh);
      }
    }
    ctx.restore();
  }

  #exposeDebug() {
    window.__BEATBOX_DEBUG__ = {
      getState: () => ({
        state: this.state,
        inverted: this.isInverted,
        bossPhase: this.boss.phase,
        charge: Math.round(this.player.charge),
        counters: this.counterCount,
        cam: {
          zoom: Number((this.camZoom + this.zoomPulse).toFixed(3)),
          angleDeg: Number(((this.camAngle * 180) / Math.PI).toFixed(2)),
        },
        score: this.score,
        combo: this.combo,
        hp: this.player.hp,
        cell: { col: this.player.col, row: this.player.row },
        grid: { cols: this.arena.cols, rows: this.arena.rows },
        viewport: { vw: this.vw, vh: this.vh },
        godMode: this.player.godMode,
        section: this.currentSection.name,
        hazardCount: this.hazards.length,
        clock: this.clock.getSnapshot(),
      }),
      tryCounterAttack: () => this.tryCounterAttack(),
      setCharge: (v) => {
        this.player.charge = Math.max(0, Math.min(100, Number(v) || 0));
        this.#syncHUD();
      },
      seekToBeat: (b) => {
        this.hazards = [];
        this.lastSectionName = '';
        this.clock.seekToBeat(b);
      },
      setGodMode: (v) => {
        this.player.godMode = Boolean(v);
        this.#syncHUD();
      },
      step: (dx, dy) => this.player.step(dx, dy, this.arena),
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new BeatBoxGame();
});

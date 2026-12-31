import { registerPattern } from '../../engine/patternRegistry.js';
import { pickSafeSweepGap, evaluateSafeCells } from '../../core/safetySolver.js';

/**
 * 한쪽 끝에서 박자(stepBeats)마다 1칸씩 묵직하게 전진하는 순백 압축 벽.
 * 항상 안전 통로(gapIndices)를 비워 두며, 기존 레이저/폭탄과 겹치지 않는 통로를 우선 선택한다.
 */
class BeatWallHazard {
  constructor(cfg) {
    this.side = cfg.side; // 'top' | 'bottom' | 'left' | 'right'
    this.gapSet = new Set(cfg.gapIndices);
    this.spawnBeat = cfg.spawnBeat;
    this.firstStepBeat = cfg.spawnBeat + cfg.warnBeats;
    this.stepBeats = cfg.stepBeats;
    this.totalSteps = cfg.totalSteps;
    this.endBeat = this.firstStepBeat + this.totalSteps * this.stepBeats;

    this.state = 'warn';
    this.warnPhase = 0;
    this.currentStep = -1; // 0..totalSteps-1
    this.stepFlash = 0;
    this.grazedSteps = new Set();
  }

  getDangerWindow() {
    if (this.state === 'dead') return null;
    return { startBeat: this.firstStepBeat, endBeat: this.endBeat };
  }

  blocksCell(col, row) {
    const isVert = this.side === 'top' || this.side === 'bottom';
    const lane = isVert ? col : row;
    return !this.gapSet.has(lane);
  }

  #getActiveIndex(step, total) {
    if (this.side === 'top' || this.side === 'left') return step;
    return total - 1 - step;
  }

  update(dt, exactBeat, ctx) {
    this.stepFlash = Math.max(0, this.stepFlash - dt * 5);

    if (exactBeat < this.firstStepBeat) {
      this.state = 'warn';
      const totalWarn = Math.max(0.01, this.firstStepBeat - this.spawnBeat);
      this.warnPhase = Math.max(0, Math.min(1, (exactBeat - this.spawnBeat) / totalWarn));
      return;
    }

    const step = Math.floor((exactBeat - this.firstStepBeat) / this.stepBeats);
    if (step >= this.totalSteps) {
      this.state = 'dead';
      return;
    }

    this.state = 'active';
    if (step !== this.currentStep) {
      this.currentStep = step;
      this.stepFlash = 1;
      if (ctx.onWallStep) ctx.onWallStep(this, step);
    }
  }

  checkPlayer(player, arena) {
    if (this.state !== 'active' || this.currentStep < 0) return { hit: false, graze: false };
    const b = arena.getPlayBounds();
    const isVert = this.side === 'top' || this.side === 'bottom';
    const activeLine = this.#getActiveIndex(this.currentStep, isVert ? b.rows : b.cols);

    const playerLine = isVert ? player.row : player.col;
    const playerLane = isVert ? player.col : player.row;

    if (playerLine === activeLine && !this.gapSet.has(playerLane)) {
      return { hit: true, graze: false };
    }

    const key = `${this.currentStep}`;
    if (!this.grazedSteps.has(key) && playerLine === activeLine && this.gapSet.has(playerLane)) {
      this.grazedSteps.add(key);
      return { hit: false, graze: true };
    }
    return { hit: false, graze: false };
  }

  draw(ctx, arenaBounds) {
    const isVert = this.side === 'top' || this.side === 'bottom';
    const cw = arenaBounds.w / arenaBounds.cols;
    const ch = arenaBounds.h / arenaBounds.rows;
    const totalLanes = isVert ? arenaBounds.cols : arenaBounds.rows;
    const totalLines = isVert ? arenaBounds.rows : arenaBounds.cols;

    ctx.save();
    if (this.state === 'warn') {
      // 바깥쪽에서 진입 대기 중인 묵직한 벽 실루엣 + 점선 예고
      const t = this.warnPhase;
      const blink = Math.sin(t * Math.PI * 8) > 0 ? 1 : 0.45;
      const entryLine = this.#getActiveIndex(0, totalLines);

      for (let lane = 0; lane < totalLanes; lane++) {
        const col = isVert ? lane : entryLine;
        const row = isVert ? entryLine : lane;
        const x = arenaBounds.left + col * cw + 5;
        const y = arenaBounds.top + row * ch + 5;
        const w = cw - 10;
        const h = ch - 10;

        if (this.gapSet.has(lane)) {
          // 빈 안전 통로임을 0.1초 만에 알 수 있는 흰 안내 테두리 + "SAFE" 마크
          ctx.save();
          ctx.strokeStyle = '#ffffff';
          ctx.globalAlpha = 0.72 + t * 0.28;
          ctx.lineWidth = 2.4;
          ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
          ctx.fillStyle = '#ffffff';
          ctx.font = `900 ${Math.max(11, Math.min(18, Math.min(w, h) * 0.18))}px "Segoe UI", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('SAFE', x + w / 2, y + h / 2);
          ctx.restore();
          continue;
        }

        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = (0.35 + t * 0.55) * blink;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 6]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);

        ctx.fillStyle = `rgba(255, 255, 255, ${(0.08 + t * 0.16) * blink})`;
        ctx.fillRect(x, y, w, h);
      }

      // 다음 전진 방향 화살표 (바깥쪽 중앙)
      ctx.globalAlpha = 0.7 + t * 0.3;
      const offset = 26 - t * 8;
      let ax = arenaBounds.cx;
      let ay = arenaBounds.top - offset;
      let rot = Math.PI / 2;
      if (this.side === 'bottom') { ay = arenaBounds.bottom + offset; rot = -Math.PI / 2; }
      else if (this.side === 'left') { ax = arenaBounds.left - offset; ay = arenaBounds.cy; rot = 0; }
      else if (this.side === 'right') { ax = arenaBounds.right + offset; ay = arenaBounds.cy; rot = Math.PI; }
      ctx.translate(ax, ay);
      ctx.rotate(rot);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -9);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-8, 9);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (this.state === 'active' && this.currentStep >= 0) {
      const lineIdx = this.#getActiveIndex(this.currentStep, totalLines);
      const nextLineIdx = this.currentStep + 1 < this.totalSteps
        ? this.#getActiveIndex(this.currentStep + 1, totalLines)
        : -1;

      for (let lane = 0; lane < totalLanes; lane++) {
        if (this.gapSet.has(lane)) continue;

        // 다음 칸 얇은 미리보기 테두리
        if (nextLineIdx >= 0) {
          const nc = isVert ? lane : nextLineIdx;
          const nr = isVert ? nextLineIdx : lane;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 6]);
          ctx.strokeRect(
            arenaBounds.left + nc * cw + 6,
            arenaBounds.top + nr * ch + 6,
            cw - 12,
            ch - 12
          );
          ctx.setLineDash([]);
        }

        // 현재 점령 중인 순백 벽 블록
        const col = isVert ? lane : lineIdx;
        const row = isVert ? lineIdx : lane;
        const x = arenaBounds.left + col * cw + 5;
        const y = arenaBounds.top + row * ch + 5;
        const w = cw - 10;
        const h = ch - 10;

        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 10 + this.stepFlash * 14;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, w, h);
        ctx.shadowBlur = 0;

        // 흑/백 대비 사선 스트라이프 (벽 질감 강조)
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + 3, y + 3, w - 6, h - 6);
        ctx.clip();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 4;
        const span = w + h;
        for (let k = -h; k < span; k += 18) {
          ctx.beginPath();
          ctx.moveTo(x + k, y);
          ctx.lineTo(x + k - h, y + h);
          ctx.stroke();
        }
        ctx.restore();

        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
      }
    }
    ctx.restore();
  }

  isDead() {
    return this.state === 'dead';
  }
}

registerPattern({
  id: 'beatWall',
  name: '전진 벽',
  description: '바깥에서 박자마다 1칸씩 전진하는 묵직한 순백 압축 벽 (안전 통로 보장)',
  spawn(ctx, params = {}) {
    const b = ctx.arena.getPlayBounds();
    const sides = ['top', 'bottom', 'left', 'right'];
    const side = params.side === 'random' || !params.side
      ? sides[Math.floor(Math.random() * sides.length)]
      : params.side;
    const isVert = side === 'top' || side === 'bottom';
    const totalLanes = isVert ? b.cols : b.rows;
    const totalSteps = isVert ? b.rows : b.cols;
    const warnBeats = params.warnBeats ?? 1.5;
    const stepBeats = params.stepBeats ?? 0.5;
    const firstStepBeat = ctx.beat + warnBeats;
    const travelBeats = totalSteps * stepBeats;

    let gapIndices;
    if (Array.isArray(params.gapIndices) && params.gapIndices.length > 0) {
      gapIndices = params.gapIndices;
    } else {
      const gapCount = Math.max(1, Math.min(2, params.gapCount ?? 1));
      const primaryGap = pickSafeSweepGap({
        arena: ctx.arena,
        existingHazards: ctx.hazards || [],
        side,
        fireBeat: firstStepBeat,
        travelBeats,
      });
      gapIndices = [primaryGap];
      if (gapCount >= 2 && totalLanes > 2) {
        const second = (primaryGap + 1) < totalLanes ? primaryGap + 1 : primaryGap - 1;
        gapIndices.push(second);
      }
    }

    const gapSet = new Set(gapIndices);
    const safe = evaluateSafeCells({
      arena: ctx.arena,
      existingHazards: ctx.hazards || [],
      candidate: { blocksCell: (c, r) => !gapSet.has(isVert ? c : r) },
      tStart: firstStepBeat,
      tEnd: firstStepBeat + travelBeats,
    });
    if (safe.length < 2) return;

    ctx.playWarning();
    ctx.addHazard(new BeatWallHazard({
      side,
      gapIndices,
      spawnBeat: ctx.beat,
      warnBeats,
      stepBeats,
      totalSteps,
    }));
  },
});

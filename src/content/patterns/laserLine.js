import { registerPattern } from '../../engine/patternRegistry.js';
import { evaluateSafeCells, laserBlocksPoint, pickSafeLaserRowOrCol } from '../../core/safetySolver.js';

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

class LaserHazard {
  constructor(cfg) {
    this.cx = cfg.cx;
    this.cy = cfg.cy;
    this.angle = cfg.angle;
    this.halfLen = cfg.halfLen || 560;
    this.width = cfg.width || 44;
    this.color = '#ffffff'; // 모노크롬 화이트 테마

    this.spawnBeat = cfg.spawnBeat;
    this.fireBeat = cfg.spawnBeat + cfg.warnBeats;
    // 긴 시차 발사(sweeperWave 등)에서 한꺼번에 5줄이 깜빡이지 않도록 발사 직전 revealBeats부터 표시
    this.revealBeat = typeof cfg.revealBeats === 'number'
      ? Math.max(this.spawnBeat, this.fireBeat - cfg.revealBeats)
      : this.spawnBeat;
    this.endBeat = this.fireBeat + cfg.activeBeats;
    this.fadeOutBeats = 0.28;

    this.state = 'pending'; // pending | warn | active | fade | dead
    this.fired = false;
    this.grazed = false;
    this.agePhase = 0;
    this.activeProgress = 0;

    this.dx = Math.cos(this.angle) * this.halfLen;
    this.dy = Math.sin(this.angle) * this.halfLen;
    this.x1 = this.cx - this.dx;
    this.y1 = this.cy - this.dy;
    this.x2 = this.cx + this.dx;
    this.y2 = this.cy + this.dy;
  }

  update(dt, exactBeat, ctx) {
    if (exactBeat < this.revealBeat) {
      this.state = 'pending';
      this.agePhase = 0;
    } else if (exactBeat < this.fireBeat) {
      this.state = 'warn';
      const totalWarn = Math.max(0.01, this.fireBeat - this.revealBeat);
      this.agePhase = Math.max(0, Math.min(1, (exactBeat - this.revealBeat) / totalWarn));
    } else if (exactBeat < this.endBeat) {
      if (!this.fired) {
        this.fired = true;
        ctx.onLaserFire(this);
      }
      this.state = 'active';
      const totalAct = Math.max(0.01, this.endBeat - this.fireBeat);
      this.activeProgress = (exactBeat - this.fireBeat) / totalAct;
    } else if (exactBeat < this.endBeat + this.fadeOutBeats) {
      this.state = 'fade';
      this.activeProgress = (exactBeat - this.endBeat) / this.fadeOutBeats;
    } else {
      this.state = 'dead';
    }
  }

  isHazardActive() {
    return this.state === 'active';
  }

  getDangerWindow() {
    if (this.state === 'fade' || this.state === 'dead') return null;
    return { startBeat: this.fireBeat, endBeat: this.endBeat };
  }

  blocksCell(_col, _row, center) {
    return laserBlocksPoint(this, center.x, center.y, 8);
  }

  checkPlayer(player) {
    if (!this.isHazardActive()) return { hit: false, graze: false };
    const d = distToSegment(player.x, player.y, this.x1, this.y1, this.x2, this.y2);
    const halfW = this.width * 0.44;
    if (d <= halfW + player.hitRadius) {
      return { hit: true, graze: false };
    }
    if (!this.grazed && d <= halfW + player.grazeRadius) {
      this.grazed = true;
      return { hit: false, graze: true };
    }
    return { hit: false, graze: false };
  }

  draw(ctx, arenaBounds) {
    if (this.state === 'pending') return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(arenaBounds.left, arenaBounds.top, arenaBounds.w, arenaBounds.h);
    ctx.clip();

    if (this.state === 'warn') {
      const t = this.agePhase;
      const blink = Math.sin(t * Math.PI * 10) > 0 ? 1 : 0.35;
      const warnWidth = Math.max(4, this.width * (1 - t * 0.72));

      // 반투명 흰 예고 띠 (실제 발사와 명확히 구분)
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = (0.12 + t * 0.24) * blink;
      ctx.lineWidth = warnWidth;
      ctx.beginPath();
      ctx.moveTo(this.x1, this.y1);
      ctx.lineTo(this.x2, this.y2);
      ctx.stroke();

      // 흰 점선 중심 예고선
      ctx.globalAlpha = 0.55 + t * 0.45;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -t * 140;
      ctx.beginPath();
      ctx.moveTo(this.x1, this.y1);
      ctx.lineTo(this.x2, this.y2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (this.state === 'active') {
      const pulse = 1 + Math.sin(this.activeProgress * Math.PI * 6) * 0.08;
      const outerW = this.width * pulse;

      // 검은 대비 아웃라인 후 순백 빔 발사 (그리드 위에서도 강렬하게 분리!)
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = outerW + 6;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(this.x1, this.y1);
      ctx.lineTo(this.x2, this.y2);
      ctx.stroke();

      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 24;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = outerW;
      ctx.beginPath();
      ctx.moveTo(this.x1, this.y1);
      ctx.lineTo(this.x2, this.y2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (this.state === 'fade') {
      const a = Math.max(0, 1 - this.activeProgress);
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = this.width * a;
      ctx.beginPath();
      ctx.moveTo(this.x1, this.y1);
      ctx.lineTo(this.x2, this.y2);
      ctx.stroke();
    }

    ctx.restore();

    if (this.state === 'warn') {
      this.#drawEdgeMarkers(ctx, arenaBounds);
    }
  }

  #drawEdgeMarkers(ctx, b) {
    const ux = Math.cos(this.angle);
    const uy = Math.sin(this.angle);
    const ts = [];
    if (Math.abs(ux) > 0.001) {
      ts.push((b.left - this.cx) / ux, (b.right - this.cx) / ux);
    }
    if (Math.abs(uy) > 0.001) {
      ts.push((b.top - this.cy) / uy, (b.bottom - this.cy) / uy);
    }
    ctx.save();
    const scale = 1 + (1 - this.agePhase) * 0.35;
    for (const t of ts) {
      const x = this.cx + ux * t;
      const y = this.cy + uy * t;
      if (x < b.left - 2 || x > b.right + 2 || y < b.top - 2 || y > b.bottom + 2) continue;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.rect(x - 6 * scale, y - 6 * scale, 12 * scale, 12 * scale);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  isDead() {
    return this.state === 'dead';
  }
}

registerPattern({
  id: 'laserLine',
  name: '비트 레이저',
  description: '예고선 표시 후 네모칸 행/열/대각선에 맞춰 발사되는 순백 레이저',
  spawn(ctx, params = {}) {
    const b = ctx.arena.getPlayBounds();
    const { cw, ch } = ctx.arena.getCellSize(b);
    const orientation = params.orientation || 'h';
    const warnBeats = params.warnBeats ?? 2;
    const activeBeats = params.activeBeats ?? 0.45;
    const defaultW = orientation === 'h' ? ch * 0.66 : (orientation === 'v' ? cw * 0.66 : Math.min(cw, ch) * 0.58);
    const width = params.width ?? defaultW;

    let cx = b.cx;
    let cy = b.cy;
    let angle = 0;

    if (orientation === 'h') {
      angle = 0;
      let row;
      if (typeof params.row === 'number') {
        row = Math.max(0, Math.min(b.rows - 1, params.row));
      } else if (params.pos === 'player') {
        row = ctx.player.row;
      } else if (typeof params.pos === 'number') {
        row = Math.max(0, Math.min(b.rows - 1, Math.floor(params.pos * b.rows)));
      } else {
        row = Math.floor(Math.random() * b.rows);
      }
      // 가불기 방지: 다른 레이저/스윕과 겹쳐 마지막 1칸까지 막으면 안전한 행으로 자동 보정
      const safeRow = pickSafeLaserRowOrCol({
        arena: ctx.arena,
        existingHazards: ctx.hazards || [],
        orientation: 'h',
        preferredIndex: row,
        fireBeat: ctx.beat + warnBeats,
        endBeat: ctx.beat + warnBeats + activeBeats,
        width,
        hitRadius: ctx.player.hitRadius,
      });
      if (safeRow === null) return;
      row = safeRow;
      cy = ctx.arena.getCellCenter(0, row, b).y;
    } else if (orientation === 'v') {
      angle = Math.PI / 2;
      let col;
      if (typeof params.col === 'number') {
        col = Math.max(0, Math.min(b.cols - 1, params.col));
      } else if (params.pos === 'player') {
        col = ctx.player.col;
      } else if (typeof params.pos === 'number') {
        col = Math.max(0, Math.min(b.cols - 1, Math.floor(params.pos * b.cols)));
      } else {
        col = Math.floor(Math.random() * b.cols);
      }
      const safeCol = pickSafeLaserRowOrCol({
        arena: ctx.arena,
        existingHazards: ctx.hazards || [],
        orientation: 'v',
        preferredIndex: col,
        fireBeat: ctx.beat + warnBeats,
        endBeat: ctx.beat + warnBeats + activeBeats,
        width,
        hitRadius: ctx.player.hitRadius,
      });
      if (safeCol === null) return;
      col = safeCol;
      cx = ctx.arena.getCellCenter(col, 0, b).x;
    } else if (orientation === 'diag') {
      angle = params.angle ?? (Math.random() < 0.5 ? Math.PI / 4 : -Math.PI / 4);
      cx = b.cx + (params.offsetX || 0);
      cy = b.cy + (params.offsetY || 0);
    } else if (orientation === 'aim') {
      const originX = params.originX ?? b.cx;
      const originY = params.originY ?? b.top;
      cx = ctx.player.x;
      cy = ctx.player.y;
      angle = Math.atan2(ctx.player.y - originY, ctx.player.x - originX);
    }

    const halfLen = Math.hypot(b.w, b.h);
    const candidateHazard = new LaserHazard({
      cx,
      cy,
      angle,
      halfLen,
      width,
      spawnBeat: ctx.beat,
      warnBeats,
      revealBeats: params.revealBeats,
      activeBeats,
    });

    // 대각선/조준 레이저도 최종 2칸 이상 안전한지 확인 (가불기 원천 차단)
    if (orientation === 'diag' || orientation === 'aim') {
      const safe = evaluateSafeCells({
        arena: ctx.arena,
        existingHazards: ctx.hazards || [],
        candidate: { blocksCell: (c, r, center) => candidateHazard.blocksCell(c, r, center) },
        tStart: candidateHazard.fireBeat - 0.2,
        tEnd: candidateHazard.endBeat + 0.2,
      });
      if (safe.length < 2) return;
    }

    ctx.playWarning();
    ctx.addHazard(candidateHazard);
  },
});

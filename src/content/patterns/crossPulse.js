import { registerPattern } from '../../engine/patternRegistry.js';
import { evaluateSafeCells } from '../../core/safetySolver.js';

class CrossPulseHazard {
  constructor(cfg) {
    this.col = cfg.col;
    this.row = cfg.row;
    this.spawnBeat = cfg.spawnBeat;
    this.fireBeat = cfg.spawnBeat + cfg.warnBeats;
    this.endBeat = this.fireBeat + cfg.activeBeats;
    this.fadeOutBeats = 0.26;

    this.state = 'warn';
    this.agePhase = 0;
    this.activeProgress = 0;
    this.fired = false;
    this.grazed = false;
  }

  getDangerWindow() {
    if (this.state === 'fade' || this.state === 'dead') return null;
    return { startBeat: this.fireBeat, endBeat: this.endBeat };
  }

  blocksCell(col, row) {
    return col === this.col || row === this.row;
  }

  update(_dt, exactBeat, ctx) {
    if (exactBeat < this.fireBeat) {
      this.state = 'warn';
      const totalWarn = Math.max(0.01, this.fireBeat - this.spawnBeat);
      this.agePhase = Math.max(0, Math.min(1, (exactBeat - this.spawnBeat) / totalWarn));
    } else if (exactBeat < this.endBeat) {
      if (!this.fired) {
        this.fired = true;
        if (ctx.onCrossFire) ctx.onCrossFire(this);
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

  checkPlayer(player, arena) {
    if (this.state !== 'active') return { hit: false, graze: false };
    const b = arena.getPlayBounds();
    const { cw, ch } = arena.getCellSize(b);
    const center = arena.getCellCenter(this.col, this.row, b);

    const hitRow = Math.abs(player.y - center.y) <= ch * 0.33 + player.hitRadius;
    const hitCol = Math.abs(player.x - center.x) <= cw * 0.33 + player.hitRadius;
    if (hitRow || hitCol) {
      return { hit: true, graze: false };
    }
    if (!this.grazed) {
      const grazeRow = Math.abs(player.y - center.y) <= ch * 0.33 + player.grazeRadius;
      const grazeCol = Math.abs(player.x - center.x) <= cw * 0.33 + player.grazeRadius;
      if (grazeRow || grazeCol) {
        this.grazed = true;
        return { hit: false, graze: true };
      }
    }
    return { hit: false, graze: false };
  }

  draw(ctx, arenaBounds) {
    const cw = arenaBounds.w / arenaBounds.cols;
    const ch = arenaBounds.h / arenaBounds.rows;
    const cx = arenaBounds.left + (this.col + 0.5) * cw;
    const cy = arenaBounds.top + (this.row + 0.5) * ch;
    const beamH = ch * 0.64;
    const beamW = cw * 0.64;

    ctx.save();
    ctx.beginPath();
    ctx.rect(arenaBounds.left, arenaBounds.top, arenaBounds.w, arenaBounds.h);
    ctx.clip();

    if (this.state === 'warn') {
      const t = this.agePhase;
      const blink = Math.sin(t * Math.PI * 10) > 0 ? 1 : 0.38;

      // 가로/세로 예고 띠
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.09 + t * 0.18) * blink})`;
      ctx.fillRect(arenaBounds.left, cy - beamH / 2, arenaBounds.w, beamH);
      ctx.fillRect(cx - beamW / 2, arenaBounds.top, beamW, arenaBounds.h);

      // 십자 점선 가이드
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.55 + t * 0.45;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -t * 120;
      ctx.beginPath();
      ctx.moveTo(arenaBounds.left, cy);
      ctx.lineTo(arenaBounds.right, cy);
      ctx.moveTo(cx, arenaBounds.top);
      ctx.lineTo(cx, arenaBounds.bottom);
      ctx.stroke();
      ctx.setLineDash([]);

      // 중심 조준 레티클
      const rr = Math.min(cw, ch) * (0.48 - t * 0.2);
      ctx.globalAlpha = 0.75 + t * 0.25;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.state === 'active') {
      const p = 1 + Math.sin(this.activeProgress * Math.PI * 5) * 0.05;
      const ah = beamH * p;
      const aw = beamW * p;

      // 검은 대비 아웃라인
      ctx.fillStyle = '#000000';
      ctx.fillRect(arenaBounds.left, cy - ah / 2 - 3, arenaBounds.w, ah + 6);
      ctx.fillRect(cx - aw / 2 - 3, arenaBounds.top, aw + 6, arenaBounds.h);

      // 순백 십자 폭발
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(arenaBounds.left, cy - ah / 2, arenaBounds.w, ah);
      ctx.fillRect(cx - aw / 2, arenaBounds.top, aw, arenaBounds.h);
      ctx.shadowBlur = 0;

      // 중심 충격 사각형
      const shock = Math.min(cw, ch) * (0.45 + this.activeProgress * 0.95);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = Math.max(0, 1 - this.activeProgress);
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - shock / 2, cy - shock / 2, shock, shock);
    } else if (this.state === 'fade') {
      const a = Math.max(0, 1 - this.activeProgress);
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(arenaBounds.left, cy - (beamH * a) / 2, arenaBounds.w, beamH * a);
      ctx.fillRect(cx - (beamW * a) / 2, arenaBounds.top, beamW * a, arenaBounds.h);
    }

    ctx.restore();
  }

  isDead() {
    return this.state === 'dead';
  }
}

registerPattern({
  id: 'crossPulse',
  name: '십자 파동',
  description: '기준 칸을 중심으로 + 모양이 예고 후 박자에 맞춰 폭발하는 순백 파동',
  spawn(ctx, params = {}) {
    const b = ctx.arena.getPlayBounds();
    const warnBeats = params.warnBeats ?? 2.0;
    const activeBeats = params.activeBeats ?? 0.42;

    const col = params.col === 'player' || params.target === 'player'
      ? ctx.player.col
      : (typeof params.col === 'number' ? Math.max(0, Math.min(b.cols - 1, params.col)) : Math.floor(b.cols / 2));
    const row = params.row === 'player' || params.target === 'player'
      ? ctx.player.row
      : (typeof params.row === 'number' ? Math.max(0, Math.min(b.rows - 1, params.row)) : Math.floor(b.rows / 2));

    const fireBeat = ctx.beat + warnBeats;
    const endBeat = fireBeat + activeBeats;

    const safe = evaluateSafeCells({
      arena: ctx.arena,
      existingHazards: ctx.hazards || [],
      candidate: { blocksCell: (c, r) => c === col || r === row },
      tStart: fireBeat - 0.2,
      tEnd: endBeat + 0.2,
    });
    if (safe.length < 2) return;

    ctx.playWarning();
    ctx.addHazard(new CrossPulseHazard({
      col,
      row,
      spawnBeat: ctx.beat,
      warnBeats,
      activeBeats,
    }));
  },
});

import { registerPattern } from '../../engine/patternRegistry.js';
import { evaluateSafeCells } from '../../core/safetySolver.js';

class TileBombHazard {
  constructor(cfg) {
    this.cells = cfg.cells; // Array<{ col, row }>
    this.spawnBeat = cfg.spawnBeat;
    this.fireBeat = cfg.spawnBeat + cfg.warnBeats;
    this.endBeat = this.fireBeat + cfg.activeBeats;
    this.fadeOutBeats = 0.25;

    this.state = 'warn';
    this.agePhase = 0;
    this.activeProgress = 0;
    this.fired = false;
    this.grazedSet = new Set();
  }

  getDangerWindow() {
    if (this.state === 'fade' || this.state === 'dead') return null;
    return { startBeat: this.fireBeat, endBeat: this.endBeat };
  }

  blocksCell(col, row) {
    return this.cells.some((c) => c.col === col && c.row === row);
  }

  update(_dt, exactBeat, ctx) {
    if (exactBeat < this.fireBeat) {
      this.state = 'warn';
      const totalWarn = Math.max(0.01, this.fireBeat - this.spawnBeat);
      this.agePhase = Math.max(0, Math.min(1, (exactBeat - this.spawnBeat) / totalWarn));
    } else if (exactBeat < this.endBeat) {
      if (!this.fired) {
        this.fired = true;
        if (ctx.onBombFire) ctx.onBombFire(this);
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
    const pad = 6; // 옆 칸 모서리 억까 방지 여유

    let grazed = false;
    for (const c of this.cells) {
      const center = arena.getCellCenter(c.col, c.row, b);
      const halfW = cw * 0.5 - pad;
      const halfH = ch * 0.5 - pad;
      const dx = Math.abs(player.x - center.x);
      const dy = Math.abs(player.y - center.y);
      if (dx <= halfW + player.hitRadius * 0.4 && dy <= halfH + player.hitRadius * 0.4) {
        return { hit: true, graze: false };
      }
      const key = `${c.col},${c.row}`;
      if (!this.grazedSet.has(key) && dx <= halfW + 18 && dy <= halfH + 18) {
        this.grazedSet.add(key);
        grazed = true;
      }
    }
    return { hit: false, graze: grazed };
  }

  draw(ctx, arenaBounds) {
    const cw = arenaBounds.w / arenaBounds.cols;
    const ch = arenaBounds.h / arenaBounds.rows;
    const inset = 6;

    ctx.save();
    for (const c of this.cells) {
      const x = arenaBounds.left + c.col * cw + inset;
      const y = arenaBounds.top + c.row * ch + inset;
      const w = cw - inset * 2;
      const h = ch - inset * 2;
      const cx = x + w / 2;
      const cy = y + h / 2;

      if (this.state === 'warn') {
        const t = this.agePhase;
        const blink = Math.sin(t * Math.PI * 10) > 0 ? 1 : 0.4;

        // 내부 채워지는 예고 면적
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.08 + t * 0.22) * blink})`;
        ctx.fillRect(x, y, w, h);

        // 안으로 수축하는 흰 타이밍 사각형
        const shrink = 1 - t * 0.85;
        const sw = w * shrink;
        const sh = h * shrink;
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = 0.5 + t * 0.5;
        ctx.lineWidth = t > 0.7 ? 2.8 : 1.8;
        ctx.strokeRect(cx - sw / 2, cy - sh / 2, sw, sh);

        // 선명한 X 표시 (빈 칸과 즉시 구분)
        const arm = Math.min(w, h) * (0.24 + t * 0.14);
        ctx.globalAlpha = (0.55 + t * 0.45) * blink;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx - arm, cy - arm);
        ctx.lineTo(cx + arm, cy + arm);
        ctx.moveTo(cx + arm, cy - arm);
        ctx.lineTo(cx - arm, cy + arm);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (this.state === 'active') {
        // 순백 폭발 채움 + 검은 대비 테두리
        const pop = 1 + Math.sin(this.activeProgress * Math.PI) * 0.04;
        const pw = w * pop;
        const ph = h * pop;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - pw / 2, cy - ph / 2, pw, ph);
        ctx.shadowBlur = 0;

        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3;
        ctx.strokeRect(cx - pw / 2 + 2, cy - ph / 2 + 2, pw - 4, ph - 4);
      } else if (this.state === 'fade') {
        const a = Math.max(0, 1 - this.activeProgress);
        const fw = w * a;
        const fh = h * a;
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - fw / 2, cy - fh / 2, fw, fh);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  isDead() {
    return this.state === 'dead';
  }
}

function buildShapeCells(shape, cols, rows, params) {
  const cells = [];
  if (shape === 'custom' && Array.isArray(params.cells)) {
    for (const pair of params.cells) {
      const col = Number(pair[0]);
      const row = Number(pair[1]);
      if (col >= 0 && col < cols && row >= 0 && row < rows) {
        cells.push({ col, row });
      }
    }
    return cells;
  }
  if (shape === 'checkerEven' || shape === 'checkerOdd') {
    const parity = shape === 'checkerEven' ? 0 : 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((c + r) % 2 === parity) cells.push({ col: c, row: r });
      }
    }
    return cells;
  }
  if (shape === 'border') {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
          cells.push({ col: c, row: r });
        }
      }
    }
    return cells;
  }
  if (shape === 'center3x3') {
    const midC = Math.floor(cols / 2);
    const midR = Math.floor(rows / 2);
    for (let r = midR - 1; r <= midR + 1; r++) {
      for (let c = midC - 1; c <= midC + 1; c++) {
        if (r >= 0 && r < rows && c >= 0 && c < cols) cells.push({ col: c, row: r });
      }
    }
    return cells;
  }
  if (shape === 'corners') {
    return [
      { col: 0, row: 0 },
      { col: cols - 1, row: 0 },
      { col: 0, row: rows - 1 },
      { col: cols - 1, row: rows - 1 },
    ];
  }
  // randomSingle
  const count = Math.min(cols * rows - 2, params.count ?? 6);
  const pool = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) pool.push({ col: c, row: r });
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

registerPattern({
  id: 'tileBomb',
  name: '칸 폭탄',
  description: '체스판/테두리/중앙/랜덤 정사각형 칸이 예고 후 박자에 맞춰 폭발',
  spawn(ctx, params = {}) {
    const b = ctx.arena.getPlayBounds();
    const shape = params.shape || 'checkerEven';
    const warnBeats = params.warnBeats ?? 2.0;
    const activeBeats = params.activeBeats ?? 0.42;
    const cells = buildShapeCells(shape, b.cols, b.rows, params);
    if (cells.length === 0) return;

    const fireBeat = ctx.beat + warnBeats;
    const endBeat = fireBeat + activeBeats;

    // 가불기 방지: 기존 공격과 겹쳐 안전 칸이 2개 미만이면 발사 생략
    const candidate = {
      blocksCell: (c, r) => cells.some((t) => t.col === c && t.row === r),
    };
    const safe = evaluateSafeCells({
      arena: ctx.arena,
      existingHazards: ctx.hazards || [],
      candidate,
      tStart: fireBeat - 0.2,
      tEnd: endBeat + 0.2,
    });
    if (safe.length < 2) return;

    ctx.playWarning();
    ctx.addHazard(new TileBombHazard({
      cells,
      spawnBeat: ctx.beat,
      warnBeats,
      activeBeats,
    }));
  },
});

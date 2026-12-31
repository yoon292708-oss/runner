import { registerPattern } from '../../engine/patternRegistry.js';
import { pickSafeSweepGap } from '../../core/safetySolver.js';

/**
 * 발사 전 테두리 바깥에 생성되어 박자에 맞춰 충전 → 발사 → 반동 소멸하는 포탑 오브.
 * 공격이 갑자기 튀어나오지 않고 '어디서, 언제, 어느 방향으로' 날아올지 명확히 보여준다.
 */
class EmitterOrb {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.angle = cfg.angle;
    this.radius = cfg.radius || 16;
    this.spawnBeat = cfg.spawnBeat;
    this.fireBeat = cfg.spawnBeat + cfg.warnBeats;
    this.lingerSec = 0.34;
    this.postFireSec = 0;
    this.fired = false;
    this.warnPhase = 0;
    this.recoil = 0;
    this.state = 'warn'; // warn | linger | dead
  }

  update(dt, exactBeat) {
    if (exactBeat < this.fireBeat) {
      this.state = 'warn';
      const totalWarn = Math.max(0.01, this.fireBeat - this.spawnBeat);
      this.warnPhase = Math.max(0, Math.min(1, (exactBeat - this.spawnBeat) / totalWarn));
      return;
    }
    if (!this.fired) {
      this.fired = true;
      this.recoil = 1;
    }
    this.state = 'linger';
    this.postFireSec += dt;
    this.recoil = Math.max(0, this.recoil - dt * 5.5);
    if (this.postFireSec >= this.lingerSec) {
      this.state = 'dead';
    }
  }

  checkPlayer() {
    return { hit: false, graze: false };
  }

  draw(ctx, arenaBounds) {
    ctx.save();
    const fade = this.state === 'linger' ? Math.max(0, 1 - this.postFireSec / this.lingerSec) : 1;
    const appear = this.state === 'warn' ? Math.min(1, this.warnPhase * 3.5) : 1;
    const scale = appear * (this.state === 'linger' ? 0.8 + fade * 0.35 : 1);

    // 1) 예고 단계: 칸을 가로지르는 얇은 흰 점선 궤적 (어느 줄로 올지 즉시 인지)
    if (this.state === 'warn') {
      const t = this.warnPhase;
      const lineLen = Math.hypot(arenaBounds.w, arenaBounds.h) * 0.92;
      ctx.save();
      ctx.beginPath();
      ctx.rect(arenaBounds.left, arenaBounds.top, arenaBounds.w, arenaBounds.h);
      ctx.clip();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.14 + t * 0.24;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 10]);
      ctx.lineDashOffset = -t * 95;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.x + Math.cos(this.angle) * lineLen, this.y + Math.sin(this.angle) * lineLen);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2) 발사체 옆 포탑 구체 (배경 바깥 여백에 선명하게 표시)
    const recoilOffset = -this.recoil * 10;
    const ox = this.x + Math.cos(this.angle) * recoilOffset;
    const oy = this.y + Math.sin(this.angle) * recoilOffset;

    ctx.translate(ox, oy);
    ctx.rotate(this.angle);
    ctx.globalAlpha = fade;

    // 충전 중 줄어드는 타이밍 링 (정확히 0이 되는 순간 발사!)
    if (this.state === 'warn') {
      const ringR = this.radius * (2.35 - this.warnPhase * 1.25);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.3 + this.warnPhase * 0.65;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = fade;
    }

    // 발사 직후 퍼지는 반동 링
    if (this.state === 'linger') {
      const blastR = this.radius * (1.1 + (1 - fade) * 1.45);
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = fade * 0.75;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = fade;
    }

    // 방향 주둥이(포신)
    const barrelLen = this.radius * 0.95 * scale;
    const barrelW = this.radius * 0.56 * scale;
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.fillRect(0, -barrelW / 2, barrelLen + 4, barrelW);
    ctx.strokeRect(0, -barrelW / 2, barrelLen + 4, barrelW);

    // 외곽 흰 링 + 내부 검은 몸체
    const r = this.radius * scale;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = this.state === 'warn' ? 6 + this.warnPhase * 14 : 18 * fade;
    ctx.fillStyle = '#000000';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    // 안쪽 충전 코어 (발사 직전 꽉 차며 순백으로 빛남!)
    const coreRatio = this.state === 'warn' ? 0.22 + this.warnPhase * 0.62 : 0.84 * fade;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r * coreRatio), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  isDead() {
    return this.state === 'dead';
  }
}

class BeatOrbHazard {
  constructor(cfg) {
    this.startX = cfg.x;
    this.startY = cfg.y;
    this.x = cfg.x;
    this.y = cfg.y;
    this.vx = Math.cos(cfg.angle) * cfg.speed;
    this.vy = Math.sin(cfg.angle) * cfg.speed;
    this.angle = cfg.angle;
    this.radius = cfg.radius || 11;

    this.spawnBeat = cfg.spawnBeat;
    this.fireBeat = cfg.spawnBeat + cfg.warnBeats;
    this.travelBeats = cfg.travelBeats ?? 2.2;
    this.laneAxis = cfg.laneAxis || null;   // 'row' | 'col' (edgeSweep 가불기 검사용)
    this.laneIndex = typeof cfg.laneIndex === 'number' ? cfg.laneIndex : null;
    this.lifeAfterFire = 0;
    this.maxLife = cfg.maxLife || 5.0;

    this.state = 'warn';
    this.grazed = false;
    this.beatPhase = 0;
    this.launched = false;
  }

  update(dt, exactBeat, ctx) {
    this.beatPhase = exactBeat - Math.floor(exactBeat);

    if (exactBeat < this.fireBeat) {
      this.state = 'warn';
      return;
    }

    if (!this.launched) {
      this.launched = true;
      ctx.onOrbLaunch(this);
    }

    this.state = 'active';
    this.lifeAfterFire += dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    const b = ctx.arena.getPlayBounds();
    const margin = 120;
    if (
      this.lifeAfterFire > this.maxLife ||
      this.x < b.left - margin ||
      this.x > b.right + margin ||
      this.y < b.top - margin ||
      this.y > b.bottom + margin
    ) {
      this.state = 'dead';
    }
  }

  getDangerWindow() {
    if (this.laneAxis === null || this.laneIndex === null || this.state === 'dead') return null;
    return { startBeat: this.fireBeat, endBeat: this.fireBeat + this.travelBeats };
  }

  blocksCell(col, row) {
    if (this.laneAxis === 'row') return row === this.laneIndex;
    if (this.laneAxis === 'col') return col === this.laneIndex;
    return false;
  }

  checkPlayer(player) {
    if (this.state !== 'active') return { hit: false, graze: false };
    const d = Math.hypot(player.x - this.x, player.y - this.y);
    if (d <= this.radius * 0.85 + player.hitRadius) {
      return { hit: true, graze: false };
    }
    if (!this.grazed && d <= this.radius + player.grazeRadius) {
      this.grazed = true;
      return { hit: false, graze: true };
    }
    return { hit: false, graze: false };
  }

  draw(ctx, arenaBounds) {
    if (this.state !== 'active') return;

    ctx.save();
    ctx.beginPath();
    ctx.rect(arenaBounds.left - 44, arenaBounds.top - 44, arenaBounds.w + 88, arenaBounds.h + 88);
    ctx.clip();

    const pulse = 1 + (1 - this.beatPhase) * 0.2;
    const r = this.radius * pulse;

    const len = 24;
    const tx = this.x - Math.cos(this.angle) * len;
    const ty = this.y - Math.sin(this.angle) * len;
    const grad = ctx.createLinearGradient(this.x, this.y, tx, ty);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = r * 1.15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(this.x, this.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();

    ctx.restore();
  }

  isDead() {
    return this.state === 'dead';
  }
}

function getLaneEdgePoint(arena, b, side, laneIndex, pad = 32) {
  if (side === 'top' || side === 'bottom') {
    const col = Math.max(0, Math.min(b.cols - 1, laneIndex));
    const c = arena.getCellCenter(col, 0, b);
    return side === 'top'
      ? { x: c.x, y: b.top - pad, angle: Math.PI / 2 }
      : { x: c.x, y: b.bottom + pad, angle: -Math.PI / 2 };
  }
  const row = Math.max(0, Math.min(b.rows - 1, laneIndex));
  const c = arena.getCellCenter(0, row, b);
  return side === 'left'
    ? { x: b.left - pad, y: c.y, angle: 0 }
    : { x: b.right + pad, y: c.y, angle: Math.PI };
}

function addEmitterAndOrb(ctx, cfg) {
  // 포탑 구체를 먼저 추가해 발사 전 충전 링·궤적이 확실히 보이고, 거기서 오브가 발사된다.
  ctx.addHazard(new EmitterOrb({
    x: cfg.x,
    y: cfg.y,
    angle: cfg.angle,
    radius: Math.max(14, Math.min(22, cfg.radius * 1.15)),
    spawnBeat: cfg.spawnBeat,
    warnBeats: cfg.warnBeats,
  }));
  ctx.addHazard(new BeatOrbHazard(cfg));
}

registerPattern({
  id: 'beatOrb',
  name: '비트 오브',
  description: '바깥쪽 포탑 구체에서 충전 후 상하좌우 직선 레인으로 발사되는 순백 오브 탄막',
  spawn(ctx, params = {}) {
    const b = ctx.arena.getPlayBounds();
    const { cw, ch } = ctx.arena.getCellSize(b);
    const mode = params.mode || 'edgeSweep';
    const warnBeats = params.warnBeats ?? 2.0;
    const baseSpeed = params.speed ?? 245;
    const sides = ['top', 'bottom', 'left', 'right'];
    const side = params.side === 'random' || !params.side
      ? sides[Math.floor(Math.random() * sides.length)]
      : params.side;

    // 가로/세로 폭에 맞춰 횡단 시간이 지나치게 빨라지지 않도록 균형 스케일링
    const axisSpan = (side === 'left' || side === 'right') ? b.w : b.h;
    const speed = baseSpeed * Math.max(1, axisSpan / 430);
    const radius = params.radius ?? Math.max(11, Math.min(22, Math.min(cw, ch) * 0.135));
    const emitterPad = Math.max(26, Math.min(38, Math.min(cw, ch) * 0.24));

    ctx.playWarning();

    if (mode === 'edgeSweep') {
      const isVerticalMove = side === 'top' || side === 'bottom';
      const totalLanes = isVerticalMove ? b.cols : b.rows;
      const secPerBeat = ctx.secPerBeat || 0.5;
      const travelBeats = Math.max(1.2, ((isVerticalMove ? b.h : b.w) + emitterPad * 2) / speed / secPerBeat);
      const fireBeat = ctx.beat + warnBeats;

      // 가불기 방지: 기존 레이저/스윕과 겹치지 않는 가장 안전한 통로를 자동 선택
      const gapIndex = typeof params.gapIndex === 'number'
        ? params.gapIndex
        : pickSafeSweepGap({
            arena: ctx.arena,
            existingHazards: ctx.hazards || [],
            side,
            fireBeat,
            travelBeats,
          });

      for (let i = 0; i < totalLanes; i++) {
        if (i === gapIndex) continue;
        const p = getLaneEdgePoint(ctx.arena, b, side, i, emitterPad);
        addEmitterAndOrb(ctx, {
          x: p.x,
          y: p.y,
          angle: p.angle,
          speed,
          radius,
          spawnBeat: ctx.beat,
          warnBeats,
          travelBeats,
          laneAxis: isVerticalMove ? 'col' : 'row',
          laneIndex: i,
        });
      }
      return;
    }

    if (mode === 'lane') {
      // 고정 행/열 레인 1발 직선 발사 (암기용 결정론적 패턴)
      const isVerticalMove = side === 'top' || side === 'bottom';
      const totalLanes = isVerticalMove ? b.cols : b.rows;
      const laneIdx = Math.max(0, Math.min(totalLanes - 1, Number(params.lane ?? Math.floor(totalLanes / 2))));
      const origin = getLaneEdgePoint(ctx.arena, b, side, laneIdx, emitterPad);
      const secPerBeat = ctx.secPerBeat || 0.5;
      const travelBeats = Math.max(1.2, ((isVerticalMove ? b.h : b.w) + emitterPad * 2) / speed / secPerBeat);

      addEmitterAndOrb(ctx, {
        x: origin.x,
        y: origin.y,
        angle: origin.angle,
        speed,
        radius,
        spawnBeat: ctx.beat,
        warnBeats,
        travelBeats,
        laneAxis: isVerticalMove ? 'col' : 'row',
        laneIndex: laneIdx,
      });
      return;
    }

    if (mode === 'aimed') {
      // 대각선 탄막 제거: 플레이어가 있는 행/열 레인에 수직·수평 직선으로만 발사한다.
      const isVerticalMove = side === 'top' || side === 'bottom';
      const laneIdx = isVerticalMove ? ctx.player.col : ctx.player.row;
      const origin = getLaneEdgePoint(ctx.arena, b, side, laneIdx, emitterPad);
      const secPerBeat = ctx.secPerBeat || 0.5;
      const travelBeats = Math.max(1.2, ((isVerticalMove ? b.h : b.w) + emitterPad * 2) / speed / secPerBeat);

      addEmitterAndOrb(ctx, {
        x: origin.x,
        y: origin.y,
        angle: origin.angle,
        speed,
        radius,
        spawnBeat: ctx.beat,
        warnBeats,
        travelBeats,
        laneAxis: isVerticalMove ? 'col' : 'row',
        laneIndex: laneIdx,
      });
      return;
    }

    if (mode === 'burst') {
      // 대각선 부채꼴 대신 가로/세로 직선 레인 동시 발사 (최소 1칸 안전 통로 보장)
      const isVerticalMove = side === 'top' || side === 'bottom';
      const totalLanes = isVerticalMove ? b.cols : b.rows;
      const secPerBeat = ctx.secPerBeat || 0.5;
      const travelBeats = Math.max(1.2, ((isVerticalMove ? b.h : b.w) + emitterPad * 2) / speed / secPerBeat);
      const fireBeat = ctx.beat + warnBeats;
      const gapIndex = pickSafeSweepGap({
        arena: ctx.arena,
        existingHazards: ctx.hazards || [],
        side,
        fireBeat,
        travelBeats,
      });
      for (let i = 0; i < totalLanes; i++) {
        if (i === gapIndex) continue;
        const p = getLaneEdgePoint(ctx.arena, b, side, i, emitterPad);
        addEmitterAndOrb(ctx, {
          x: p.x,
          y: p.y,
          angle: p.angle,
          speed,
          radius,
          spawnBeat: ctx.beat,
          warnBeats,
          travelBeats,
          laneAxis: isVerticalMove ? 'col' : 'row',
          laneIndex: i,
        });
      }
    }
  },
});

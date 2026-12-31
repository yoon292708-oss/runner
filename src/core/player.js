/**
 * 그리드 스텝 방식 플레이어 코어 (전체화면 스케일 자동 대응 · 순백 모노크롬 테마).
 */
export class Player {
  constructor(col = 2, row = 2) {
    this.col = col;
    this.row = row;
    this.x = 640;
    this.y = 360;

    this.hitRadius = 8;
    this.visualRadius = 18;
    this.grazeRadius = 42;

    this.dashDuration = 0.14;
    this.dashCooldownMax = 0.48;
    this.dashIFrameBonus = 0.09;

    this.maxHp = 1; // 1방 즉사 모드
    this.hp = 1;
    this.invulnTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.lastMoveX = 0;
    this.lastMoveY = -1;
    this.perfectDashActive = false;

    this.charge = 0;
    this.godMode = false;

    this.trail = [];
    this.rotation = 0;
    this.pulse = 0;
    this.squashX = 1;
    this.squashY = 1;
  }

  #syncScale(cw, ch) {
    const minCell = Math.min(cw, ch);
    this.visualRadius = Math.max(13, Math.min(28, minCell * 0.165));
    this.hitRadius = Math.max(6, this.visualRadius * 0.36);
    this.grazeRadius = Math.max(28, minCell * 0.36);
  }

  reset(arena) {
    const b = arena.getPlayBounds();
    this.col = Math.floor(b.cols / 2);
    this.row = Math.floor(b.rows / 2);
    const c = arena.getCellCenter(this.col, this.row, b);
    this.#syncScale(c.cw, c.ch);
    this.x = c.x;
    this.y = c.y;

    this.hp = this.maxHp;
    this.invulnTimer = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.perfectDashActive = false;
    this.lastMoveX = 0;
    this.lastMoveY = -1;
    this.charge = 0;
    this.trail = [];
    this.pulse = 0;
    this.rotation = 0;
  }

  /** 키 1회 입력당 정확히 1칸 이동 */
  step(dx, dy, arena) {
    if (dx === 0 && dy === 0) return false;
    const b = arena.getPlayBounds();
    const nextCol = Math.max(0, Math.min(b.cols - 1, this.col + dx));
    const nextRow = Math.max(0, Math.min(b.rows - 1, this.row + dy));

    this.lastMoveX = Math.sign(dx);
    this.lastMoveY = Math.sign(dy);
    this.rotation = Math.atan2(dy, dx) + Math.PI / 2;

    if (nextCol === this.col && nextRow === this.row) {
      this.pulse = 0.45;
      return false;
    }

    this.trail.push({
      x: this.x,
      y: this.y,
      life: 0.18,
      maxLife: 0.18,
      rot: this.rotation,
    });

    this.col = nextCol;
    this.row = nextRow;
    this.pulse = 0.85;
    // 이동 방향으로 살짝 늘어났다 탄성 복귀 (쫀득한 손맛)
    this.squashX = 0.78;
    this.squashY = 1.28;
    return true;
  }

  isInvulnerable() {
    return this.godMode || this.invulnTimer > 0 || this.dashTimer > 0;
  }

  tryDash(beatPhase, arena, onDash) {
    if (this.dashCooldown > 0 || this.dashTimer > 0) return false;

    const beatDist = Math.min(beatPhase, 1 - beatPhase);
    const isPerfect = beatDist <= 0.15;

    const b = arena.getPlayBounds();
    const prevX = this.x;
    const prevY = this.y;

    const stepDist = isPerfect ? 2 : 1;
    this.col = Math.max(0, Math.min(b.cols - 1, this.col + this.lastMoveX * stepDist));
    this.row = Math.max(0, Math.min(b.rows - 1, this.row + this.lastMoveY * stepDist));

    this.trail.push({ x: prevX, y: prevY, life: 0.25, maxLife: 0.25, rot: this.rotation });

    this.dashTimer = this.dashDuration + (isPerfect ? 0.03 : 0);
    this.dashCooldown = isPerfect ? 0.32 : this.dashCooldownMax;
    this.invulnTimer = Math.max(this.invulnTimer, this.dashTimer + this.dashIFrameBonus);
    this.perfectDashActive = isPerfect;
    this.pulse = isPerfect ? 1.5 : 1.0;
    this.squashX = isPerfect ? 0.68 : 0.76;
    this.squashY = isPerfect ? 1.44 : 1.32;

    if (isPerfect) {
      this.addCharge(10);
    }

    if (onDash) onDash(isPerfect);
    return true;
  }

  addCharge(amount) {
    this.charge = Math.min(100, this.charge + amount);
  }

  damage(amount = 1) {
    if (this.isInvulnerable()) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 1.15;
    this.pulse = 1.4;
    return true;
  }

  update(dt, arena) {
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.pulse = Math.max(0, this.pulse - dt * 6);
    const recover = 1 - Math.exp(-18 * dt);
    this.squashX += (1 - this.squashX) * recover;
    this.squashY += (1 - this.squashY) * recover;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashTimer === 0) this.perfectDashActive = false;
    }

    const target = arena.getCellCenter(this.col, this.row);
    this.#syncScale(target.cw, target.ch);
    const snap = 1 - Math.exp(-32 * dt);
    this.x += (target.x - this.x) * snap;
    this.y += (target.y - this.y) * snap;

    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].life -= dt;
      if (this.trail[i].life <= 0) this.trail.splice(i, 1);
    }
  }

  draw(ctx, beatPhase = 0) {
    ctx.save();

    for (const t of this.trail) {
      const a = Math.max(0, t.life / t.maxLife) * 0.48;
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.rotate(t.rot);
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      this.#traceSquareCore(ctx, this.visualRadius * 0.9);
      ctx.stroke();
      ctx.restore();
    }

    if (this.invulnTimer > 0 && this.dashTimer <= 0 && !this.godMode) {
      if (Math.floor(this.invulnTimer * 18) % 2 === 0) {
        ctx.globalAlpha = 0.35;
      }
    }

    ctx.translate(this.x, this.y);

    // 그레이즈 링
    ctx.strokeStyle = this.godMode ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = this.godMode ? 1.8 : 1.1;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, this.grazeRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 대시 쿨다운 아크
    if (this.dashCooldown > 0) {
      const progress = 1 - this.dashCooldown / this.dashCooldownMax;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, this.visualRadius + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
    }

    // 순백 본체
    const beatBounce = (1 - beatPhase) * 0.12 + this.pulse * 0.2;
    const scale = 1 + beatBounce;
    ctx.rotate(this.rotation);
    ctx.scale(scale * (this.squashX || 1), scale * (this.squashY || 1));

    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = this.dashTimer > 0 ? 24 : 14 + this.pulse * 8;
    ctx.fillStyle = '#ffffff';
    this.#traceSquareCore(ctx, this.visualRadius);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // 중앙 대비 점
    const dotOuter = Math.max(4.8, this.visualRadius * 0.34);
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(0, 0, dotOuter, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, dotOuter * 0.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  #traceSquareCore(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 0.92, 0);
    ctx.lineTo(0, r * 0.92);
    ctx.lineTo(-r * 0.92, 0);
    ctx.closePath();
  }
}

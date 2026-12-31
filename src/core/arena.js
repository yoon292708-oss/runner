/**
 * 전체화면 5x5 그리드 아레나 컨트롤러.
 * 배경만 순흑(#000000)이고 프레임·내부 네모칸·코너 브래킷은 모두 순백(#ffffff)으로 렌더링한다.
 * 뷰포트 크기(vw, vh)에 맞춰 화면 전체를 가득 채운다.
 */
export class Arena {
  constructor(centerX = 640, centerY = 360, width = 1240, height = 680, cols = 5, rows = 5) {
    this.cols = cols;
    this.rows = rows;

    this.base = { cx: centerX, cy: centerY, w: width, h: height };
    this.current = { cx: centerX, cy: centerY, w: width, h: height };
    this.target = { cx: centerX, cy: centerY, w: width, h: height };
    this.margin = 18;
    this.targetMargin = 18;
    this.vw = width + this.margin * 2;
    this.vh = height + this.margin * 2;

    this.pulseEnergy = 0;
    this.shakeEnergy = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.borderFlash = 0;

    this.accent = '#ffffff';
    this.targetAccent = '#ffffff';
    this.fill = '#000000';
  }

  /** 전체 뷰포트 기준으로 여백을 두고 모든 칸이 정사각형이 되도록 중앙 배치한다 */
  setViewport(vw, vh, margin = this.targetMargin, snap = false) {
    this.vw = Math.max(320, vw);
    this.vh = Math.max(240, vh);
    this.targetMargin = margin;

    const computeSquareRect = (m) => {
      const padX = Math.max(48, this.vw * 0.06) + m * 0.5;
      const padY = Math.max(58, this.vh * 0.088) + m * 0.6;
      const maxW = Math.max(200, this.vw - padX * 2);
      const maxH = Math.max(200, this.vh - padY * 2);
      const cell = Math.max(36, Math.min(maxW / this.cols, maxH / this.rows));
      return {
        cx: this.vw / 2,
        cy: this.vh / 2 + 6,
        w: cell * this.cols,
        h: cell * this.rows,
      };
    };

    this.base = computeSquareRect(30);
    this.target = computeSquareRect(margin);

    if (snap) {
      this.current = { ...this.target };
      this.margin = margin;
    }
  }

  setTargetMargin(margin) {
    this.setViewport(this.vw, this.vh, margin, false);
  }

  setGrid(cols, rows) {
    this.cols = Math.max(2, cols);
    this.rows = Math.max(2, rows);
  }

  setTargetSize(w, h) {
    this.target.w = w;
    this.target.h = h;
  }

  resetSize() {
    this.setViewport(this.vw, this.vh, 18, false);
  }

  setAccent(hex) {
    this.targetAccent = hex || '#ffffff';
  }

  pulse(strength = 1) {
    this.pulseEnergy = Math.min(1.6, Math.max(this.pulseEnergy, strength));
  }

  flash(strength = 1) {
    this.borderFlash = Math.min(1.4, Math.max(this.borderFlash, strength));
  }

  shake(strength = 8) {
    this.shakeEnergy = Math.min(24, Math.max(this.shakeEnergy, strength));
  }

  update(dt) {
    const smooth = 1 - Math.exp(-10 * dt);
    this.current.cx += (this.target.cx - this.current.cx) * smooth;
    this.current.cy += (this.target.cy - this.current.cy) * smooth;
    this.current.w += (this.target.w - this.current.w) * smooth;
    this.current.h += (this.target.h - this.current.h) * smooth;
    this.margin += (this.targetMargin - this.margin) * smooth;
    this.accent = this.targetAccent;

    this.pulseEnergy = Math.max(0, this.pulseEnergy - dt * 4.2);
    this.borderFlash = Math.max(0, this.borderFlash - dt * 3.8);

    if (this.shakeEnergy > 0.1) {
      const angle = Math.random() * Math.PI * 2;
      this.shakeX = Math.cos(angle) * this.shakeEnergy;
      this.shakeY = Math.sin(angle) * this.shakeEnergy;
      this.shakeEnergy *= Math.exp(-14 * dt);
    } else {
      this.shakeEnergy = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  getBounds() {
    // 전체화면에서는 외곽으로 넘쳐 잘리지 않도록 펄스만 안쪽/외곽 얇게 표현
    const expand = this.pulseEnergy * 4;
    const w = Math.min(this.vw - 4, this.current.w + expand);
    const h = Math.min(this.vh - 4, this.current.h + expand);
    const cx = this.current.cx + this.shakeX * 0.6;
    const cy = this.current.cy + this.shakeY * 0.6;
    return {
      cx,
      cy,
      w,
      h,
      left: cx - w / 2,
      right: cx + w / 2,
      top: cy - h / 2,
      bottom: cy + h / 2,
      cols: this.cols,
      rows: this.rows,
    };
  }

  getPlayBounds() {
    return {
      cx: this.current.cx,
      cy: this.current.cy,
      w: this.current.w,
      h: this.current.h,
      left: this.current.cx - this.current.w / 2,
      right: this.current.cx + this.current.w / 2,
      top: this.current.cy - this.current.h / 2,
      bottom: this.current.cy + this.current.h / 2,
      cols: this.cols,
      rows: this.rows,
    };
  }

  getCellSize(bounds = this.getPlayBounds()) {
    return {
      cw: bounds.w / this.cols,
      ch: bounds.h / this.rows,
    };
  }

  getCellCenter(col, row, bounds = this.getPlayBounds()) {
    const cw = bounds.w / this.cols;
    const ch = bounds.h / this.rows;
    return {
      x: bounds.left + (col + 0.5) * cw,
      y: bounds.top + (row + 0.5) * ch,
      cw,
      ch,
    };
  }

  getCellFromPoint(x, y, bounds = this.getPlayBounds()) {
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
      return null;
    }
    const col = Math.floor(((x - bounds.left) / bounds.w) * this.cols);
    const row = Math.floor(((y - bounds.top) / bounds.h) * this.rows);
    return {
      col: Math.max(0, Math.min(this.cols - 1, col)),
      row: Math.max(0, Math.min(this.rows - 1, row)),
    };
  }

  draw(ctx, beatPhase = 0, isDrop = false, playerCell = null) {
    const b = this.getBounds();
    const cw = b.w / this.cols;
    const ch = b.h / this.rows;

    ctx.save();

    // 1) 내부 순흑 배경
    ctx.fillStyle = this.fill;
    ctx.fillRect(b.left, b.top, b.w, b.h);

    // 2) 전체화면 5x5 네모칸 렌더링 (전체 순백 라인 + 플레이어 위치 칸 강조)
    const lineAlpha = isDrop
      ? 0.62 + (1 - beatPhase) * 0.34
      : 0.44 + (1 - beatPhase) * 0.24;

    const gap = Math.max(4, Math.min(8, Math.min(cw, ch) * 0.045));
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cx = b.left + c * cw + gap / 2;
        const cy = b.top + r * ch + gap / 2;
        const sw = cw - gap;
        const sh = ch - gap;
        const isHere = playerCell && playerCell.col === c && playerCell.row === r;

        if (isHere) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
          ctx.fillRect(cx, cy, sw, sh);
        }

        ctx.strokeStyle = isHere
          ? '#ffffff'
          : `rgba(255, 255, 255, ${lineAlpha.toFixed(3)})`;
        ctx.lineWidth = isHere ? 2.6 : 1.5;
        ctx.strokeRect(cx, cy, sw, sh);
      }
    }

    // 3) 외곽 메인 프레임 (순백)
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = (isDrop ? 22 : 10) + this.pulseEnergy * 14 + this.borderFlash * 12;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = isDrop ? 5 : 4;
    ctx.strokeRect(b.left, b.top, b.w, b.h);
    ctx.shadowBlur = 0;

    // 4) 코너 브래킷 (프레임 모서리 바깥쪽에 여유 있게 배치)
    const arm = Math.min(34, 18 + Math.min(cw, ch) * 0.12 + this.pulseEnergy * 6);
    const pad = 9;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(b.left - pad, b.top - pad + arm);
    ctx.lineTo(b.left - pad, b.top - pad);
    ctx.lineTo(b.left - pad + arm, b.top - pad);

    ctx.moveTo(b.right + pad - arm, b.top - pad);
    ctx.lineTo(b.right + pad, b.top - pad);
    ctx.lineTo(b.right + pad, b.top - pad + arm);

    ctx.moveTo(b.right + pad, b.bottom + pad - arm);
    ctx.lineTo(b.right + pad, b.bottom + pad);
    ctx.lineTo(b.right + pad - arm, b.bottom + pad);

    ctx.moveTo(b.left - pad + arm, b.bottom + pad);
    ctx.lineTo(b.left - pad, b.bottom + pad);
    ctx.lineTo(b.left - pad, b.bottom + pad - arm);
    ctx.stroke();

    ctx.restore();
  }
}

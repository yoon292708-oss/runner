/**
 * 오리지널 순백/순흑 기하학 보스 엔티티 (5x5 그리드 좌우 여백 + 상단 크라운 프레이밍).
 * - 외부 이미지/저작권 걱정 0%의 100% 코드 벡터 보스
 * - 곡 구간(intro/verse/buildup/drop/glitch/finale/outro)에 따라 표정과 날개·오라 형태가 실시간 진화
 * - 플레이어 위치를 시선(동공)으로 추적하고, OVERDRIVE 반격(처형 비트) 피격 시 흔들리며 균열 연출
 */
export class BossEntity {
  constructor() {
    this.time = 0;
    this.phase = 'intro'; // intro | verse | buildup | drop | glitch | finale | outro | clear
    this.eyeX = 0;
    this.eyeY = 0;
    this.attackFlare = 0;
    this.hurtTimer = 0;
    this.recoilX = 0;
    this.recoilY = 0;
    this.crackCount = 0;
    this.glitchSeed = 0;
    this.shatterProgress = 0;
  }

  reset() {
    this.phase = 'intro';
    this.eyeX = 0;
    this.eyeY = 0;
    this.attackFlare = 0;
    this.hurtTimer = 0;
    this.recoilX = 0;
    this.recoilY = 0;
    this.crackCount = 0;
    this.shatterProgress = 0;
  }

  setPhase(name) {
    this.phase = name || 'intro';
  }

  triggerAttackFlare(strength = 0.8) {
    this.attackFlare = Math.min(1.4, Math.max(this.attackFlare, strength));
  }

  triggerHurt() {
    this.hurtTimer = 0.45;
    this.crackCount = Math.min(5, this.crackCount + 1);
    this.attackFlare = 1.2;
    this.recoilY = -18;
    this.recoilX = (Math.random() - 0.5) * 20;
  }

  update(dt, playerNormX = 0, playerNormY = 0, beatIndex = 0) {
    this.time += dt;
    this.attackFlare = Math.max(0, this.attackFlare - dt * 3.6);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.recoilX *= Math.exp(-10 * dt);
    this.recoilY *= Math.exp(-10 * dt);
    this.glitchSeed = beatIndex + Math.floor(this.time * 16);

    // 시선(동공)이 플레이어를 부드럽게 추적
    const smooth = 1 - Math.exp(-8 * dt);
    this.eyeX += (Math.max(-1, Math.min(1, playerNormX)) - this.eyeX) * smooth;
    this.eyeY += (Math.max(-1, Math.min(1, playerNormY)) - this.eyeY) * smooth;

    if (this.phase === 'clear' || this.phase === 'outro') {
      this.shatterProgress = Math.min(1, this.shatterProgress + dt * (this.phase === 'clear' ? 1.4 : 0.35));
    } else {
      this.shatterProgress = Math.max(0, this.shatterProgress - dt * 1.2);
    }
  }

  /**
   * 5x5 아레나 바깥쪽(좌/우 여백 + 상단 아치 + 은은한 배경 시길)에 보스를 그려
   * 플레이 판독성을 100% 지키면서도 거대한 보스전 압박감을 만든다.
   */
  draw(ctx, vw, vh, arenaBounds, beatPhase = 0, bassEnergy = 0) {
    const cx = vw / 2 + this.recoilX;
    const cy = vh / 2 + this.recoilY;
    const beatBounce = (1 - beatPhase) * 0.14 + bassEnergy * 0.22 + this.attackFlare * 0.18;

    ctx.save();

    // 1) 배경 거대 기하학 시길 (그리드 뒤로 은은하게 회전하는 보스의 오라)
    this.#drawBackgroundSigil(ctx, cx, cy, arenaBounds, beatBounce);

    // 2) 좌/우 대칭 보스 윙·아이 가디언 (와이드 화면 빈 여백을 압도적인 보스 실루엣으로 채움!)
    const leftSpace = arenaBounds.left;
    const rightSpace = vw - arenaBounds.right;
    if (leftSpace >= 130 && rightSpace >= 130) {
      const wingScale = Math.min(1.18, Math.max(0.62, Math.min(leftSpace, vh * 0.65) / 245));
      const leftX = leftSpace * 0.48;
      const rightX = vw - rightSpace * 0.48;
      const wingY = cy + Math.sin(this.time * 2.1) * (this.phase === 'finale' ? 18 : 10);

      this.#drawFlankGuardian(ctx, leftX, wingY, wingScale, -1, beatBounce);
      this.#drawFlankGuardian(ctx, rightX, wingY, wingScale, 1, beatBounce);
    }

    // 3) 아레나 상단 보스 크라운 (그리드 바로 위를 굽어보는 왕관/뿔 실루엣)
    if (arenaBounds.top >= 58) {
      this.#drawTopCrown(ctx, cx, arenaBounds.top - 10, Math.min(1, arenaBounds.w / 620), beatBounce);
    }

    ctx.restore();
  }

  #drawBackgroundSigil(ctx, cx, cy, b, bounce) {
    const rBase = Math.max(b.w, b.h) * (0.58 + bounce * 0.08);
    const isIntense = this.phase === 'drop' || this.phase === 'finale';
    const alpha = isIntense ? 0.16 + bounce * 0.12 : (this.phase === 'buildup' ? 0.11 : 0.065);
    const rotSpeed = this.phase === 'finale' ? 0.55 : (this.phase === 'drop' ? 0.34 : 0.14);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha * (1 - this.shatterProgress * 0.6);
    ctx.lineWidth = isIntense ? 2.2 : 1.4;

    // 외곽 회전 팔각형 링
    ctx.save();
    ctx.rotate(this.time * rotSpeed);
    ctx.beginPath();
    const sides = this.phase === 'finale' ? 8 : 6;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const x = Math.cos(a) * rBase;
      const y = Math.sin(a) * rBase;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // 반대 회전 사각형 링
    ctx.save();
    ctx.rotate(-this.time * rotSpeed * 0.85);
    const sr = rBase * 0.78;
    ctx.strokeRect(-sr, -sr, sr * 2, sr * 2);
    ctx.restore();

    ctx.restore();
  }

  #drawFlankGuardian(ctx, x, y, scale, sideSign, bounce) {
    const isGlitch = this.phase === 'glitch';
    const isDrop = this.phase === 'drop';
    const isFinale = this.phase === 'finale';
    const isBuildup = this.phase === 'buildup';
    const isIntro = this.phase === 'intro';
    const isHurt = this.hurtTimer > 0;

    // 글리치 구간 미세 수평 슬라이스 오프셋
    const gx = isGlitch && (this.glitchSeed % 3 === 0) ? ((this.glitchSeed % 5) - 2) * 5 * sideSign : 0;
    const gy = isHurt ? Math.sin(this.time * 70) * 6 : 0;

    ctx.save();
    ctx.translate(x + gx, y + gy);
    ctx.scale(scale * (1 + bounce * 0.16), scale * (1 + bounce * 0.16));

    const alpha = (this.phase === 'clear' ? Math.max(0.15, 1 - this.shatterProgress * 0.85) : 1);
    ctx.globalAlpha = alpha;

    // 1) 날개/클로 실루엣 (단계별 펼침 각도 진화)
    const spread = isFinale ? 1.32 : (isDrop ? 1.18 : (isBuildup ? 0.92 : 0.76));
    const blades = isFinale ? 4 : (isDrop || isGlitch ? 3 : 2);
    for (let i = 0; i < blades; i++) {
      const ang = sideSign * (0.28 + i * 0.34 * spread) + Math.sin(this.time * (isFinale ? 5 : 2.5) + i) * 0.08;
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = '#000000';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = isFinale ? 3 : 2.2;
      const len = 104 + i * 26 + bounce * 18;
      const wid = 24 - i * 3;
      const flyOut = this.shatterProgress * (30 + i * 24);
      ctx.beginPath();
      ctx.moveTo(0, -flyOut);
      ctx.lineTo(sideSign * wid, -len * 0.45 - flyOut);
      ctx.lineTo(0, -len - flyOut);
      ctx.lineTo(-sideSign * (wid * 0.55), -len * 0.35 - flyOut);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2) 외곽 마스크/헤일로 고리
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = isFinale ? 3.2 : 2;
    ctx.beginPath();
    ctx.arc(0, 0, 74 + bounce * 10, 0, Math.PI * 2);
    ctx.stroke();

    if (isFinale || isDrop) {
      ctx.save();
      ctx.rotate(this.time * (isFinale ? 1.6 : 0.9) * sideSign);
      ctx.setLineDash([12, 10]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 92 + bounce * 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3) 보스 메인 얼굴 마스크 (순흑 채움 + 순백 굵은 외곽선)
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = isHurt ? 28 : (isFinale ? 22 : (isDrop ? 16 : 8));
    ctx.fillStyle = isHurt ? '#ffffff' : '#000000';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(sideSign * 56, -18);
    ctx.lineTo(sideSign * 44, 48);
    ctx.lineTo(0, 66);
    ctx.lineTo(-sideSign * 44, 42);
    ctx.lineTo(-sideSign * 54, -22);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.stroke();

    // 피격 균열(OVERDRIVE 카운터 누적!)
    if (this.crackCount > 0 && !isHurt) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      for (let c = 0; c < this.crackCount; c++) {
        const ca = (c * 1.15) - 1.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ca) * 14, Math.sin(ca) * 14);
        ctx.lineTo(Math.cos(ca + 0.18) * 34, Math.sin(ca + 0.18) * 30);
        ctx.lineTo(Math.cos(ca - 0.1) * 50, Math.sin(ca - 0.1) * 44);
        ctx.stroke();
      }
    }

    // 4) 단계별 표정(눈) 렌더링
    const eyeFill = isHurt ? '#000000' : '#ffffff';
    ctx.fillStyle = eyeFill;
    ctx.strokeStyle = eyeFill;

    if (isIntro || this.phase === 'outro' || this.phase === 'clear') {
      // 평온 / 종료: 반쯤 감긴 차분한 선 눈
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-26, -2);
      ctx.quadraticCurveTo(0, isIntro ? 10 : -8, 26, -2);
      ctx.stroke();
    } else if (isHurt) {
      // 반격 피격: > < 충격 표정
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-22, -16);
      ctx.lineTo(4, -2);
      ctx.lineTo(-22, 12);
      ctx.moveTo(22, -16);
      ctx.lineTo(6, -2);
      ctx.lineTo(22, 12);
      ctx.stroke();
    } else if (isGlitch) {
      // 글리치: 흔들리는 이중 눈 + 사선 바
      const jitter = (this.glitchSeed % 2 === 0 ? 4 : -4);
      ctx.fillRect(-26 + jitter, -12, 52, 8);
      ctx.globalAlpha = 0.45;
      ctx.fillRect(-26 - jitter, 0, 52, 6);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#000000';
      ctx.fillRect(this.eyeX * 14 - 5, -14, 10, 20);
    } else if (isFinale) {
      // OVERDRIVE 각성: 맹렬한 날개 눈 + 회전 십자 별 동공
      ctx.beginPath();
      ctx.moveTo(-34, -2);
      ctx.lineTo(0, -24 - bounce * 8);
      ctx.lineTo(34, -2);
      ctx.lineTo(0, 18 + bounce * 6);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.translate(this.eyeX * 10, this.eyeY * 6);
      ctx.rotate(this.time * 4.2);
      ctx.fillStyle = '#000000';
      ctx.fillRect(-4, -14, 8, 28);
      ctx.fillRect(-14, -4, 28, 8);
      ctx.restore();
    } else if (isDrop) {
      // INVERT 폭주: 사나운 세모/찢어진 눈 + 세로 슬릿 동공
      ctx.beginPath();
      ctx.moveTo(-30, -14);
      ctx.lineTo(0, -2);
      ctx.lineTo(30, -14);
      ctx.lineTo(24, 14);
      ctx.lineTo(0, 20);
      ctx.lineTo(-24, 14);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.ellipse(this.eyeX * 9, this.eyeY * 5 + 2, 4.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // verse / buildup: 플레이어를 쫓는 날카로운 다이아몬드 눈
      const openH = isBuildup ? 20 : 14;
      ctx.beginPath();
      ctx.moveTo(-28, 0);
      ctx.lineTo(0, -openH);
      ctx.lineTo(28, 0);
      ctx.lineTo(0, openH);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(this.eyeX * 9, this.eyeY * 5, isBuildup ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5) 하단 이빨/바 펄스 (말하듯/비트 타듯 움직이는 입)
    const barCount = 5;
    for (let i = 0; i < barCount; i++) {
      const bx = (i - (barCount - 1) / 2) * 11;
      const bh = 4 + Math.abs(Math.sin(this.time * (isFinale ? 11 : 6) + i * 0.9)) * (isDrop || isFinale ? 14 : 6);
      ctx.fillStyle = eyeFill;
      ctx.fillRect(bx - 3, 30 - bh / 2, 6, bh);
    }

    ctx.restore();
  }

  #drawTopCrown(ctx, cx, bottomY, scale, bounce) {
    const isHot = this.phase === 'drop' || this.phase === 'finale';
    ctx.save();
    ctx.translate(cx, bottomY - bounce * 10);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#000000';
    ctx.lineWidth = isHot ? 2.6 : 1.8;
    ctx.globalAlpha = isHot ? 0.92 : 0.6;

    const peaks = isHot ? 5 : 3;
    const halfW = isHot ? 140 : 95;
    ctx.beginPath();
    ctx.moveTo(-halfW, 0);
    for (let i = 0; i < peaks; i++) {
      const tMid = (i + 0.5) / peaks;
      const tEnd = (i + 1) / peaks;
      const h = (i === Math.floor(peaks / 2) ? 34 : 20) + (isHot ? 10 : 0) + bounce * 12;
      ctx.lineTo(-halfW + tMid * halfW * 2, -h);
      ctx.lineTo(-halfW + tEnd * halfW * 2, -4);
    }
    ctx.stroke();
    ctx.restore();
  }
}

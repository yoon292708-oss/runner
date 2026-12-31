/**
 * 가불기(회피 불가능 패턴 중첩) 방지 솔버.
 * - 현재 예약·활성 중인 레이저와 레인 스윕의 위험 시간 구간을 검사해
 *   항상 최소 2칸 이상의 안전 칸(그리고 스윕과 겹치지 않는 통로)이 남도록 보장한다.
 */
function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

/** 특정 시점 구간 [tStart, tEnd] 동안 후보 공격까지 합쳤을 때 안전한 칸 개수를 반환 */
export function evaluateSafeCells({ arena, existingHazards, candidate = null, tStart, tEnd }) {
  const b = arena.getPlayBounds();
  const safeCells = [];

  for (let r = 0; r < b.rows; r++) {
    for (let c = 0; c < b.cols; c++) {
      const center = arena.getCellCenter(c, r, b);
      let blocked = false;

      if (candidate && candidate.blocksCell(c, r, center, tStart, tEnd)) {
        blocked = true;
      }

      if (!blocked) {
        for (const h of existingHazards) {
          if (typeof h.getDangerWindow !== 'function') continue;
          const win = h.getDangerWindow();
          if (!win || !intervalsOverlap(tStart, tEnd, win.startBeat, win.endBeat)) continue;
          if (typeof h.blocksCell === 'function' && h.blocksCell(c, r, center)) {
            blocked = true;
            break;
          }
        }
      }

      if (!blocked) safeCells.push({ col: c, row: r });
    }
  }
  return safeCells;
}

/**
 * 레이저가 지정 구간 동안 특정 셀을 덮는지 판별하는 공용 함수.
 */
export function laserBlocksPoint(laser, px, py, hitRadius = 8) {
  const d = distToSegment(px, py, laser.x1, laser.y1, laser.x2, laser.y2);
  return d <= laser.width * 0.44 + hitRadius;
}

/**
 * edgeSweep(4칸 막는 탄막)에서 기존 레이저와 겹치지 않는 안전한 통로(gapIndex)를 고른다.
 * 가능한 레인 중 막히지 않는 칸이 가장 많은 통로를 우선 선택한다.
 */
export function pickSafeSweepGap({ arena, existingHazards, side, fireBeat, travelBeats }) {
  const b = arena.getPlayBounds();
  const isVerticalMove = side === 'top' || side === 'bottom';
  const totalLanes = isVerticalMove ? b.cols : b.rows;
  const tStart = fireBeat - 0.15;
  const tEnd = fireBeat + travelBeats;

  let bestScore = -1;
  const candidates = [];

  for (let lane = 0; lane < totalLanes; lane++) {
    let openCells = 0;
    const crossCount = isVerticalMove ? b.rows : b.cols;
    for (let k = 0; k < crossCount; k++) {
      const col = isVerticalMove ? lane : k;
      const row = isVerticalMove ? k : lane;
      const center = arena.getCellCenter(col, row, b);
      let blocked = false;
      for (const h of existingHazards) {
        if (typeof h.getDangerWindow !== 'function') continue;
        const win = h.getDangerWindow();
        if (!win || !intervalsOverlap(tStart, tEnd, win.startBeat, win.endBeat)) continue;
        if (typeof h.blocksCell === 'function' && h.blocksCell(col, row, center)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) openCells += 1;
    }

    if (openCells > bestScore) {
      bestScore = openCells;
      candidates.length = 0;
      candidates.push(lane);
    } else if (openCells === bestScore) {
      candidates.push(lane);
    }
  }

  // 동점 후보 중 첫 번째 레인 선택 (항상 동일한 결정론적 패턴 보장)
  return candidates[0];
}

/**
 * 현재 겹치는 edgeSweep이 점유한 통로와 반대/겹치는지 확인하여
 * 레이저가 마지막 1칸(안전 통로)을 지우는지 판별한다.
 */
export function pickSafeLaserRowOrCol({ arena, existingHazards, orientation, preferredIndex, fireBeat, endBeat, width, hitRadius = 8 }) {
  const b = arena.getPlayBounds();
  const isH = orientation === 'h';
  const total = isH ? b.rows : b.cols;
  const tStart = fireBeat - 0.25;
  const tEnd = endBeat + 0.25;

  const makeChecker = (idx) => {
    const cx = isH ? b.cx : arena.getCellCenter(idx, 0, b).x;
    const cy = isH ? arena.getCellCenter(0, idx, b).y : b.cy;
    const halfLen = Math.hypot(b.w, b.h);
    const x1 = isH ? cx - halfLen : cx;
    const y1 = isH ? cy : cy - halfLen;
    const x2 = isH ? cx + halfLen : cx;
    const y2 = isH ? cy : cy + halfLen;
    const dummy = { x1, y1, x2, y2, width };
    return {
      blocksCell: (_c, _r, center) => laserBlocksPoint(dummy, center.x, center.y, hitRadius),
    };
  };

  // 1) 선호 행/열이 안전 칸 2개 이상 남기면 그대로 사용
  const preferredSafe = evaluateSafeCells({
    arena,
    existingHazards,
    candidate: makeChecker(preferredIndex),
    tStart,
    tEnd,
  });
  if (preferredSafe.length >= 2) {
    return preferredIndex;
  }

  // 2) 아니면 가장 많은 안전 칸이 남는 대체 행/열 선택 (최소 2칸 이상)
  let bestIdx = -1;
  let bestCount = 0;
  for (let i = 0; i < total; i++) {
    if (i === preferredIndex) continue;
    const safe = evaluateSafeCells({
      arena,
      existingHazards,
      candidate: makeChecker(i),
      tStart,
      tEnd,
    });
    if (safe.length > bestCount) {
      bestCount = safe.length;
      bestIdx = i;
    }
  }

  return bestCount >= 2 ? bestIdx : null;
}

import { registerPattern, spawnPattern } from '../../engine/patternRegistry.js';

/**
 * 0 → 1 → 2 → 3 → 4 순서(또는 역순)로 박자에 맞춰 도미노처럼 쓸고 지나가는 직선 레이저 파도.
 * 기존 laserLine 모듈을 재사용해 코드 중복 없이 가불기 방지 솔버도 그대로 적용된다.
 */
registerPattern({
  id: 'sweeperWave',
  name: '순차 휩쓸기',
  description: '행 또는 열을 박자마다 도미노처럼 훑고 지나가는 직선 레이저 웨이브',
  spawn(ctx, params = {}) {
    const b = ctx.arena.getPlayBounds();
    const axis = params.axis || 'row'; // 'row' | 'col'
    const isRow = axis === 'row';
    const total = isRow ? b.rows : b.cols;
    const count = Math.max(1, Math.min(total, params.count ?? total));
    const direction = params.direction === -1 ? -1 : 1;
    const stepBeats = params.stepBeats ?? 0.5;
    const warnBeats = params.warnBeats ?? 1.25;
    const activeBeats = params.activeBeats ?? 0.34;

    for (let i = 0; i < count; i++) {
      const idx = direction === 1 ? i : total - 1 - i;
      // 각 줄이 stepBeats 간격으로 순차 발사되며, 발사 직전 warnBeats만큼만 예고를 띄워
      // 전 줄이 한꺼번에 깜빡이는 혼란을 없앤다.
      const staggeredWarn = warnBeats + i * stepBeats;
      const lineParams = isRow
        ? { orientation: 'h', row: idx, warnBeats: staggeredWarn, revealBeats: warnBeats, activeBeats }
        : { orientation: 'v', col: idx, warnBeats: staggeredWarn, revealBeats: warnBeats, activeBeats };
      spawnPattern('laserLine', ctx, lineParams);
    }
  },
});

/**
 * 정식 STAGE 01: MONOCHROME (120 BPM · 160비트 = 80초 완결 스테이지).
 * - 100% 고정(결정론적) 암기형 차트 (랜덤 요소 0개)
 * - 기믹 단계별 해금: LASER → + ORB → + BOMB/CROSS → OVERDRIVE(+ WALL/WAVE) → FINALE
 * - 숫자키 1~5로 각 섹션에 즉시 점프해 연습 가능
 */
export const track01Monochrome = {
  id: 'stage01_monochrome',
  title: 'MONOCHROME',
  subtitle: 'STAGE 01 · 120 BPM · 1:20 완결 차트',
  bpm: 120,
  difficulty: 1,
  loop: false,
  totalBeats: 160,
  breathBeats: [95],
  endingStartBeat: 156,
  sections: [
    { startBeat: 0, endBeat: 31, name: 'intro', label: '1 · LASER', accent: '#ffffff' },
    { startBeat: 32, endBeat: 63, name: 'verse', label: '2 · + ORB', accent: '#ffffff' },
    { startBeat: 64, endBeat: 95, name: 'buildup', label: '3 · + BOMB', accent: '#ffffff' },
    { startBeat: 96, endBeat: 135, name: 'drop', label: '4 · OVERDRIVE', accent: '#ffffff' },
    { startBeat: 136, endBeat: 159, name: 'finale', label: '5 · FINALE', accent: '#ffffff' },
  ],
  events: [
    // =========================================================================
    // 1 · LASER (0~31): 레이저 단독 — 1칸 이동 감각 & 리듬 워밍업
    // =========================================================================
    { beat: 0, pattern: 'laserLine', params: { orientation: 'h', row: 0, warnBeats: 2 } },
    { beat: 0, pattern: 'laserLine', params: { orientation: 'h', row: 4, warnBeats: 2 } },
    { beat: 3, pattern: 'laserLine', params: { orientation: 'h', row: 2, warnBeats: 2 } },
    { beat: 6, pattern: 'laserLine', params: { orientation: 'v', col: 0, warnBeats: 2 } },
    { beat: 6, pattern: 'laserLine', params: { orientation: 'v', col: 4, warnBeats: 2 } },
    { beat: 9, pattern: 'laserLine', params: { orientation: 'v', col: 2, warnBeats: 2 } },
    { beat: 12, pattern: 'laserLine', params: { orientation: 'h', row: 1, warnBeats: 2 } },
    { beat: 14, pattern: 'laserLine', params: { orientation: 'h', row: 3, warnBeats: 2 } },
    { beat: 16, pattern: 'laserLine', params: { orientation: 'v', col: 1, warnBeats: 2 } },
    { beat: 18, pattern: 'laserLine', params: { orientation: 'v', col: 3, warnBeats: 2 } },
    { beat: 20, pattern: 'laserLine', params: { orientation: 'h', row: 0, warnBeats: 2 } },
    { beat: 20, pattern: 'laserLine', params: { orientation: 'v', col: 0, warnBeats: 2 } },
    { beat: 23, pattern: 'laserLine', params: { orientation: 'h', row: 4, warnBeats: 2 } },
    { beat: 23, pattern: 'laserLine', params: { orientation: 'v', col: 4, warnBeats: 2 } },
    { beat: 26, pattern: 'laserLine', params: { orientation: 'h', row: 1, warnBeats: 2 } },
    { beat: 26, pattern: 'laserLine', params: { orientation: 'h', row: 3, warnBeats: 2 } },
    { beat: 29, pattern: 'laserLine', params: { orientation: 'v', col: 1, warnBeats: 2 } },
    { beat: 29, pattern: 'laserLine', params: { orientation: 'v', col: 3, warnBeats: 2 } },

    // =========================================================================
    // 2 · + ORB (32~63): 직선 포탑 오브 추가 (레이저 + 고정 레인 오브)
    // =========================================================================
    { beat: 32, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'top', gapIndex: 2, speed: 245, warnBeats: 2 } },
    { beat: 37, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'left', gapIndex: 1, speed: 245, warnBeats: 2 } },
    { beat: 42, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'right', gapIndex: 3, speed: 255, warnBeats: 2 } },
    { beat: 47, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'bottom', gapIndex: 2, speed: 255, warnBeats: 2 } },
    { beat: 52, pattern: 'beatOrb', params: { mode: 'lane', side: 'top', lane: 2, speed: 265, warnBeats: 2 } },
    { beat: 52, pattern: 'beatOrb', params: { mode: 'lane', side: 'left', lane: 2, speed: 265, warnBeats: 2 } },
    { beat: 55, pattern: 'laserLine', params: { orientation: 'h', row: 0, warnBeats: 2 } },
    { beat: 55, pattern: 'laserLine', params: { orientation: 'h', row: 4, warnBeats: 2 } },
    { beat: 58, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'top', gapIndex: 4, speed: 260, warnBeats: 2 } },
    { beat: 62, pattern: 'laserLine', params: { orientation: 'v', col: 2, warnBeats: 2 } },

    // =========================================================================
    // 3 · + BOMB (64~95): 칸 폭탄 & 십자 파동 추가 (리듬 안무 빌드업)
    // =========================================================================
    { beat: 64, pattern: 'tileBomb', params: { shape: 'checkerEven', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 67, pattern: 'tileBomb', params: { shape: 'checkerOdd', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 70, pattern: 'tileBomb', params: { shape: 'corners', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 72, pattern: 'tileBomb', params: { shape: 'center3x3', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 75, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 2, activeBeats: 0.42 } },
    { beat: 78, pattern: 'crossPulse', params: { col: 1, row: 3, warnBeats: 2, activeBeats: 0.42 } },
    { beat: 81, pattern: 'tileBomb', params: { shape: 'border', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 84, pattern: 'crossPulse', params: { col: 3, row: 1, warnBeats: 2, activeBeats: 0.42 } },
    { beat: 87, pattern: 'tileBomb', params: { shape: 'checkerEven', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 90, pattern: 'tileBomb', params: { shape: 'checkerOdd', warnBeats: 2, activeBeats: 0.42 } },
    // 94~95: 드롭 직전 브레이크 라이저 (96 OVERDRIVE 폭발 예고!)
    { beat: 94, pattern: 'laserLine', params: { orientation: 'h', row: 0, warnBeats: 2 } },
    { beat: 94, pattern: 'laserLine', params: { orientation: 'h', row: 4, warnBeats: 2 } },

    // =========================================================================
    // 4 · OVERDRIVE (96~135): + 전진 벽 & 순차 휩쓸기 총출동
    // =========================================================================
    { beat: 96, pattern: 'beatWall', params: { side: 'left', gapIndices: [2], warnBeats: 1.5, stepBeats: 0.5 } },
    { beat: 100, pattern: 'beatWall', params: { side: 'top', gapIndices: [3], warnBeats: 1.5, stepBeats: 0.5 } },
    { beat: 104, pattern: 'sweeperWave', params: { axis: 'row', direction: 1, count: 4, stepBeats: 0.5, warnBeats: 1.25 } },
    { beat: 108, pattern: 'tileBomb', params: { shape: 'border', warnBeats: 1.5, activeBeats: 0.42 } },
    { beat: 110, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 1.5, activeBeats: 0.4 } },
    { beat: 112, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'bottom', gapIndex: 1, speed: 270, warnBeats: 1.5 } },
    { beat: 116, pattern: 'laserLine', params: { orientation: 'h', row: 0, warnBeats: 1.5 } },
    { beat: 116, pattern: 'laserLine', params: { orientation: 'h', row: 4, warnBeats: 1.5 } },
    { beat: 118, pattern: 'beatWall', params: { side: 'right', gapIndices: [1], warnBeats: 1.5, stepBeats: 0.5 } },
    { beat: 122, pattern: 'sweeperWave', params: { axis: 'col', direction: -1, count: 4, stepBeats: 0.5, warnBeats: 1.25 } },
    { beat: 126, pattern: 'tileBomb', params: { shape: 'checkerEven', warnBeats: 1.5, activeBeats: 0.42 } },
    { beat: 128, pattern: 'tileBomb', params: { shape: 'checkerOdd', warnBeats: 1.5, activeBeats: 0.42 } },
    { beat: 130, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 1.5, activeBeats: 0.4 } },
    { beat: 132, pattern: 'laserLine', params: { orientation: 'diag', angle: Math.PI / 4, warnBeats: 1.5 } },
    { beat: 132, pattern: 'laserLine', params: { orientation: 'diag', angle: -Math.PI / 4, warnBeats: 1.5 } },

    // =========================================================================
    // 5 · FINALE (136~159): 라스트 스퍼트 & 그랜드 X 피니시 → CLEAR!
    // =========================================================================
    { beat: 136, pattern: 'beatWall', params: { side: 'bottom', gapIndices: [2], warnBeats: 1.5, stepBeats: 0.5 } },
    { beat: 140, pattern: 'sweeperWave', params: { axis: 'row', direction: -1, count: 4, stepBeats: 0.5, warnBeats: 1.25 } },
    { beat: 144, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'top', gapIndex: 0, speed: 270, warnBeats: 1.5 } },
    { beat: 148, pattern: 'tileBomb', params: { shape: 'corners', warnBeats: 1.5, activeBeats: 0.4 } },
    { beat: 150, pattern: 'tileBomb', params: { shape: 'center3x3', warnBeats: 1.5, activeBeats: 0.4 } },
    { beat: 152, pattern: 'tileBomb', params: { shape: 'border', warnBeats: 1.5, activeBeats: 0.4 } },
    { beat: 154, pattern: 'laserLine', params: { orientation: 'diag', angle: Math.PI / 4, warnBeats: 1.5 } },
    { beat: 154, pattern: 'laserLine', params: { orientation: 'diag', angle: -Math.PI / 4, warnBeats: 1.5 } },
  ],
};

export function getTrackBeatMeta(track, beatIndex) {
  const breathSet = track.breathBeats || [];
  const isBreathBeat = breathSet.includes(beatIndex);
  const isEndingBar = typeof track.endingStartBeat === 'number' && beatIndex >= track.endingStartBeat;
  return { isBreathBeat, isEndingBar };
}

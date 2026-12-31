/**
 * 100% 고정(결정론적) 암기형 64비트 루프 트랙 (120 BPM · 32초 주기).
 * 랜덤 요소 없이 매 판 정확히 같은 위치·타이밍으로 나오며,
 * 초반에는 기본 기믹만 나오고 후반으로 갈수록 새 기믹이 단계적으로 추가된다.
 *
 * - 1 (0~15):  STAGE 1 · LASER       (laserLine 단독)
 * - 2 (16~31): STAGE 2 · + ORB       (laserLine + 직선 beatOrb)
 * - 3 (32~47): STAGE 3 · + BOMB      (+ tileBomb + crossPulse)
 * - 4 (48~63): STAGE 4 · OVERDRIVE   (+ beatWall + sweeperWave 총출동)
 */
export const trackDay1Test = {
  id: 'pulse_check_fixed_v1',
  title: 'PULSE CHECK',
  subtitle: '120 BPM · 64비트 고정 패턴 · 단계별 기믹 해금',
  bpm: 120,
  difficulty: 1,
  loop: true,
  loopBeats: 64,
  sections: [
    { startBeat: 0, endBeat: 15, name: 'intro', label: 'STAGE 1 · LASER', accent: '#ffffff' },
    { startBeat: 16, endBeat: 31, name: 'verse', label: 'STAGE 2 · + ORB', accent: '#ffffff' },
    { startBeat: 32, endBeat: 47, name: 'buildup', label: 'STAGE 3 · + BOMB', accent: '#ffffff' },
    { startBeat: 48, endBeat: 63, name: 'drop', label: 'STAGE 4 · OVERDRIVE', accent: '#ffffff' },
  ],
  events: [
    // =========================================================================
    // STAGE 1 (0~15): 레이저 단독 — 1칸 이동 감각 익히기 (100% 고정)
    // =========================================================================
    { beat: 0, pattern: 'laserLine', params: { orientation: 'h', row: 0, warnBeats: 2 } },
    { beat: 0, pattern: 'laserLine', params: { orientation: 'h', row: 4, warnBeats: 2 } },
    { beat: 2, pattern: 'laserLine', params: { orientation: 'h', row: 2, warnBeats: 2 } },
    { beat: 4, pattern: 'laserLine', params: { orientation: 'v', col: 0, warnBeats: 2 } },
    { beat: 4, pattern: 'laserLine', params: { orientation: 'v', col: 4, warnBeats: 2 } },
    { beat: 6, pattern: 'laserLine', params: { orientation: 'v', col: 2, warnBeats: 2 } },
    { beat: 8, pattern: 'laserLine', params: { orientation: 'h', row: 1, warnBeats: 2 } },
    { beat: 10, pattern: 'laserLine', params: { orientation: 'h', row: 3, warnBeats: 2 } },
    { beat: 12, pattern: 'laserLine', params: { orientation: 'v', col: 1, warnBeats: 2 } },
    { beat: 14, pattern: 'laserLine', params: { orientation: 'v', col: 3, warnBeats: 2 } },

    // =========================================================================
    // STAGE 2 (16~31): + 직선 포탑 오브 추가 (스윕 간격 분리로 항상 넉넉한 안전 칸)
    // =========================================================================
    { beat: 16, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'top', gapIndex: 2, speed: 245, warnBeats: 2 } },
    { beat: 20, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'left', gapIndex: 1, speed: 245, warnBeats: 2 } },
    { beat: 24, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'right', gapIndex: 3, speed: 255, warnBeats: 2 } },
    { beat: 28, pattern: 'beatOrb', params: { mode: 'lane', side: 'top', lane: 2, speed: 260, warnBeats: 2 } },
    { beat: 28, pattern: 'beatOrb', params: { mode: 'lane', side: 'left', lane: 2, speed: 260, warnBeats: 2 } },
    { beat: 30, pattern: 'laserLine', params: { orientation: 'h', row: 0, warnBeats: 2 } },
    { beat: 30, pattern: 'laserLine', params: { orientation: 'h', row: 4, warnBeats: 2 } },

    // =========================================================================
    // STAGE 3 (32~47): + 칸 폭탄 & 십자 파동 추가 (리듬 스텝 안무)
    // =========================================================================
    { beat: 32, pattern: 'tileBomb', params: { shape: 'checkerEven', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 35, pattern: 'tileBomb', params: { shape: 'checkerOdd', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 38, pattern: 'tileBomb', params: { shape: 'corners', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 40, pattern: 'tileBomb', params: { shape: 'center3x3', warnBeats: 2, activeBeats: 0.42 } },
    { beat: 42, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 2, activeBeats: 0.42 } },
    { beat: 45, pattern: 'crossPulse', params: { col: 1, row: 1, warnBeats: 2, activeBeats: 0.42 } },

    // =========================================================================
    // STAGE 4 (48~63): OVERDRIVE — + 전진 압축 벽 & 순차 휩쓸기 총출동
    // =========================================================================
    { beat: 48, pattern: 'beatWall', params: { side: 'left', gapIndices: [2], warnBeats: 1.5, stepBeats: 0.5 } },
    { beat: 52, pattern: 'beatWall', params: { side: 'top', gapIndices: [3], warnBeats: 1.5, stepBeats: 0.5 } },
    { beat: 56, pattern: 'sweeperWave', params: { axis: 'row', direction: 1, count: 4, stepBeats: 0.5, warnBeats: 1.25 } },
    { beat: 59, pattern: 'tileBomb', params: { shape: 'border', warnBeats: 1.5, activeBeats: 0.42 } },
    { beat: 60, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 1.5, activeBeats: 0.4 } },
    { beat: 62, pattern: 'laserLine', params: { orientation: 'diag', angle: Math.PI / 4, warnBeats: 1.5 } },
    { beat: 62, pattern: 'laserLine', params: { orientation: 'diag', angle: -Math.PI / 4, warnBeats: 1.5 } },
  ],
};

export function getSectionAtBeat(track, rawBeat) {
  const localBeat = track.loop ? (rawBeat % track.loopBeats) : rawBeat;
  for (const s of track.sections) {
    if (localBeat >= s.startBeat && localBeat <= s.endBeat) {
      return s;
    }
  }
  return track.sections[0];
}

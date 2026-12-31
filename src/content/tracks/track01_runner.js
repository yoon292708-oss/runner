/**
 * 메인 스테이지: RUNNER (업로드 MP3 음원 전용 · 단일 정식 차트 · 100% 고정 암기형).
 *
 * - 실측 BPM/오프셋에 맞춰 곡 구간(0:08 / 0:24 / 0:40 / 1:12 / 1:28 / 1:52)을 4박 마디 경계로 스냅
 * - DROP 1(4 · INVERT DROP!): 전체 색 반전 (흰 배경 / 검은 격자·패턴·HUD)
 * - DROP 2(6 · OVERDRIVE 2): 화려한 카메라 틸트·줌·반동 연출 (뒤집기 없음)
 * - 모든 패턴 100% 결정론적(랜덤 0개) · 가불기 방지 보장
 */
export function buildRunnerChart(bpm = 120, offsetSec = 0, durationSec = 121.443) {
  const safeBpm = Math.max(88, Math.min(172, Number(bpm) || 120));
  const secPerBeat = 60 / safeBpm;
  const usableDur = Math.max(60, (durationSec || 121.443) - Math.max(0, offsetSec));
  const totalBeats = Math.max(128, Math.floor(usableDur / secPerBeat));

  const toBar = (sec, minBeat = 0, maxBeat = totalBeats) => {
    const raw = Math.round(sec / secPerBeat / 4) * 4;
    return Math.max(minBeat, Math.min(maxBeat, raw));
  };

  const sVerse = toBar(8.0, 8, Math.floor(totalBeats * 0.25));
  const sBuildup = toBar(24.0, sVerse + 16, Math.floor(totalBeats * 0.4));
  const sDrop1 = toBar(40.0, sBuildup + 16, Math.floor(totalBeats * 0.55));
  const sGlitch = toBar(72.0, sDrop1 + 32, Math.floor(totalBeats * 0.72));
  const sDrop2 = toBar(88.0, sGlitch + 16, Math.floor(totalBeats * 0.86));
  const sOutro = toBar(112.0, sDrop2 + 24, totalBeats - 8);

  const sections = [
    { startBeat: 0, endBeat: sVerse - 1, name: 'intro', label: '1 · INTRO', accent: '#ffffff' },
    { startBeat: sVerse, endBeat: sBuildup - 1, name: 'verse', label: '2 · LASER', accent: '#ffffff' },
    { startBeat: sBuildup, endBeat: sDrop1 - 1, name: 'buildup', label: '3 · + ORB', accent: '#ffffff' },
    { startBeat: sDrop1, endBeat: sGlitch - 1, name: 'drop', label: '4 · INVERT DROP!', accent: '#ffffff' },
    { startBeat: sGlitch, endBeat: sDrop2 - 1, name: 'glitch', label: '5 · + WALL', accent: '#ffffff' },
    { startBeat: sDrop2, endBeat: sOutro - 1, name: 'finale', label: '6 · OVERDRIVE 2', accent: '#ffffff' },
    { startBeat: sOutro, endBeat: totalBeats - 1, name: 'outro', label: 'OUTRO', accent: '#ffffff' },
  ];

  const events = [];
  const push = (beat, pattern, params) => {
    const b = Math.round(beat);
    if (b >= 0 && b < totalBeats - 2) {
      events.push({ beat: b, pattern, params });
    }
  };

  const orbSpeedBase = 248 * (safeBpm / 120);

  // --- 1 · INTRO (레이저 단독 워밍업) ---
  for (let b = 0, idx = 0; b + 2 < sVerse; b += 4, idx++) {
    const m = idx % 4;
    if (m === 0) {
      push(b, 'laserLine', { orientation: 'h', row: 0, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'h', row: 4, warnBeats: 2 });
    } else if (m === 1) {
      push(b, 'laserLine', { orientation: 'v', col: 0, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'v', col: 4, warnBeats: 2 });
    } else if (m === 2) {
      push(b, 'laserLine', { orientation: 'h', row: 2, warnBeats: 2 });
    } else {
      push(b, 'laserLine', { orientation: 'v', col: 2, warnBeats: 2 });
    }
  }

  // --- 2 · LASER (레이저 단독 스텝 안무) ---
  const verseMotifs = [
    (b) => push(b, 'laserLine', { orientation: 'h', row: 1, warnBeats: 2 }),
    (b) => push(b, 'laserLine', { orientation: 'h', row: 3, warnBeats: 2 }),
    (b) => push(b, 'laserLine', { orientation: 'v', col: 1, warnBeats: 2 }),
    (b) => push(b, 'laserLine', { orientation: 'v', col: 3, warnBeats: 2 }),
    (b) => {
      push(b, 'laserLine', { orientation: 'h', row: 0, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'v', col: 0, warnBeats: 2 });
    },
    (b) => {
      push(b, 'laserLine', { orientation: 'h', row: 4, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'v', col: 4, warnBeats: 2 });
    },
    (b) => {
      push(b, 'laserLine', { orientation: 'h', row: 1, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'h', row: 3, warnBeats: 2 });
    },
    (b) => {
      push(b, 'laserLine', { orientation: 'v', col: 1, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'v', col: 3, warnBeats: 2 });
    },
  ];
  for (let b = sVerse, i = 0; b + 2 < sBuildup; b += 4, i++) {
    verseMotifs[i % verseMotifs.length](b);
  }

  // --- 3 · + ORB (직선 포탑 오브 추가) ---
  const sweepSides = [
    { side: 'top', gapIndex: 2 },
    { side: 'left', gapIndex: 1 },
    { side: 'right', gapIndex: 3 },
    { side: 'bottom', gapIndex: 2 },
    { side: 'top', gapIndex: 4 },
    { side: 'left', gapIndex: 3 },
  ];
  for (let b = sBuildup, i = 0; b + 4 < sDrop1 - 2; b += 6, i++) {
    if (i === 4) {
      push(b, 'beatOrb', { mode: 'lane', side: 'top', lane: 2, speed: orbSpeedBase + 15, warnBeats: 2 });
      push(b, 'beatOrb', { mode: 'lane', side: 'left', lane: 2, speed: orbSpeedBase + 15, warnBeats: 2 });
    } else {
      const cfg = sweepSides[i % sweepSides.length];
      push(b, 'beatOrb', { mode: 'edgeSweep', side: cfg.side, gapIndex: cfg.gapIndex, speed: orbSpeedBase, warnBeats: 2 });
    }
  }
  // DROP 1 첫 박(sDrop1) 정박 폭발 예고!
  push(sDrop1 - 2, 'laserLine', { orientation: 'h', row: 0, warnBeats: 2 });
  push(sDrop1 - 2, 'laserLine', { orientation: 'h', row: 4, warnBeats: 2 });

  // --- 4 · DROP 1 (+ BOMB · 전체 색 반전 구간!) ---
  const drop1Steps = [
    { dt: 0, pattern: 'tileBomb', params: { shape: 'checkerEven', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 4, pattern: 'tileBomb', params: { shape: 'checkerOdd', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 8, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 2, activeBeats: 0.42 } },
    { dt: 12, pattern: 'tileBomb', params: { shape: 'corners', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 14, pattern: 'tileBomb', params: { shape: 'center3x3', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 18, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'left', gapIndex: 2, speed: orbSpeedBase + 15, warnBeats: 2 } },
    { dt: 24, pattern: 'crossPulse', params: { col: 1, row: 1, warnBeats: 2, activeBeats: 0.4 } },
    { dt: 28, pattern: 'crossPulse', params: { col: 3, row: 3, warnBeats: 2, activeBeats: 0.4 } },
    { dt: 32, pattern: 'tileBomb', params: { shape: 'border', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 36, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'top', gapIndex: 1, speed: orbSpeedBase + 20, warnBeats: 2 } },
    { dt: 42, pattern: 'tileBomb', params: { shape: 'checkerEven', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 44, pattern: 'tileBomb', params: { shape: 'checkerOdd', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 48, pattern: 'laserLine', params: { orientation: 'diag', angle: Math.PI / 4, warnBeats: 2 } },
    { dt: 48, pattern: 'laserLine', params: { orientation: 'diag', angle: -Math.PI / 4, warnBeats: 2 } },
    { dt: 52, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'right', gapIndex: 3, speed: orbSpeedBase + 20, warnBeats: 2 } },
    { dt: 58, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 2, activeBeats: 0.4 } },
  ];
  for (const item of drop1Steps) {
    if (sDrop1 + item.dt + 2 < sGlitch - 2) {
      push(sDrop1 + item.dt, item.pattern, item.params);
    }
  }
  push(sGlitch - 2, 'laserLine', { orientation: 'v', col: 0, warnBeats: 2 });
  push(sGlitch - 2, 'laserLine', { orientation: 'v', col: 4, warnBeats: 2 });

  // --- 5 · GLITCH (+ WALL · SAFE 통로 표시!) ---
  const walls = [
    { side: 'left', gapIndices: [2] },
    { side: 'top', gapIndices: [3] },
    { side: 'right', gapIndices: [1] },
    { side: 'bottom', gapIndices: [2] },
  ];
  for (let b = sGlitch, i = 0; b + 5 < sDrop2 - 2; b += 6, i++) {
    const w = walls[i % walls.length];
    push(b, 'beatWall', { side: w.side, gapIndices: w.gapIndices, warnBeats: 2, stepBeats: 0.5 });
  }
  push(sDrop2 - 2, 'tileBomb', { shape: 'border', warnBeats: 2, activeBeats: 0.4 });

  // --- 6 · OVERDRIVE 2 (+ WAVE · 화려한 카메라 연출 구간!) ---
  const drop2Steps = [
    { dt: 0, pattern: 'sweeperWave', params: { axis: 'row', direction: 1, count: 4, stepBeats: 0.5, warnBeats: 2 } },
    { dt: 6, pattern: 'beatWall', params: { side: 'left', gapIndices: [2], warnBeats: 2, stepBeats: 0.5 } },
    { dt: 12, pattern: 'tileBomb', params: { shape: 'border', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 14, pattern: 'crossPulse', params: { col: 2, row: 2, warnBeats: 2, activeBeats: 0.4 } },
    { dt: 18, pattern: 'sweeperWave', params: { axis: 'col', direction: -1, count: 4, stepBeats: 0.5, warnBeats: 2 } },
    { dt: 24, pattern: 'beatOrb', params: { mode: 'edgeSweep', side: 'top', gapIndex: 3, speed: orbSpeedBase + 25, warnBeats: 2 } },
    { dt: 30, pattern: 'beatWall', params: { side: 'top', gapIndices: [1], warnBeats: 2, stepBeats: 0.5 } },
    { dt: 36, pattern: 'tileBomb', params: { shape: 'checkerEven', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 38, pattern: 'tileBomb', params: { shape: 'checkerOdd', warnBeats: 2, activeBeats: 0.42 } },
    { dt: 42, pattern: 'sweeperWave', params: { axis: 'row', direction: -1, count: 4, stepBeats: 0.5, warnBeats: 2 } },
  ];
  for (const item of drop2Steps) {
    if (sDrop2 + item.dt + 4 < sOutro - 2) {
      push(sDrop2 + item.dt, item.pattern, item.params);
    }
  }
  push(sOutro - 2, 'laserLine', { orientation: 'diag', angle: Math.PI / 4, warnBeats: 2 });
  push(sOutro - 2, 'laserLine', { orientation: 'diag', angle: -Math.PI / 4, warnBeats: 2 });

  // --- OUTRO (차분한 마무리 레이저 → STAGE CLEAR!) ---
  for (let b = sOutro, i = 0; b + 3 < totalBeats; b += 4, i++) {
    if (i % 2 === 0) {
      push(b, 'laserLine', { orientation: 'h', row: 0, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'h', row: 4, warnBeats: 2 });
    } else {
      push(b, 'laserLine', { orientation: 'v', col: 0, warnBeats: 2 });
      push(b, 'laserLine', { orientation: 'v', col: 4, warnBeats: 2 });
    }
  }

  return {
    bpm: safeBpm,
    totalBeats,
    breathBeats: [sDrop1 - 1, sDrop2 - 1],
    sections,
    events,
  };
}

const initialChart = buildRunnerChart(120, 0, 121.443);

export const track01Runner = {
  id: 'main_runner',
  title: 'RUNNER',
  subtitle: 'MAIN STAGE · 2:01 · 음원 박자 자동 동기화',
  audioUrl: './assets/audio/stage_track.mp3',
  audioOffsetSec: 0,
  autoSyncBpm: true,
  isMain: true,
  loop: false,
  ...initialChart,
  rebuildForAudio(analysis) {
    const bpm = analysis?.bpm || this.bpm || 120;
    const offset = analysis?.offsetSec ?? this.audioOffsetSec ?? 0;
    const dur = analysis?.durationSec || 121.443;
    const rebuilt = buildRunnerChart(bpm, offset, dur);
    this.bpm = rebuilt.bpm;
    this.audioOffsetSec = offset;
    this.totalBeats = rebuilt.totalBeats;
    this.breathBeats = rebuilt.breathBeats;
    this.sections = rebuilt.sections;
    this.events = rebuilt.events;
    this.subtitle = `MAIN STAGE · 2:01 · ${rebuilt.bpm} BPM 실측 동기화`;
  },
};

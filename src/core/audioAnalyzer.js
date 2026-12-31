/**
 * 브라우저 AudioBuffer 기반 정밀 BPM · 첫 박 위상(offsetSec) · 에너지 분석기.
 * 저역 킥 필터와 전대역 트랜지언트를 혼합한 온셋 곡선으로
 * 자기상관 + 미세 comb-filter 탐색을 수행해 실제 박자에 정확히 맞춘다.
 */
export function analyzeAudioBuffer(audioBuffer, { minBpm = 88, maxBpm = 172 } = {}) {
  const sr = audioBuffer.sampleRate;
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;

  // 1) 10ms 단위 저역 킥 + 전대역 에너지 엔벨로프 계산 (100 Hz)
  const hop = Math.max(1, Math.floor(sr * 0.01));
  const frames = Math.floor(ch0.length / hop);
  const lowEnergy = new Float32Array(frames);
  const fullEnergy = new Float32Array(frames);
  let lp = 0;
  const alpha = 0.065; // ~160Hz 이하 저역 킥 강조

  for (let f = 0; f < frames; f++) {
    let lowSum = 0;
    let fullSum = 0;
    const base = f * hop;
    for (let i = 0; i < hop; i++) {
      const s = (ch0[base + i] + ch1[base + i]) * 0.5;
      lp += (s - lp) * alpha;
      lowSum += lp * lp;
      fullSum += s * s;
    }
    lowEnergy[f] = Math.sqrt(lowSum / hop);
    fullEnergy[f] = Math.sqrt(fullSum / hop);
  }

  // 2) 양의 에너지 변화량(onset) 가중 결합 (킥 70% + 스네어/플럭 30%)
  const onset = new Float32Array(frames);
  for (let f = 1; f < frames; f++) {
    const dl = Math.max(0, lowEnergy[f] - lowEnergy[f - 1]);
    const df = Math.max(0, fullEnergy[f] - fullEnergy[f - 1]);
    onset[f] = dl * 0.72 + df * 0.28;
  }

  // 3) 자기상관으로 1차 BPM 후보 탐색 (중간 80% 리듬 구간)
  const frameRate = sr / hop;
  const startF = Math.floor(frames * 0.08);
  const endF = Math.min(frames, Math.floor(frames * 0.92));

  let coarseBpm = 128;
  let coarseScore = -1;
  const minLag = Math.floor((60 / maxBpm) * frameRate);
  const maxLag = Math.ceil((60 / minBpm) * frameRate);

  for (let lag = minLag; lag <= maxLag; lag++) {
    let score = 0;
    for (let f = startF; f + lag < endF; f++) {
      score += onset[f] * onset[f + lag];
    }
    const bpm = (60 * frameRate) / lag;
    // 전자음악 흔한 템포(118~142 BPM)에 미세 보정으로 1/2박·2배박 오인 방지
    const prior = 1 + 0.05 * Math.exp(-Math.pow((bpm - 130) / 22, 2));
    if (score * prior > coarseScore) {
      coarseScore = score * prior;
      coarseBpm = bpm;
    }
  }

  // 4) 미세 comb-filter로 0.25 BPM 단위 정밀 탐색 (정수 BPM에 가까우면 정수로 깔끔 스냅)
  const scoreGrid = (bpm) => {
    const period = (60 / bpm) * frameRate;
    const phaseSteps = 24;
    let bestPhase = 0;
    let bestSum = -1;
    for (let p = 0; p < phaseSteps; p++) {
      const phase = (p / phaseSteps) * period;
      let sum = 0;
      for (let pos = phase; pos < frames - 2; pos += period) {
        const idx = Math.floor(pos);
        sum += onset[idx] + (onset[idx + 1] || 0) * 0.55 + (onset[idx - 1] || 0) * 0.55;
      }
      if (sum > bestSum) {
        bestSum = sum;
        bestPhase = phase;
      }
    }
    return { sum: bestSum, phase: bestPhase };
  };

  let fineBpm = Math.round(coarseBpm);
  let fineBest = -1;
  let finePhase = 0;
  for (let delta = -2.5; delta <= 2.5; delta += 0.25) {
    const cand = coarseBpm + delta;
    if (cand < minBpm || cand > maxBpm) continue;
    const res = scoreGrid(cand);
    if (res.sum > fineBest) {
      fineBest = res.sum;
      fineBpm = cand;
      finePhase = res.phase;
    }
  }

  const nearestInt = Math.round(fineBpm);
  const snappedBpm = Math.abs(fineBpm - nearestInt) <= 0.4 ? nearestInt : Number(fineBpm.toFixed(1));
  const finalGrid = scoreGrid(snappedBpm);
  const periodFrames = (60 / snappedBpm) * frameRate;
  const offsetSec = (finalGrid.sum > 0 ? finalGrid.phase : finePhase) % periodFrames / frameRate;

  // 5) 1초 단위 에너지 프로파일 (실제 드롭 위치 확인/디버그용)
  const secEnergy = [];
  const secCount = Math.ceil(frames / frameRate);
  let maxSecE = 0.0001;
  for (let s = 0; s < secCount; s++) {
    const a = Math.floor(s * frameRate);
    const b = Math.min(frames, Math.floor((s + 1) * frameRate));
    let sum = 0;
    for (let f = a; f < b; f++) sum += fullEnergy[f];
    const avg = b > a ? sum / (b - a) : 0;
    secEnergy.push(avg);
    if (avg > maxSecE) maxSecE = avg;
  }
  const normalizedEnergy = secEnergy.map((v) => Number((v / maxSecE).toFixed(3)));

  return {
    bpm: snappedBpm,
    rawBpm: Number(fineBpm.toFixed(2)),
    offsetSec: Number(offsetSec.toFixed(3)),
    durationSec: Number(audioBuffer.duration.toFixed(3)),
    energyPerSec: normalizedEnergy,
  };
}

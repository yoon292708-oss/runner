/**
 * 트랙 모듈 레지스트리.
 * Day 5+에서 새 곡을 추가할 때 아래 import + TRACKS 배열에 1줄 추가하면
 * 게임 전체에 자동 반영된다.
 */
import { track01Runner } from './track01_runner.js';
import { track01Monochrome, getTrackBeatMeta } from './track01_monochrome.js';
import { trackDay1Test } from './track00_day1_test.js';

export const TRACKS = [
  track01Runner,
  track01Monochrome,
  trackDay1Test,
];

export function getTrackById(id) {
  return TRACKS.find((t) => t.id === id) || TRACKS[0];
}

export function getSectionAtBeat(track, rawBeat) {
  const len = track.loop ? track.loopBeats : track.totalBeats;
  const localBeat = track.loop ? (rawBeat % len) : Math.min(len - 1, Math.max(0, rawBeat));
  for (const s of track.sections) {
    if (localBeat >= s.startBeat && localBeat <= s.endBeat) {
      return s;
    }
  }
  return track.sections[0];
}

export function computeRank({ cleared, perfectDashCount, grazeCount, score }) {
  if (!cleared) return 'F';
  const bonus = perfectDashCount * 2 + grazeCount;
  if (bonus >= 16 || score >= 3600) return 'S+';
  if (bonus >= 8 || score >= 2800) return 'S';
  if (bonus >= 3 || score >= 2200) return 'A';
  return 'B';
}

export { getTrackBeatMeta };

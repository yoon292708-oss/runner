# RUNNER

5×5 정사각형 흑/백 그리드 안에서 음악 박자에 맞춰 1칸씩 움직이며 공격을 피하는 리듬 탄막 회피 게임입니다.

## 플레이 방법

- **이동**: `WASD` / `↑↓←→` (1회 입력당 정확히 1칸 이동) 또는 칸 클릭/터치
- **비트 대시**: `Space` / `Shift` (정박 시 `PERFECT` 2칸 도약 + 무적 + 게이지 충전)
- **처형 반격 (`OVERDRIVE` 100%)**: `E` / `Enter` / 우클릭 (화면 공격 전원 분쇄 + 보스 타격 + 무적 + `+500`점)
- **기타**: `F` 전체화면 · `R` 즉시 재시작 · `P` / `Esc` 일시정지 · `M` 음소거 · `1`~`6` 구간 점프 · `G` 무적 테스트

## 특징

- **메인 스테이지 `RUNNER`**: Web Audio `decodeAudioData` 기반 실측 BPM·첫 박 오프셋 자동 분석 & 샘플 단위 동기화
- **6종 모듈형 공격 패턴**: `laserLine` · `beatOrb` · `tileBomb` · `crossPulse` · `beatWall` · `sweeperWave` (전원 결정론적 고정 차트 + 가불기 방지 솔버 적용)
- **하이라이트 연출**: 전체 색 반전(`INVERT DROP!`), 동적 카메라 리그(스웨이 틸트·줌 펌프·돌리 패닝·반동 킥), 진화형 흑/백 기하학 보스
- **보조 스테이지**: `MONOCHROME` (80초 오리지널 Web Audio 완성곡) · `PULSE CHECK` (64비트 루프 연습)

## 로컬 실행

ES Modules 사용으로 인해 로컬 HTTP 서버로 실행해야 합니다.

```bash
node server.js --open
```

접속 주소: `http://127.0.0.1:3717`

## 구조

```text
src/
├── core/       # audioClock, audioAnalyzer, arena, player, bossEntity, safetySolver
├── audio/      # musicPlayer, synthEngine
├── engine/     # patternRegistry
├── content/
│   ├── patterns/  # 6종 공격 패턴 모듈
│   └── tracks/    # RUNNER, MONOCHROME, PULSE CHECK
└── game.js     # 메인 루프 및 UI
```

> **참고**: 게임 코드·기하학 그래픽·합성 사운드는 자체 제작 오리지널입니다. `assets/audio/stage_track.mp3` 외부 음원은 공개 배포/수익화 시 라이선스(사용 허락 여부)를 확인해 주세요.

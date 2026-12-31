/**
 * 공격 패턴 모듈 레지스트리.
 * 새 패턴은 src/content/patterns/<name>.js에 만들고 registerPattern으로 등록하면
 * 모든 트랙/보스에서 이름만으로 재사용 가능하다.
 */
const registry = new Map();

export function registerPattern(def) {
  if (!def || !def.id || typeof def.spawn !== 'function') {
    throw new Error('패턴 정의에는 id와 spawn(ctx, params) 함수가 필요합니다.');
  }
  registry.set(def.id, def);
}

export function getPattern(id) {
  return registry.get(id) || null;
}

export function listPatterns() {
  return Array.from(registry.values()).map(({ id, name, description }) => ({
    id,
    name: name || id,
    description: description || '',
  }));
}

export function spawnPattern(id, ctx, params = {}) {
  const def = registry.get(id);
  if (!def) {
    console.warn(`[PatternRegistry] 등록되지 않은 패턴: ${id}`);
    return false;
  }
  def.spawn(ctx, params);
  return true;
}

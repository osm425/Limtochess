// 같은 정수 시드에서 항상 같은 수열을 만드는 Mulberry32 예제.
// 게임의 저장 정책과는 독립적인 개발용 테스트다.
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

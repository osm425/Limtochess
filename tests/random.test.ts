import { expect, test } from 'vitest'
import { createRandom } from '../src/core/random'

const sample = (seed: number) => Array.from({ length: 100 }, createRandom(seed))

test('같은 시드로 다시 시작하면 수열이 같다', () => {
  expect(sample(42)).toEqual(sample(42))
})

test('시드가 바뀌면 수열이 달라진다', () => {
  expect(sample(42)).not.toEqual(sample(43))
})

test('난수는 0 이상 1 미만이다', () => {
  for (const seed of [0, 42, 0xffffffff]) {
    expect(sample(seed).every((n) => n >= 0 && n < 1)).toBe(true)
  }
})

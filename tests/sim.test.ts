import { expect, test } from 'vitest'
import * as R from '../src/core/game'
import { start, tick } from '../src/core/battle'

// 다양한 경로에서 상태를 JSON으로 왕복한 뒤에도 보스 통과와 전멸 처리가 끝나는지 검사한다.
for (const stride of [1,2,4]){
  for (const invest of [true,false]){
    test(`경로 단축 ${stride}칸, 레벨 구매 ${invest?'사용':'미사용'} 진행 상태`,()=>{
      for (let seed = 0; seed < 10; seed++) {
        let g = R.newGame(seed)
        for (let round = 0; round < 124 && g.phase !== 'won' && g.phase !== 'lost'; round++) {
          if (g.phase === 'route') {
            R.enter(g, Math.min(g.next + stride - 1, g.stages.length - 1))
          }
          if (invest) {
            while (g.coins >= 4 && R.level(g) < 65) R.train(g)
          }
          g.offers.forEach((_, i) => R.buy(g, i))
          if (R.current(g).foes.length) {
            R.launch(g)
            g = JSON.parse(JSON.stringify(g))
            const b = start(g)
            for (let j = 0; j < 500 && g.phase === 'battle'; j++) tick(g, b)
          } else {
            R.resolveVisit(g)
          }
          if (g.phase !== 'result' || g.coins < 0) throw Error('결과 처리 오류')
          R.advance(g)
        }
        expect(['won', 'lost']).toContain(g.phase)
        if (g.phase === 'won') expect(R.current(g).level).toBe(75)
      }
    },20_000) // 경로별 10판을 모두 검증하므로 병렬 실행 부하를 감안한다.
  }
}

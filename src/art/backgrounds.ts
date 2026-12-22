import urls from 'virtual:battle-backgrounds'
import type {Stage} from '../core/content'
import {enemies} from '../core/data'
import {createRandom} from '../core/random'

// 적 도감 E번호 → 전투 배경 도감 BG번호. 장 안에서 소속에 맞는 장소만 사용한다.
// 장이 없는 거울 던전·채광 버전은 같은 적의 첫 등록 장소를 공유한다.
const locations=new Map<number,Map<number,number[]>>()
function place(chapter:number|null,codes:number[],images:number[]){
  for(const code of codes){
    const choices=locations.get(code)??new Map<number,number[]>()
    if(!choices.has(-1))choices.set(-1,images)
    if(chapter!==null)choices.set(chapter,images)
    locations.set(code,choices)
  }
}

place(1,[57,112,134,191],[7]) // 불한당
place(0,[112,134,191],[1])
place(1,[10,40,91,124,135,151,153,168,192,195],[3,4,6])
place(1,[28,29,30,31],[2,5])
place(2,[57,112,134,110,182,185,186],[8,10])
place(2,[8,84,155,184],[9,10,16])
place(2,[15,93,146,204],[9,12,13,16])
place(2,[122],[11,12,13])
place(2,[44],[18,19,20,21,22,23,24,25,26])
place(3,[57,112,134,191],[31,39])
place(3,[74,87,142,183],[43]) // 검문소
place(3,[16,17,71,75,99,108,114,148,167],[31,38,39,41])
place(3,[166],[37,40,42,44])
place(4,[1,2,3,24,50,72,76,105,123,128,145,162,190,194],[45,46,52,54,58,61,62,72])
place(4,[54,56,77,139,140,154,157,164,165],[50,53,56,64])
place(4,[78,79,80],[45,46,52,54,61,62])
place(4,[64,65,66,67,68,69,70],[48,49,55,57])
place(4,[115],[60])
place(5,[117,118,119,120,121],[79,92]) // 쌍갈고리 해적단
place(5,[22,23,179],[73,80,83])
place(5,[171,172,173,174,175,176,177,178],[84,85,86,95])
place(5,[49,152],[91])
place(6,[13,181],[102])
place(6,[51,88,97,133],[99,108,109,110,112])
place(6,[21,39,43,55,111,158,163,193,205],[99,108,109,110,111,112])
place(6,[19,116],[103,104,105,106,107])
place(6,[136,137],[97,100])
place(7,[35,95],[120,136,137])
place(7,[63,156],[125,132,138])
place(7,[20,33,73,98,113,170],[121,122,123])
place(7,[25,109,149,196],[131])
place(7,[85,86,143,188],[127,128,129])
place(8,[7,132],[140,142,151,152])
place(8,[27,169],[143])
place(8,[37,38,52,150],[140,141,142,145,146])
place(8,[6,106],[151,152,153,154,155])
place(8,[42,90,94,104,130,131,187],[144,149,150])
place(9,[125,126],[166,169])
place(10,[81],[177,182])
place(10,[83],[181,189])
place(10,[92,100],[183,184,185,186])

// 이벤트 이름이 없는 출현 기록은 적과 장소를 직접 연결한다.
place(null,[11,101,102,103],[210,211,212,213]) // 헬스 치킨
place(null,[14,32,34,53,202],[223,224,225,226,227]) // 육참골단
place(null,[144,189],[222,228,229])
place(null,[203],[375])
place(null,[4,5,41,58,129],[231,232,234,236]) // 시간살인시간
place(null,[18,159],[231,232,233])
place(null,[9,36,89,96,107,127,161],[237,239,240]) // 워프특급
place(null,[59,60,61,62],[250,251,252,253]) // 심야청소
place(null,[197,198,199,200,201],[248,249,250,255])
place(null,[12,45,46,47,48],[362,363,364,365,366,367])
place(null,[26,147,160],[368])

const versions=new Map(enemies.map(row=>[row.id,row]))
export function enemyBackgrounds(id:string,level:number):readonly number[]{
  const row=versions.get(id)
  if(!row)return []
  const code=Number(id.slice(1,4))
  const choices=locations.get(code)
  if(!choices)return []
  // 같은 흑운회라도 본편 버전은 용진빌딩과 구별한다.
  if(id.endsWith('-01')&&[14,32,34,53,202].includes(code))return [375]
  let chapter=-1,distance=Infinity
  for(const [original,source] of row.origins){
    const delta=Math.abs(original!-level)
    if(delta<distance){
      chapter=source!
      distance=delta
    }
  }
  return choices.get(chapter)??choices.get(-1)??[]
}

export function battleBackground(stage:Stage,images=urls){
  // 최초 편성 한 자리당 한 표. 같은 적의 중복 출전은 세되 장소 수나 생존 여부는 반영하지 않는다.
  const pools=stage.foes.map(foe=>enemyBackgrounds(foe.id,stage.level).filter(id=>images[id]))
    .filter(pool=>pool.length)
  if(!pools.length)return
  // 이전 저장에는 전용 시드가 없다. 변하지 않는 스테이지 정보만 사용한다.
  const random=createRandom(stage.scenerySeed??stage.level*65537+stage.event)
  const pool=pools[Math.floor(random()*pools.length)]!
  return images[pool[Math.floor(random()*pool.length)]!]
}

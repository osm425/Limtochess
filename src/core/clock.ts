import {playAction, waitMs, type Beat, type Battle} from './battle'
import type {Game} from './game'

export class BattleClock {
  beat?:Beat
  private action?:Generator<Beat>
  private duration:number
  private remaining:number
  private grace?:number
  constructor(private game:Game,private battle:Battle,
    private motionDuration?:(beat:Beat)=>number|undefined){
    this.duration=this.remaining=waitMs(battle)
  }
  get progress(){return this.duration?1-this.remaining/this.duration:0}

  // 일시정지, 배속, 대상 선택의 시간 배율을 적용한 뒤 호출한다.
  advance(delta:number){
    const b=this.battle
    if(!this.action&&b.step==='end'&&b.queue.length){
      this.grace=this.remaining
      this.remaining=0
    }
    this.remaining-=delta
    if(this.remaining>0)return false
    // 취소되거나 행동 불능인 슬롯은 빈 화면을 만들지 않고 건너뛴다.
    do{
      this.action??=playAction(this.game,b)
      const next=this.action.next()
      this.beat=next.value
      if(next.done){
        this.action=undefined
        b.last=undefined
        if(this.game.phase!=='battle')return true
        this.duration=waitMs(b)
        if(b.step==='end'&&this.grace!==undefined){
          this.duration=this.grace
          this.grace=undefined
        }
      }else{
        const m=next.value
        this.duration=this.motionDuration?.(m)??(m.phase==='rush'?(m.ego?590:380):
          m.phase==='clash'?Math.max(170,410-m.round*22):m.phase==='windup'?0:m.ego?820:610)
      }
      this.remaining+=this.duration
    }while(this.remaining<=0)
    return true
  }
}

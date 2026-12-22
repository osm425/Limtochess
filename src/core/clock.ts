import {egoPresentation,playGroup, waitMs, type Beat, type Battle} from './battle'
import type {Game} from './game'

export class BattleClock {
  beats:Beat[]=[]
  get beat(){return this.beats[0]}
  private action?:Generator<Beat[]>
  private duration:number
  private remaining:number
  private grace?:number
  constructor(private game:Game,private battle:Battle,
    private motionDuration?:(beat:Beat)=>number|undefined){
    this.duration=this.remaining=waitMs(battle)
  }
  get progress(){return this.duration?1-this.remaining/this.duration:0}

  private beatDuration(m:Beat){
    if((m.phase==='clash'||m.phase==='strike')&&m.waiting)return 0
    const motion=this.motionDuration?.(m)
    if(motion!==undefined)return motion
    switch(m.phase){
      case 'rush':return m.ego?590:380
      case 'clash':return Math.max(170,410-m.round*22)
      case 'windup':return 0
      case 'strike':return m.coin.final?(m.ego?820:610):Math.max(170,(m.ego?760:580)/m.coin.total)
    }
  }

  // 일시정지, 배속, 대상 선택의 시간 배율을 적용한 뒤 호출한다.
  advance(delta:number){
    const b=this.battle
    if(!this.action&&b.step==='end'&&b.queue.length){
      this.grace=this.remaining
      this.remaining=0
    }
    // 영상이 끝난 프레임의 경과 시간은 첫 타격의 표시 시간에서 빼지 않는다.
    if(!this.beat||this.duration>0)this.remaining-=delta
    if(this.remaining>0)return false
    // 취소되거나 행동 불능인 슬롯은 빈 화면을 만들지 않고 건너뛴다.
    do{
      this.action??=playGroup(this.game,b)
      const next=this.action.next()
      this.beats=next.done?[]:next.value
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
        if(egoPresentation(this.beat)){
          // 재생 중에는 외부에서 시계를 멈춘다. 종료 직후 접근/준비 동작 없이 타격으로 넘어간다.
          this.duration=this.remaining=0
          return true
        }
        this.duration=Math.max(...this.beats.map(m=>this.beatDuration(m)))
      }
      this.remaining+=this.duration
    }while(this.remaining<=0)
    return true
  }
}

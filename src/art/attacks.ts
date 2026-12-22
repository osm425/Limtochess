import enemies from 'virtual:enemy-art'
import {enemyMotionKey} from './enemies'
import {decodeEnemyTrack} from './enemyClips'
import pack,{motionFits} from 'virtual:identity-art'
import type {Battle,Beat} from '../core/battle'
import type {Move} from '../core/fighter'
import {decodeClip,type Clip} from './gif'

export function motionKey(move?:Move,guard=false){
  if(move?.unit.enemy)return enemyMotionKey(move)
  if(!move?.unit.profile)return
  const u=move.unit
  const index=u.skills.indexOf(move.skill)
  if(guard?u.guard?.kind!=='반격':index<0||index>2)return
  const key=u.profile+'_'+(guard?'counter':'skill'+(index+1))
  if(pack[key])return key
}

export function activeMotion(beat:Beat){
  if(beat.phase!=='windup'&&beat.phase!=='strike')return
  if(beat.phase==='strike'&&beat.waiting)return
  if(beat.ego&&beat.winner===beat.ally)return
  return motionKey(beat.winner)
}

export function counterMotion(beat:Beat){
  if(beat.guard&&beat.left.hp>0&&beat.phase==='strike'&&beat.coin.final&&!beat.waiting)return motionKey(beat.ally,true)
}

export function motionDuration(beat:Beat){
  const key=activeMotion(beat)
  if(!key)return
  if(beat.phase!=='strike'&&beat.phase!=='windup')return
  const total=beat.phase==='windup'?beat.total:beat.coin.total
  const parts=enemies.attacks[key]
  const slot=Number(key.at(-1))
  const ms=parts?.reduce((sum,f)=>sum+(f.ms||420),0)??0
  const duration=Math.max(780,Math.min(2000,ms+280))
  const start=parts?duration*.4:330+slot*135
  const finish=parts?Math.max(duration*.6,520):620+slot*125
  if(beat.phase==='windup')return total<=1?start:Math.max(180,start*1.35/total)
  if(!beat.coin.final)return Math.max(195,Math.min(480,(start+finish)/(total+.6)))
  const recovery=total<=1?finish:Math.max(375,finish*1.35/total)
  return counterMotion(beat)?Math.max(recovery,1120):recovery
}

type Track=Clip|Awaited<ReturnType<typeof decodeEnemyTrack>>
const contacts=new WeakMap<Track,Map<number,number[]>>()
// 원본 클립은 한 번만 해독하고, 각 구간의 중심 부근에서 가장 멀리 뻗은 자세를 고른다.
export function contactTimes(track:Track,count:number){
  if(count<=1)return [track.contact]
  let cache=contacts.get(track)
  if(!cache){cache=new Map();contacts.set(track,cache)}
  const prior=cache.get(count)
  if(prior)return prior
  const points=Array.from({length:count},(_,i)=>(i+.5)/count)
  const scores=points.map(()=>-Infinity)
  for(const f of track.frames){
    const t=f.start/track.time
    const i=Math.floor(t*count),offset=Math.abs(t*count-i-.5)
    if(i>=count||offset>.31)continue
    const score=('reach' in f?f.reach:f.area.right)-.55*offset
    if(score>scores[i]!){points[i]=t;scores[i]=score}
  }
  cache.set(count,points)
  return points
}

export function motionProgress(track:Track,beat:Beat,t:number){
  if(beat.phase==='windup')return t*contactTimes(track,beat.total)[0]!
  if(beat.phase!=='strike')return 0
  const {slot,total,repeat,final}=beat.coin
  const times=contactTimes(track,total)
  const start=times[slot]!
  if(repeat){
    // 현재 타격의 뒷동작과 준비 동작만 잇고 다음 코인의 타격 자세는 남겨 둔다.
    const before=times[slot-1]??0,after=times[slot+1]??1
    return t<.42?start+(after-start)*t:start-(start-before)*.66*(1-t)/.58
  }
  const next=times[slot+1]
  // 조기 처치로 끝나면 뒤 코인의 타격 자세에 들어가기 전 기본 자세로 복귀한다.
  if(final&&t>=.76)return 1
  const end=next===undefined?1:final?start+(next-start)*.48:next
  return start+(end-start)*(final?t/.76:t)
}

type Pending={controller:AbortController;clip?:Track;ready:Promise<void>}
const clips=new Map<string,Pending>()

async function loadMotion(key:string,signal:AbortSignal,pixelBudget:number){
  const parts=enemies.attacks[key]
  if(parts)return decodeEnemyTrack(parts,signal,pixelBudget)
  const response=await fetch(pack[key]!,{signal})
  if(!response.ok)throw Error(String(response.status))
  return decodeClip(new Uint8Array(await response.arrayBuffer()),signal,pixelBudget,motionFits[key])
}

// 진행 중인 모든 합을 우선하고 남는 자리에 다음 행동을 준비한다.
export function prepareMotions(b?:Battle,beats:Beat[]=[]){
  const needed=new Set<string>()
  const limit=Math.max(4,beats.length)
  const add=(key?:string)=>{if(key&&needed.size<limit)needed.add(key)}
  for(const m of beats){
    if(m.preload)add(motionKey(m.preload))
    else if(m.phase==='rush'||m.phase==='clash'){
      if(!m.ego)add(motionKey(m.ally,m.guard))
      add(motionKey(m.foe))
    }else{
      add(activeMotion(m))
      if(m.guard)add(motionKey(m.ally,true))
    }
  }
  if(b)for(const q of b.queue){
    if(needed.size===limit)break
    if(!q.cast&&q.ally?.unit.hp)add(motionKey(q.ally,q.guard))
    if(q.foe?.unit.hp)add(motionKey(q.foe))
  }
  for(const [key,entry] of clips){
    if(needed.has(key))continue
    entry.controller.abort()
    for(const f of entry.clip?.frames??[])f.canvas.width=0
    clips.delete(key)
  }
  for(const key of needed){
    if(clips.has(key))continue
    const controller=new AbortController(),{signal}=controller
    const ready=loadMotion(key,signal,12000000/limit).then(clip=>{
      if(!signal.aborted)clips.get(key)!.clip=clip
    }).catch(err=>{
      if(!signal.aborted)console.warn('공격 동작 대신 기본 자세 사용',key,err)
    })
    clips.set(key,{controller,ready})
  }
}

export function paintMotion(el:HTMLElement,beat:Beat,t:number){
  const primary=activeMotion(beat)
  const counter=counterMotion(beat)
  if(primary)paint(el,primary,beat,t,false)
  if(counter)paint(el,counter,beat,t,true)
}

function paint(el:HTMLElement,key:string,beat:Beat,t:number,counter:boolean){
  const unit=counter?beat.left:'winner' in beat?beat.winner.unit:undefined
  const canvas=el.querySelector<HTMLCanvasElement>(`[data-do="unit:${unit?.key}"] canvas[data-motion="${key}"]`)
  const entry=clips.get(key)
  if(!canvas||!entry)return
  if(!entry.clip){
    // 느린 연결에서도 정지한 프레임에 이미지가 도착할 수 있다.
    canvas.dataset.progress=String(t)
    if(!canvas.dataset.waiting){
      canvas.dataset.waiting='1'
      void entry.ready.then(()=>{
        if(entry.clip&&canvas.isConnected)paint(el,key,beat,Number(canvas.dataset.progress),counter)
      })
    }
    return
  }
  const {frames,time,contact}=entry.clip
  const progress=counter?t/.8:motionProgress(entry.clip,beat,t)
  if(progress>=1){
    canvas.classList.remove('playing')
    return
  }
  let frame=frames.length-1
  while(frame>0&&frames[frame]!.start>time*progress)frame--
  if(canvas.dataset.frame===String(frame))return
  const source=frames[frame]!.canvas
  const placement='size' in entry.clip?entry.clip:entry.clip.frames[frame]!
  const {size,feet,anchor}=placement
  if(canvas.width!==source.width)canvas.width=source.width
  if(canvas.height!==source.height)canvas.height=source.height
  canvas.style.height=size*100+'%'
  canvas.style.bottom=(feet-1)*size*100+'%'
  if('pan' in placement){
    const follow=Math.min(1,progress/contact,(1-progress)/.2)
    canvas.style.transform='translateX('+(-100*(anchor+placement.pan*follow))+'%)'
  }else{
    // 적 SD는 왼쪽, 공격 원본은 오른쪽을 본다. 원점을 기준으로 공격만 반전한다.
    canvas.style.transform='translateX('+(100*(anchor-1))+'%) scaleX(-1)'
  }
  canvas.classList.add('playing')
  const ctx=canvas.getContext('2d')!
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(source,0,0)
  canvas.dataset.frame=String(frame)
}

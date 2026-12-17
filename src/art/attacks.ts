import enemies from 'virtual:enemy-art'
import {enemyMotionKey} from './enemies'
import {decodeEnemyTrack} from './enemyClips'
import pack from 'virtual:identity-art'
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
  if(beat.ego&&beat.winner===beat.ally)return
  return motionKey(beat.winner)
}

export function counterMotion(beat:Beat){
  if(beat.guard&&beat.left.hp>0&&beat.phase==='strike')return motionKey(beat.ally,true)
}

export function motionDuration(beat:Beat){
  const key=activeMotion(beat)
  if(!key)return
  const parts=enemies.attacks[key]
  if(parts){
    const ms=parts.reduce((total,f)=>total+(f.ms||420),0)
    const duration=Math.max(780,Math.min(2000,ms+280))
    return beat.phase==='windup'?duration*.4:Math.max(duration*.6,counterMotion(beat)?1120:520)
  }
  const slot=Number(key.at(-1))
  return beat.phase==='windup'?330+slot*135:620+slot*125
}

type Pending={controller:AbortController;clip?:Clip|Awaited<ReturnType<typeof decodeEnemyTrack>>;ready:Promise<void>}
const clips=new Map<string,Pending>()

async function loadMotion(key:string,signal:AbortSignal,pixelBudget:number){
  const parts=enemies.attacks[key]
  if(parts)return decodeEnemyTrack(parts,signal,pixelBudget)
  const response=await fetch(pack[key]!,{signal})
  if(!response.ok)throw Error(String(response.status))
  return decodeClip(new Uint8Array(await response.arrayBuffer()),signal,pixelBudget)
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
  const progress=counter?t/.8:beat.phase==='windup'?t*contact:contact+(1-contact)*t/.76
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

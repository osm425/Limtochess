import pack from 'virtual:identity-art'
import type {Battle,Beat} from '../core/battle'
import type {Move} from '../core/fighter'
import {decodeClip,type Clip} from './gif'

export function motionKey(move?:Move,guard=false){
  if(!move?.unit.profile)return
  const u=move.unit
  const index=u.skills.indexOf(move.skill)
  if(guard?u.guard?.kind!=='반격':index<0||index>2)return
  const key=u.profile+'_'+(guard?'counter':'skill'+(index+1))
  if(pack[key])return key
}

export function activeMotion(beat:Beat){
  if(beat.ego||!beat.ally)return
  if(beat.phase==='windup'||beat.phase==='strike'){
    if(beat.guard&&beat.left.hp>0&&beat.phase==='strike')return motionKey(beat.ally,true)
    if(beat.winner===beat.ally)return motionKey(beat.ally)
  }
}

export function motionDuration(beat:Beat){
  const key=activeMotion(beat)
  if(!key)return
  if(beat.guard)return 1120
  const slot=Number(key.at(-1))
  return beat.phase==='windup'?330+slot*135:620+slot*125
}

type Pending={controller:AbortController;clip?:Clip;ready:Promise<void>}
const clips=new Map<string,Pending>()

// 현재 동작과 이후 두 동작만 준비하고 합 패배, 예약 변경, 철수 때 정리한다.
export function prepareMotions(b?:Battle,m?:Beat){
  const needed=new Set<string>()
  const add=(key?:string)=>{if(key)needed.add(key)}
  if(m&&!m.ego){
    if(m.phase==='rush'||m.phase==='clash')add(motionKey(m.ally,m.guard))
    else add(activeMotion(m))
  }
  if(b)for(const q of b.queue){
    if(needed.size===3)break
    if(!q.cast&&q.ally?.unit.hp)add(motionKey(q.ally,q.guard))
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
    const ready=fetch(pack[key]!,{signal}).then(async response=>{
      if(!response.ok)throw Error(String(response.status))
      const clip=await decodeClip(new Uint8Array(await response.arrayBuffer()),signal)
      if(!signal.aborted)clips.get(key)!.clip=clip
    }).catch(err=>{
      if(!signal.aborted)console.warn('공격 동작 대신 기본 자세 사용',key,err)
    })
    clips.set(key,{controller,ready})
  }
}

export function paintMotion(el:HTMLElement,beat:Beat,t:number){
  const key=activeMotion(beat)
  if(!key)return
  const canvas=el.querySelector<HTMLCanvasElement>('canvas.attackFrames')
  const entry=clips.get(key)
  if(!canvas||!entry)return
  if(!entry.clip){
    // 느린 연결에서도 정지한 프레임에 이미지가 도착할 수 있다.
    canvas.dataset.progress=String(t)
    if(!canvas.dataset.waiting){
      canvas.dataset.waiting='1'
      void entry.ready.then(()=>{
        if(entry.clip&&canvas.isConnected)paintMotion(el,beat,Number(canvas.dataset.progress))
      })
    }
    return
  }
  const {frames,time,contact,size,anchor,pan,feet}=entry.clip
  const progress=beat.guard?t/.8:beat.phase==='windup'?t*contact:contact+(1-contact)*t/.76
  if(progress>=1){
    canvas.classList.remove('playing')
    return
  }
  let frame=frames.length-1
  while(frame>0&&frames[frame]!.start>time*progress)frame--
  if(canvas.dataset.frame===String(frame))return
  const source=frames[Math.max(0,frame)]!.canvas
  if(!canvas.classList.contains('playing')){
    canvas.width=source.width;canvas.height=source.height
    canvas.style.height=size*100+'%'
    canvas.style.bottom=(feet-1)*size*100+'%'
    canvas.classList.add('playing')
  }
  const follow=Math.min(1,progress/contact,(1-progress)/.2)
  canvas.style.transform='translateX('+(-100*(anchor+pan*follow))+ '%)'
  const ctx=canvas.getContext('2d')!
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(source,0,0)
  canvas.dataset.frame=String(frame)
}

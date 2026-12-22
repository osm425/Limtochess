import scenes from 'virtual:ego-art'
import {egoPresentation,type Beat} from '../core/battle'
import type {Cast} from '../core/fighter'
import {power} from '../core/status'
import {icon} from '../icons'
import {EgoFilm} from './egoFilm'
import {glass,drawFilm,holdMs,revealMs} from './egoGlass'

type Trigger=Pick<Cast,'id'|'mode'>
export function egoMedia({id,mode}:Trigger,turn:number,bullets:number){
  const phase=mode==='각성'?'각성':'침식'
  const art=scenes[id+'_'+phase]
  if(!art?.clips.length)return
  // 마탄은 탄환 수, 발동 조건이 표기되지 않은 A/B 등은 턴 순서로 선택한다.
  const index=id===21108?Math.min(art.clips.length,Math.max(1,bullets))-1:
    Math.max(0,turn-1)%art.clips.length
  return {image:art.still,gif:art.clips[index]!,phase}
}

type Media=NonNullable<ReturnType<typeof egoMedia>>
class Sequence{
  private controller=new AbortController()
  private root=document.createElement('section')
  private canvas=document.createElement('canvas')
  private ctx=this.canvas.getContext('2d')!
  private image=new Image()
  private film?:EgoFilm
  private intro?:ReturnType<typeof glass>
  private time=0
  private waiting=0
  private failed=false
  private loaded=false
  private ready=false
  private pause=document.createElement('button')
  private speed=document.createElement('button')

  constructor(private media:Media,private id:number,private app:HTMLElement){
    this.root.className='egoSequence'
    this.root.dataset.phase=media.phase
    this.root.setAttribute('aria-label','E.G.O '+media.phase)
    const controls=document.createElement('div')
    const skip=document.createElement('button')
    skip.dataset.do='skipEgo'
    skip.innerHTML='건너뛰기 '+icon('next')
    this.pause.dataset.do='pause'
    this.speed.dataset.do='speed'
    controls.append(this.pause,this.speed,skip)
    this.root.append(this.canvas,controls)
    this.app.inert=true
    document.body.append(this.root)
    this.image.src=media.image
    this.image.decode().then(()=>{this.loaded=true}).catch(()=>{this.failed=true})
    void this.load()
  }

  private async load(){
    const {signal}=this.controller
    try{
      const response=await fetch(this.media.gif,{signal})
      if(!response.ok)throw Error(String(response.status))
      const bytes=await response.arrayBuffer()
      if(!signal.aborted)this.film=new EgoFilm(new Uint8Array(bytes))
    }catch{this.failed=true}
  }

  controls(paused:boolean,speed:number){
    this.pause.innerHTML=icon(paused?'play':'pause')
    this.pause.setAttribute('aria-label',paused?'재개':'일시정지')
    this.speed.textContent=speed+'×'
    this.speed.setAttribute('aria-label','전투 배속 '+speed+'배')
  }

  advance(delta:number,elapsed:number){
    if(this.failed)return false
    const w=this.root.clientWidth,h=this.root.clientHeight
    if(!w||!h)return true
    const ratio=Math.min(devicePixelRatio,1800/Math.max(w,h),Math.sqrt(1700000/(w*h)))
    const width=Math.round(w*ratio),height=Math.round(h*ratio)
    const resized=width!==this.canvas.width||height!==this.canvas.height
    if(resized){
      this.canvas.width=width;this.canvas.height=height
      this.intro=undefined
    }
    // 네트워크 대기는 배속의 영향을 받지 않으며, 파일 손상 시에도 전투는 재개된다.
    if(!this.ready&&this.film){
      const status=this.film.advance(0)
      if(status==='done')return false
      this.ready=status!=='waiting'
    }
    if(!this.loaded||!this.ready){
      this.waiting+=elapsed
      if(this.waiting>12000)return false
      if(!this.loaded)return true
    }
    if(this.time<revealMs){
      this.time=Math.min(this.ready?revealMs:holdMs,this.time+delta)
      this.intro??=glass(this.image,width,height,this.id,this.media.phase==='침식')
      this.intro(this.ctx,this.time,this.ready?this.film?.screen.canvas:undefined)
      this.canvas.style.visibility='visible'
      if(this.time===revealMs){
        this.intro=undefined
        this.root.classList.add('playing')
        this.waiting=0
      }
      return true
    }
    const status=this.film!.advance(delta)
    if(status==='done')return false
    this.waiting=status==='waiting'?this.waiting+elapsed:0
    if(this.waiting>12000)return false
    if(status==='changed'||resized)drawFilm(this.ctx,this.film!.screen.canvas)
    return true
  }

  close(){
    this.controller.abort()
    this.image.removeAttribute('src')
    this.film?.close()
    this.canvas.width=0
    this.root.remove()
    this.app.inert=false
  }
}

// 화면을 다시 그리거나 배속을 바꿔도 같은 발동을 두 번 재생하지 않는다.
export class EgoDirector{
  private last?:Beat
  private sequence?:Sequence
  constructor(private app:HTMLElement){}
  sync(beat?:Beat,turn=1,paused=false,speed=1){
    if(this.last!==beat){
      this.skip()
      this.last=beat
      const cast=egoPresentation(beat)
      if(beat&&cast){
        const media=egoMedia(cast,turn,power(beat.left,'마탄'))
        if(media)this.sequence=new Sequence(media,cast.id,this.app)
      }
    }
    this.sequence?.controls(paused,speed)
  }
  advance(delta:number,elapsed:number){
    if(!this.sequence)return false
    try{
      if(this.sequence.advance(delta,elapsed))return true
    }catch(err){console.warn('E.G.O 연출 종료',err)}
    this.skip()
    return false
  }
  skip(){
    this.sequence?.close()
    this.sequence=undefined
  }
}

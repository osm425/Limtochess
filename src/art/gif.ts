import type {MotionFit} from 'virtual:identity-art'
import {measurePose,standingFit} from './spriteSize'

// GIF를 프레임별로 읽되 LZW 해제와 색상 처리는 브라우저에 맡긴다.
// <img>의 독립적인 무한 반복 시계 대신 전투 진행률로 프레임을 고른다.
export function gifParts(bytes:Uint8Array){
  const word=(i:number)=>bytes[i]!+256*bytes[i+1]!
  const palette=(flags:number)=>flags&128?6<<(flags&7):0
  const width=word(6),height=word(8)
  if(!width||!height||width*height>16000000||String.fromCharCode(...bytes.slice(0,3))!=='GIF'){
    throw Error('GIF 헤더 오류')
  }
  let pos=13+palette(bytes[10]!)
  const header=bytes.slice(0,pos)
  const frames=[]
  let control=new Uint8Array()
  function blocks(){
    while(pos<bytes.length){
      const length=bytes[pos++]!
      if(!length)return
      pos+=length
    }
    throw Error('GIF 데이터 누락')
  }
  while(pos<bytes.length){
    const marker=bytes[pos++]
    if(marker===0x3b)break
    if(marker===0x21){
      const kind=bytes[pos++],start=pos-2
      blocks()
      if(kind===0xf9)control=bytes.slice(start,pos)
      continue
    }
    if(marker!==0x2c)throw Error('GIF 프레임 오류')
    const start=pos-1
    const x=word(pos),y=word(pos+2),w=word(pos+4),h=word(pos+6)
    if(!w||!h||x+w>width||y+h>height)throw Error('GIF 영역 오류')
    pos+=10+palette(bytes[pos+8]!)
    blocks()
    const local=header.slice()
    local.set(bytes.subarray(start+5,start+9),6)
    const patch=bytes.slice(start,pos)
    patch.fill(0,1,5)
    const disposal=(control[3]!>>2)&7
    const delay=10*((control[4]??0)+256*(control[5]??0))
    const blob=new Blob([local,control,patch,new Uint8Array([0x3b])],{type:'image/gif'})
    frames.push({x,y,w,h,disposal,delay:Math.min(260,Math.max(35,delay||100)),blob})
    control=new Uint8Array()
  }
  if(!frames.length)throw Error('GIF 프레임 없음')
  return {width,height,frames}
}

function layer(width:number,height:number){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  return canvas.getContext('2d',{willReadFrequently:true})!
}

// 첫 자세의 중심과 각 프레임의 무기 도달 범위를 작은 표본에서 측정한다.
function bounds(ctx:CanvasRenderingContext2D,frame:HTMLCanvasElement){
  const n=64
  ctx.clearRect(0,0,n,n)
  ctx.drawImage(frame,0,0,n,n)
  const rgba=ctx.getImageData(0,0,n,n).data
  let x=0,count=0,right=0
  for(let i=0;i<n*n;i++){
    if(rgba[i*4+3]!<60)continue
    x+=i%n;count++
    right=Math.max(right,i%n+1)
  }
  return {x:count?x/count/n:.5,right:right/n}
}

export type Clip=Awaited<ReturnType<typeof decodeClip>>
export async function decodeClip(bytes:Uint8Array,signal:AbortSignal,pixelBudget=3000000,fit?:MotionFit){
  const gif=gifParts(bytes)
  // 긴 스킬도 보관 중인 픽셀을 클립당 약 12 MiB 이내로 제한한다.
  const scale=Math.min(1,960/gif.width,460/gif.height,Math.sqrt(pixelBudget/(gif.width*gif.height*gif.frames.length)))
  const w=Math.max(1,Math.round(gif.width*scale)),h=Math.max(1,Math.round(gif.height*scale))
  const probe=layer(64,64),base=layer(w,h)
  const frames:{canvas:HTMLCanvasElement;area:ReturnType<typeof bounds>;start:number}[]=[]
  let time=0
  for(const part of gif.frames){
    signal.throwIfAborted()
    const bitmap=await createImageBitmap(part.blob)
    const surface=layer(w,h)
    const x=Math.round(part.x*w/gif.width),y=Math.round(part.y*h/gif.height)
    const dx=Math.round((part.x+part.w)*w/gif.width)-x,dy=Math.round((part.y+part.h)*h/gif.height)-y
    surface.drawImage(base.canvas,0,0)
    surface.drawImage(bitmap,x,y,dx,dy)
    bitmap.close()
    if(part.disposal===2)base.clearRect(x,y,dx,dy)
    else if(part.disposal!==3){
      base.clearRect(0,0,w,h)
      base.drawImage(surface.canvas,0,0)
    }
    const area=bounds(probe,surface.canvas)
    frames.push({canvas:surface.canvas,area,start:time})
    time+=part.delay
  }
  const first=frames[0]!.area
  // 가장 멀리 뻗는 중간 자세를 타격 기준점으로 삼는다.
  const score=(f:typeof frames[number])=>f.area.right-.55*Math.abs(f.start/time-.52)
  const choices=frames.filter(f=>f.start/time>=.25&&f.start/time<=.78)
  const hit=choices.length?choices.reduce((a,b)=>score(a)>score(b)?a:b):frames[frames.length>>1]!
  const contact=choices.length?hit.start/time:.5
  // 신규·교체 파일과 적 GIF는 기존 방식으로 측정한다.
  const calibrated=standingFit(fit,gif.width,gif.height)
  const {size,feet}=calibrated??measurePose(frames[0]!.canvas)
  // 긴 돌진은 원래 궤적을 유지하되 상대를 너무 멀리 지나치지 않도록 화면 중심을 이동한다.
  const anchor=calibrated?.center??Math.max(.23,Math.min(.72,first.x))
  const span=size*w/h
  const pan=Math.max(0,hit.area.x-anchor-.6/span)-
    Math.min(.35,Math.max(0,anchor+.42/span-hit.area.right))
  return {frames,time,contact,size,anchor,pan,feet}
}

import type {EnemyPart} from 'virtual:enemy-art'
import {decodeClip} from './gif'

type Placement={anchor:number;feet:number;size:number}
type Frame=Placement & {canvas:HTMLCanvasElement;start:number;reach:number}

async function still(blob:Blob){
  const bitmap=await createImageBitmap(blob)
  const canvas=document.createElement('canvas')
  canvas.width=bitmap.width;canvas.height=bitmap.height
  canvas.getContext('2d')!.drawImage(bitmap,0,0)
  bitmap.close()
  return {time:420,frames:[{canvas,start:0,area:{right:1}}]}
}

// 구간마다 잘린 여백과 해상도가 달라도 자료의 원점(x,y)이 발밑에 오도록 맞춘다.
export async function decodeEnemyTrack(parts:EnemyPart[],signal:AbortSignal,pixelBudget=3000000){
  const frames:Frame[]=[]
  let time=0
  for(const {url,x,y,w,h,ms} of parts){
    const response=await fetch(url,{signal})
    if(!response.ok)throw Error('적 공격 모션 '+response.status)
    const strip=ms?await decodeClip(new Uint8Array(await response.arrayBuffer()),signal,pixelBudget/parts.length)
      :await still(await response.blob())
    const duration=ms||strip.time
    const size=Math.min(1.45,.94*h/y,2.8*h/w)
    for(const f of strip.frames){
      frames.push({canvas:f.canvas,start:time+duration*f.start/strip.time,
        anchor:x/w,feet:y/h,size,reach:(f.area.right-x/w)*size*w/h})
    }
    time+=duration
  }
  // 여러 구간도 한 번의 피해 판정만 갖는다.
  const score=(f:Frame)=>f.reach-.75*Math.abs(f.start/time-.52)
  const middle=frames.filter(f=>f.start>=time*.22&&f.start<=time*.78)
  const contact=middle.length?middle.reduce((a,b)=>score(a)>=score(b)?a:b).start/time:.5
  return {frames,time,contact}
}

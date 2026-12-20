import type {EnemyPart} from 'virtual:enemy-art'
import {decodeClip} from './gif'
import {measurePose} from './spriteSize'

type Placement={anchor:number;feet:number;size:number}
type Frame=Placement & {canvas:HTMLCanvasElement;start:number;reach:number}

async function still(blob:Blob){
  const bitmap=await createImageBitmap(blob)
  const canvas=document.createElement('canvas')
  canvas.width=bitmap.width;canvas.height=bitmap.height
  canvas.getContext('2d')!.drawImage(bitmap,0,0)
  bitmap.close()
  return {...measurePose(canvas),time:420,frames:[{canvas,start:0,area:{right:1}}]}
}

// 구간별로 첫 자세의 높이와 발 위치를 맞추고 원본의 가로 기준점을 유지한다.
export async function decodeEnemyTrack(parts:EnemyPart[],signal:AbortSignal,pixelBudget=3000000){
  const frames:Frame[]=[]
  let time=0
  for(const {url,x,w,h,ms} of parts){
    const response=await fetch(url,{signal})
    if(!response.ok)throw Error('적 공격 모션 '+response.status)
    const strip=ms?await decodeClip(new Uint8Array(await response.arrayBuffer()),signal,pixelBudget/parts.length)
      :await still(await response.blob())
    const duration=ms||strip.time
    const {size,feet}=strip
    for(const f of strip.frames){
      frames.push({canvas:f.canvas,start:time+duration*f.start/strip.time,
        anchor:x/w,feet,size,reach:(f.area.right-x/w)*size*w/h})
    }
    time+=duration
  }
  // 단일 코인의 타격점이다. 다중 코인은 전체 트랙에서 구간별로 타격점을 찾는다.
  const score=(f:Frame)=>f.reach-.75*Math.abs(f.start/time-.52)
  const middle=frames.filter(f=>f.start>=time*.22&&f.start<=time*.78)
  const contact=middle.length?middle.reduce((a,b)=>score(a)>=score(b)?a:b).start/time:.5
  return {frames,time,contact}
}

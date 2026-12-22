import {gifParts} from './gif'

type Part=ReturnType<typeof gifParts>['frames'][number]
type Patch={part:Part;bitmap:ImageBitmap}

// 긴 연출도 전체 프레임을 RGBA 캔버스로 보관하지 않는다.
// 앞쪽 다섯 장의 패치와 현재 화면, 복원용 버퍼만 유지한다.
export class EgoFilm{
  private pending:Part[]
  private queue:Patch[]=[]
  private loading=false
  private closed=false
  private remaining=0
  private base:CanvasRenderingContext2D
  readonly screen:CanvasRenderingContext2D
  private failure=false
  constructor(bytes:Uint8Array){
    const {width,height,frames}=gifParts(bytes)
    this.pending=frames.reverse()
    const layer=()=>{
      const canvas=document.createElement('canvas')
      canvas.width=width
      canvas.height=height
      return canvas.getContext('2d')!
    }
    this.base=layer()
    this.screen=layer()
    void this.fill()
  }
  private async fill(){
    if(this.loading||this.closed||this.failure)return
    this.loading=true
    try{
      while(this.pending.length&&this.queue.length<5&&!this.closed){
        const part=this.pending.pop()!
        const bitmap=await createImageBitmap(part.blob)
        if(this.closed)bitmap.close()
        else this.queue.push({part,bitmap})
      }
    }catch{this.failure=true}
    finally{this.loading=false}
  }
  private composite({part,bitmap}:Patch){
    const {x,y,w,h,disposal}=part
    const {base,screen}=this
    screen.globalCompositeOperation='copy'
    screen.drawImage(base.canvas,0,0)
    screen.globalCompositeOperation='source-over'
    screen.drawImage(bitmap,x,y,w,h)
    bitmap.close()
    if(disposal===3)return
    base.globalCompositeOperation='copy'
    base.drawImage(screen.canvas,0,0)
    if(disposal===2)base.clearRect(x,y,w,h)
  }
  // 할당된 시간이 끝난 프레임만 넘긴다. 늦은 디코딩은 프레임 유실 없이 기다린다.
  advance(delta:number){
    if(this.closed||this.failure)return 'done'
    this.remaining-=delta
    let changed=false
    while(this.remaining<=0){
      const patch=this.queue.shift()
      if(!patch){
        if(!this.loading&&!this.pending.length)return 'done'
        this.remaining=0
        break
      }
      this.composite(patch)
      this.remaining+=patch.part.delay
      changed=true
      void this.fill()
    }
    return changed?'changed':this.remaining>0?'held':'waiting'
  }
  close(){
    this.closed=true
    for(const p of this.queue)p.bitmap.close()
    this.queue.length=this.pending.length=0
    this.screen.canvas.width=this.base.canvas.width=0
  }
}

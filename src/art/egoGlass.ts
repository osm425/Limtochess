import {createRandom} from '../core/random'

export const holdMs=820,crackMs=270,burstMs=440
export const revealMs=holdMs+crackMs+burstMs
const tau=Math.PI*2
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
type Point={x:number;y:number}
type Shard={path:Path2D;center:Point;spin:number;speed:number;ring:number}

// 인접한 조각끼리 꼭짓점을 공유해 갈라지기 전에는 틈이 생기지 않게 한다.
function fracture(w:number,h:number,seed:number){
  const rng=createRandom(seed),n=17
  const hit={x:w*.48,y:h*.46}
  const radius=Math.hypot(w,h)*.66
  const angles=Array.from({length:n},(_,i)=>(i+.7*rng())*tau/n)
  const rings=[0,.074,.23,.49,1].map((r,k)=>angles.map(a=>{
    const t=a+(rng()-.5)*.082,d=radius*r*(k===4?1:.68+rng()*.66)
    return {x:hit.x+d*Math.cos(t),y:hit.y+d*Math.sin(t)}
  }))
  const shards:Shard[]=[]
  function piece(ring:number,points:Point[]){
    const path=new Path2D()
    const center={x:0,y:0}
    for(const p of points){
      path.lineTo(p.x,p.y)
      center.x+=p.x/points.length
      center.y+=p.y/points.length
    }
    path.closePath()
    shards.push({ring,path,center,speed:.56+.72*rng(),spin:(rng()-.5)*1.45})
  }
  for(let k=0;k<rings.length-1;k++){
    for(let i=0;i<n;i++){
      const j=(i+1)%n,inner=rings[k]!,outer=rings[k+1]!
      const a=inner[i]!,b=outer[i]!,c=outer[j]!,d=inner[j]!
      if(!k)piece(k,[a,b,c])
      else if(rng()<.42){piece(k,[a,b,c]);piece(k,[a,c,d])}
      else piece(k,[a,b,c,d])
    }
  }
  return {hit,shards,radius}
}

// 원형 원화는 전부 보여 주고 빈 공간에는 같은 원화의 색을 넓게 깐다.
function plate(image:HTMLImageElement,w:number,h:number){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')!,side=Math.min(w,h),r=side*.49
  c.translate(w/2,h/2)
  c.fillStyle='#06060b'
  c.fillRect(-w/2,-h/2,w,h)
  const cover=Math.hypot(w,h)*1.24
  c.globalAlpha=.56
  c.drawImage(image,-cover/2,-cover/2,cover,cover)
  c.globalAlpha=1
  const edge=c.createRadialGradient(0,0,r*.8,0,0,cover*.46)
  edge.addColorStop(0,'#08060c44');edge.addColorStop(1,'#03020aeb')
  c.fillStyle=edge
  c.fillRect(-w/2,-h/2,w,h)
  c.lineWidth=side/900
  for(const scale of [1.016,1.046,1.15,1.4,1.412]){
    c.strokeStyle=scale===1.016?'#fbe6bdaf':'#eedac14a'
    c.beginPath();c.arc(0,0,r*scale,0,tau);c.stroke()
  }
  for(let i=0;i<120;i++){
    c.rotate(tau/120)
    c.beginPath();c.moveTo(0,r*1.047);c.lineTo(0,r*(i%5?1.063:1.107));c.stroke()
  }
  c.drawImage(image,-r,-r,2*r,2*r)
  return canvas
}

export function drawFilm(c:CanvasRenderingContext2D,frame:HTMLCanvasElement){
  const {width:w,height:h}=c.canvas
  const full=Math.max(w/frame.width,h/frame.height)
  const fit=Math.min(w/frame.width,h/frame.height)
  // 세로 화면이나 울트라와이드에서도 양 옆의 주인공과 타격 대상이 잘리지 않게 한다.
  const scale=full/fit>1.28?fit:full
  if(scale!==full){
    c.drawImage(frame,0,0,w,h)
    c.fillStyle='rgba(3,4,11,.82)'
    c.fillRect(0,0,w,h)
  }
  const fw=frame.width*scale,fh=frame.height*scale
  c.drawImage(frame,(w-fw)/2,(h-fh)/2,fw,fh)
}

export function glass(image:HTMLImageElement,w:number,h:number,seed:number,corrosion:boolean){
  const still=plate(image,w,h)
  const {hit,shards,radius}=fracture(w,h,seed)
  const light=corrosion?'#bb54ff':'#ffce19'
  const core=corrosion?'#f2caff':'#fff8af'
  const edge=corrosion?'#7911c7':'#ff9d00'
  const thickness=Math.max(1,Math.min(w,h)/520)
  return (c:CanvasRenderingContext2D,t:number,frame?:HTMLCanvasElement)=>{
    const crack=clamp((t-holdMs)/crackMs)
    const burst=clamp((t-holdMs-crackMs)/burstMs)
    if(burst&&frame)drawFilm(c,frame)
    else if(burst)c.clearRect(0,0,w,h)
    else{
      c.fillStyle='#06050b';c.fillRect(0,0,w,h)
    }
    c.save()
    const zoom=1+.048*clamp(t/holdMs)
    c.translate(w*(1-zoom)/2,h*(1-zoom)/2)
    c.scale(zoom,zoom)
    if(!burst)c.drawImage(still,0,0)
    else{
      const glow=c.createRadialGradient(hit.x,hit.y,0,hit.x,hit.y,radius)
      glow.addColorStop(0,core);glow.addColorStop(.23,light);glow.addColorStop(1,edge)
      c.fillStyle=glow;c.globalAlpha=1-clamp((burst-.04)*2.05)
      c.fillRect(0,0,w,h)
    }
    if(crack>0)for(const {path,center,spin,speed,ring} of shards){
      const power=clamp(crack*4.5-ring)
      if(!power)continue
      c.save()
      if(burst){
        const u=burst*burst*speed
        const dx=center.x-hit.x,dy=center.y-hit.y
        const push=u*radius*1.65/Math.max(1,Math.hypot(dx,dy))
        c.translate(center.x+dx*push,center.y+dy*push+u*h*.19)
        c.rotate(spin*u)
        c.scale(1+u*.22,1+u*.22)
        c.translate(-center.x,-center.y)
        c.globalAlpha=clamp((1-burst)*2.5)
        c.save();c.clip(path);c.drawImage(still,0,0);c.restore()
      }else c.globalAlpha=power
      c.lineJoin='round'
      c.strokeStyle=light
      c.lineWidth=thickness*(.45+power*1.6)
      if(!burst){c.shadowColor=light;c.shadowBlur=thickness*5}
      c.stroke(path)
      c.shadowBlur=0;c.strokeStyle=core;c.lineWidth=thickness*.52
      c.stroke(path)
      c.restore()
    }
    c.restore()
  }
}

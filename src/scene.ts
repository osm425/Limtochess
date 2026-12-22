import { deck } from './deck'
import { battleBackground } from './art/backgrounds'
import type { Stage } from './core/content'
import { createRandom } from './core/random'

// 준비 단계에서 한 장만 불러온다. 같은 전투를 다시 그릴 때는 이미지를 교체하지 않는다.
let prepared:{stage:Stage;image?:HTMLImageElement}|undefined
export function prepareScene(stage:Stage){
  if(prepared?.stage===stage)return prepared.image
  prepared={stage}
  const url=battleBackground(stage)
  if(!url)return
  const image=new Image()
  image.alt=''
  image.src=url
  prepared.image=image
  return image
}

// 정적 배경. 층마다 같은 도시가 재현되도록 화면 난수와 게임 난수를 분리한다.
export function paint(floor:number,stage?:Stage){
  const root=document.querySelector<HTMLElement>('#landscape')!
  if(stage){
    const image=prepareScene(stage)
    if(image&&(!image.complete||image.naturalWidth)){
      image.onerror=()=>{
        // 전투에서 이미 나갔으면 이전 요청의 오류로 새 배경을 덮지 않는다.
        if(image.parentNode!==root)return
        prepared={stage}
        paint(floor,stage)
      }
      root.replaceChildren(image)
      return
    }
  }
  const canvas=document.createElement('canvas')
  const w=canvas.width=2100,h=canvas.height=1050
  const c=canvas.getContext('2d')!, random=createRandom(551+floor)
  const span=(n:number)=>random()*n
  const box=(x:number,y:number,w:number,h:number,color:string)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h)
  }
  function line(points:number[][],color:string,width=1){
    c.beginPath();points.forEach(([x,y])=>c.lineTo(x!,y!));c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  function disc(x:number,y:number,r:number,fill:string){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill()
  }
  const x=1390,y=333
  const sky=c.createLinearGradient(0,0,0,h)
  sky.addColorStop(0,'#0c1824');sky.addColorStop(.27,'#405962');sky.addColorStop(.51,'#b9ac8c');sky.addColorStop(.84,'#283943')
  c.fillStyle=sky;c.fillRect(0,0,w,h)
  const glow=c.createRadialGradient(x,y,5,x,y,630)
  glow.addColorStop(0,'#ffedbb');glow.addColorStop(.33,'#efb96bbb');glow.addColorStop(1,'#e8a96300')
  c.fillStyle=glow;c.fillRect(0,0,w,h)
  for(let i=0;i<410;i++)disc(span(w),span(420),span(1.6),'#fff7c982')
  disc(x,y,144,'#ffe1a2');disc(x,y,140,'#ffedbd')
  for(const r of [161,166,226,286]){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.strokeStyle='#ffdf9b77';c.lineWidth=1;c.stroke()
  }
  for(let j=0;j<120;j++){
    const a=Math.PI*j/60
    line([166,j%5?170:182].map(r=>[x+r*Math.cos(a),y+r*Math.sin(a)]),'#ffe6aea0',1.4)
  }
  for(let i=0;i<230;i++){
    const u=span(w),v=span(520),r=span(340)+20
    c.beginPath();c.ellipse(u,v,r,r*(span(.035)+.005),-.06,0,Math.PI*2)
    c.fillStyle=i%2?'#20353f16':'#ffe6b414';c.fill()
  }
  // 건물과 안테나, 고가 철교
  function tower(u:number,v:number,d:number,color:string){
    box(u,v,d,h-v,color);box(u-3,v-7,d+6,8,color)
    box(u+3,v-d*.22,d*.58,d*.26,color)
    if(random()<.6){
      box(u+d/3,v-d*1.1,2,d,color)
      box(u+d/3,v-d*1.1,3,3,'#ffb459')
    }
    for(let yy=v+10;yy<740;yy+=11)
      for(let xx=u+4;xx<u+d-4;xx+=8)
        if(random()<.19)box(xx,yy,3+span(3),span(5)+1,random()<.5?'#ffd38483':'#f09e5566')
  }
  for(let j=0;j<3;j++){
    for(let u=-15;u<w;){
      const d=14+span(32)+j*10
      const v=470+100*j+span(95)-span(132)-Math.abs(x-u)*.105
      tower(u,v,d,['#54636594','#344854c9','#233741'][j]!)
      u+=d+span(9)
    }
  }
  function spire(u:number,v:number,d:number,color:string){
    tower(u,v,d,color)
    for(let i=0;i<4;i++)box(u+i*d*.1+2,v-d*.33*i,d*(.94-i*.2),d*.4,color)
    box(u+d*.44,v-1.53*d,d*.06,d,color)
    line([[u-6,v+110],[u+d*.47,v-d*1.6],[u+d+6,v+110]],color,3)
    for(let i=0;i<6;i++)box(u+d*.22,v-i*13,d*.55,2,color)
    box(u+d*.46,v-1.6*d,4,5,'#ffbf6d')
    for(let i=0;i<3;i++)box(u+d*(.3+i*.14),v-28,4,30,'#f6c473ad')
  }
  spire(980,301,98,'#253844');spire(1092,372,72,'#253844')
  spire(1608,332,80,'#253844');spire(1700,244,112,'#1c303b')
  spire(430,320,124,'#203540')
  const fog=c.createLinearGradient(0,280,0,790)
  fog.addColorStop(0,'#fdda9b00');fog.addColorStop(.56,'#ffca8970');fog.addColorStop(1,'#0d141d')
  c.fillStyle=fog;c.fillRect(0,0,w,h)
  for(let u=-120;u<w;u+=170){
    c.beginPath();c.arc(u+85,659,84,Math.PI,Math.PI*2);c.strokeStyle='#172932';c.lineWidth=19;c.stroke()
    box(u-10,659,20,350,'#172932');box(u-2,551,5,35,'#172932')
    line([[u,552],[u+170,552]],'#172932',2)
  }
  box(0,566,w,15,'#172932')
  for(let i=0;i<30;i++)tower(span(w),635+span(230),span(145)+42,'#101e26')
  for(const u of [64,255,1880,2050]){
    const v=110+span(180)
    box(u,v,14,h,'#101c24');box(u-45,v+18,104,8,'#101c24')
    for(let k=0;k<3;k++){
      c.beginPath();c.moveTo(u,v+20+k*17);const end=u<500?u+700:u-770
      c.quadraticCurveTo((u+end)/2,615+k*27,end,315+42*k)
      c.strokeStyle='#15242c';c.lineWidth=k+1;c.stroke()
    }
  }
  for(let i=0;i<16;i++){
    const u=1185+span(380),v=242+span(140),r=span(11)+3
    line([[u-r,v-5],[u,v],[u+r,v-8]],'#26333a',2)
  }
  for(let i=0;i<80000;i++)box(span(w),span(h),1.6,1.6,random()<.5?'#fff7dd13':'#07152215')
  if(stage)deck(c,random)
  canvas.style.filter=`hue-rotate(${[0,24,-16,145,200,-35][floor]}deg)`
  root.replaceChildren(canvas)
}

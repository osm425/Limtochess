// 전투용 고가 선로. 모든 좌표는 배경 캔버스와 같은 2100 × 1050 단위다.
export function deck(c:CanvasRenderingContext2D,random:()=>number){
  const w=2100,h=1050,y=386
  const rect=(x:number,y:number,w:number,h:number,color:string)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h)
  }
  function stroke(x:number,y:number,x2:number,y2:number,width:number,color:string){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()
  }
  // 도시 실루엣을 수평선 위로 올린다.
  c.drawImage(c.canvas,0,0,w,796,0,0,w,y)
  const sun=c.createRadialGradient(1390,163,8,1390,163,405)
  sun.addColorStop(0,'#ffedbb');sun.addColorStop(.24,'#ffd88593');sun.addColorStop(1,'#ff9a3100')
  rect(0,0,w,y,'#b4753c21')
  c.fillStyle=sun;c.fillRect(0,0,w,y)
  const floor=c.createLinearGradient(0,y,0,h)
  floor.addColorStop(0,'#a28c74');floor.addColorStop(.15,'#6a6156')
  floor.addColorStop(.5,'#494747');floor.addColorStop(1,'#171f29')
  c.fillStyle=floor;c.fillRect(0,y,w,h-y)
  const projection=(x:number,v:number)=>1050+(x-1050)*(1+(v-y)/580)
  for(let i=-6;i<=6;i++){
    const x=1050+i*207
    stroke(x,y,projection(x,h),h,3,'#121c2594')
    stroke(x+2,y,projection(x+2,h),h,2,'#e7cfa045')
  }
  for(const v of [413,450,503,579,687,835,1030]){
    stroke(0,v,w,v,4,'#101923a0');stroke(0,v+3,w,v+3,2,'#f6e1bb50')
    for(let i=-6;i<7;i++){
      for(const d of [-8,8]){
        const x=projection(1050+i*207+d,v)
        rect(x,v+8,5,3,'#121c238c')
      }
    }
  }
  for(const v of [457,844]){
    for(let x=-100;x<w;x+=140)rect(x,v,91,5,'#ffd07b40')
  }
  for(let i=0;i<12000;i++){
    const x=w*random(),v=y+(h-y)*random()
    rect(x,v,random()**5*61+1,random()*3,random()<.5?'#100e1524':'#ffe6ba13')
  }
  for(let i=0;i<430;i++){
    const v=y+(h-y)*random()
    rect(1390+(random()-.5)*(210+v*.35),v,6+random()*96,random()*5,'#ffc07714')
  }
  // 난간과 신호등
  for(let x=0;x<w;x+=84){
    rect(x,y-61,7,61,'#20252a')
    stroke(x,y-56,x+84,y-3,3,'#242930')
  }
  for(const v of [y-62,y-35,y-10]){
    rect(0,v,w,7,'#202329');rect(0,v,w,2,'#b7986b')
  }
  rect(0,y,w,9,'#15191e')
  for(let x=-10;x<w;x+=40)stroke(x,y+2,x+11,y+8,6,'#c39041')
  for(const x of [60,570,1560,2040]){
    rect(x-5,y-171,10,171,'#121b22')
    rect(x-13,y-184,26,54,'#101820')
    rect(x-16,y-185,33,5,'#242930')
    c.shadowBlur=20;c.shadowColor='#ff5226'
    rect(x-6,y-172,12,16,'#ff7540');rect(x-5,y-171,10,8,'#ffd9a4')
    c.shadowBlur=0
    rect(x-6,y-149,12,10,'#532e27')
  }
  for(let i=0;i<350;i++){
    const x=random()*w,v=random()*y
    rect(x,v,random()*3,random()*3,'#ffe4a48c')
  }
}

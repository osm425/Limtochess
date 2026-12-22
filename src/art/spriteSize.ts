import pack,{motionFits,type MotionFit} from 'virtual:identity-art'

// 캔버스 해상도나 첫 자세의 높이가 아닌 원본 좌표를 기준으로 전체 동작을 맞춘다.
export function standingFit(fit:MotionFit|undefined,width:number,height:number){
  if(!fit||fit[0]!==width||fit[1]!==height)return
  const [,,standing,feet,anchor]=fit
  if(!(standing>0&&feet>0&&feet<=height&&anchor>0&&anchor<width))return
  return {size:height/standing,feet:feet/height,center:anchor/width}
}

// 투명한 여백을 제외한 높이와 발 위치를 원본 이미지에 대한 비율로 구한다.
export function verticalFit(rgba:Uint8ClampedArray,width:number,height:number){
  let first=3,last=rgba.length-1
  while(first<rgba.length&&!rgba[first])first+=4
  if(first>=rgba.length)return {size:1,feet:1}
  while(last>first&&!rgba[last])last-=4
  const top=Math.floor(first/(width*4)),bottom=Math.floor(last/(width*4))+1
  return {size:height/(bottom-top),feet:bottom/height}
}

// 길게 뻗은 무기보다 몸통이 있는 열에 무게를 두고 가로 중심을 찾는다.
export function bodyAnchor(rgba:Uint8ClampedArray,width:number){
  const columns=new Float64Array(width)
  for(let i=3,x=0;i<rgba.length;i+=4,x=(x+1)%width)columns[x]!+=rgba[i]!
  let half=columns.reduce((sum,n)=>sum+n*n,0)/2
  if(!half)return .5
  for(let x=0;x<width;x++){
    half-=columns[x]!**2
    if(half<=0)return (x+.5)/width
  }
  return .5
}

let probe:CanvasRenderingContext2D|undefined
export function measurePose(source:HTMLImageElement|HTMLCanvasElement){
  const image=source instanceof HTMLImageElement
  const w=image?source.naturalWidth:source.width
  const h=image?source.naturalHeight:source.height
  if(!w||!h)return {size:1,feet:1,center:.5}
  // 가로만 축소해 읽는 픽셀 수를 줄이고 세로는 원본 행 단위로 측정한다.
  const width=Math.min(256,w)
  const ctx=probe??=document.createElement('canvas').getContext('2d',{willReadFrequently:true})!
  ctx.canvas.width=width
  ctx.canvas.height=h
  ctx.drawImage(source,0,0,width,h)
  const pixels=ctx.getImageData(0,0,width,h).data
  return {...verticalFit(pixels,width,h),center:image?bodyAnchor(pixels,width):.5}
}

const poses=new Map<string,ReturnType<typeof measurePose>>()
export function fitSprite(img:HTMLImageElement){
  const actor=img.closest<HTMLElement>('.actor')
  if(!actor||!img.naturalHeight)return
  const key=img.currentSrc||img.src
  const frame=img.closest<HTMLElement>('.sprite[data-pose="move"]')
  let fit=poses.get(key)
  if(!fit){
    const move=frame?.dataset.key?.split('_')[0]+'_move'
    const calibrated=frame&&img.getAttribute('src')===pack[move]?
      standingFit(motionFits[move],img.naturalWidth,img.naturalHeight):undefined
    fit=calibrated??measurePose(img)
    poses.set(key,fit)
  }
  img.style.height=fit.size*100+'%'
  img.style.bottom=(fit.feet-1)*fit.size*100+'%'
  actor.style.setProperty('--anchor',String(fit.center))
  actor.style.setProperty('--span',String(img.naturalWidth*fit.size/img.naturalHeight))
}

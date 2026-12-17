import { createRandom } from '../core/random'
import type { Profile } from '../core/data'

// 사용자가 그림을 등록하기 전에는 무기와 죄악 색을 조합한 독자적인 문양을 표시한다.
const palette=['#ff755a','#ffac68','#edce74','#93df96','#75d5ef','#939ffc','#db91eb']
const cache=new Map<string,string>()
const weapon=[
  '<path d="M-16 25V-99L0-156 16-99V25Z" fill="#f9ebc9"/><path d="M0-156L16-99V25H0Z" fill="currentColor"/><path d="M0-109V15" stroke="#213044" stroke-width="4"/>',
  '<path d="M0-162L37-55 13-66 6 24H-6L-13-66-37-55Z" fill="#f9ebc9"/><path d="M0-162L37-55 13-66 6 24H0Z" fill="currentColor"/><path d="M0-119L8-84 0-62-8-84Z" fill="#101726"/>',
  '<path d="M-9-128H9V20H-9Z" fill="#f9ebc9"/><path d="M-70-134L-31-122H31L70-134V-49L31-61H-31L-70-49Z" fill="currentColor"/><path d="M-70-134L-54-101H54L70-134 31-122H-31Z" fill="#f9ebc9"/><path d="M0-134L29-92 0-50-29-92Z" fill="#1b2532" stroke="#f9ebc9" stroke-width="5"/>'
]
export function crest(p:Profile,awakened:boolean){
  const key=p.id+'-'+awakened
  const prev=cache.get(key)
  if(prev)return prev
  const rng=createRandom(p.id)
  const repeat=(n:number,fn:(i:number)=>string)=>Array.from({length:n},(_,i)=>fn(i)).join('')
  const skill=p.steps[awakened?3:0]![awakened?2:0]!
  const color=palette[skill.sin]??'#edce74'
  const turn=Math.round(rng()*40)-20
  const rays=p.owner+7
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 420" width="720" height="420" color="${color}">
    <defs>
      <radialGradient id="sky"><stop stop-color="currentColor" stop-opacity="${awakened?1:.67}"/><stop offset="1" stop-color="#0b1420"/></radialGradient>
      <pattern id="lines" height="6" width="6" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><path d="M0 0V6" stroke="#fff3ce" stroke-opacity=".11" stroke-width="2"/></pattern>
    </defs>
    <rect width="720" height="420" fill="url(#sky)"/><rect width="720" height="420" fill="url(#lines)"/>
    ${repeat(46,()=>`<circle cx="${Math.floor(rng()*720)}" cy="${Math.floor(rng()*295)}" r="${rng()>.85?2:1}" fill="#fff6db" opacity=".6"/>`)}
    <g transform="translate(360 194)">
      ${awakened?repeat(rays,i=>`<path transform="rotate(${i*360/rays})" d="M0-120L-9-141 0-${190+Math.round(rng()*133)} 9-141Z" fill="#ffefbb" opacity=".54"/>`):''}
      <circle r="151" fill="none" stroke="currentColor" stroke-width="2"/>
      <circle r="137" fill="none" stroke="#ffefd3" stroke-width="7" stroke-dasharray="1 9"/>
      <circle r="114" fill="${awakened?'#fff2c5':'#192333'}" stroke="#ffefc3" stroke-width="2"/>
      <circle r="103" fill="${awakened?'currentColor':'#101925'}" opacity=".76"/>
      <path d="M-225 0L0 -100 225 0 0 100Z" stroke="currentColor" fill="none" stroke-width="2"/>
    </g>
    ${repeat(2,j=>repeat(29,i=>{
      const x=i*26-10,y=Math.floor(343+j*49-Math.abs(x-360)*.42-rng()*85)
      return `<path fill="${j?'#0b121d':'#192636'}" d="M${x} ${y}l3 0 8-${i%5===1?91:24} 8 24h10v350H${x}Z"/>`
    }))}
    <g transform="translate(360 197) rotate(${awakened?-turn-14:turn})" stroke="#0a1321" stroke-width="6" stroke-linejoin="round">
      <path d="M-12 34H12V120L0 145-12 120Z" fill="currentColor"/>
      ${weapon[skill.type]}
      <path d="M-82 11L0 26 82 11 58 42 0 53-58 42Z" fill="#eed3a1"/>
      <path d="M0 7L25 37 0 67-25 37Z" fill="currentColor"/>
      ${awakened?'<path d="M-155 134L-24 26M155 134L24 26" stroke="#fff4c6" stroke-width="6"/>':''}
    </g>
    <path d="M0 396L120 337 307 376 432 354 560 390 720 318V420H0Z" fill="#0a111a"/>
    ${repeat(17,()=>`<path d="M${Math.floor(rng()*720)} ${Math.floor(rng()*210)+200}l8 -16 4 9Z" fill="currentColor" opacity=".78"/>`)}
  </svg>`
  const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
  cache.set(key,url)
  return url
}

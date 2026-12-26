import art from 'virtual:skill-art'
import egoArt from 'virtual:ego-art'
import {egos,profiles,sins,type Skill} from '../core/data'
import type {Fighter} from '../core/fighter'
import {power} from '../core/status'

type Source={profile?:number;slot?:number;alt?:boolean;ego?:string}
const sources=new WeakMap<Skill,Source>()
// 전투, 인격 미리보기, 상세 창 모두 같은 도감 스킬 객체를 사용한다.
for(const p of profiles){
  p.steps.forEach((step,i)=>{
    step.forEach((s,n)=>{if(s)sources.set(s,{profile:p.id,slot:n===3?0:n+1})})
    for(const s of p.guards[i]!)sources.set(s,{profile:p.id,slot:0})
    for(const s of Object.values(p.extra[i]!))sources.set(s,{profile:p.id,alt:true})
  })
}
for(const e of egos){
  sources.set(e.awake,{ego:e.id+'_각성'})
  if(e.corrode)sources.set(e.corrode,{ego:e.id+'_침식'})
}

export function skillArt(s:Skill,u?:Fighter){
  const source=sources.get(s)
  const profile=source?.profile??u?.profile
  const sin=sins[s.sin]??'무속성'
  if(source?.ego){
    return {face:egoArt[source.ego]?.still,rim:art.frames[sin+'EGO']?.ego,ego:true,slot:0}
  }
  const candidates=profile?art.icons[profile+'_'+s.name]:undefined
  const defense=['방어','회피','반격'].includes(s.kind)
  const slot=source?.slot??(defense?0:undefined)
  // 같은 이름의 공격과 반격, 동기화 전후 무속성 수비, 속성별 변형을 구별한다.
  const matches=candidates?.filter(c=>c.sin===sin&&(slot===undefined||c.slot===slot))
  // 수비에서 발동하는 강화 공격 중 일부는 도감에 2·3스킬 그림으로만 등록돼 있다.
  // 각성해도 기술명과 속성이 그대로인 경우가 있다.
  const alt=!!source?.alt||!!(u&&(
    profile===11009&&power(u,'불안정 E.G.O')||
    profile===10215&&s.name==='도축 - 갈비뼈'&&power(u,'구속 해제 - 창작 몰입')
  ))
  const chosen=matches?.find(c=>c.alt===alt)??matches?.[0]??
    candidates?.find(c=>c.sin===sin)??candidates?.find(c=>c.slot===slot)
  const rank=chosen?.slot??slot??1
  const layers=art.frames[rank&&s.sin>=0?sin+rank:'수비']
  return {face:chosen?.src,rim:layers?.border,back:layers?.background,slot:rank,ego:false}
}

const marks:Record<string,string>={
  참격:'M4 41Q12 16 44 6L20 21 36 17Q14 27 4 41Z',
  관통:'M4 41 30 12 28 9 45 3 39 20 36 17Z M7 29 24 15 20 22Z',
  타격:'M7 7 22 3 38 15 35 25 26 29 16 20 5 43 2 40 11 17 6 14Z M28 32 45 24 37 35 44 38 27 41Z',
  방어:'M24 4 43 11 39 30 24 44 9 30 5 11ZM24 10V36L34 27 37 14Z',
  회피:'M2 24 18 8H29L13 24 29 40H18ZM19 24 35 8H46L30 24 46 40H35Z',
  반격:'M3 20 24 4V14Q43 15 44 41Q35 25 24 26V36Z',
}
export function skillBadge(s:Skill,u?:Fighter){
  const art=skillArt(s,u)
  const layer=(name:string,url:string)=>`<img class="${name}" alt="" draggable="false" src="${url}">`
  const face=art.face?layer('skillFace',art.face):
    `<svg class="skillFace skillMark" viewBox="0 0 48 48"><path fill-rule="evenodd" d="${marks[s.kind]??marks.참격}"/></svg>`
  return `<span class="skillBadge s${s.sin}${art.ego?' egoBadge':''}" aria-hidden="true">
    ${art.back?layer('skillBack',art.back):''}${face}${art.rim?layer('skillRim',art.rim):''}</span>`
}

export function coinValue(s:Skill){
  return [...new Set(s.coins)].map(c=>c>0?'+'+c:String(c)).join('/')
}

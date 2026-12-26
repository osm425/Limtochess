import {basicKeywords} from './core/keywords'
import {stacks,statusName} from './core/status'
import {activeMotion,counterMotion,paintMotion} from './art/attacks'
import {artwork} from './illustrations'
import {enemySprite} from './art/enemies'
import {skillBadge,coinValue} from './art/skills'
import {coinRow,icon} from './icons'
import {available} from './core/ego'
import {ego, range, type Skill} from './core/data'
import type {Battle, Beat, Fighter, Exchange} from './core/battle'

const unitHeight=18

function formation(group:Fighter[]){
  const n=group.length
  const rows=n>8?3:n>4?2:1
  const cols=Math.ceil(n/rows)
  return group.map((u,i)=>{
    const row=Math.floor(i/cols)
    const col=i%cols, inRow=Math.min(n-row*cols,cols)
    const x=6.3+(col+(cols-inRow)/2)*10.2+(row%2)*3.7+(4-cols)*4.2
    const y=(rows===3?42+row*23:rows===2?51+row*31:70)+((col+row)%2)*3
    return {u,x:u.enemy?100-x:x,y}
  })
}
type Spot=ReturnType<typeof formation>[number]
function intentions(b:Battle,spots:Spot[]){
  const find=(u:Fighter)=>spots.find(s=>s.u===u)!
  const paths=b.queue.map((q,i)=>{
    const from=q.guard?q.foe?.unit:q.ally?.unit??q.foe?.unit
    const to=q.guard?q.target:q.ally&&q.foe?q.foe.unit:q.target
    if(!from?.hp||!to.hp)return ''
    const a=find(from),z=find(to)
    const clash=!!q.ally&&!!q.foe&&!q.guard
    const color=clash?'#ffcf58':from.enemy||q.guard?'#ff6750':'#99e2ee'
    const x=a.x*10,y=a.y*5,X=z.x*10,Y=z.y*5
    const d=Math.min(92,Math.abs(X-x)*.17)
    const mid=(x+X)/2,cy=Math.min(y,Y)-d
    const mx=(x+2*mid+X)/4,my=(y+2*cy+Y)/4
    const angle=Math.atan2(Y-y,X-x)*180/Math.PI
    const arrow='<path d="M-18 -6 0 0-18 6-13 0Z" fill="currentColor"/>'
    const tips=clash?`<g transform="translate(${mx} ${my}) rotate(${angle})"><g transform="translate(-3)">${arrow}</g><g transform="translate(3) rotate(180)">${arrow}</g></g>`:
      `<g transform="translate(${X} ${Y}) rotate(${Math.atan2(Y-cy,X-mid)*180/Math.PI})">${arrow}</g>`
    return `<g style="color:${color}" opacity="${i===0?1:clash?.58:.2}"><path d="M${x} ${y} Q${mid} ${cy} ${X} ${Y}" fill="none" stroke="currentColor" stroke-width="${i===0?2.5:1.2}" ${clash?'':'stroke-dasharray="6 4"'}/>${tips}</g>`
  })
  return `<svg class="paths" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">${paths.reverse().join('')}</svg>`
}

function skillBanner(p:Exchange,m?:Beat,place=''){
  const clash=m?.phase==='clash'?m:undefined
  const strike=m?.phase==='strike'?m:undefined
  let title:string
  if(strike?.waiting)title='완료'
  else if(strike?.coin.reply)title='파괴 불가'
  else if(m?.phase==='windup')title='공격'
  else if(clash)title=clash.waiting?'결정':'합 '+clash.round
  else if(p.guard)title='수비'
  else if(!p.ally||!p.foe)title=strike?'적중':'일방'
  else if(strike)title=strike.winner.unit.enemy?'합 패배':'합 승리'
  else title='합'
  function skill(u:Fighter,s:Skill|undefined,right:boolean){
    const hit=strike?.winner.unit===u?strike.coin:undefined
    const faces=clash?(right?clash.rightFaces:clash.leftFaces)
      :!m||m.phase==='rush'?s?.coins.map(()=>'pending' as const)
      :m?.phase==='windup'&&m.winner.unit===u?m.faces:hit?.faces
    // 이번 합에서 사라진 마지막 코인만 판정 결과 위에 파괴 표시를 겹친다.
    const brokenIndex=clash?(right?clash.rightCoins:clash.leftCoins):undefined
    const label=hit?`${hit.index}코인${hit.reuse?' ↻'+hit.reuse:''}${hit.critical?' ✦':''}`:u.name
    const detail=faces?`<span class="coinHit${hit?.red?' redCoin':''}">${coinRow(faces,brokenIndex,hit?.index)}<span>${label}</span></span>`:''
    const power=hit?String(hit.power):!s?'':clash?right?clash.ev:clash.av:strike?'':range(s).join('–')
    const won=clash?(right?clash.ev>clash.av:clash.av>clash.ev):strike?.winner.unit===u
    const name=(!right&&p.ego)||s?.name||'공격 대상'
    const value=s?coinValue(s):''
    return `<div class="skillWing ${right?'wingRight':''} ${won?'won':''} ${s?'s'+s.sin:'targetOnly'} ${s&&strike&&!hit?'spent':''}">
      <div class="skillStrip">
        <small>${detail||u.name}</small>
        <b title="${name}">${name}</b>
        ${s?`<span class="skillStats">${s.kind} <em>${s.base}</em> <i>${value}</i></span>`:''}
      </div>
      ${s?`<span class="skillSeal">${skillBadge(s,u)}<strong class="${hit||clash?'rolled':''}">${power}</strong></span>`:''}</div>`
  }
  return `<div style="${place}" class="crossing ${clash?'rolling':''}">
    ${skill(p.left,p.ally?.skill,false)}
    <div class="crossMark">${icon('normal')}<b>${title}</b></div>
    ${skill(p.right,p.foe?.skill,true)}</div>`
}
function forecast(b:Battle):Exchange|undefined{
  const q=b.queue[0]
  if(!q)return
  const left=q.ally?.unit??q.target,right=q.foe?.unit??q.target
  const ally=q.guard&&q.ally?{unit:q.ally.unit,skill:q.defense??q.ally.unit.guard??q.ally.skill}:q.ally
  return {left,right,ally,foe:q.foe,guard:q.guard}
}

function actor(s:Spot,b:Battle,aim:boolean,p?:Exchange,m?:Beat,place=''){
  const {u,x,y}=s
  const direct=m&&(u===m.left||u===m.right)
  const left=u===p?.left
  const damage=b.last?.damage[u.key]
  const defending=b.last?.defending===u.key||direct&&m.guard&&left
  const failed=m?.phase==='clash'&&!m.waiting&&(left?m.av<m.ev:m.av>m.ev)
  const pose=!u.hp?'down':u.enemy&&(u.stagger===b.turn||u.panicTurn===b.turn)&&!direct?'hit':defending?((direct&&m.guard?m.ally?.skill:u.guard)?.kind==='회피'?'evade':'guard'):
    damage!==undefined||direct&&failed?'hit':direct&&(left?m.ally:m.foe)?'move':'idle'
  const state=!u.hp?'전투 불능':u.panicTurn===b.turn?'패닉':
    u.stagger===b.turn||u.stagger===b.turn+1?'흐트러짐':''
  const motion=m&&'winner' in m&&m.winner.unit===u?activeMotion(m):
    m&&left?counterMotion(m):undefined
  const clip=motion?`<canvas class="attackFrames" data-motion="${motion}" aria-hidden="true"></canvas>`:''
  const look=u.profile?artwork(u.profile,u.sync,'sprite',pose):enemySprite(u.label,pose)
  const focus=p&&(left||u===p.right)
  const cls=['actor',u.enemy?'opponent':'friend',focus?'marked':'',direct?'engaged':'',(m?.phase==='clash'||m?.phase==='strike')&&m.waiting?'waiting':'',direct&&!left?'reverse':'',
    damage!==undefined?'wounded':'',direct&&failed?'recoil':'',!u.hp?'down':'',
    aim&&u.enemy&&u.hp?'selectable':'',m?.phase==='strike'&&!m.waiting&&m.winner.unit===u?'striker':''].join(' ')
  const depth=direct?(damage!==undefined?65:60):damage!==undefined?56:Math.floor(y/2)
  const style=`--x:${x}%;--y:${y}%;--side:${left?1:-1};--depth:${depth};${place||`--home:${left?45:55}%`}`
  const changes=b.keywordFrame?.filter(e=>e.unit===u.key)??[]
  const entries=(['now','next'] as const).flatMap(when=>Object.entries(u.state[when]).map(([key,s])=>{
    const recent=changes.some(e=>e.key===key&&e.next===(when==='next')&&e.delta>0)
    return {key,recent,core:basicKeywords.includes(key),label:(when==='next'?'↪ ':'')+statusName(key,s)+' '+stacks(s)}
  })).sort((a,z)=>Number(z.recent)-Number(a.recent)||Number(z.core)-Number(a.core))
  const statuses=entries.map(e=>e.label)
  const main=entries.filter(e=>e.core)
  const visible=main.length?main:entries.slice(0,1)
  const more=entries.length-visible.length
  const badge=entries.length&&u.hp?`<span class="battleStatus${main.length?' primaryStacks':''}">${visible.map(e=>
    `<span data-keyword="${e.key}" class="${e.recent?'gained':''}">${e.label}</span>`).join('')}${more?`<small>+${more}</small>`:''}</span>`:''
  const gauges=`<span class="gauges"><i style="width:${100*u.hp/u.max}%"></i>${u.breaks.map(t=>`<b style="left:${Math.min(100,t+100*u.state.staggerDamage/u.max)}%"></b>`).join('')}
    ${u.mind==='있음'?`<em style="--mind:${(u.sp+45)*100/90}%"></em>`:''}</span>`
  return `<button class="${cls}" style="${style}" data-do="unit:${u.key}" aria-label="${u.name} ${state} ${statuses.join(', ')}" ${!u.hp&&!direct&&damage===undefined?'disabled':''}>
    <span class="figure">${clip}${look}</span>${gauges}${badge}
    <span class="callout">${state||u.name}</span>
    ${damage!==undefined?`<strong class="loss">${damage}<small>${state}</small></strong>`:''}</button>`
}

function impact(m:Beat,place:string){
  if((m.phase==='clash'||m.phase==='strike')&&m.waiting)return ''
  if(m.phase==='rush'||m.phase==='windup')return ''
  const attack=m.phase==='strike'?m.winner.skill:undefined
  const slash='<path d="M-97 30Q44 15 69-67Q58 10-97 30" fill="currentColor"/><path d="M-91 41Q31 13 56-28Q31 17-91 41" fill="#fffacd"/>'
  const thrust='<path fill="currentColor" d="M-96 19 68-13 96-9 70-6Z M-67 23 48 1 63 2Z"/>'
  const smash='<circle cx="26" r="39" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="26" r="33" fill="none" stroke="#fbf4cf"/>'
  const trail=attack?[slash,thrust,smash][attack.type]??smash:''
  const rays=Array.from({length:28},(_,i)=>`<path transform="rotate(${i*137.5})" d="M${10+i%6*2} -1 L${37+(i*37)%61} 0 15 1Z" fill="${i%4?'#ffb832':'#fffbdd'}"/>`).join('')
  return `<svg style="${place}" class="burst s${attack?.sin}" viewBox="-100 -100 200 200" aria-hidden="true"><g transform="scale(${m.phase==='strike'&&m.winner.unit===m.right?-1:1} 1)">${trail}</g>${rays}
    <path fill="#fff7cc" d="M-87 28-9 0-39-50 0-8 92-31 9 0 50 68 0 8Z"/>
    <circle r="20" fill="none" stroke="#ffdd88" stroke-width="1.2"/></svg>`
}
// 마지막 줄에 남은 합도 가운데 정렬한다. 세로 화면에서는 열을 줄인다.
function lane(index:number,total:number){
  if(total<2)return ''
  function grid(cols:number,prefix:string){
    const row=Math.floor(index/cols),count=Math.min(cols,total-row*cols)
    const center=(index%cols+.5)/count*100
    return `--${prefix}center:${center}%;--${prefix}row:${row};--${prefix}rows:${Math.ceil(total/cols)};--${prefix}cols:${cols}`
  }
  return grid(total===4?2:Math.min(total,total>9?4:3),'wide-')+';'+grid(Math.ceil(total/4),'tall-')
}
export function field(b:Battle,targeting:number,beats:Beat[]){
  const spots=[...formation(b.allies),...formation(b.foes)]
  const m=beats[0],preview=m?undefined:forecast(b)
  const groups=beats.map((beat,i)=>({beat,place:lane(i,beats.length)}))
  return `<div style="--size:${unitHeight}" class="field ${m?'inMotion '+m.phase:''} ${beats.length>1?'multi':''} ${targeting>=0?'choosing':''} ${m?.ego?'invocation':''}">
    <div class="players">
    ${b.step==='start'&&targeting<0?intentions(b,spots):''}
    ${spots.map(s=>{
      const group=groups.find(({beat})=>s.u===beat.left||s.u===beat.right)
      return actor(s,b,targeting>=0,group?.beat??preview,group?.beat,group?.place)
    }).join('')}
    ${groups.map(({beat,place})=>impact(beat,place)).join('')}</div>
    ${preview?skillBanner(preview):groups.map(({beat,place})=>skillBanner(beat,beat,place)).join('')}
    </div>`
}
export function lineUp(b:Battle,beats:Beat[]){
  return `<div class="lineUp">${b.allies.map(u=>{
    const ready=u.egos.some(id=>available(b,u,ego(id)))
    const label=u.name+' · 상태 및 E.G.O'+(ready?' 사용 가능':'')
    return `<button data-do="sinner:${u.key}" aria-label="${label}" title="${label}" class="${!u.hp?'out':beats.some(m=>u===m.left||u===m.right)?'onStage':''}">
      ${artwork(u.profile!,u.sync,'profile')}${ready?icon('spark'):''}<i style="width:${100*u.hp/u.max}%"></i></button>`
  }).join('')}</div>`

}

// 애니메이션은 게임 시계의 진행률만 사용한다. 부딪힌 순간은 다음 판정의 시작이다.
const ease=(t:number)=>t*t*(3-2*t)
const clamp=(t:number)=>Math.min(1,Math.max(0,t))
export function animateField(el:HTMLElement,progress:number,beats:Beat[]){
  const m=beats[0]
  const set=(k:string,x:number)=>el.style.setProperty('--'+k,String(x))
  set('remaining',1-progress)
  if(!m)return
  const windup=m.phase==='windup'
  const animated=beats.some(activeMotion)
  for(const beat of beats)paintMotion(el,beat,progress)
  const t=progress, rush=m.phase==='rush',hit=m.phase==='strike'
  const finished=hit&&beats.every(x=>x.phase==='strike'&&x.coin.final)
  const returnTime=finished?ease(clamp(animated?(t-.74)/.26:(t-.45)/.55)):0
  const meet=rush?ease(clamp(t*1.12)):1-returnTime
  const pulse=rush||windup?0:Math.sin(Math.PI*clamp(t*(hit?1.45:1)))
  set('meet',meet)
  set('cut',hit?Math.sin(Math.PI*clamp(t*2)):0)
  set('arc',rush?Math.sin(Math.PI*meet):hit?Math.sin(Math.PI*returnTime):0)
  set('kick',pulse)
  set('flash',rush||windup?0:1-ease(clamp((t-.06)*1.65)))
  set('burstSize',.55+1.1*Math.sqrt(t))
  set('drift',t)
  set('shake',rush||windup?0:Math.sin(t*38)*Math.max(0,1-t*4)*(hit?5:3))
}

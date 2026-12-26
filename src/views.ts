import {ruleText} from './core/effects'
import {basicKeywords,type KeywordEvent} from './core/keywords'
import {defense,stacks,statusName} from './core/status'
import {effects,type Passive} from './core/data'
import {field,lineUp} from './field'
import {skillBadge} from './art/skills'
import type {Beat} from './core/battle'
import { artwork } from './illustrations'
import { ego, enemy, identity, maxHp, range, sins, type Skill, type Ego } from './core/data'
import { available, canPay, risk, paymentFor } from './core/ego'
import { chance } from './core/fighter'
import { floors, names, attacks, types, rates, type Stage } from './core/content'
import { current, deployed, equipped, fee, income, level, reserveCount, reserveLimit, shopTier, unavailable, type Game } from './core/game'
import { living, type Battle, type Fighter } from './core/battle'
import { coinFace, coinRow, icon as ic } from './icons'

export const pad=(n:number)=>String(n).padStart(2,'0')
const gold=(n:number)=>`<span class="gold">${ic('coin')} ${n}</span>`
export const button=(action:string,label:string,style='',disabled=false)=>`<button class="${style}" data-do="${action}" ${disabled?'disabled':''}>${label}</button>`
const tag=(name:string)=>`<span class="tag">${name}</span>`
function stock(v:number[],compact=false,budget?:number[]){
  return `<span class="stock ${compact?'compact':''}">${v.map((n,i)=>budget&&!n?'':`<span class="sin s${i} ${budget&&budget[i]!<n?'short':''}" title="${sins[i]}"><i></i>${sins[i]} <b>${budget?budget[i]+'/':''}${n}</b></span>`).join('')}</span>`
}
function detailsFor(ids:number[]=[]){
  return ids.map(id=>`<div class="ruleLine">${ruleText(effects[id]!)}</div>`).join('')
}
function passiveList(list:Passive[],tier=4){
  return list.filter(p=>tier>=p.low&&tier<=p.high).map(p=>
    `<details class="passiveInfo"><summary>${p.support?'서포트':'패시브'} · ${p.name} ${p.condition||''}</summary>${detailsFor(p.effects)||'자동 판정 미연결'}</details>`).join('')
}
function changeText(e:KeywordEvent){
  const action=e.delta<0?'소모':e.next?'예약':e.source?'부여':'획득'
  return e.key+(e.asCount?' 횟수':' 위력')+' '+(e.delta>0?'+':'−')+Math.abs(e.delta)+' '+action
}
export function combatLog(b:Battle){
  const history=b.keywordLog??[]
  const rows=history.map(e=>`<li><small>${e.turn}턴</small><span>${e.source?e.source+' → ':''}${e.name}${e.cause?`<small>${e.cause}</small>`:''}</span><b data-keyword="${e.key}">${e.next?'다음 턴 ':''}${changeText(e)}</b></li>`)
  return `<h2>전투 기록</h2><details class="keywordHistory" open><summary>기본 키워드 · 최근 ${rows.length}건</summary>
    ${rows.length?`<ol>${rows.join('')}</ol>`:'<p>아직 기본 키워드 변동이 없어.</p>'}</details>
    <h3>행동 기록</h3>${b.logs.map(t=>'<p>'+t+'</p>').join('')}`
}
function statusList(u:Fighter){
  const entries=(['now','next'] as const).flatMap(when=>Object.entries(u.state[when]).map(([key,s])=>
    `<span${basicKeywords.includes(key)?' data-keyword="'+key+'"':''}>${when==='next'?'다음 턴 · ':''}${statusName(key,s)} <b>${stacks(s)}</b></span>`))
  return entries.length?`<h3>상태 효과 · 위력 × 횟수</h3><div class="stackList">${entries.join('')}</div>`:''
}
function extraSkills(list:Record<string,Skill>={}){
  const skills=Object.values(list)
  return skills.length?`<details><summary>조건부 스킬 (${skills.length})</summary>${skills.map(s=>skillLine(s)).join('')}</details>`:''
}
function skillLine(s:Skill,u?:Fighter){
  return `<div class="skillLine"><div class="skillCard s${s.sin}">
    ${skillBadge(s,u)}<div><b>${s.name}</b> ${coinRow(s.coins.map(()=>'pending'))}
    <div>${sins[s.sin]??'무속성'} · ${s.kind}　${s.base} (${s.coins.map(n=>n>=0?'+'+n:n).join(', ')})　위력 ${range(s).join('~')} · 가중치 ${s.weight}</div>
    </div></div>${detailsFor(s.effects)}</div>`
}
export function stockInfo(g:Game,b?:Battle){
  return `<h2>죄악 자원</h2>${stock(b?.energy??g.energy)}
  <p>아군이 일반 스킬을 사용할 때 해당 죄악 자원 1개를 얻어. 합에서 패배해도 획득하고, 무속성과 E.G.O는 제외돼.</p>
  <p>승리하면 남은 자원을 다음 전투로 가져가. 철수 또는 전멸 시 전투 직전 수량으로 돌아가.</p>
  <p>합·공격 코인　${coinFace(true)} 앞면　${coinFace(false)} 뒷면<br>
    합을 할 때마다 남은 코인을 다시 굴려. 빨간 빗금은 이번 합에서 깨진 코인이야.<br>
    점선은 판정 전, 빗금은 생략된 코인이야. 재사용하면 같은 칸에 새 결과가 표시돼.</p>
  <p>정신력은 −45부터 +45까지 변하고, 앞면 확률은 50% + 정신력이야. −45로 턴을 시작하면 침식 또는 패닉이 발생해.</p>`
}
export function header(g:Game,b?:Battle){
  return `<header><div class="brand">${ic('brand')} <span>Unveiled Essence</span></div>
    <div class="meters"><span title="공통 레벨">LV. <b>${level(g)}</b><i class="xp"><i style="width:${level(g)===65?100:g.xp%4*25}%"></i></i></span>
    <span title="출전 인원">${ic('crew')} ${deployed(g)}<small>/12</small></span>
    ${button('stock',stock(b?.energy??g.energy,true),'plain stocks')}${gold(g.coins)}</div>
    <div class="tools">${button('help',ic('help')+'<span class="sr">도움말</span>','plain')}${button('menu',ic('menu')+'<span class="sr">메뉴</span>','plain')}</div></header>`
}
function detail(s:Stage){
  if(!s.foes.length)return `<p>${s.kind==='cache'?'버려진 화물에서 코인을 회수한다.':s.event?'충전소에서 코인과 E.G.O 자원 중 하나를 얻는다.':'기록 보관소에서 코인과 경험치 중 하나를 얻는다.'}</p>`
  return `<div class="enemies">${s.foes.map((u,i)=>s.foes.findIndex(x=>x.name===u.name)===i?
    `<div><strong>${u.name} <em>×${s.foes.filter(x=>x.name===u.name&&x.hp).length}</em></strong>
      <span>${[...new Set(enemy(u.id).skills.map(t=>t.kind))].join('/')} 공격 · ${enemy(u.id).mind==='있음'?enemy(u.id).panic:enemy(u.id).mind}</span></div>`:'').join('')}</div>`
}
export function briefing(s:Stage){
  return `<h2>${types[s.kind]} ${s.foes.length?'· Lv. '+s.level:''}</h2>${detail(s)}
  ${s.foes.length?`<table><thead><tr><th>적</th><th>HP</th><th>공격</th><th>참격</th><th>관통</th><th>타격</th></tr></thead><tbody>
  ${s.foes.map(u=>`<tr><td>${u.name}</td><td>${u.hp}/${u.max}</td><td>${[...new Set(enemy(u.id).skills.map(t=>t.kind))].join("/")}</td>${attacks.map((_,i)=>`<td>${enemy(u.id).resist[i]}×</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p>내성 배율은 받는 피해에 적용돼. 적의 공격 속성과 약점을 보고 인격을 골라 봐.</p>`:''}`
}
const rewards=(s:Stage)=>`${gold(s.reward)} ${s.xp?tag('EXP +'+s.xp):s.kind==='event'?('또는 '+(s.event?'자원 +3':'EXP +6')):''}`
export function route(g:Game,sel:number){
  const s=g.stages[sel]!,f=floors[g.floor]!
  return `<section class="route">
    <div class="hero"><h1 class="kicker"><i></i> FLOOR ${pad(g.floor+1)} <span>/ ${pad(floors.length)}</span></h1>
    <p>앞으로 1~4칸 중 하나를 선택하세요.</p></div>
    <div class="trackWrap"><div class="track" style="--count:${f.size}">
      ${g.stages.map((t,i)=>{
        const past=i<g.next,lock=past||i>=g.next+4
        const state=i===sel?'selected':i===g.next-1?'done':lock?'off':''
        return `<button class="node ${state} ${t.kind}" data-do="pick:${i}" aria-pressed="${i===sel}" ${lock?'disabled':''}>
        <span class="num">${pad(i+1)}</span><span class="gem">${ic(state==='done'?'check':t.kind)}</span>
        <span class="nodeName">${past?(state==='done'?'완료':'지남'):types[t.kind]}</span></button>`
      }).join('')}
    </div></div>
    <div class="dock ${s.kind}">
      <div class="stageTitle"><div class="kicker">STAGE ${pad(g.floor+1)}–${pad(sel+1)}</div>
        <h2>${types[s.kind]}</h2><div class="sub">${s.foes.length?'Lv. '+s.level+'　·　적 '+s.foes.length+'명':'비전투 구역'}</div>
      </div>
      <div class="encounter"><div class="row"><h3>${s.foes.length?'출현 적':'탐사 정보'}</h3>${s.foes.length?button('detail','내성 상세 '+ic('next'),'text'):''}</div>${detail(s)}</div>
      <div class="proceed"><div class="row"><h3>예상 보상</h3>${rewards(s)}</div>
      ${button('enter','전투 준비 '+ic('next'),'primary')}</div>
    </div></section>`
}
const sync=(n:number)=>`<span class="sync">${'◆'.repeat(n)}<span>${'◇'.repeat(4-n)}</span></span>`
export function inventory(g:Game,owner:number){
  const m=g.team[owner]!
  const total=g.team.reduce((n,x)=>n+x.bag.length,0)
  const reserves=reserveCount(m)
  return `<h2>${names[owner]} · 인격 관리</h2><p>장착  ${equipped(m)?1:0} / 1　 예비  ${reserves} / ${reserveLimit}</p>
  ${reserves>reserveLimit?'<p class="danger">예비 인격이 상한을 초과했어. 예비 칸을 비우면 새 인격을 구입할 수 있어.</p>':''}
  ${m.bag.map(id=>{
    const on=m.active===id.id,p=identity(id.id)
    return `<div class="item identityItem">${button('gallery:'+id.id,artwork(id.id,id.sync,'card'),'artInspect')}<div><b>${p.name} ${sync(id.sync)}</b><p>HP ${maxHp(level(g),id.id)} · 정신력 ${id.sp} · 속도 ${p.speed[id.sync-1]!.join('~')}</p>
    <details><summary>스킬과 패시브, 내성</summary>${passiveList(p.passives,id.sync)}${p.steps[id.sync-1]!.map(s=>s?skillLine(s):'').join('')}${p.guards[id.sync-1]!.slice(1).map(s=>skillLine(s)).join('')}${extraSkills(p.extra[id.sync-1])}<p>${attacks.map((a,i)=>a+' ×'+p.resist[i]).join('　')}</p></details></div>
    <div class="identityActions">
      ${button('equip:'+(on?0:id.id),on?'해제':'장착',on?'':'accent',on&&reserves>=reserveLimit)}
      ${button('sell:'+id.id,'판매 '+gold(p.cost*id.sync),'',total===1)}
    </div></div>`
  }).join('')||'<p>상점에서 이 수감자의 인격을 구입하면 자동으로 출전해.</p>'}
  <h3>보유 E.G.O · 등급별 1개 장착</h3>
  ${m.owned.map(ego).map(e=>`<div class="item"><div><b>${e.tier} · ${e.name}</b>${stock(e.cost,false,g.energy)}
    <details><summary>각성 SP −${e.sp} ${e.corrode?' · 침식 SP −'+e.rage:''}</summary>${skillLine(e.awake)}${passiveList(e.passives)}${e.corrode?skillLine(e.corrode):''}</details></div>
    ${button('setEgo:'+e.id,m.selected.includes(e.id)?'장착 중':'교체','',m.selected.includes(e.id))}</div>`).join('')}
  <p>같은 인격을 구입하면 동기화가 1단계 올라가. 3단계부터 3스킬을 사용할 수 있어. 마지막 남은 전체 인격은 판매할 수 없어.</p>`
}
export function prep(g:Game){
  const s=current(g),count=deployed(g)
  return `<section class="page"><div class="row head"><div><div class="kicker">STAGE ${pad(g.floor+1)}–${pad(g.index+1)}　/　${types[s.kind]} ${s.foes.length?'Lv. '+s.level:''}</div>
    <h2>전투 준비</h2></div>${button('detail',ic('map')+' 구역 정보')}</div>
    <div class="shortTabs"><button data-do="tab:0">출전 편성</button><button data-do="tab:1">보급 상점</button></div>
    <div class="panel crewPanel"><div class="row"><h3>출전 편성　${count} / 12</h3><small>수감자를 선택해 장착 · 해제 · 판매</small></div>
    <div class="grid team">${g.team.map((m,i)=>{
      const id=equipped(m),reserves=reserveCount(m)
      return button('member:'+i,`${id?artwork(id.id,id.sync):'<span class="artframe tile" aria-hidden="true"></span>'}<span><b>${names[i]}${reserves?' +'+reserves:''}</b><small>${id?identity(id.id).name:'미출전'}</small>${id?sync(id.sync)+' SP '+id.sp:'—'}</span>`,'member '+(id?'':'inactive'))
    }).join('')}</div></div>
    <div class="panel shopPanel"><div class="row shopbar"><h3>보급 상점　Lv. ${shopTier(g)+1}</h3>
      ${button('odds','확률','text')}<div class="grow"></div>
      ${button('lock',ic(g.locked?'lock':'open')+(g.locked?'잠금 해제':'잠금'),g.locked?'accent':'')}
      ${button('roll',ic('refresh')+' 갱신 '+gold(2),'',g.coins<2||g.locked)}
    </div>
    <div class="grid shop">${g.offers.map((o,i)=>{
      const id=g.team[o.owner]!.bag.find(x=>x.id===o.id),reason=unavailable(g,o)
      const isEgo=o.kind==='ego'
      const item=isEgo?ego(o.id):identity(o.id)
      const state=isEgo?'E.G.O · '+ego(o.id).tier:id?'동기화 '+id.sync+' → '+(id.sync+1):'신규 인격'
      const image=isEgo?'':artwork(o.id,Math.min(4,(id?.sync??0)+1),'profile')
      return button('preview:'+i,`${image}<span class="row"><b>${names[o.owner]}</b>${gold(o.cost)}</span><small>${item.name}</small>
      <span class="buy">${reason||state}</span>`,'offer cost'+o.cost+(isEgo?' egoOffer':' identityOffer'),o.sold)
    }).join('')||'현재 등급의 모든 인격을 동기화했어.'}</div></div>
    <div class="row foot">${button('train','레벨 +1 '+gold(4),'',g.coins<4||level(g)===65)}
      <small>Lv. ${level(g)}　${level(g)===65?'MAX':g.xp%4+' / 4 EXP'}</small><div class="grow"></div>
      ${s.kind==='event'?button('alt',s.event?sins[g.seed%7]+' +3':'경험치 +6'):''}
      ${button('launch',(s.foes.length?(s.turns?'재도전':'전투 시작'):'코인 +'+s.reward+' 획득')+' '+ic('next'),'primary',!!s.foes.length&&!count)}
    </div></section>`
}
export function preview(g:Game,i:number){
  const o=g.offers[i]!,m=g.team[o.owner]!,why=unavailable(g,o)
  let body=''
  if(o.kind==='ego'){
    const e=ego(o.id),prior=m.selected.map(ego).find(item=>item.tier===e.tier)
    body=`<h2>${e.name} · ${e.tier}</h2>
      <p>각성 SP −${e.sp} · 보유 / 필요 자원</p>${stock(e.cost,false,g.energy)}${skillLine(e.awake)}${passiveList(e.passives)}
      ${e.corrode?`<p>침식 SP −${e.rage} · 안정 오버클록 SP −${e.overSp}</p>${stock(e.overCost,false,g.energy)}${skillLine(e.corrode)}`:''}
      <p>${prior?prior.name+' 대신 장착해. 기존 E.G.O는 보관돼.':'구입하면 바로 장착해.'}</p>`
  }else{
    const p=identity(o.id),before=m.bag.find(x=>x.id===o.id)?.sync??0
    const sync=Math.min(4,before+1)
    body=`${artwork(p.id,sync,'full')}<h2>${p.name}</h2><p>${p.tags}　·　${sync}동기화 기준</p>
    <p>HP ${maxHp(level(g),p.id)}　속도 ${p.speed[sync-1]!.join('~')}　방어 Lv. ${level(g)+p.defense}</p>
    ${passiveList(p.passives,sync)}${p.steps[sync-1]!.map(x=>x?skillLine(x):'').join('')}${p.guards[sync-1]!.slice(1).map(s=>skillLine(s)).join('')}${extraSkills(p.extra[sync-1])}
    <p>${attacks.map((a,j)=>a+' ×'+p.resist[j]).join('　')}</p>`
  }
  return `<p>${names[o.owner]}　/　${o.kind==='ego'?'E.G.O':'인격'}</p>${body}
  ${button('buy:'+i,why||o.cost+'코인으로 구매','primary',!!why)}`
}
export function odds(g:Game){
  return '<h2>인격 등장 확률</h2><p>칸마다 E.G.O를 15%로 먼저 추첨하고, 인격이 나오면 아래 코스트 확률을 적용해. 구매한 E.G.O는 같은 등급의 기존 장비를 교체해.</p>'+rates[shopTier(g)]!.map((n,i)=>`<p>${i+1}코스트　 ${n}%</p>`).join('')+'<p>상점은 10레벨마다 성장해. 4동기화된 인격은 추첨에서 제외돼. 잠그면 다음 구역에서도 판매 목록이 유지돼.</p>'
}
export const fighterInfo=(u:Fighter)=>`${u.profile?artwork(u.profile,u.sync,'full'):''}<h2>${u.name}</h2><b>${u.label}</b>
  <p>Lv. ${u.level} · HP ${u.hp} / ${u.max} · 속도 ${u.speed} · 슬롯 ${u.slots} · 방어 Lv. ${u.level+defense(u)}</p>
  <p>정신력 ${u.mind==='있음'?u.sp:u.mind}　앞면 ${Math.round(chance(u)*100)}%　패닉 ${u.panic}</p>
  <p>${attacks.map((a,i)=>a+' ×'+u.resist[i]).join('　')}</p>
  <p>${sins.map((a,i)=>a+' ×'+u.sins[i]).join('　')}</p>
  ${statusList(u)}
  ${u.state.staggerDamage?`<p>흐트러짐 손상 +${u.state.staggerDamage}</p>`:''}
  ${passiveList(u.live??[],u.sync||4)}
  ${passiveList([...new Set(u.support?.map(e=>e.passive))])}
  ${u.skills.map(s=>skillLine(s,u)).join('')}${(u.guards??(u.guard?[u.guard]:[])).map(s=>skillLine(s,u)).join('')}${extraSkills(u.extra)}
  ${u.rules.length?'<h3>정신력 변동</h3>'+u.rules.map(r=>`<div>${r.event}　${r.value>0?'+':''}${r.value} ${r.extra?' · 추가 합당 '+r.extra+'%':''}</div>`).join(''):''}`
export function sinnerPanel(b:Battle,u:Fighter){
  function row(e:Ego){
    const ready=available(b,u,e)
    const cost=paymentFor(u,e)
    const stable=canPay(b,e.overCost)
    const why=!u.hp?'사망':b.used.includes(e.id)?'이번 턴 사용함':!canPay(b,cost)?'자원 부족':'행동 불가'
    const danger=e.corrode?Math.round(100*risk(u.sp-e.sp)):0
    return `<div class="spell"><div class="row">${tag(e.tier)}<b>${e.name}</b>${danger?`<small class="danger">침식 위험 ${danger}%</small>`:''}</div>
      ${cost!==e.cost?'<small>닳아버린 긍지 999 · 각성 및 침식 자원 면제</small>':stock(cost,false,b.energy)}
      <div class="spellActions">${button('cast:'+e.id,ready?'각성 · SP −'+e.sp:why,'accent',!ready)}
      ${e.corrode?button('over:'+e.id,(stable?'안정':'불안정')+' 오버클록 · SP −'+(stable?e.overSp:e.rage),stable?'':'danger',!ready||!canPay(b,e.cost)):''}</div>
      <details><summary>스킬 및 효과</summary><h3>각성 · SP −${e.sp}</h3>${skillLine(e.awake)}${passiveList(e.passives)}
        ${e.corrode?`<h3>침식 · SP −${e.rage}</h3>${skillLine(e.corrode)}<p>${e.corrode.target}</p>
        안정 오버클록 비용 ${stock(e.overCost,false,b.energy)}<p>불안정 상태에서는 통상 자원으로 침식 스킬을 사용해. 피아식별 불가 시 아군도 대상이 될 수 있어.</p>`:''}</details>
    </div>`
  }
  const list=u.egos.map(ego)
  list.sort((a,z)=>Number(available(b,u,z))-Number(available(b,u,a)))
  return `<div class="sinnerSummary">
    ${artwork(u.profile!,u.sync,'profile')}
    <div><h2>${u.name}</h2><small>${u.label}</small></div>
    ${button('unit:'+u.key,'상세 정보')}
  </div>
  <div class="sinnerStats"><span>체력 <b>${u.hp} / ${u.max}</b></span><span>정신력 <b>${u.sp}</b></span><span>속도 <b>${u.speed}</b></span></div>
  ${statusList(u)}
  <h3 class="egoHeading">E.G.O ${list.length?'<small>보유 / 필요 자원 · 각 스킬은 턴당 1회</small>':''}</h3>
  ${list.map(row).join('')||'<p>장착한 E.G.O가 없어.</p>'}`
}
function clashSummary(beats:Beat[]){
  const count=beats.length
  const title='동시 합 '+count+'개　·　'
  const first=beats[0]!
  if(first.phase==='rush')return title+'접근 중'
  if(first.phase==='clash'){
    const done=beats.filter(m=>m.phase==='clash'&&(m.waiting||!m.leftCoins||!m.rightCoins)).length
    return title+'승패 결정 '+done+' / '+count
  }
  const wins=beats.filter(m=>'winner' in m&&!m.winner.unit.enemy).length
  return title+'수감자 '+wins+'승　/　적 '+(count-wins)+'승'
}
export function arena(g:Game,b:Battle,paused:boolean,speed:number,targeting:number,active:Beat|Beat[]=[]){
  const beats=Array.isArray(active)?active:[active],m=beats[0]
  const stage=current(g)
  const status=paused?'일시정지':b.step==='start'?'합 배정':b.step==='end'?'턴 종료':m?.phase==='clash'?'합 진행':'행동 중'
  const hit=m?.phase==='strike'?m.coin:undefined
  const roll=m?.phase==='strike'&&hit?[
    coinRow(hit.faces,undefined,hit.index)+' '+hit.index+'코인',m.winner.unit.name,m.winner.skill.name,
    hit.cracked?'파괴 불가 · 파손':hit.red?'파괴 불가':'',
    hit.reuse?'재사용 '+hit.reuse+'회':'',
    hit.critical?'크리티컬':'','위력 '+hit.power,
    '피해 '+Object.values(b.last?.damage??{}).reduce((n,x)=>n+x,0)
  ].filter(Boolean).join(' · '):undefined
  const log=beats.length>1?clashSummary(beats):roll??(m&&m.phase!=='strike'?
    m.left.name+'　'+(m.guard?'수비':m.ally&&m.foe?'→←':m.ally?'→':'←')+'　'+m.right.name:b.logs[0])
  return `<section class="combat">
    <div class="combatBar">
      <div class="roundNo"><small>TURN</small> ${pad(b.turn)}${b.blood!==undefined?`<small>혈찬 ${b.blood}</small>`:''}</div>
      <div class="battleTitle"><b>${types[stage.kind]}</b><small>${status}　|　수감자 ${living(b.allies).length}　적 ${living(b.foes).length}</small></div>
      <div class="grow"></div>
      ${button('pause',paused?ic('play')+' 재개':ic('pause')+' 정지')}${button('speed',speed+'×')}${button('log',ic('log')+' 기록')}
    </div>
    ${field(b,targeting,beats)}
    ${targeting<0&&beats.length&&b.keywordFrame?.length?`<div class="keywordFeed">${b.keywordFrame.map(e=>
      `<span data-keyword="${e.key}">${e.name} · ${e.next?'다음 턴 ':''}${changeText(e)}</span>`).join('')}</div>`:''}
    <div class="actionLog">${targeting>=0?ego(targeting).name+' · 대상을 선택하세요':log}</div>
    <div class="consoleRail">
      ${button('retreat','철수 '+gold(fee(g)),'',g.coins<fee(g))}
      ${lineUp(b,beats)}
      ${targeting>=0?button('cancelTarget','선택 취소','primary'):''}
    </div>
  </section>`
}
export function result(g:Game,b?:Battle){
  const r=g.summary!,s=current(g),end=g.phase!=='result'
  const name=g.phase==='won'?'전 층 돌파':g.phase==='lost'?'탐사 종료':r.outcome!=='clear'?'출전 인격 전멸':s.foes.length?'전투 승리':'탐사 완료'
  const label=end?'새 탐사':r.outcome==='retry'?'재편성':r.outcome==='lost'?'결과 확인':s.kind!=='boss'?'다음 구역 선택':g.floor===5?'탐사 완료':'다음 층으로'
  return `<section class="results panel"><div class="kicker">FLOOR ${pad(g.floor+1)}　/　STAGE ${pad(g.index+1)}</div><h1>${name}</h1>
    ${r.outcome==='clear'?`<h2>${gold(income(r))}　${r.xp?'EXP +'+r.xp:r.note}</h2>
      <p>기본 +${r.base}　연승 +${r.streak}　무파손 +${r.intact}　이자 +${r.interest}</p>`:
      `<p>${r.outcome==='retry'?'적에게 준 피해를 유지한 채 같은 구역에서 재도전할 수 있어.':'남은 인격이 없어 탐사를 종료합니다.'}</p>`}
    <p>${r.broken.length?'파손　'+r.broken.join(' / '):'보유 인격 '+g.team.reduce((v,m)=>v+m.bag.length,0)+'개　·　'+g.streak+'연승'}</p>
    <div class="row">${b?button('log','전투 기록'):''}${button(end?'new':'advance',label+' '+ic('next'),'primary')}</div></section>`
}

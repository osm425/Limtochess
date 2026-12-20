import {level,type Game} from './core/game'
import {floors} from './core/content'
import {icon} from './icons'

export const saveKey='ue.run.2'
export type Slot={state:'empty'|'invalid'|'unavailable'}|{state:'saved';game:Game}

// 타이틀에서는 기존 슬롯을 읽기만 한다. 읽기 실패 시에도 새 게임을 자동 저장하지 않는다.
export function readSlot(read=()=>localStorage.getItem(saveKey)):Slot{
  let raw:string|null
  try{raw=read()}catch{return {state:'unavailable'}}
  if(raw===null)return {state:'empty'}
  try{
    const g:Game=JSON.parse(raw)
    const valid=g?.version===2&&Number.isInteger(g.floor)&&!!floors[g.floor]&&
      Number.isFinite(g.xp)&&Number.isFinite(g.coins)&&Number.isFinite(g.seed)&&
      Array.isArray(g.team)&&g.team.length===12&&g.team.every(m=>
        Array.isArray(m.bag)&&Array.isArray(m.owned)&&Array.isArray(m.selected))&&
      Array.isArray(g.energy)&&Array.isArray(g.offers)&&Array.isArray(g.stages)&&
      ['route','prep','battle','result','won','lost'].includes(g.phase)&&
      !!g.stages[g.phase==='route'?g.next:g.index]&&
      (!['result','won','lost'].includes(g.phase)||!!g.summary)
    if(valid)return {state:'saved',game:g}
  }catch{ /* 손상된 기록은 명시적으로 새 탐사를 시작할 때만 교체한다. */ }
  return {state:'invalid'}
}

export function resumable(slot:Slot){
  if(slot.state==='saved'&&slot.game.phase!=='lost'&&slot.game.phase!=='won')return slot.game
}

export function titleScreen(slot:Slot){
  const game=resumable(slot)
  const phases={route:'경로 선택',prep:'전투 준비',battle:'전투 시작 시점',result:'결과 확인',lost:'탐사 종료',won:'전 층 돌파'}
  const note=game?`${game.floor+1}층　·　Lv. ${level(game)}　·　${phases[game.phase]}`:
    slot.state==='invalid'?'저장 기록을 읽을 수 없습니다':
    slot.state==='unavailable'?'이 브라우저에서는 자동 저장을 사용할 수 없습니다':
    slot.state==='saved'?'이전 탐사가 종료되었습니다':'저장된 탐사가 없습니다'
  function choice(action:string,label:string,symbol:string,active:boolean,disabled=false){
    return `<button data-do="${action}" class="titleChoice${active?' preferred':''}"${disabled?' disabled':''}
      ${action==='continue'?'aria-describedby="slotNote"':''}>
      ${icon(symbol)}<span>${label}</span>${icon('next')}</button>`
  }
  return `<section class="titlePanel" aria-labelledby="gameTitle">
    <div class="titleEmblem" aria-hidden="true">${icon('brand')}</div>
    <h1 id="gameTitle" lang="en">Unveiled <span>Essence</span></h1>
    <nav aria-label="게임 시작">
      ${choice('begin','처음부터 하기','flag',!game)}
      ${choice('continue','이어서 하기','play',!!game,!game)}
    </nav>
    <p id="slotNote">${note}</p>
  </section>`
}

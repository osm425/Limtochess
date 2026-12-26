import { gallery } from './gallery'
import { clearLocal, importArt, recoverImage, restoreArt } from './illustrations'
import { profiles } from './core/data'
import * as run from './core/game'
import { reserve, start, type Battle } from './core/battle'
import { names, type Stage } from './core/content'
import { ego, identity } from './core/data'
import { canPay } from './core/ego'
import { combatLog, preview, sinnerPanel, stockInfo, arena, briefing, button, fighterInfo, header, inventory, odds, prep, result, route } from './views'
import { icon } from './icons'
import {motionDuration,prepareMotions} from './art/attacks'
import {BattleClock} from './core/clock'
import {animateField} from './field'
import {fitSprite} from './art/spriteSize'
import {EgoDirector} from './art/egoSequence'
import './combat.css'
import './skills.css'
import { paint, prepareScene } from './scene'
import {readSlot,resumable,saveKey,titleScreen} from './title'
import './title.css'

const app=document.querySelector<HTMLElement>('#game')!
const director=new EgoDirector(app)
const dialog=document.querySelector('dialog')!
const notice=document.querySelector<HTMLElement>('#notice')!
let noticeTimer=0
function toast(message:string){
  notice.textContent=message
  clearTimeout(noticeTimer)
  noticeTimer=window.setTimeout(()=>{notice.textContent=''},2400)
}
function fresh(){return run.newGame(crypto.getRandomValues(new Uint32Array(1))[0]!)}
function save(){
  if(!g)return
  try{localStorage.setItem(saveKey,JSON.stringify(g))}catch{toast('자동 저장을 사용할 수 없어. 이 탭을 유지해 줘.')}
}

let tab=0
let g:run.Game|undefined,selected=0,owner=0,painted:number|Stage=-1
let battle:Battle|undefined,paused=false,speed=1,targeting=-1,over=false
let timeline:BattleClock|undefined
let stageView:HTMLElement|null=null
function resume(g:run.Game){
  battle=start(g);timeline=new BattleClock(g,battle,motionDuration);paused=false;targeting=-1
}
function show(body:string){
  dialog.classList.toggle('artDialog',body.includes('class="gallery"'))
  dialog.scrollTop=0
  dialog.innerHTML=`<div class="modalTop"><div class="kicker" id="modalTitle">UNVEILED ESSENCE</div>${button('close',icon('close')+'<span class="sr">닫기</span>','plain')}</div>${body}`
  if(!dialog.open)dialog.showModal()
}
let galleryId=profiles[0]!.id
function openGallery(id:number,message=''){
  galleryId=id
  show(gallery(id,message))
}
function artStatus(message:string){
  if(dialog.open&&dialog.querySelector('.gallery'))openGallery(galleryId,message)
  else toast(message)
}
dialog.addEventListener('change',async event=>{
  const el=event.target
  if(el instanceof HTMLSelectElement&&el.id.startsWith('art')){
    openGallery(Number(el.value))
    return
  }
  if(!(el instanceof HTMLInputElement)||!el.dataset.art||!el.files?.length)return
  const files=Array.from(el.files)
  const target=el.dataset.art
  artStatus('이미지 확인 중…')
  try{
    const {saved,skipped}=await importArt(files,target==='batch'?undefined:target)
    artStatus(`${saved}장 등록 · ${skipped}장 건너뜀${skipped?'　파일 이름과 형식, 중복을 확인해 줘.':''}`)
    draw()
  }catch{artStatus('저장하지 못했어. 브라우저 저장 공간과 설정을 확인해 줘.')}
})
dialog.addEventListener('click',async event=>{
  const key=(event.target as Element).closest<HTMLElement>('[data-clear]')?.dataset.clear
  if(!key||!confirm('이 브라우저에 등록한 이미지 한 장을 삭제할까?'))return
  try{await clearLocal(key);draw();artStatus('브라우저에서 등록을 해제했어.')}
  catch{artStatus('등록 해제에 실패했어.')}
})
app.addEventListener('load',e=>{
  if(e.target instanceof HTMLImageElement&&e.target.matches('.sprite img'))fitSprite(e.target)
},true)
document.addEventListener('error',e=>{
  if(!(e.target instanceof HTMLImageElement))return
  const img=e.target
  if(img.dataset.idle){
    const fallback=img.dataset.idle
    delete img.dataset.idle
    if(img.getAttribute('src')!==fallback)img.src=fallback
  }else recoverImage(img)
},true)
function showTitle(){
  director.sync()
  dialog.close()
  if(timeline)prepareMotions()
  battle=undefined;timeline=undefined;stageView=null;g=undefined
  if(painted!==0){paint(0);painted=0}
  app.className='titleScreen'
  delete app.dataset.tab
  app.innerHTML=titleScreen(readSlot())
  window.scrollTo(0,0)
}
function draw(){
  if(!g)return
  if(g.phase==='prep')prepareScene(run.current(g))
  const scene=g.phase==='battle'?run.current(g):g.floor
  if(painted!==scene){paint(g.floor,typeof scene==='number'?undefined:scene);painted=scene}
  app.dataset.tab=String(tab)
  app.className=g.phase
  const content=g.phase==='route'?route(g,selected):g.phase==='prep'?prep(g):
    g.phase==='battle'?arena(g,battle!,paused,speed,targeting,timeline?.beats):result(g,battle)
  app.innerHTML=header(g,g.phase==='battle'?battle:undefined)+content
  stageView=app.querySelector('.combat')
  if(stageView&&timeline){
    director.sync(timeline.beat,battle?.turn,paused,speed)
    prepareMotions(battle,timeline.beats)
    animateField(stageView,timeline.progress,timeline.beats)
  }else{
    director.sync()
    if(timeline)prepareMotions()
    timeline=undefined
  }
  const track=app.querySelector<HTMLElement>('.trackWrap')
  const node=track?.querySelector<HTMLElement>('.selected')
  if(track&&node)track.scrollLeft=Math.max(0,node.offsetLeft-track.clientWidth*0.3)
}
function openRun(game:run.Game){
  dialog.close()
  g=game;selected=g.next;tab=0;owner=0;speed=1;targeting=-1;paused=false;over=false
  battle=undefined
  if(g.phase==='battle')resume(g)
  draw()
  window.scrollTo(0,0)
}
function confirmRestart(){
  show('<h2>처음부터 시작할까?</h2><p>새 탐사를 시작하면 기존 저장 기록을 덮어써. 이전 탐사로 돌아갈 수 없어.</p><div class="row">'+button('close','취소')+button('new','처음부터 하기','primary')+'</div>')
}
function interact(action:string){
  const [cmd,arg]=action.split(':'),i=Number(arg)
  if(cmd==='close'){dialog.close();return}
  if(cmd==='title'){showTitle();return}
  if(cmd==='continue'){
    const saved=resumable(readSlot())
    if(!saved){showTitle();return}
    try{openRun(saved)}
    catch{showTitle();toast('저장한 탐사를 불러오지 못했어.')}
    return
  }
  if(cmd==='begin'||cmd==='new'){
    if(cmd==='begin'){
      const slot=readSlot()
      if(resumable(slot)||slot.state==='invalid'){confirmRestart();return}
    }
    openRun(fresh());save();return
  }
  if(!g)return
  const before=g.phase, b=battle
  switch(cmd){
    case 'help':
      show(`<h2>탐사 안내</h2><p>전방 4칸 중 한 곳을 골라 전투 준비를 누르면 경로가 확정돼. 지나간 구역은 돌아갈 수 없고 각 층 끝의 보스를 처치해야 해.</p>
        <p>같은 인격을 사면 자동 동기화돼. 신규 인격은 수감자를 눌러 장착해 줘. 레벨은 전원 공통이야.</p>
        <p>금색 화살표가 마주치는 곳에서 합이 진행돼. 점선은 일방 공격이야. 발밑 막대는 체력, 노란 눈금은 흐트러짐 구간, 파란 선은 정신력이야. 하단 초상화를 눌러도 상세 정보를 볼 수 있어.</p>
        <p>전투는 자동으로 진행돼. 스페이스 키로 일시정지하거나 재개하고, 숫자 키 1, 2, 4로 배속을 바꿀 수 있어. 아군이 스킬을 사용하면 해당 죄악 자원을 얻어. 하단 초상화를 누르면 전투가 멈추고 해당 수감자의 상태와 E.G.O가 보여. 금색 별은 사용 가능한 E.G.O가 있다는 표시야. 각성이나 오버클록을 고른 뒤 적을 지정해. 전장 위 유닛을 누르면 상세 정보를 볼 수 있어.</p>
        <p>사망한 인격은 전투가 끝나면 파손돼. 전멸해도 남은 인격으로 재도전할 수 있어. 철수는 코인을 내고 이번 전투를 되돌려.</p>
        <p>Esc 키로 탐사 메뉴를 열 수 있어. 이미 열린 창이 있으면 그 창만 닫혀.</p>
        <p>현재 브라우저에 자동 저장돼. 새로고침하면 타이틀 화면으로 돌아가. 전투 중이었으면 이어서 하기로 이번 전투 시작 시점부터 다시 진행해.</p>`)
      return
    case 'gallery':openGallery(i);return
    case 'menu':show(`<h2>탐사 메뉴</h2><p>${g.floor+1}층　·　공통 레벨 ${run.level(g)}　·　${g.streak}연승</p>${button('gallery:'+galleryId,'인격 일러스트','accent')} ${button('title','타이틀 화면')} ${button('restart','새 탐사 시작')}`);return
    case 'restart':confirmRestart();return
    case 'detail':show(briefing(g.stages[g.phase==='route'?selected:g.index]!));return
    case 'pick':selected=i;draw();return
    case 'tab':tab=i;draw();return
    case 'enter':tab=0;run.enter(g,selected);break
    case 'stock':show(stockInfo(g,b));return
    case 'setEgo':run.setEgo(g,i);save();show(inventory(g,owner));return
    case 'odds':show(odds(g));return
    case 'lock':g.locked=!g.locked;break
    case 'roll':run.reroll(g);break
    case 'train':run.train(g);break
    case 'preview':show(preview(g,i));return
    case 'buy':{
      const o=g.offers[i]!, m=g.team[o.owner]!,id=m.bag.find(x=>x.id===o.id)
      run.buy(g,i)
      if(o.sold)toast(names[o.owner]+' · '+(o.kind==='ego'?ego(o.id).name+' 장착':identity(o.id).name+(id?' 동기화 '+id.sync:m.active===o.id?' 장착':' 예비 인격에 추가')))
      break
    }
    case 'member':owner=i;show(inventory(g,i));return
    case 'equip':run.equip(g,owner,i);break
    case 'sell':
      if(g.team[owner]!.bag.length===1){
        show(`<h2>마지막 인격 판매</h2><p>${names[owner]}의 마지막 인격이야. 다시 구입하기 전까지 출전할 수 없어.</p>${button('confirm:'+i,'판매 확정','primary')}`)
        return
      }
      run.sell(g,owner,i);break
    case 'confirm':run.sell(g,owner,i);break
    case 'launch':case 'alt':
      if(run.current(g).foes.length){
        run.launch(g)
        if(g.phase==='battle')resume(g)
      }else run.resolveVisit(g,cmd==='alt')
      break
    case 'advance':
      tab=0;
      run.advance(g);selected=g.next
      if(g.phase==='route'||g.phase==='prep')battle=undefined
      break
    case 'skipEgo':director.skip();return
    case 'pause':paused=!paused;break
    case 'speed':
      speed=i===1||i===2||i===4?i:speed===4?1:speed*2
      break
    case 'retreat':show(`<h2>전투에서 철수할까?</h2><p>${run.fee(g)}코인을 내고 전투 직전으로 되돌아가. 적과 아군의 상태가 모두 복구돼.</p>${button('withdraw','철수 확정','primary')}`);return
    case 'withdraw':run.retreat(g);battle=undefined;targeting=-1;break
    case 'log':if(b)show(combatLog(b));return
    case 'cancelTarget':targeting=-1;over=false;break
    case 'sinner':{
      if(!b)return
      const u=b.allies.find(x=>x.key===arg)
      if(u)show(sinnerPanel(b,u))
      return
    }
    case 'cast':case 'over':{
      if(!b)return
      const isOver=cmd==='over'
      const e=ego(i)
      if((isOver&&!canPay(b,e.overCost))||(!isOver&&e.awake.target.includes('피아식별불가  ·'))){
        show('<h2>자동 대상 지정</h2><p>피아식별이 불가능하면 아군이 공격받을 수 있어. 예약 순간에 대상이 정해져.</p>'+button((isOver?'autoOver:':'auto:')+i,'예약 확정','primary'))
        return
      }
      over=isOver;targeting=i;break
    }
    case 'auto':case 'autoOver':
      if(b&&reserve(b,ego(i).owner,i,b.foes.findIndex(u=>u.hp>0),cmd==='autoOver')){
        targeting=-1;toast(b.logs[0]!)
      }else toast('지금은 예약할 수 없어.')
      break
    case 'unit':{
      if(!b)return
      const u=[...b.allies,...b.foes].find(x=>x.key===arg)!
      if(targeting>=0&&u.enemy){
        if(reserve(b,ego(targeting).owner,targeting,u.owner,over)){targeting=-1;toast(b.logs[0]!)}
        else toast('대상을 다시 선택해 줘.')
      }else{show(fighterInfo(u));return}
      break
    }
    default:return
  }
  dialog.close()
  if(g.phase!==before)window.scrollTo(0,0)
  save();draw()
}
document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
  if(e.key==='Escape'&&(g||dialog.open)){
    // 브라우저의 기본 Esc 동작이 방금 연 메뉴를 닫지 않도록 한다.
    e.preventDefault()
    if(!e.repeat)interact(dialog.open?'close':'menu')
    return
  }
  if(g?.phase!=='battle'||dialog.open)return
  const pause=e.code==='Space'||e.key===' '
  // 숫자열과 숫자패드의 숫자 입력을 동일하게 처리하고 Num Lock이 꺼진 방향키는 유지한다.
  if(!pause&&e.key!=='1'&&e.key!=='2'&&e.key!=='4')return
  if(e.target instanceof HTMLElement&&(e.target.isContentEditable||e.target.matches('input,textarea,select')))return
  // 길게 눌러도 스크롤과 기본 버튼 동작은 막고, 처음 눌렀을 때만 전환한다.
  e.preventDefault()
  if(!e.repeat)interact(pause?'pause':'speed:'+e.key)
})
document.addEventListener('click',e=>{
  const el=(e.target as Element).closest<HTMLButtonElement>('button[data-do]')
  if(el&&!el.disabled)interact(el.dataset.do!)
})
// 버튼을 누르는 동안 판정이 바뀌어서 클릭 대상이 사라지는 것을 방지한다.
let pressing=false
app.addEventListener('pointerdown',event=>{
  pressing=!!(event.target as Element).closest('button')
})
for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,()=>{pressing=false})
let last=performance.now()
function frame(now:number){
  const elapsed=Math.max(0,Math.min(100,now-last))
  last=now
  if(g?.phase==='battle'&&battle&&timeline&&!pressing&&!paused&&!dialog.open&&!document.hidden){
    // E.G.O 연출 중에는 전투 판정과 다음 행동을 진행하지 않는다.
    if(director.advance(elapsed*speed,elapsed)){
      requestAnimationFrame(frame)
      return
    }
    const changed=timeline.advance(elapsed*speed*(targeting>=0?0.25:1))
    if(changed){
      if((g as run.Game).phase!=='battle'){save();targeting=-1}
      else if(targeting>=0&&(!battle.foes.some(u=>u.hp)||!battle.allies.some(u=>u.hp&&u.egos.includes(targeting))))targeting=-1
      draw()
    }else if(stageView)animateField(stageView,timeline.progress,timeline.beats)
  }
  requestAnimationFrame(frame)
}
// 새 창, 새로고침, 브라우저의 뒤로 가기 캐시 복원 모두 타이틀에서 시작한다.
window.addEventListener('pageshow',e=>{if(e.persisted)showTitle()})
window.addEventListener('storage',e=>{
  if(!g&&(e.key===saveKey||e.key===null))showTitle()
})
showTitle()
requestAnimationFrame(frame)
restoreArt().then(()=>{draw();if(dialog.open&&dialog.querySelector('.gallery'))openGallery(galleryId)})
  .catch(()=>toast('브라우저에 등록한 일러스트를 불러올 수 없어.'))

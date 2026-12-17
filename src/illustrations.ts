import pack from 'virtual:identity-art'
import { identity, profiles } from './core/data'
import { crest } from './art/crest'

export type Variant = 'before' | 'after'
export const variant = (sync:number):Variant => sync >= 3 ? 'after' : 'before'
export const artKey = (id:number, side:Variant) => `${id}_${side}`
const ids = new Set(profiles.map(p => p.id))
export const accepted = '.png,.jpg,.jpeg,.webp,.avif'

export function parseFile(path:string) {
  const name = path.split(/[\\/]/).pop()!
  const m = /^(\d{5})[_-](before|after|전|후)\.(png|jpe?g|webp|avif)$/i.exec(name)
  if (!m || !ids.has(Number(m[1]))) return
  return artKey(Number(m[1]), /^(after|후)$/i.test(m[2]!) ? 'after' : 'before')
}

const bundled = new Map<string,string>()
const files = import.meta.glob<string>('./art/**/*.{png,jpg,jpeg,webp,avif,PNG,JPG,JPEG,WEBP,AVIF}', {
  eager:true, query:'?url&no-inline', import:'default'
})
for (const [path,url] of Object.entries(files)) {
  const key = parseFile(path)
  if (key) bundled.set(key,url)
}
const local = new Map<string,string>()
const invalid = new Set<string>()
type Pose='idle'|'move'|'hit'|'guard'|'evade'|'down'
type Mode='tile'|'card'|'full'|'profile'|'sprite'
const firstValid=(...urls:(string|undefined)[])=>urls.find(url=>url&&!invalid.has(url))
export function source(key:string,mode:Mode='full',pose:Pose='idle') {
  const [id,side]=key.split('_')
  const file=(slot:string)=>pack[id+'_'+slot]
  const custom=firstValid(local.get(key),bundled.get(key))
  const full=firstValid(pack[key],file('shared'))
  const card=firstValid(file(side==='after'?'cardAfter':'cardBefore'),file('cardShared'))
  if(mode==='sprite'){
    const fallback=pose==='down'?'hit':pose==='evade'?'guard':'idle'
    return firstValid(file(pose),file(fallback),file('idle'),file('profile'),custom,card,full)
  }
  if(mode==='profile')return firstValid(custom,file('profile'),card,full)
  return mode==='full'?firstValid(custom,full,card):firstValid(custom,card,full)
}
export const isLocal = (key:string) => local.has(key)
export const registered = () => profiles.reduce((n,p) =>
  n+Number(!!source(artKey(p.id,'before')))+Number(!!source(artKey(p.id,'after'))),0)

export function artwork(id:number,sync:number,mode:Mode='tile',pose:Pose='idle'){
  const p=identity(id), side=variant(sync), key=artKey(id,side)
  const url=source(key,mode,pose)
  const caption=side==='before'?'동기화 전':'동기화 후'
  const src=url??crest(p,side==='after')
  return `<span class="artframe ${mode} ${side}" data-key="${key}" data-mode="${mode}" data-pose="${pose}" data-origin="${url?'file':'emblem'}">
    <img alt="${p.name} · ${caption}${url?'':' 대체 문양'}" src="${src}" draggable="false" decoding="async">
    <span class="artbadge">${caption}${url?'':' · 미등록'}</span>
  </span>`
}

// 손상된 프로젝트 이미지가 있더라도 다른 인격이나 다른 단계의 그림을 대신 쓰지 않는다.
export function recoverImage(img:HTMLImageElement) {
  const frame=img.closest<HTMLElement>('.artframe')
  const key=frame?.dataset.key
  if(!frame||!key||frame.dataset.origin!=='file')return
  const [id,stage]=key.split('_')
  invalid.add(img.getAttribute('src')!)
  const next=source(key,frame.dataset.mode as Mode,frame.dataset.pose as Pose)
  if(next){img.src=next;return}
  frame.dataset.origin='emblem'
  frame.querySelector('.artbadge')!.textContent='이미지 오류'
  img.src=crest(identity(Number(id)),stage==='after')
}

// 브라우저에서 선택한 파일은 세이브 슬롯과 별도 보관한다.
let connection:Promise<IDBDatabase>|undefined
function open(){
  return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('ue.illustrations',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('images')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
function install(key:string,blob?:Blob){
  const old=local.get(key)
  if(old){URL.revokeObjectURL(old);invalid.delete(old)}
  if(blob)local.set(key,URL.createObjectURL(blob))
  else local.delete(key)
}
export async function restoreArt(){
  const db=await open()
  return new Promise<void>((resolve,reject)=>{
    const cursor=db.transaction('images').objectStore('images').openCursor()
    cursor.onerror=()=>reject(cursor.error)
    cursor.onsuccess=()=>{
      const row=cursor.result
      if(!row){resolve();return}
      if(row.value instanceof Blob)install(String(row.key),row.value)
      row.continue()
    }
  })
}
async function commit(changes:Map<string,Blob|undefined>){
  const db=await open()
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('images','readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
    const store=tx.objectStore('images')
    for(const [key,blob] of changes){
      if(blob)store.put(blob,key)
      else store.delete(key)
    }
  })
  for(const [key,blob] of changes)install(key,blob)
}
export const clearLocal = (key:string) => commit(new Map([[key,undefined]]))
export async function importArt(files:File[],single?:string){
  const changes=new Map<string,Blob|undefined>()
  let skipped=0
  for(const file of files){
    const key=single??parseFile(file.name)
    if(!key||changes.has(key)||!/[.](png|jpe?g|webp|avif)$/i.test(file.name)||
      !/^image\/(png|jpeg|webp|avif)$/.test(file.type)){
      skipped++;continue
    }
    try{
      const bitmap=await createImageBitmap(file)
      bitmap.close()
      changes.set(key,file)
    }catch{skipped++}
  }
  if(changes.size)await commit(changes)
  return {saved:changes.size,skipped}
}

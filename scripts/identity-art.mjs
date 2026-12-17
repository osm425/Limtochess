import {copyFileSync,existsSync,mkdirSync,readdirSync} from 'node:fs'
import {join,relative,sep,extname} from 'node:path'

const artDir='Limbus Company - 인격 일러스트 199종'
const slots=new Map([
  ['동기화 전후 공용','shared'],['동기화 전','before'],['동기화 후','after'],
  ['카드 공용','cardShared'],['카드 전','cardBefore'],['카드 후','cardAfter'],
  ['프로필','profile'],['전투 대기','idle'],['전투 이동','move'],
  ['전투 피격','hit'],['전투 방어','guard'],['전투 회피','evade'],['전투 사망','down']
])

// 같은 스킬에 여러 형태가 있을 때는 기본 동작을 쓴다. 별도 전환 조건이
// 구현되지 않은 형태는 기본 파일이 없는 경우에만 명시적으로 채택한다.
const substitutes=new Map([
  ['10115', ['무기별 - 망치','무기별 - 랜스','무기별 - 대검']],
  ['10215', ['1스킬 - 몰입 상태','2스킬 - 몰입 상태','3스킬 - 몰입 상태']],
  ['10314', [null,null,'3스킬 - 대행']],
  ['10701', ['1스킬 - 기억','2스킬 - 기억','3스킬 - 기억']],
  ['10815', [null,null,'3스킬 - 3-2']],
  ['11016', ['1스킬 - 1-1','2스킬 - 2-1','3스킬 - 3-1']],
  ['11115', ['1스킬 - 레바테인','2스킬 - 레바테인','3스킬 - 레바테인']]
])
function attackSlot(id,label){
  const normal=/^([123])스킬$/.exec(label)
  if(normal)return 'skill'+normal[1]
  if(['반격','반격 - 2','반격 - 강화 합 가능'].includes(label))return 'counter'
  const alt=substitutes.get(id)?.indexOf(label)??-1
  if(alt>=0)return 'skill'+(alt+1)
}

// 원본 PNG와 GIF는 JS에 넣지 않는다. 개발 중에는 원본을 직접 읽고 배포 시 사용하는 그림만 복사한다.
export function identityArt(){
  const files=new Map()
  const urls={}
  return {
    name:'identity-art',
    configResolved({root,command,base}){
      const folder=join(root,artDir)
      if(!existsSync(folder))return
      const candidates=new Map()
      for(const path of readdirSync(folder,{recursive:true})){
        const [owner,identity,area,group,name]=path.split(sep)
        if(!/^\d{2} /.test(owner)||!identity||!/^\d{5} /.test(identity))continue
        const id=identity.slice(0,5)
        if(area==='전투'&&group==='공격 모션'&&name?.startsWith(identity+' - ')&&/\.gif$/i.test(name)){
          const label=name.slice(identity.length+3,-4)
          const slot=attackSlot(id,label)
          if(slot){
            const key=id+'_'+slot
            if(!candidates.has(key)||/^([123]스킬|반격)$/.test(label))candidates.set(key,path)
          }
          continue
        }
        const match=/^\d{5} .+ - (.+)\.png$/i.exec(path.split(sep).at(-1))
        if(!match)continue
        const label=match[1]
        const slot=slots.get(id==='10215'?label.replace('전투 철의 처녀 ','전투 '):label)
        if(!slot)continue
        const key=id+'_'+slot
        if(files.has(key))throw new Error('인격 이미지 중복 '+key)
        files.set(key,join(folder,path))
      }
      for(const [key,path] of candidates)files.set(key,join(folder,path))
      for(const [key,file] of files){
        urls[key]=command==='build'?base+'identity-art/'+key+extname(file):
          // Vite는 decodeURI로 경로를 읽어 이스케이프된 쉼표를 되돌리지 않는다.
          base+relative(root,file).split(sep).map(encodeURIComponent).join('/').replaceAll('%2C',',')
      }
    },
    resolveId(id){if(id==='virtual:identity-art')return '\0'+id},
    load(id){
      if(id==='\0virtual:identity-art')return 'export default '+JSON.stringify(urls)
    },
    writeBundle({dir}){
      if(!files.size)return
      const dest=join(dir,'identity-art')
      mkdirSync(dest,{recursive:true})
      for(const [key,file] of files)copyFileSync(file,join(dest,key+extname(file)))
    }
  }
}

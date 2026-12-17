import {copyFileSync,existsSync,mkdirSync,readdirSync} from 'node:fs'
import {join,relative,sep} from 'node:path'

const artDir='Limbus Company - 인격 일러스트 199종'
const slots=new Map([
  ['동기화 전후 공용','shared'],['동기화 전','before'],['동기화 후','after'],
  ['카드 공용','cardShared'],['카드 전','cardBefore'],['카드 후','cardAfter'],
  ['프로필','profile'],['전투 대기','idle'],['전투 이동','move'],
  ['전투 피격','hit'],['전투 방어','guard'],['전투 회피','evade'],['전투 사망','down']
])

// 원본 PNG는 JS에 넣지 않는다. 개발 중에는 원본을 직접 읽고 배포 시 사용하는 그림만 복사한다.
export function identityArt(){
  const files=new Map()
  const urls={}
  return {
    name:'identity-art',
    configResolved({root,command,base}){
      const folder=join(root,artDir)
      if(!existsSync(folder))return
      for(const path of readdirSync(folder,{recursive:true})){
        if(!/^\d{2} /.test(path))continue
        const match=/^(\d{5}) .+ - (.+)\.png$/i.exec(path.split(sep).at(-1))
        if(!match)continue
        const [,id,label]=match
        // 이 인격은 기본 동작 파일 없이 두 가지 형태만 제공된다.
        const slot=slots.get(id==='10215'?label.replace('전투 철의 처녀 ','전투 '):label)
        if(!slot)continue
        const key=id+'_'+slot
        if(files.has(key))throw new Error('인격 이미지 중복 '+key)
        const file=join(folder,path)
        files.set(key,file)
        urls[key]=command==='build'?base+'identity-art/'+key+'.png':
          base+relative(root,file).split(sep).map(encodeURIComponent).join('/')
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
      for(const [key,file] of files)copyFileSync(file,join(dest,key+'.png'))
    }
  }
}

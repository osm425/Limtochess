import {copyFileSync,existsSync,mkdirSync,readFileSync} from 'node:fs'
import {join,relative,resolve,sep} from 'node:path'

const folder='적 전투 SD'
const poses={'대기':'idle','이동':'move','피격':'hit','사망':'down','방어':'guard','회피':'evade',
  '방어·회피':'defend','수비':'defend','패배':'defeat','공격':'attack'}

// 한 파일을 여러 스킬이나 여러 구간이 공유할 수 있다. 완성된 기본 클립을 우선한다.
function sequences(files,register){
  const slots=new Map()
  for(const file of files){
    const {w,h,x,y,ms}=file
    const part={url:register(file),w,h,x,y,ms}
    for(const label of file.label.split('/')){
      const m=/S(\d+)(?:\s*·\s*(\d+)구간)?/.exec(label)
      if(!m)throw Error('알 수 없는 적 동작 '+label)
      const slot=Number(m[1])
      if(!slots.has(slot))slots.set(slot,{parts:[]})
      const track=slots.get(slot)
      if(m[2])track.parts[Number(m[2])-1]=part
      else if(/변형|특수|91005/.test(label))track.alt=part
      else track.main=part
    }
  }
  return Object.fromEntries([...slots].map(([n,t])=>{
    const parts=t.parts.filter(Boolean)
    return [n,t.main?[t.main]:parts.length?parts:[t.alt]]
  }))
}

export function enemyArt(){
  const assets=new Map()
  const versions={},forms={},attacks={}
  return {
    name:'enemy-art',
    configResolved({root,base}){
      const dir=resolve(root,folder)
      const read=name=>JSON.parse(readFileSync(join(dir,name+' 목록.json'),'utf8').replace(/^\uFEFF/,'')).enemies
      function register(file){
        const path=resolve(dir,file.path)
        if(!path.startsWith(dir+sep)||!/\.(png|gif)$/i.test(path)||!existsSync(path)||
           !/^[a-f0-9]{64}$/.test(file.sha256))throw Error('적 이미지 확인 필요 '+file.path)
        const name=file.sha256.slice(0,20)+path.slice(-4)
        if(!assets.has(name))assets.set(name,{
          path,dev:'/'+relative(root,path).split(sep).map(encodeURIComponent).join('/').replaceAll('%2C',',').replaceAll('%2B','+')
        })
        return base+'enemy-art/'+name
      }
      for(const enemy of read('적 전투 SD')){
        for(const [i,v] of enemy.variants.entries()){
          const key=enemy.id+'_'+i
          const form=forms[key]={poses:{},slots:[]}
          for(const image of v.images){
            const pose=poses[image.pose]
            if(pose)form.poses[pose]=register(image)
          }
          if(!form.poses.idle)throw Error('적 대기 자세 누락 '+key)
          for(const version of v.versions)versions[version]=key
        }
      }
      for(const enemy of read('적 공격 스프라이트')){
        for(const v of enemy.variants){
          const key=versions[v.versions[0]]
          if(!key||v.versions.some(id=>versions[id]!==key))throw Error('적 외형 불일치 '+enemy.id)
          const tracks=sequences(v.files,register)
          forms[key].slots=Object.keys(tracks).map(Number)
          for(const [slot,parts] of Object.entries(tracks))attacks[key+'_S'+slot]=parts
        }
      }
    },
    resolveId(id){if(id==='virtual:enemy-art')return '\0'+id},
    load(id){
      if(id==='\0virtual:enemy-art')return 'export default '+JSON.stringify({versions,forms,attacks})
    },
    configureServer(server){
      server.middlewares.use((req,_res,next)=>{
        if(!req.url?.startsWith('/enemy-art/'))return next()
        const asset=assets.get(req.url.split('?')[0].slice('/enemy-art/'.length))
        if(asset)req.url=asset.dev
        next()
      })
    },
    writeBundle({dir}){
      const dest=join(dir,'enemy-art')
      mkdirSync(dest,{recursive:true})
      for(const [name,file] of assets)copyFileSync(file.path,join(dest,name))
    }
  }
}

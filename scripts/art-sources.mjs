import {existsSync,readFileSync,createReadStream,readdirSync,realpathSync,statSync} from 'node:fs'
import {extname,join,relative,sep} from 'node:path'

const types={'.png':'image/png','.gif':'image/gif','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.webp':'image/webp','.avif':'image/avif'}

// 개발과 빌드에서 같은 원본 URL을 사용한다. 미리보기는 등록한 파일만 노출한다.
export function artSources(){
  const files=new Map()
  const custom={}
  const backgrounds={}
  const egoScenes={}
  const skills={frames:{},icons:{}}
  function url(root,base,file){
    const path=relative(root,file).split(sep).join('/')
    if(!types[extname(file).toLowerCase()]||path.startsWith('../')||relative(realpathSync.native(file),file)!=='')
      throw Error('이미지 경로 확인 필요 '+file)
    files.set('/'+path,file)
    return base+path.split('/').map(encodeURIComponent).join('/').replaceAll('%2C',',').replaceAll('%2B','+')
  }
  const plugin={
    name:'art-sources',
    configResolved({root,base}){
      // 도감의 상대 경로만 등록한다. 원화나 아이콘을 dist로 복사하지 않는다.
      function readArt(dir,manifest,add){
        const source=join(root,dir,manifest)
        if(!existsSync(source))return
        for(const row of JSON.parse(readFileSync(source,'utf8').replace(/^\uFEFF/,''))){
          const file=join(root,dir,row.path)
          if(existsSync(file))add(row,url(root,base,file))
        }
      }
      readArt('스킬 테두리','테두리 목록.json',(row,src)=>{
        const {kind,defense,affinity_ko,skill}=row
        const key=defense?'수비':affinity_ko+(skill??'EGO')
        const layers=skills.frames[key]??={}
        layers[kind]=src
      })
      // 도감에서 여러 스킬이 같은 그림을 쓰는 경우 브라우저 캐시도 공유한다.
      const iconURLs=new Map()
      readArt('Limbus Company - 인격 일러스트 199종','스킬 아이콘 목록.json',(row,src)=>{
        if(row.category==='만우절')return
        if(row.sha256){
          if(!iconURLs.has(row.sha256))iconURLs.set(row.sha256,src)
          src=iconURLs.get(row.sha256)
        }
        const choices=skills.icons[row.id+'_'+row.skill]??=[]
        choices.push({sin:row.sin,slot:parseInt(row.slot,10)||0,alt:row.category==='변형',src})
      })
      const egoDir=join(root,'E.G.O 일러스트')
      const manifest=join(egoDir,'E.G.O 공격 모션 목록.json')
      if(existsSync(manifest)){
        const {egos}=JSON.parse(readFileSync(manifest,'utf8'))
        for(const {id,still,motions} of egos){
          for(const phase of ['각성','침식']){
            if(!still[phase])continue
            const image=join(egoDir,still[phase])
            // 전체 연출만 등록한다. 투명 SD와 별도 추가 공격은 발동 연출에 섞지 않는다.
            const clips=motions.filter(m=>m.phase===phase&&!m.sprite&&!m.partial)
              .map(m=>join(egoDir,m.path)).filter(file=>existsSync(file))
            if(existsSync(image)&&clips.length)egoScenes[id+'_'+phase]={
              still:url(root,base,image),clips:clips.map(file=>url(root,base,file))
            }
          }
        }
      }
      const scenes=join(root,'전투 배경')
      if(existsSync(scenes))for(const path of readdirSync(scenes,{recursive:true})){
        const match=/^BG(\d+) .+\.(?:png|jpe?g|webp)$/i.exec(path.split(sep).pop())
        if(!match)continue
        const id=Number(match[1])
        if(backgrounds[id])throw Error('전투 배경 번호 중복 '+id)
        backgrounds[id]=url(root,base,join(scenes,path))
      }
      const folder=join(root,'src','art')
      for(const path of readdirSync(folder,{recursive:true})){
        if(/(?:^|[\\/])\d{5}[_-](before|after|전|후)\.(png|jpe?g|webp|avif)$/i.test(path))
          custom[path]=url(root,base,join(folder,path))
      }
    },
    resolveId(id){
      if(id==='virtual:skill-art')return '\0'+id
      if(id==='virtual:ego-art'||id==='virtual:custom-art'||id==='virtual:battle-backgrounds')return '\0'+id
    },
    load(id){
      if(id==='\0virtual:skill-art')return 'export default '+JSON.stringify(skills)
      if(id==='\0virtual:ego-art')return 'export default '+JSON.stringify(egoScenes)
      if(id==='\0virtual:custom-art')return 'export default '+JSON.stringify(custom)
      if(id==='\0virtual:battle-backgrounds')return 'export default '+JSON.stringify(backgrounds)
    },
    configurePreviewServer(server){
      const base=server.config.base
      server.middlewares.use((req,res,next)=>{
        if(!['GET','HEAD'].includes(req.method)||!req.url.startsWith(base))return next()
        let key
        try{key=decodeURIComponent('/'+req.url.split('?')[0].slice(base.length))}
        catch{return next()}
        const file=files.get(key)
        if(!file)return next()
        const stat=statSync(file,{throwIfNoEntry:false})
        if(!stat?.isFile()||relative(realpathSync.native(file),file)!==''){res.statusCode=404;return res.end()}
        const etag='W/"'+stat.size+'-'+stat.mtimeMs+'"'
        res.setHeader('ETag',etag)
        if(req.headers['if-none-match']===etag){res.statusCode=304;return res.end()}
        res.setHeader('Content-Type',types[extname(file).toLowerCase()])
        res.setHeader('Content-Length',stat.size)
        if(req.method==='HEAD')return res.end()
        const stream=createReadStream(file)
        res.on('close',()=>stream.destroy())
        stream.on('error',next).pipe(res)
      })
    }
  }
  return {url,plugin}
}

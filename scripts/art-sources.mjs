import {existsSync,createReadStream,readdirSync,realpathSync,statSync} from 'node:fs'
import {extname,join,relative,sep} from 'node:path'

const types={'.png':'image/png','.gif':'image/gif','.jpg':'image/jpeg','.jpeg':'image/jpeg',
  '.webp':'image/webp','.avif':'image/avif'}

// 개발과 빌드에서 같은 원본 URL을 사용한다. 미리보기는 등록한 파일만 노출한다.
export function artSources(){
  const files=new Map()
  const custom={}
  const backgrounds={}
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
      if(id==='virtual:custom-art'||id==='virtual:battle-backgrounds')return '\0'+id
    },
    load(id){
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

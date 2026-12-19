import { artSources } from './scripts/art-sources.mjs'
import { enemyArt } from './scripts/enemy-art.mjs'
import { identityArt } from './scripts/identity-art.mjs'
import { spawnSync } from 'node:child_process'
import { basename, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const art=artSources()
const root = fileURLToPath(new URL('.',import.meta.url))
const docs = resolve(root,'docs')+sep

function refresh(){
  const result = spawnSync('python',['-B','scripts/catalog.py'],{
    cwd:root, env:{...process.env,PYTHONUTF8:'1'}, encoding:'utf8', windowsHide:true
  })
  if(result.status!==0)throw new Error(result.error?.message||result.stderr||'엑셀 변환 실패')
  console.log(result.stdout.trim())
}

// 원본 통합문서는 빌드에 포함하지 않는다. 개발 서버의 JSON 모듈만 갱신한다.
export default {
  plugins:[art.plugin,identityArt(art.url),enemyArt(art.url),process.env.VITEST ? false : {
    name:'local-game-catalog',
    configResolved(){refresh()},
    configureServer(server){
      let timer
      const update = (_,file)=>{
        if(!resolve(file).startsWith(docs)||!file.endsWith('.xlsx')||basename(file).startsWith('~$'))return
        clearTimeout(timer)
        timer=setTimeout(()=>{
          try{refresh()}
          catch(err){server.config.logger.error('기존 데이터 유지 · '+err.message)}
        },650)
      }
      server.watcher.add(docs)
      server.watcher.on('all',update)
      server.httpServer?.once('close',()=>{clearTimeout(timer);server.watcher.off('all',update)})
    }
  }]
}

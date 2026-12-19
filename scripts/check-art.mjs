// 같은 크기의 파일만 해시로 비교한다. 이 검사는 파일을 수정하거나 삭제하지 않는다.
import {createHash} from 'node:crypto'
import {existsSync,readdirSync,readFileSync,statSync} from 'node:fs'
import {join} from 'node:path'

const bySize=new Map()
for(const dir of ['Limbus Company - 인격 일러스트 199종','적 전투 SD','src/art','dist']){
  if(!existsSync(dir))continue
  for(const child of readdirSync(dir,{recursive:true})){
    if(!/\.(png|gif|jpe?g|webp|avif)$/i.test(child))continue
    const file=join(dir,child)
    const size=statSync(file).size
    if(!bySize.has(size))bySize.set(size,[])
    bySize.get(size).push(file)
  }
}
let duplicates=0
for(const group of bySize.values()){
  if(group.length<2)continue
  const known=new Map()
  for(const file of group){
    const hash=createHash('sha256').update(readFileSync(file)).digest('hex')
    if(known.has(hash)){
      console.error('동일한 이미지',known.get(hash),file)
      duplicates++
    }else known.set(hash,file)
  }
}
console.log('중복 이미지',duplicates)
if(duplicates)process.exitCode=1

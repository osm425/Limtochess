import { identity, names, profiles } from './core/data'
import { accepted, artKey, artwork, isLocal, registered, source } from './illustrations'

export function gallery(id:number, message=''){
  const p=identity(id)
  const group=profiles.filter(x=>x.owner===p.owner)
  const index=profiles.indexOf(p)
  const adjacent=(step:number)=>profiles[(index+step+profiles.length)%profiles.length]!.id
  return `<section class="gallery">
    <div class="row"><h2>인격 일러스트</h2><small>등록 ${registered()} / ${profiles.length*2}</small></div>
    <div class="artNav">
      <button data-do="gallery:${adjacent(-1)}" aria-label="이전 인격">‹</button>
      <select id="artOwner" aria-label="수감자 선택">${names.map((name,i)=>`<option value="${profiles.find(x=>x.owner===i)!.id}" ${i===p.owner?'selected':''}>${name}</option>`).join('')}</select>
      <select id="artProfile" aria-label="인격 선택">${group.map(x=>`<option value="${x.id}" ${x.id===id?'selected':''}>${x.id} · ${x.name}</option>`).join('')}</select>
      <button data-do="gallery:${adjacent(1)}" aria-label="다음 인격">›</button>
    </div>
    <div class="artPair">${(['before','after'] as const).map((side,i)=>{
      const key=artKey(id,side)
      return `<div>
        ${artwork(id,i?3:1,'full')}
        <div class="row"><strong>${i?'Ⅲ · Ⅳ':'Ⅰ · Ⅱ'} 동기화</strong><small>${isLocal(key)?'브라우저':source(key)?'프로젝트':'대체 문양'}</small></div>
        <div class="row"><label class="upload">${source(key)?'이미지 교체':'이미지 등록'}<input type="file" accept="${accepted}" data-art="${key}"></label>
        ${isLocal(key)?`<button data-clear="${key}">등록 해제</button>`:''}</div>
      </div>`
    }).join('')}</div>
    <div class="artImport">
      <label class="upload">여러 장 등록<input type="file" multiple accept="${accepted}" data-art="batch"></label>
      <small>파일명 예시　${id}_before.webp　·　${id}_after.webp</small>
    </div>
    <p role="status">${message||'PNG, JPG, WebP, AVIF 지원. 선택한 파일은 이 브라우저에만 저장돼. 같은 ID와 단계의 파일을 등록하면 교체돼.'}</p>
  </section>`
}

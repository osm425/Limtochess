import art from 'virtual:enemy-art'
import type {Move} from '../core/fighter'

export function enemySprite(version:string,pose:string){
  const form=art.versions[version]
  const poses=form&&art.forms[form]?.poses
  if(!poses)return ''
  const fallback=pose==='down'?poses.defeat??poses.hit:
    pose==='guard'||pose==='evade'?poses.defend:undefined
  const url=poses[pose]??fallback??poses.idle
  const fallen=pose==='down'&&url!==(poses.down??poses.defeat)
  return `<span class="sprite enemySprite${fallen?' collapsed':''}" data-version="${version}" data-pose="${pose}">
    <img src="${url}" draggable="false" alt="" data-idle="${poses.idle}">
  </span>`
}

export function enemyMotionKey({unit,skill}:Move){
  const key=art.versions[unit.label]
  const index=unit.skills.indexOf(skill)
  if(!key||index<0)return
  const slots=art.forms[key]?.slots
  if(!slots?.length)return
  // S 번호가 없으면 같은 외형에서 공격 유형이 같은 동작을 먼저 재사용한다.
  const slot=slots.includes(index+1)?index+1:
    slots.find(n=>unit.skills[n-1]?.type===skill.type)??slots[index%slots.length]
  return key+'_S'+slot
}

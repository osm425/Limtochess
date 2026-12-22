import type {Battle,Fighter} from './fighter'

export const basicKeywords=['화상','출혈','진동','파열','침잠','호흡','충전']
export type KeywordEvent={
  key:string;delta:number;asCount:boolean;next:boolean
  unit:string;name:string;turn:number;source?:string;cause?:string
}

// 전투원과 함께 복사해야 동시 합의 예측값이 실제 판정 전에 노출되지 않는다.
export function recordKeyword(u:Fighter,key:string,delta:number,asCount:boolean,next=false,source?:Fighter,cause?:string){
  if(!delta||!basicKeywords.includes(key))return
  u.state.pendingKeywords.push({unit:u.key,name:u.name,turn:u.state.round.turn??0,key,delta,asCount,next,
    source:source&&source!==u?source.name:undefined,cause})
}

export function publishKeywords(b:Battle){
  const changes:KeywordEvent[]=[]
  for(const u of [...b.allies,...b.foes]){
    if(u.state.pendingKeywords.length)changes.push(...u.state.pendingKeywords.splice(0))
  }
  b.keywordFrame=changes
  if(!changes.length)return
  const history=b.keywordLog??=[]
  history.unshift(...changes.slice().reverse())
  if(history.length>300)history.length=300
}

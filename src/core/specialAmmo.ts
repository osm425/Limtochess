import type {Context} from './effects'
import {adjust,type Battle,type Fighter} from './fighter'
import {grant as add,spend,power as p,count,passiveValue as value,elemental} from './status'
import {quota} from './unique'

const live='산나비',dead='죽은나비',standard='포자탄[기본]',shot='포자탄[산탄]'
const rounds=(u:Fighter)=>p(u,live)+p(u,dead)
const butterflies=(v:Fighter)=>p(v,'나비')+count(v,'나비')
function draw(b:Battle,u:Fighter,n:number,reload=false){
  if(reload){
    adjust(u,-Math.floor((30-rounds(u))/2))
    spend(u,live,20);spend(u,dead,20)
    add(u,live,1);add(u,dead,1)
  }
  n=Math.min(n,20-rounds(u))
  if(n<=0)return
  for(let i=0;i<n;i++)add(u,b.rng()<(u.sp<0?.7:.3)?live:dead,1)
  if(value(u,'나비 보충 신속')&&quota(u,'나비 보충 신속'))add(u,'신속',2,false,true)
}
function fill(u:Fighter){
  const a=10-p(u,standard),z=6-p(u,shot)
  adjust(u,-Math.floor((a+z)/2))
  add(u,standard,a);add(u,shot,z)
}
export function specialCost(b:Battle,c:Context,coin:number){
  const {user:u,skill:s,spent:r}=c
  if(!s||u.profile!==10110&&u.profile!==10514)return true
  const i=u.skills.indexOf(s)
  if(i<0)return true
  if(r.out)return false
  if(u.profile===10110){
    r.live=0;r.dead=0
    const total=rounds(u)
    const n=i===2?[1,6,total,0][coin-1]??0:i===1&&coin===1?5:1
    if(total<n||!total&&i===2&&coin===3){
      draw(b,u,20,true);r.out=1;return false
    }
    for(let j=0;j<n;j++){
      if(b.rng()<p(u,live)/rounds(u)){spend(u,live);r.live++}
      else{spend(u,dead);r.dead++}
    }
    r.used=(r.used??0)+n
  }else{
    const ammo=i===1||i===2&&coin===4?shot:standard
    if(ammo===shot&&!p(u,shot)&&p(u,standard)>=2){
      adjust(u,-2);spend(u,standard,2);add(u,shot,1)
    }
    if(!spend(u,ammo)){fill(u);r.out=1;return false}
    r[ammo]=(r[ammo]??0)+1
    r.spores=ammo===shot?3:2
  }
  return true
}
export function specialRounds(b:Battle,c:Context,at:string,coin:number){
  const {user:u,target:v,skill:s,spent:r}=c
  if(!s||u.profile!==10110&&u.profile!==10514)return
  const i=u.skills.indexOf(s),max=u.sync===4
  const mod=(key:string,n:number)=>{if(n)c.mods[key]=(c.mods[key]??0)+n}
  if(s===u.guard&&at==='use'&&quota(u,'수비 재장전')){
    if(u.profile===10110){
      draw(b,u,20,true)
      if(max)add(u,'보호막',Math.floor(u.max*Math.min(20,butterflies(v))/100))
    }else fill(u)
  }
  if(i<0)return
  if(u.profile===10110){
    if(at==='use'){
      if(i<2&&max&&rounds(u)>=10)mod('합 위력',1)
      if(i===2)mod('기본 위력',Math.floor(rounds(u)/(max?5:10)))
      if(u.sync>=2&&(i<2||max))mod('코인값',Math.min(max&&i!==0?2:1,Math.floor((p(v,'침잠')+butterflies(v))/6)))
    }
    if(at==='coin'&&i===2&&coin===3)mod('피해량',(r.used??0)*(max?4:2))
    if(at==='hit'){
      add(v,'나비',r.live??0,false,false,u);add(v,'나비',r.dead??0,true,false,u)
      if(i===2&&coin===4)elemental(b,v,butterflies(v),4,u,'나비')
    }
    if(at==='kill')r.killed=1
    if(at==='after'&&!r.out){
      const res=Math.max(0,...b.resonance??[])
      if(i===2||r.killed&&value(u,'나비 처치 재장전')||i===1&&max&&res>=4)draw(b,u,20,true)
      else if(i===1&&u.sync>=2)draw(b,u,Math.min(6,res)*(res>=3?2:1))
    }
    return
  }
  if(at==='use'){
    if(i===0&&p(u,standard)===10&&u.sync>=2)r.full=1
    if(max&&i===2&&p(u,standard)<=2){adjust(u,-6);add(u,standard,3)}
    if(max&&i>0&&p(u,'충성 페로몬'))mod('합 위력',1)
    if(max&&i===2&&p(u,'충성 페로몬')===3)mod('공격 가중치',1)
    if(u.sync>=2)mod('코인값',Math.min(max&&i!==1?i===0?2:3:i===2?2:1,Math.floor((p(v,'화상')+p(v,'출혈'))/6)))
  }
  if(at==='coin'&&i===2&&coin===4&&max)mod('피해량',5*p(u,'충성 페로몬'))
  if(at==='hit'&&r.spores){
    add(v,'포자',r.spores*(u.state.limit.doubleSpore===b.turn?2:1),false,false,u)
    if(r.full&&quota(u,'포자 관통 취약'))add(v,'관통 취약',1)
    if(i===2&&coin===4&&!c.cracked&&p(v,'포자')===15){
      elemental(b,v,Math.floor(p(v,'화상')*1.5),0,u,'포자')
      spend(v,'화상',1,true);spend(v,'포자',15)
    }
  }
  if(at==='kill'&&p(v,'포자')&&value(u,'포자 확산')){
    u.state.limit.doubleSpore=b.turn+1
    if(!r.refund&&value(u,'처치 포자탄 회수'))r.refund=1
  }
  if(at==='after'&&!r.out){
    if(r.refund)for(const k of [standard,shot])add(u,k,Math.ceil((r[k]??0)/2))
    if(i===2||max&&i===1&&p(u,standard)<=1)fill(u)
  }
}

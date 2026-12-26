declare module 'virtual:skill-art' {
  type Entry={sin:string;slot:number;alt:boolean;src:string}
  const art:{
    frames:Record<string,{border?:string;background?:string;ego?:string}|undefined>
    icons:Record<string,Entry[]|undefined>
  }
  export default art
}

declare module 'virtual:ego-art' {
  const scenes:Record<string,{still:string;clips:string[]}|undefined>
  export default scenes
}

declare module 'virtual:battle-backgrounds' {
  const urls:Record<number,string|undefined>
  export default urls
}

declare module 'virtual:custom-art' {
  const urls:Record<string,string>
  export default urls
}

declare module 'virtual:identity-art' {
  export type MotionFit=readonly [width:number,height:number,standing:number,feet:number,anchor:number]
  export const motionFits:Record<string,MotionFit|undefined>
  const urls:Record<string,string | undefined>
  export default urls
}


declare module 'virtual:enemy-art' {
  export type EnemyPart={url:string;w:number;h:number;x:number;y:number;ms:number}
  type Form={poses:Record<string,string|undefined>;slots:number[]}
  const art:{
    versions:Record<string,string|undefined>
    forms:Record<string,Form|undefined>
    attacks:Record<string,EnemyPart[]|undefined>
  }
  export default art
}

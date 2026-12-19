declare module 'virtual:custom-art' {
  const urls:Record<string,string>
  export default urls
}

declare module 'virtual:identity-art' {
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

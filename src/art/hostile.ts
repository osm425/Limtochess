// 적 전용 원화가 없는 동안 사용할 장비별 전투원. 왼쪽을 보며 발바닥이 y=158에 닿는다.
export function hostile(code:string,rank:number,pose:string){
  const kind=Number(code.slice(1,4))%3
  const cloth=rank===2?'#db892e':['#9c392d','#554745','#953f31'][kind]!
  const weapon=[
    '<path fill="#69727c" d="m34 104-7-6-23 41 11-6Z"/><path fill="#dde2cf" d="m26 108-21 30 17-31Z"/>',
    '<path stroke="#18161b" stroke-width="9" d="m31 95-20 48"/><path stroke="#877367" stroke-width="4" d="m28 106-17 37"/><path fill="#605a58" d="m4 124 17 6-5 17-15-7Z"/>',
    '<path fill="#a3aaa2" d="m28 98-22 18-3 21 31-31Z"/><path fill="#e4e0cc" d="m4 134 25-29-26 24Z"/>'
  ][kind]
  return `<svg class="hostile" viewBox="0 0 116 160" data-pose="${pose}" fill="#1a1a21" stroke="#0c0c12" stroke-width="2" stroke-linejoin="round">
  <g transform="${pose==='move'?'translate(-8 10) skewX(6) scale(1 .93)':pose==='hit'?'translate(29 4) skewX(-10) scale(1 .97)':''}">
    <path d="m44 78-12 31 2 34-12 8-1 6h26l8-44 11-18 11 29 15 22-7 6 1 5h23l-3-15-15-32-8-35Z"/>
    <path fill="#47424a" d="m43 93-7 15 1 28 5-23 10-13Zm23 4 12 26 19 21-14-30Z"/>
    <path fill="#30333c" d="m35 120 12-3-2 18-10 2ZM81 122l12-3 6 12-9 4Z"/>
    <path d="m35 64-14 28 6 12 13-4 7-26" fill="#3a3338"/>
    <g class="weapon" transform="${pose==='move'?'rotate(82 32 102)':''}">${weapon}</g>
    <path fill="#282732" d="m48 37-16 19 9 18-14 33 19-6 11-20 12 22 36 21-16-37-2-34-18-13Z"/>
    <path fill="#4f4749" d="m49 44-9 9 13 24-15 13 3-20-6-13Zm6 14 17-12-5 24-9 9Z"/>
    <path fill="${cloth}" d="m42 37-5 12 16 11 16-12 14 7 25-4-17-2 10-4-29-4-6-13Z"/>
    <path fill="#201f26" d="m37 21 8-14 18-4 15 11 4 20-15 13-18-5-11-7Z"/>
    ${kind===0?'<path fill="#51474a" d="m32 25 9-19 23-5 13 8 8 28-9-3-7-17-22 3Z"/>':kind===1?'<path fill="#494650" d="M32 21 42 5l25-2 15 17-6 7-18-7-27 5Z"/>':'<path fill="#6a564c" d="M39 24 29 13l9 2L33 4l17 6-4-8 28 5 9 12-5 18-10-16-10 8 5-13Z"/>'}
    <path fill="#a7977e" d="m38 28 18 4 11-5-7 16-15 2Z"/>
    <path d="m44 32 4 10m2-9 3 8m3-8 1 7" fill="none" stroke="#292129"/>
    <path fill="#ff5831" stroke="none" d="m41 24 15 2-9 3Z"/>
    <path fill="#15151a" d="m40 76 37-9 3 9-39 8Z"/>
    <path fill="#ba8845" d="m49 75 8-2 2 8-9 1Z"/>
    <path fill="#433e48" d="m69 49 16 2 11 26-13 19-14-7 10-16-13-12Z"/>
    <path fill="${cloth}" d="m68 55 15-5 6 12-14 6Z"/>
    <path fill="#1d202a" d="m78 73 13 6-14 20-14-8Z"/>
    <path stroke="#a59987" d="m73 79 11 6m-14-1 10 6M41 117l9-1m31 8 13-3" fill="none"/>
    ${rank?'<path fill="#96815d" d="M63 51 75 40l15 4 9 16-19-5-7 7Z"/><path fill="#c49c5e" d="m29 20 13-16 25 1-20 5Z"/>':''}
  </g></svg>`
}

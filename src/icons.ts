const icons:Record<string,string>={
  normal:'M3 3l4 1 12 13-2 2L4 7zM14 20l6-6m-2 4 3 3M21 3l-4 1-4 4 3 3 4-4zM8 13l-4 4 3 3 4-4M4 14l6 6m-4-2-3 3',
  elite:'M3 4l4 4 5-6 5 6 4-4-2 13-7 5-7-5zM7 12l3 2m7-2-3 2m-2 2v2',
  boss:'M6 8L2 2l1 9 3 2v4l6 5 6-5v-4l3-2 1-9-4 6-6-5zM7 11l3 2m7-2-3 2m-4 4h4',
  cache:'M3 11V8q0-4 4-4h10q4 0 4 4v3M3 11h7m4 0h7v9H3v-9m7-1h4v4h-4zm-3 1V5m10 6V5',
  event:'M8 8a4 4 0 1 1 6 3.5q-2 1-2 3M12 18v.2M12 1L2 12l10 11 10-11z',
  next:'M4 12h15m-6-6 6 6-6 6',check:'M4 13l5 5L20 6',close:'M5 5l14 14M19 5L5 19',
  coin:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7l4 5-4 5-4-5z',
  sync:'M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5',
  crew:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20a8 6 0 0 1 16 0M17 5q6 3 0 7m2 3q3 2 3 5',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17v.2',
  menu:'M3 6h18M3 12h18M3 18h18',refresh:'M3 12a9 9 0 0 1 16-6l2 3m0-5v5h-5m5 3a9 9 0 0 1-16 6l-2-3m0 5v-5h5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  open:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0',
  spark:'M12 1l3 8 7 3-7 3-3 8-3-8-7-3 7-3z',pause:'M8 5v14M16 5v14',
  flag:'M5 22V3q4-2 8 0t7 0v11q-3 2-7 0t-8 0',
  hp:'M12 21C-7 9 7-1 12 7 17-1 31 9 12 21Z',
  log:'M4 3h16v18H4zM8 8h8m-8 4h8m-8 4h5',
  play:'M6 4v16l14-8z',map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  brand:'M12 0l2 8 8-4-5 8 5 8-8-4-2 8-2-8-8 4 5-8-5-8 8 4zM12 8l2 4-2 4-2-4z',
}
export function icon(name:string){
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`
}
export function portrait(i:number){
  const hair=['M6 30 10 11 25 4 40 12 43 36 35 26 32 16 9 28Z','M4 34 8 15 5 10 21 12 27 4 40 10 45 5 40 27 33 19 12 22Z','M5 44 7 18Q23 -6 40 17L45 44 36 39 33 21 24 14 14 23 11 41Z'][i%3]
  return `<svg class="bust tone${i%4}" viewBox="0 0 48 54" aria-hidden="true"><path fill="currentColor" opacity=".15" d="M0 0h48v54H0z"/><path d="M1 48 15 40 17 32 11 21 18 11 35 13 38 24 32 34 33 40 47 47 48 54H0Z" fill="#0c131a"/><path d="${hair}" fill="currentColor" opacity=".8"/><path fill="currentColor" d="M13 25 22 27 19 29ZM36 25 26 27 29 29ZM9 37 23 46 36 37 30 51 15 52Z"/><path d="m18 39 6 10 6-10" stroke="#0c131a" fill="none"/></svg>`
}

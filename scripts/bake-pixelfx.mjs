// 以 work/pixelfx 的 5294518ce7c72e48b6100a744596e0acf57f2826 為來源，僅輸出特效透明層。
import { loadEffect, renderFrames } from '../work/pixelfx/tools/lib/fxlib.mjs'
import sharp from 'sharp'
import { mkdirSync,writeFileSync,copyFileSync } from 'node:fs'
const out='public/assets/pixelfx/'
mkdirSync(out,{recursive:true})
for(const file of ['LICENSE','NOTICE.md'])copyFileSync('work/pixelfx/'+file,out+file)
const list=[
'melee/claw-swipe gold','impacts/ground-slam','melee/double-slash red','melee/sword-slash blue','melee/heavy-cleave red','melee/thrust gold',
'melee/thrust blue','melee/hammer-smash','melee/whip-crack violet','melee/heavy-cleave jade','impacts/heavy-landing','melee/spear-sweep',
'water/splash','melee/thrust jade','water/wave-crash','melee/double-slash blue','melee/scythe-reap blue','explosions/small-explosion',
'holy/sunburst','arcane/mana-burst','lightning/lightning-strike','impacts/crit-hit','impacts/ricochet','melee/uppercut jade','melee/dagger-flurry violet','nature/leaf-storm',
'impacts/hit-spark','impacts/blunt-hit','impacts/bullet-impact','spawn/poof','explosions/dirt-explosion','ice/ice-shatter','fire/flame-pillar','lightning/zap-hit','nature/healing-bloom jade','holy/divine-shield','projectiles/arrow','projectiles/magic-missile','status/burning','ice/ice-crystal','holy/blessing','lightning/chain-lightning','impacts/parry','ice/snowflake-burst','fire/spirit-flame red','lightning/charge-up','ice/ice-lance','projectiles/energy-disc'
]
const palettes={
 gold:'3e160c 9e400c e78b13 ffd646 fff6a8 ffffff',red:'461127 98233d ec3722 ff8224 ffdb7b ffffff',
 blue:'132e79 1965bd 18c5ff 7beaff d1ffff ffffff',jade:'0a3835 068860 17d297 6effc5 d9fff1 ffffff',
 violet:'361557 7623bd b663ff ef9fff ffe5ff ffffff'
}
const cell=96,cols=12,rows=list.length,w=cols*cell*2,h=rows*cell/2
const pixels=new Uint8Array(w*h*4)
for(const [row,entry] of list.entries()){
 const [id,tone]=entry.split(' '),fx=await loadEffect(id)
 const options={seed:17}
 if(tone&&fx.meta.options.palette){
  const colors=palettes[tone].split(' ')
  options.palette=fx.meta.options.palette.map((_,i,a)=>'#'+colors[Math.round(i*5/(a.length-1))])
 }
 const r=renderFrames(fx,{bg:'none',actor:false,seed:17,options})
 let l=r.w,t=r.h,b=0,right=0
 const counts=r.frames.map(({clear:a,t:time})=>{
  if(id==='ice/ice-shatter'&&time<.69)return 0
  let n=0
  for(let p=0;p<a.length;p+=4)if(a[p+3]>38){
   const x=(p/4)%r.w,y=Math.floor(p/4/r.w)
   l=Math.min(l,x);t=Math.min(t,y);b=Math.max(b,y);right=Math.max(right,x);n++
  }
  return n
 })
 const threshold=Math.max(...counts)*.04
 const start=fx.meta.loop?0:counts.findIndex(n=>n>threshold),end=fx.meta.loop?r.n-1:counts.findLastIndex(n=>n>threshold)
 if(start<0||!Math.max(...counts))throw Error(id)
 const scale=Math.max(right-l+1,b-t+1)/(cell-6)
 for(let i=0;i<cols;i++){
  const a=r.frames[Math.round(start+(end-start)*i/(cols-1))].clear
  for(let y=0;y<cell;y++)for(let x=0;x<cell;x++){
   const u=Math.round((l+right)/2+(x-47.5)*scale),v=Math.round((t+b)/2+(y-47.5)*scale)
   if(u<0||v<0||u>=r.w||v>=r.h)continue
   const k=(v*r.w+u)*4
   const dest=4*(((row%24)*cell+y)*w+(i+12*Math.floor(row/24))*cell+x)
   pixels.set(a.subarray(k,k+4),dest)
   pixels[dest+3]*=Math.min(1,Math.min(x,y,95-x,95-y)/6)
  }
 }
}
// 每格留白可避免縮圖時相鄰招式混色。透明度與色彩採無損編碼。
for(const side of [96,64,48]){
 const sheet=sharp(pixels,{raw:{width:w,height:h,channels:4}})
 if(side!==cell)sheet.resize(side*24,side*24,{kernel:'linear'})
 await sheet.webp({lossless:true,effort:5}).toFile(out+'battle-'+side+'.webp')
}
writeFileSync('src/render/pixelRows.ts','// 由 scripts/bake-pixelfx.mjs 產生，順序對應圖集。\nexport const pixelRows = '+JSON.stringify(list,null,2)+' as const;\n')

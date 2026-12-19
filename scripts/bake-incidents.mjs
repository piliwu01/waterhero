import sharp from 'sharp'

// 離線產生左右可銜接的水面與泡沫。固定種子讓每次重製得到相同像素。
const out='public/assets/fx/field/'
let seed=771
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const width=384,height=80
const ramp=['123f68','125680','146e97','1989ac','28aaca','56caca','90ece7','d1faf0','ffffed']
const palette=ramp.map(s=>[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)))
const clamp=x=>Math.max(0,Math.min(1,x))
for(const foam of [false,true]){
  const data=Buffer.alloc(width*height*4)
  // 週期噪聲沿流向拉長，讓水面有短促的明暗斷面。
  const noise=(cols,rows)=>{
    const values=Array.from({length:cols*(rows+1)},rand)
    const at=(i,j)=>values[j*cols+(i%cols)]
    return (x,y)=>{
      const u=x*cols/width,v=y*rows/height,i=Math.floor(u),j=Math.floor(v)
      const mix=(a,b,t)=>a+(b-a)*t
      return mix(mix(at(i,j),at(i+1,j),u-i),mix(at(i,j+1),at(i+1,j+1),u-i),v-j)
    }
  }
  const a=noise(10,12),b=noise(24,36),c=noise(48,66),bank=noise(11,2)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const k=4*(y*width+x)
    const depth=y-12*bank(x,0)-4*c(x,y)
    if(depth<0)continue
    const current=.46*a(x,y)+.34*b(x,y)+.2*c(x,y)
    const froth=current+Math.max(0,1-depth/9)*.34
    const color=foam?Math.min(8,Math.floor(6+(froth-.65)*13)):Math.min(7,Math.max(0,Math.floor(10*current-1-y/42)))
    if(foam&&froth<.66)continue
    data.set(palette[color],k)
    data[k+3]=foam?235:Math.round(242*clamp(depth/15))
  }
  await sharp(data,{raw:{width,height,channels:4}}).webp({lossless:true}).toFile(out+(foam?'foam':'current')+'.webp')
}

// 銅包角、紅漆木箱、金鎖與高光。
const chest=[
'     dddddddddddddddddddd     ',
'   ddyywwyyyyyyyyyyyyyyggdd   ',
'  dgygrrrrrrrrrrrrrrrrgyyygd  ',
' dgyyghhhhhhhhhhhhhhhhgwygygd ',
' dywggrrrrhhhhhhhhrrrrgyygggd ',
' dygggrrrrrrrrrrrrrrrrgyyggbd ',
' dygbgrrrrrrrrrrrrrrrrgygggbd ',
' dggbgbbbbbddddddddbbbgygggbd ',
' dywyyyyyddyywwwwyyddyyyyyggd ',
' dgggggggdywyyyyyyygdggggggbd ',
' dddddddddygggddggygddddddddd ',
' dyggrrrrdyggddddgygdrrryggbd ',
' dywgrrrrdygggddggygdrrryygbd ',
' dyggbbbbbdgggddgggdbbbbyggbd ',
' dggggrrrrddggggggddrrrygggbd ',
' dygwgbbbbbddddddddbbbbgyygbd ',
' dgyyyyyyyyyyyyyyyyyyyyyyggbd ',
' dbgggggggggggggggggggggggbbd ',
'  dddddddddddddddddddddddddd  ',
'   dgggd              dgggd   ',
'   ddddd              ddddd   '
]
const ink={d:'25151c',b:'64232a',r:'bf3825',h:'fa6331',g:'af571d',y:'ffb82b',w:'fff6ab'}
const pixels=Buffer.alloc(30*chest.length*4)
chest.forEach((row,y)=>[...row].forEach((ch,x)=>{
  if(ink[ch])pixels.writeUInt32BE(parseInt(ink[ch]+'ff',16),4*(30*y+x))
}))
await sharp(pixels,{raw:{width:30,height:chest.length,channels:4}}).webp({lossless:true}).toFile(out+'chest.webp')

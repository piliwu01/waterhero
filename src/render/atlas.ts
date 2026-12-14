// 地圖採章回順序，並非按實際里程繪製。座標同時供地形、路徑、按鈕與隊伍使用。
export type Point = [number, number];
export function atlasLayout(tall: boolean, tabletPortrait = false) {
  const towns: Point[] = tall
    ? [[64, 73], [192, 115], [73, 182], [186, 233], [65, 298], [194, 347], [78, 410], [189, 465], [72, 529]]
    : [[77, 197], [151, 104], [205, 224], [309, 164], [258, 62], [401, 76], [479, 151], [418, 253], [556, 228]];
  // 直向平板將兩列城寨稍微往內移，預設倍率下能同時看到相鄰兩卷。
  if (tall && tabletPortrait) {
    for (const town of towns) town[0] = Math.round(128 + (town[0]-128)*0.8);
  }
  const roads = towns.slice(1).map(([x, y], i) => {
    const [a, b] = towns[i];
    const d = Math.hypot(x - a, y - b);
    return Array.from({ length: 101 }, (_, j): Point => {
      const t = j / 100;
      const bend = (i % 2 ? -1 : 1) * (10 * Math.sin(t * Math.PI * 2) + 5 * Math.sin(t * Math.PI));
      return [Math.round(a + (x - a) * t + (y - b) * bend / d), Math.round(b + (y - b) * t - (x - a) * bend / d)];
    });
  });
  return { towns, roads, width: tall ? 256 : 640, height: tall ? 588 : 336, tall, tabletPortrait };
}
export type Atlas = ReturnType<typeof atlasLayout>;

function brush(ctx: CanvasRenderingContext2D) {
  function rect(x: number, y: number, w: number, h: number, c: string) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function oval(x: number, y: number, w: number, h: number, c: string) {
    for (let j = -h; j <= h; j++) {
      const r = Math.round(w * Math.sqrt(1 - (j / (h + .1)) ** 2));
      rect(x - r, y + j, 2 * r + 1, 1, c);
    }
  }
  function line(x: number, y: number, a: number, b: number, color: string, size = 1) {
    const n = Math.max(1, Math.abs(a - x), Math.abs(b - y));
    for (let i = 0; i <= n; i++) rect(x + (a - x) * i / n, y + (b - y) * i / n, size, size, color);
  }
  return { rect, oval, line };
}

export function landscape(map: Atlas, cleared: number[]) {
  const { width: w, height: h, towns, roads, tall } = map;
  const tile = document.createElement('canvas');
  tile.width = w;
  tile.height = h;
  const ctx = tile.getContext('2d')!;
  const { rect, oval, line } = brush(ctx);
  let seed = 1919;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const int = (n: number) => Math.floor(rand() * n);
  const noise = Array.from({ length: 65536 }, rand);
  const field = (x: number, y: number, s: number) => {
    const u = x / s, v = y / s, i = Math.floor(u), j = Math.floor(v);
    const at = (a: number, b: number) => noise[(a & 255) + ((b & 255) << 8)];
    const mix = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);
    return mix(mix(at(i,j), at(i+1,j), u-i), mix(at(i,j+1), at(i+1,j+1), u-i), v-j);
  };
  const land = new Float32Array(w * h);
  const water: Point[] = [];
  const [lakeX, lakeY] = towns[3];
  const [endX, endY] = towns[8];
  const falls: Point = tall ? [37, 221] : [48, 82];
  const [fx, fy] = falls;
  const onRoad = new Uint8Array(w * h);
  for (const path of roads) for (const [x,y] of path) {
    for (let i = -5; i <= 5; i++) onRoad.fill(1, (y+i)*w+x-5, (y+i)*w+x+6);
  }
  const free = (x: number, y: number, margin: number) => !onRoad[y*w+x] &&
    towns.every(([a,b]) => Math.abs(a-x)>26+margin || Math.abs(b-y)>20+margin);
  // 不規則等高線、水泊與入海口。低處畫沙岸，高處畫梯田及樹林。
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const m = field(x, y*1.4, 39), fine = field(x, y*1.4, 8);
    const jitter = (m-.5)*21 + (fine-.5)*6 + (rand()-.5)*1.4;
    const river = tall ? Math.abs(x - 132 - Math.sin(y*.042)*29 - 9*Math.cos(y*.084))
      : Math.abs(y - (fy + (x-fx)*.297 + Math.sin((x-fx)*.046)*15 + 7*Math.sin((x-fx)*.097)));
    const coast = tall ? h-y-36+Math.cos(x/30)*23 : Math.min(h-y-28+Math.cos(x/40)*19, w-x-44+Math.sin(y/31)*17);
    const lake = (cx: number, cy: number, width: number, depth: number) =>
      Math.hypot((x-cx)/width,(y-cy)/depth)*depth-depth;
    let z = Math.min(coast+jitter*1.7, river-(tall?7:9)+jitter*.44,
      lake(lakeX,lakeY,60,36)+jitter, lake(endX,endY,52,32)+jitter,
      lake(fx,fy,30,12)+jitter*.4);
    for (const [a,b] of towns) z = Math.max(z, 19-Math.hypot(x-a,(y-b)*1.45)+fine*3);
    land[y*w+x] = z;
    const veg = m*.54 + field(x,y*1.45,83)*.3 + fine*.13 + .08*rand();
    const c = z < -14 ? '#25668a' : z < -8 ? '#297f9e' : z < -4 ? '#3297ab' : z < -1 ? '#4cb5b6'
      : z < 0 ? '#bbefcf' : z < 1.7 ? '#f2d891' : z < 3 ? '#b79a59' : z < 5 ? '#71934f'
      : veg < .27 ? '#427e59' : veg < .39 ? '#609354' : veg < .50 ? '#80ab58'
      : veg < .62 ? '#a0bd60' : veg < .73 ? '#bbc765' : '#daca70';
    rect(x,y,1,1,c);
    if (z < -2 && int(65) === 0) {
      rect(x,y,2+int(5),1,'#d6fff850');
      if (int(5) === 0) water.push([x,y]);
    } else if (z > 6 && int(39)===0) rect(x,y,2+int(3),1,rand()>.5?'#ffec9066':'#325c3b44');
  }
  function peak(x: number, y: number, height: number, snow: boolean) {
    const r = Math.round(height*.73);
    oval(x,y,r+3,5,'#28544080');
    const p = snow ? ['#223f52','#405970','#5f7e87','#94a8a3','#bcd2bd','#f4f4ce'] :
      ['#204947','#31625a','#497b60','#66915c','#98af63','#cada7a'];
    const bias = int(7)-3;
    for (let j=0;j<height;j++) {
      const span = Math.round(r*(.065 + .935*(j/height)**1.3));
      const mid = x + Math.round(bias*(1-j/height) + 1.4*Math.sin(j*.25));
      for(let dx=-span;dx<=span;dx++){
        const a = mid+dx, b=y-height+j;
        const cut = field(a+j*.43,b,5);
        let light = dx < -span*.48 ? 4 : dx < span*.06 ? 3 : dx < span*.54 ? 2 : 1;
        if (cut>.68) light++;
        if (cut<.25) light--;
        const cap = j < height*(.26+cut*.18);
        const c = Math.abs(dx)===span ? p[0] : snow && cap ? (dx<0?'#fff7d9':'#b6d6db') :
          cap && dx<0 ? p[5] : p[light];
        rect(a,b,1,1,c);
      }
    }
  }
  function tree(x: number, y: number, autumn: boolean, small: boolean) {
    const r = small?3:4+int(2);
    const c = autumn ? ['#623c2e','#b44c2a','#de7a32','#ffc65b'] :
      rand()>.48 ? ['#204b3b','#26704b','#46914a','#93be54'] : ['#21473b','#346240','#5a903e','#b5cc54'];
    oval(x+1,y,r+1,1,'#27453477');
    rect(x-1,y-5,2,6,'#513526');
    if (!autumn && int(3)===0) {
      for(let i=0;i<r*3;i++){
        const b=Math.floor(i/3)+1;
        rect(x-b,y-3*r+i-2,b*2,1,c[0]);
        rect(x-b+1,y-3*r+i-2,b,1,c[i%3?2:3]);
      }
    } else {
      oval(x,y-r-2,r,r,c[0]); oval(x,y-r-3,r-1,r-1,c[1]);
      oval(x-1,y-r-4,r-2,r-2,c[2]); rect(x-2,y-2*r-1,3,1,c[3]);
      rect(x+1,y-r-3,2,1,c[2]);
    }
  }
  const ridge: Point[] = tall ? [[0,47],[121,42],[246,60],[9,154],[100,240],[222,293],[22,367],[243,444],[5,485]]
    : [[9,72],[69,42],[145,33],[200,51],[307,40],[366,29],[483,57],[538,95],[20,159],[94,299],[290,283],[357,252]];
  for(const [a,b] of ridge) for(let i=0;i<7;i++){
    const x=a+int(70)-35, y=b+i*4-10;
    const snow = tall ? y<50 || y>235&&y<300 : y<72;
    if (free(x,y,8)) peak(x,y,21+int(35),snow);
  }
  for(let y=2;y<h;y+=2)for(let x=int(5);x<w;x+=5){
    if (land[y*w+x]<4 || !free(x,y,0)) continue;
    if (field(x+17,y+13,24)*.58+rand()*.42 > .675) {
      tree(x,y, (Math.abs(x-towns[0][0])<80 && Math.abs(y-towns[0][1])<80 || field(x,y,52)>.70) && rand()>.18, rand()<.45);
    }
  }
  // 斷崖、瀑布與山腳積水
  for (let j=0;j<34;j++){
    const span=13+Math.floor(j*.38);
    rect(fx-span,fy-36+j,span*2,1,'#364f46');
    for(let i=-span+1;i<span;i++)rect(fx+i,fy-36+j,1,1,field(i+88,j*.4,4)>.45?'#586d58':'#789161');
  }
  oval(fx,fy-36,16,4,'#3e7950');oval(fx,fy-36,10,2,'#60c4c3');
  for(let j=0;j<32;j++)rect(fx-6,fy-35+j,12,1,'#78ced4');
  oval(fx,fy-2,14,3,'#ccf4d9');
  for(const path of roads) {
    for (const [x,y] of path) oval(x,y,3,2,land[y*w+x]<1?'#563b2b':'#937647');
    for (const [x,y] of path) oval(x,y,2,1,land[y*w+x]<1?'#c68a4b':'#eed382');
    path.forEach(([x,y],i)=>{if(land[y*w+x]<1 && i%4===0){
      const [a,b]=path[Math.min(i+2,100)];
      if(Math.abs(a-x)>Math.abs(b-y))rect(x,y-2,1,5,'#845330');
      else rect(x-3,y,7,1,'#845330');
    }});
  }
  const ink='#39242a', red='#a83c26', gold='#f5bd5e';
  function roof(x:number,y:number,r:number,style:number) {
    const colors = [['#572626','#9b3622','#d75b28','#ff9950'],['#192c39','#233e4a','#37606d','#80a5a0'],['#35314b','#424267','#696399','#b397a1']][style];
    const high=Math.max(3, Math.round(r*.47));
    for(let i=-r;i<=r;i++) {
      const u=Math.abs(i)/r;
      const top=y-high+Math.floor(high*Math.sin(u*2.3));
      const bottom=y+2-Math.round(u**5*3);
      rect(x+i,top-1,1,bottom-top+3,ink);
      rect(x+i,top,1,bottom-top+1,colors[i<0?2:1]);
      if(i%3===0)rect(x+i,top,1,bottom-top+1,colors[2]);
      rect(x+i,top,1,1,colors[3]);rect(x+i,bottom,1,1,colors[0]);
    }
    rect(x-3,y-high-2,7,1,ink);rect(x-2,y-high-2,5,1,gold);
    for(const d of [-1,1])rect(x+r*d-1,y-4,2,4,gold);
  }
  function hall(x:number,y:number,r:number,style:number,lit:boolean) {
    const high=Math.round(r*.84);
    rect(x-r,y-high,r*2,high,ink);rect(x-r+1,y-high+1,2*r-2,high-2,'#d69e62');
    rect(x-r+1,y-high+1,r,high-2,'#ffe1a3');
    for(let i=-r+2;i<r-1;i+=4) {
      rect(x+i,y-high,2,high,red);rect(x+i+2,y-high+3,2,high-5,lit?'#fff090':'#54332b');
    }
    rect(x-2,y-5,5,5,ink);rect(x-1,y-4,2,4,'#844325');
    rect(x-r-1,y,2*r+2,2,ink);rect(x-r,y,2*r,1,'#dfa969');
    roof(x,y-high,r+3,style);
  }
  function wall(x:number,y:number,r:number) {
    rect(x-r,y-6,r*2,9,ink);
    for (let j=0;j<3;j++) for(let i=0;i<r*2-4;i+=4) rect(x-r+1+i+j%2,y-5+j*2,4,2,['#a68966','#bda47a','#826e59'][int(3)]);
    for(let i=-r;i<r;i+=4)rect(x+i,y-8,3,3,'#5c4b42');
    rect(x-3,y-4,7,7,ink);rect(x-2,y-5,5,2,ink);rect(x-2,y-3,5,6,'#753526');rect(x,y-3,1,6,ink);
  }
  function boat(x:number,y:number) {
    line(x-9,y-2,x+8,y-2,ink,2);rect(x-6,y,12,2,'#764127');rect(x-5,y+2,9,1,'#d1f6d8');
    rect(x-1,y-15,1,14,ink);
    for(let j=0;j<10;j++)rect(x-j*.2,y-14+j,4+j*.4,1,j%3?'#ffe7a1':'#d59658');
  }
  for(let i=0;i<water.length;i+=21){
    const [x,y]=water[i];
    if (land[y*w+x]<-8 && free(x,y,8) && y>30 && x<w-10)boat(x,y);
  }
  towns.forEach(([x,y],i)=>{
    const lit = cleared.includes(i+1);
    oval(x,y,26,8,'#30482c88');oval(x,y-2,25,8,'#cfb265');oval(x,y-3,20,6,'#e4c374');
    switch(i) {
      case 0:
        peak(x-3,y-4,28,false);
        tree(x-18,y+1,true,false);tree(x+16,y-1,true,false);
        hall(x,y,9,0,lit);
        rect(x+12,y-12,2,14,ink);rect(x+13,y-12,6,8,'#fbe6af');rect(x+14,y-10,3,3,red);
        break;
      case 2:
        for(const dx of [-14,13,0]) {
          const top=dx?-13:-23;
          for(let j=0;j<14;j++){
            const a=Math.round(j*.65);
            rect(x+dx-a,y+top+j,a*2+1,1,ink);rect(x+dx-a+1,y+top+j,a,1,'#fff0bb');
            rect(x+dx+1,y+top+j,a,1,'#c58048');
          }
          rect(x+dx-2,y+top+9,5,6,ink);rect(x+dx-1,y+top-8,1,9,ink);rect(x+dx,y+top-8,7,4,red);
        }
        for(let j=-21;j<22;j+=4)rect(x+j,y-2,2,6,'#71402d');
        break;
      case 3:
        hall(x,y-7,12,1,lit);hall(x-13,y,6,1,lit);hall(x+13,y,6,1,lit);wall(x,y,11);
        boat(x-28,y+2);boat(x+31,y-3);
        break;
      case 6:
        hall(x,y-9,10,2,lit);wall(x,y,20);hall(x,y-5,6,2,lit);boat(x-20,y+4);
        break;
      case 8:
        tree(x-17,y-4,false,false);tree(x+16,y-2,true,false);
        for(let j=3;j>=0;j--)hall(x,y-9*j,10-j,1,lit);
        rect(x,y-42,1,6,ink);rect(x-1,y-44,3,3,gold);
        break;
      default: {
        const style=i===4?1:i===5?2:0;
        if(i===4||i===7)hall(x,y-17,8,style,lit);
        hall(x,y-7,12,style,lit);
        wall(x,y,21);
        hall(x-17,y-3,6,style,lit);hall(x+17,y-3,6,style,lit);
        roof(x,y-7,7,style);
      }
    }
    if(lit)for(const dx of [-10,10]) {
      oval(x+dx,y-4,5,5,'#ffbe3355');oval(x+dx,y-4,2,2,'#ffd352');rect(x+dx,y-5,1,2,'#fffad9');
    }
  });
  // 遠處山嵐，保留地標輪廓。行軍時由另一層逐漸散去。
  function mist(x:number,y:number){
    const gradient=mistPen.createRadialGradient(x,y-10,7,x,y-10,66);
    gradient.addColorStop(0,'#adc8cc66');gradient.addColorStop(.62,'#bed4d47a');gradient.addColorStop(1,'#e5eac900');
    mistPen.fillStyle=gradient;mistPen.fillRect(x-66,y-76,132,132);
  }
  const fog=document.createElement('canvas');
  fog.width=w;fog.height=h;
  const mistPen=fog.getContext('2d')!;
  towns.forEach(([x,y],i)=>{if(i>0 && !cleared.includes(i))mist(x,y)});

  return { tile, fog, falls, water };
}

export function paintAtlas(ctx: CanvasRenderingContext2D, map: Atlas, art: ReturnType<typeof landscape>,
  cleared: number[], active: number, t: number, trip: number, progress: number) {
  const { width:w,height:h,towns,roads }=map;
  const { rect, oval, line }=brush(ctx);
  ctx.drawImage(art.tile,0,0);
  for(const [x,y] of art.water)if(Math.sin(x*3+y+t*2)>.58)rect(x,y,3+Math.round(Math.sin(t*2+x)*2),1,'#dffbdfb0');
  const [fx,fy]=art.falls;
  for(let i=0;i<12;i++){
    const dy=(Math.floor(t*29)+i*71)%25;
    rect(fx-6+i,fy-35+dy,1,4+i%4,'#e0fcf6');
  }
  ctx.drawImage(art.fog,0,0);
  if(trip>=0 && progress<1){
    const [x,y]=towns[trip+1];
    const haze=ctx.createRadialGradient(x,y,12,x,y,60);
    haze.addColorStop(0,'#ecf7ed'); haze.addColorStop(1,'#b1c9ca00');
    ctx.globalAlpha=.7*(1-progress);ctx.fillStyle=haze;ctx.fillRect(x-60,y-60,120,120);ctx.globalAlpha=1;
  }
  roads.forEach((path,i)=>{
    const lit = i===trip ? progress : cleared.includes(i+1)?1:0;
    if(lit>0){
      for(let n=0;n<=100*lit;n+=2){
        const [x,y]=path[n];rect(x-1,y-1,3,3,'#ffb536ab');rect(x,y,1,1,'#fff391');
      }
    }
    for(let n=0;n<path.length;n+=6) {
      const [x,y]=path[n];
      rect(x-1,y-1,3,3,n<=lit*100?'#a64e17':'#865a35');
      rect(x-1,y-1,2,2,n<=lit*100?'#fff287':'#fff0b8');
    }
  });
  towns.forEach(([x,y],i)=>{
    if(i===active && progress===1){
      for(let a=0;a<120;a++){
        const v=a*Math.PI/60;
        const depth=11+Math.sin(t*3);
        rect(x+Math.cos(v)*30,y+Math.sin(v)*depth,2,1,'#ffed6b');
      }
      for(let n=0;n<7;n++) {
        const dy=(n*13+t*12)%34;
        rect(x+Math.cos(n*19)*25,y-4-dy,1,2,'#fff9a7');
      }
    }
    if(cleared.includes(i+1)||i===active){
      const a=x-19,b=y-28;
      rect(a,b-2,2,23,'#562a24');rect(a,b-3,2,3,'#ffda60');
      for(let j=1;j<15;j++){
        const dy=Math.round(Math.sin(j*.43+t*5)*j/10);
        const len=j>11?9-(j-11)*2:9;
        rect(a-j,b+dy,1,len,'#82271f');rect(a-j,b+dy,1,len-1,i===active?'#ed4b27':'#bb231d');
        if(j>=5&&j<=10)rect(a-j,b+dy+2,1,4,'#ffdf6d');
      }
    }
  });
  // 雲氣、飛鳥留在山脊及水面，避免遮住人物。
  for(let i=0;i<(map.tall?4:6);i++){
    const x=((i*163+t*(2+i%3))%(w+130))-60;
    const y=map.tall?17+((i*151)%h):i%2? h-20-(i%3)*7:16+i*3;
    ctx.globalAlpha=.42;
    for(let j=0;j<7;j++)oval(Math.round(x+j*9),y-(j%3)*2,15,2+j%4,'#fff9db');
    ctx.globalAlpha=1;
  }
  for(let i=0;i<5;i++){
    const x=(w+60)-((t*12+53)%(w+130))-Math.abs(i-2)*10;
    const y=h*.36 + 7*i+Math.cos(t*.7)*6;
    const b=Math.round(Math.sin(t*6+i)*2);
    line(x-3,y-b,x,y,'#203745');line(x,y,x+3,y-b,'#203745');
  }
}

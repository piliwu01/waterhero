import {loadImage} from '../ui/portrait';
import {SOLDIER_JOB_IDS} from '../data/soldierJobs';

export const fieldArt = [
  'flame0','flame1','flame2','fog','storm','dust','bolt','circle','rope',
  'volley','hit','slash','wind','wave','whirl','quake','stars','snow','leaf',
  'heal','coin','flag','ring','rain','cart','wheel','scroll',...SOLDIER_JOB_IDS
] as const;
export type Art = typeof fieldArt[number];
export const fieldPath = (id:Art)=>'assets/fx/field/'+id+'.webp';
let warmed=false;
export function warmField(){
  if(warmed || typeof Image==='undefined')return;
  warmed=true;
  for(const id of fieldArt)loadImage(fieldPath(id));
}
export function stamp(ctx:CanvasRenderingContext2D,id:Art,x:number,y:number,w:number,h=w){
  const img=loadImage(fieldPath(id));
  if(!img)return false;
  ctx.drawImage(img,x-w/2,y-h/2,w,h);
  return true;
}
export function flame(t:number,i=0){
  return (['flame0','flame1','flame2','flame1'] as const)[(Math.floor(t/115)+i)%4];
}

export function fireZone(ctx:CanvasRenderingContext2D,x:number,w:number,h:number,t:number,density:number){
  const floor=ctx.createLinearGradient(0,h*.46,0,h);
  floor.addColorStop(0,'#ff621000');
  floor.addColorStop(.5,'#ed40154d');
  floor.addColorStop(1,'#cf250000');
  ctx.fillStyle=floor;
  ctx.fillRect(x,h*.46,w,h*.54);
  const cols=Math.max(2,Math.ceil(w/(h*.23)));
  for(let j=0;j<2;j++){
    const count=cols+j,step=w/count;
    for(let i=0;i<count;i++){
      const cx=x+(i+.5)*step,cy=h*(j ? .80 : .57);
      ctx.globalAlpha=.89;
      stamp(ctx,flame(t,i+j*2),cx,cy,step*1.08,Math.min(h*.23,step*1.14));
    }
  }
  for(let i=0;i<12*density;i++){
    const p=(i*.61+t/1550)%1;
    ctx.globalAlpha=.7*Math.sin(p*Math.PI);
    stamp(ctx,'stars',x+w*((i*.37+.04)%1),h*(.88-.42*p),h*.018);
  }
}

export function cloudLayer(ctx:CanvasRenderingContext2D,w:number,h:number,t:number,storm:boolean,density:number){
  const rows=storm?1:density<.5?2:3;
  for(let i=0;i<rows;i++){
    ctx.globalAlpha=storm ? .79 : .38;
    for(let j=0;j<4;j++){
      const x=w*(((j*.44+i*.31+t/(22000+i*3000))%1.76)-.38);
      stamp(ctx,storm?'storm':'fog',x,h*(storm ? .07 : .37+i*.21+.04*Math.sin(j)),w*.66,h*(storm ? .46 : .44));
    }
  }
  if(storm){
    const p=t%4200;
    if(p<830){
      ctx.globalAlpha=t?Math.sin(Math.PI*p/830) : .56;
      stamp(ctx,'bolt',w*(Math.floor(t/4200)%2 ? .18 : .8),h*.28,h*.26,h*.42);
    }
    ctx.globalAlpha=.94;
    stamp(ctx,'flag',w*.12,h*.29,h*.18);
  }
}

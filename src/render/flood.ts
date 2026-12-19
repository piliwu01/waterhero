import {loadImage} from '../ui/portrait';
import {fieldPath} from './fieldArt';
import type {PixelCombat} from './pixelCombat';

type Pen=CanvasRenderingContext2D;
const unit=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>unit(v)**2*(3-2*unit(v));

// 以事件時間推進，暫停、倍速與絕技慢動作都跟著戰局走。
export function floodPhase(age:number,left:number,calm:boolean){
  const t=calm?2:Math.max(0,age);
  const retreat=calm?0:ease(1-left/1.6);
  return {
    t,front:Math.min(1.3,t*1.22),top:.61+.4*retreat,
    water:calm?1:ease(t*6)*ease(left/1.1),
    foam:calm?1:ease(t*8)*ease(left/.55),
  };
}

function stream(c:Pen,layer:'current'|'foam',w:number,y:number,height:number,shift:number,opacity:number){
  const art=loadImage('assets/fx/field/'+layer+'.webp');
  if(!art||opacity<=0)return;
  const width=Math.max(1,Math.round(height*art.naturalWidth/art.naturalHeight));
  c.globalAlpha=opacity;
  for(let x=Math.round(shift%width)-width;x<w;x+=width)
    c.drawImage(art,x,Math.round(y),width,Math.ceil(height));
}

// 浪底與兩側融進水面，遮罩僅在圖片就緒後建立一次。
let breaker:HTMLCanvasElement|undefined;
function crestArt(){
  if(breaker)return breaker;
  const art=loadImage(fieldPath('wave'));
  if(!art)return;
  const tile=document.createElement('canvas');
  tile.width=art.naturalWidth;
  tile.height=art.naturalHeight;
  const g=tile.getContext('2d')!;
  g.drawImage(art,0,0);
  g.globalCompositeOperation='destination-in';
  const fade=g.createLinearGradient(0,tile.height*.67,0,tile.height);
  fade.addColorStop(0,'#fff');fade.addColorStop(1,'#fff0');
  g.fillStyle=fade;g.fillRect(0,0,tile.width,tile.height);
  const side=g.createLinearGradient(0,0,tile.width,0);
  side.addColorStop(0,'#fff0');side.addColorStop(.28,'#fff');
  side.addColorStop(.9,'#fff');side.addColorStop(1,'#fff0');
  g.fillStyle=side;g.fillRect(0,0,tile.width,tile.height);
  breaker=tile;
  return tile;
}

export function tide(c:Pen,fx:PixelCombat,w:number,h:number,age:number,left:number,calm:boolean,density:number){
  const {t,front,top,water,foam}=floodPhase(age,left,calm);
  c.save();
  c.imageSmoothingEnabled=false;
  // 浪頭先行，兩層流速錯開，退潮時白沫比水色多停留片刻。
  const crest=Math.min(w*.34,h*.49);
  const wave=crestArt();
  c.save();
  if(front<1.3){
    c.beginPath();
    c.moveTo(0,h*top);
    for(let i=0;i<=48;i++){
      const u=i/48;
      const x=front*w+crest*(.13*Math.sin(12*u)+.06*Math.sin(33*u)+.055*Math.cos(91*u)-.16);
      c.lineTo(Math.max(0,x),h*(top+.4*u));
    }
    c.lineTo(0,h+.02*h);
    c.clip();
  }
  stream(c,'current',w,h*top,h*.42,t*h*.43,.84*water);
  stream(c,'foam',w,h*(top-.012),h*.43,t*h*.73,.88*foam);
  c.restore();
  if(front<1.3&&wave){
    c.globalAlpha=water;
    const high=Math.min(h*.48,crest*1.07);
    c.drawImage(wave,front*w-crest*.51,h*.74-high*.52,crest,high);
    fx.paint(c,'water/splash',front*w-crest*.15,h*.88,crest*.85,.22+.43*t);
  }
  // 近景碎浪分批湧起，保留角色腳下的可讀性。
  const count=Math.ceil(2+density*3);
  for(let i=0;i<count;i++){
    const p=(t*.64+i*.618)%1;
    const x=(i+.18+p*.68)/count;
    if(x>front)continue;
    const s=crest*(.36+.17*((i*7)%3));
    c.globalAlpha=foam*Math.sin(p*Math.PI)*.85;
    if(i%3===0&&wave)c.drawImage(wave,x*w-s*.5,h*(top+.36)-s*.4,s,s*.64);
    else if(!calm)fx.paint(c,i%2?'water/wave-crash':'water/splash',x*w,h*(top+.32),s,p);
  }
  c.restore();
}

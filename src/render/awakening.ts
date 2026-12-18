import { guardians, hues, paths, spirits, styleOf } from '../core/awakening';
import type { HeroUnit } from '../core/battle';
import { loadImage,enemyArt } from '../ui/portrait';

type Pen=CanvasRenderingContext2D;
export function insignia(c:Pen,x:number,y:number,s:number,h:HeroUnit,t:number){
  const path=styleOf(h),spirit=h.awakened&&h.heroId?spirits[h.heroId]:null;
  if(!path&&!spirit)return;
  c.save();
  c.translate(x,y);
  const color=path?paths[path][2]:'#ffe37f';
  c.lineWidth=Math.max(2,s*.026);
  c.strokeStyle=color;
  c.beginPath();c.ellipse(0,0,s*.46,s*.095,0,0,Math.PI*2);c.stroke();
  if(spirit){
    const dye='hsl('+spirit.hue+' 78% 43%)';
    c.fillStyle=dye;c.strokeStyle='#ffdf87';c.lineWidth=1.6;
    for(const side of [-1,1]){
      c.save();c.scale(side,1);
      c.beginPath();c.moveTo(0,-s*.57);
      for(let i=0;i<5;i++){
        const k=i/4;
        c.lineTo(s*(.14+.41*k),s*(-.58+.39*k+.056*Math.sin(t*5+k*6)));
      }
      c.lineTo(s*.4,-s*.17);c.lineTo(s*.46,-s*.04);c.lineTo(0,-s*.3);
      c.closePath();c.fill();c.stroke();c.restore();
    }
    c.translate(0,-s*.45);
    c.rotate(t*.45);
    const n=5+spirit.index%5;
    for(let i=0;i<n;i++){
      c.rotate(Math.PI*2/n);
      c.fillStyle=i%2?color:'#ffdc7c';
      c.fillRect(s*.48,-s*.026,s*.08,s*.052);
    }
  }
  c.restore();
}

export function drawStandard(c:Pen,id:number,w:number,h:number,t:number){
  const name=guardians[id];
  if(!name)return;
  const size=Math.max(13,Math.min(w/55,h/22,26));
  c.save();c.translate(size*.45,h*.31);
  c.fillStyle='#7a4826';c.fillRect(-3,-4,5,size*6);
  c.fillStyle='hsl('+hues[id]+' 62% 31%)';c.strokeStyle='#ffda82';c.lineWidth=2;
  c.beginPath();c.moveTo(0,0);c.lineTo(size*1.6,3*Math.sin(t*3));c.lineTo(size*1.6,size*4.85);
  c.lineTo(size*.8,size*4.45);c.lineTo(0,size*4.85);c.closePath();c.fill();c.stroke();
  c.fillStyle='#ffecaf';c.textAlign='center';c.font='bold '+size+'px serif';
  Array.from(name).forEach((ch,i)=>c.fillText(ch,size*.8,size*(1+i*1.06)));
  c.restore();
}

export function tide(c:Pen,w:number,h:number,t:number){
  for(let i=0;i<3;i++){
    c.fillStyle=['#238fbd75','#13719b88','#084e7990'][i];
    c.strokeStyle='#acf7ff';c.lineWidth=2;
    c.beginPath();c.moveTo(0,h);
    for(let x=0;x<=w+6;x+=6)c.lineTo(x,h*(.73+.09*i+.035*Math.sin(x*.032+t*4+i)+.02*Math.cos(x*.014+t*5)));
    c.lineTo(w,h);c.fill();c.stroke();
  }
}

export function tiger(c:Pen,w:number,h:number,t:number,tamed:boolean){
  const art=loadImage(enemyArt('tiger'));
  if(!art?.naturalWidth)return;
  const s=Math.min(w*.2,h*.33);
  c.save();c.translate(w*(.55+.22*Math.sin(t*2)),h*.71-s*.07*Math.abs(Math.sin(t*8)));
  if(tamed)c.scale(-1,1);
  c.imageSmoothingEnabled=false;
  c.drawImage(art,-s/2,-s,s,s);c.restore();
}

export interface Burst {key:keyof typeof paths; x:number; y:number; size:number; born:number}
export function burst(c:Pen,b:Burst,t:number){
  const radius=b.size*(.14+.38*t);
  c.save();c.translate(b.x,b.y);c.globalAlpha=.95*(1-t*t);
  c.strokeStyle=paths[b.key][2];c.lineWidth=Math.max(2,b.size*.034);
  if(b.key==='storm'){
    c.beginPath();
    for(let i=0;i<=7;i++)c.lineTo(i===7?0:radius*((i%2?-.45:.45)+.09*i),-radius*(7-i)*.76);
    c.stroke();c.lineWidth=1;c.strokeStyle='white';c.stroke();
  }else{
    for(let i=0;i<6;i++){
      if(b.key==='frost'){
        c.rotate(Math.PI/3);c.beginPath();c.moveTo(0,0);c.lineTo(0,radius);
        c.moveTo(-radius*.24,radius*.8);c.lineTo(0,radius*.56);c.lineTo(radius*.24,radius*.8);c.stroke();
      }else{
        c.fillStyle=i%2?'#ffcd54':'#ff6536';
        const x=radius*Math.sin(i*7),y=radius*(.65-t*(1+i*.35));
        c.beginPath();c.moveTo(x,y);c.lineTo(x-radius*.28,y-radius*.38);
        c.lineTo(x+radius*.19,y-radius*(1+i*.08));c.lineTo(x+radius*.21,y-radius*.35);c.fill();
      }
    }
  }
  c.restore();
}

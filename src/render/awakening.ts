import { stamp } from './fieldArt';
import { guardians, hues } from '../core/awakening';
import { loadImage,enemyArt } from '../ui/portrait';

type Pen=CanvasRenderingContext2D;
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

export function tiger(c:Pen,w:number,h:number,t:number,tamed:boolean){
  const art=loadImage(enemyArt('tiger'));
  if(!art?.naturalWidth)return;
  const s=Math.min(w*.2,h*.33);
  c.save();c.translate(w*(.55+.22*Math.sin(t*2)),h*.71-s*.07*Math.abs(Math.sin(t*8)));
  if(tamed)c.scale(-1,1);
  stamp(c,'dust',s*.23,0,s*.88,s*.27);
  if(tamed)stamp(c,'stars',0,-s*.84,s*.55,s*.35);
  c.imageSmoothingEnabled=false;
  c.drawImage(art,-s/2,-s,s,s);c.restore();
}

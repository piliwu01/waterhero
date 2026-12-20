import { guardians, hues } from '../core/awakening';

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

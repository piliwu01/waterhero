import { stamp,flame,warmField } from './fieldArt';
import { SCENES, type SceneId, type Motif } from '../data/ultimateScenes';
import { ULTIMATES } from '../data/ultimates';
import { HERO_BY_ID } from '../data/heroes';
import { looks, type Look } from '../core/collection';
import { enemyArt, heroArt, evolvedArt, loadImage } from '../ui/portrait';
import { playSignature } from '../ui/sfx';

const attack=(id:string)=>'assets/heroes/attack/'+id+'.png';
export function warmScene(id:string,evolved=false) {
  warmField();
  loadImage(evolved?evolvedArt(id,'idle'):heroArt(id));
  loadImage(evolved?evolvedArt(id,'attack'):attack(id));
  if(id==='wusong')loadImage(enemyArt('tiger'));
}

export class UltimateShow {
  private queue:{id:SceneId;evolved:boolean}[]=[];
  private elapsed=0;
  private duration=0;
  constructor(private calm:boolean){}
  get active(){return this.queue.length>0}
  get playing(){return this.active && this.duration>0}
  get id(){return this.queue[0]?.id}
  enqueue(id:string,evolved=false){
    if(!Object.hasOwn(SCENES,id))return;
    this.queue.push({id:id as SceneId,evolved});
    warmScene(id,evolved);
  }
  advance(ms:number,blocked:boolean){
    if(!this.active || blocked)return;
    if(this.playing){
      this.elapsed+=ms;
      if(this.elapsed<this.duration)return;
      this.queue.shift();
      this.duration=this.elapsed=0;
    }
    if(!this.active)return;
    const [, ,motif,notes]=SCENES[this.id];
    this.duration=this.queue.length>1?1150:1480;
    playSignature(notes,motif,this.id,this.duration);
  }
  draw(ctx:CanvasRenderingContext2D,w:number,h:number,look?:Look,density=1){
    if(this.playing)drawScene(ctx,w,h,this.id,this.elapsed/this.duration,this.calm,look,density,this.queue[0].evolved);
  }
}

const serif='"DFKai-SB","BiauKai","Kaiti TC","STKaiti","WH Serif",serif';
const sans='"Microsoft JhengHei","PingFang TC",sans-serif';
type Pen=CanvasRenderingContext2D;
// 使用固定的起點與相位，降畫質只減少裝飾數量。
function accents(c:Pen,m:Motif,t:number,seed:number,density:number){
  if(m==='tiger'){
    const tiger=loadImage(enemyArt('tiger'));
    if(tiger){
      c.save();c.globalAlpha*=.65;c.translate(515+35*t,-46);c.scale(-1,1);
      c.drawImage(tiger,0,0,445,445);c.restore();
    }
    return;
  }
  const large=['wave','whirl','quake','bolt','flag'].includes(m);
  const count=Math.ceil((large?5:14)*density);
  for(let i=0;i<count;i++){
    const p=(i*.618+t*1.3+seed*.137)%1;
    const x=(i*193+seed*37)%1000, y=(i*89+seed*11)%320;
    c.save();
    c.globalAlpha*=Math.sin(p*Math.PI)*.93;
    switch(m){
      case 'wave': stamp(c,m,620-p*710,235+30*Math.sin(i+p*6),350);break;
      case 'quake': stamp(c,m,x%550,320-p*115,235);break;
      case 'whirl': stamp(c,m,x%540,290-p*230,245);break;
      case 'bolt': stamp(c,m,x%540,125,175,340);break;
      case 'flag': stamp(c,m,x%590,360-p*290,174);break;
      case 'fire': stamp(c,flame(t*1600,i),x,340-245*p,140);break;
      case 'double':case 'volley':case 'wind':case 'slash':{
        c.translate(p*1200-100,y);c.rotate(-.28);
        stamp(c,m==='double'?'slash':m,0,0,165,m==='volley'?110:128);
        if(m==='double')stamp(c,'slash',-55,15,165,128);
        break;
      }
      default:{
        const down=m==='leaf'||m==='snow';
        c.translate(x+Math.sin(p*6+i)*45,down?p*340:340-360*p);
        if(down)c.rotate(t*5+i);
        stamp(c,m,0,0,(m==='heal'?75:37)+i%4*5);
      }
    }
    c.restore();
  }
}

export function drawScene(c:Pen,w:number,h:number,id:SceneId,time:number,calm:boolean,look:Look='plain',density=1,evolved=false){
  const [quote,color,motif,notes]=SCENES[id];
  const t=calm?.56:time;
  const enter=1-(1-Math.min(1,t/.23))**3;
  const alpha=calm?1:Math.min(1,time*10,(1-time)*7);
  const k=Math.min(w/1000,h/525);
  c.save();
  c.globalAlpha=alpha;
  c.fillStyle='rgba(9,5,13,.53)';c.fillRect(0,0,w,h);
  c.translate(w/2-500*k,h*.46-160*k);
  c.scale(k,k);
  c.imageSmoothingEnabled=false;
  c.save();
  // 墨色斜幅與亮邊
  c.beginPath();c.moveTo(-3000,164);c.lineTo(4000,-116);c.lineTo(4000,156);c.lineTo(-3000,436);c.closePath();
  c.fillStyle='#130e1b';c.fill();c.strokeStyle=color;c.lineWidth=4;c.stroke();c.clip();
  const grad=c.createRadialGradient(223,174,0,223,174,620);
  grad.addColorStop(0,color+'b0');grad.addColorStop(.6,color+'46');grad.addColorStop(1,color+'0a');
  c.fillStyle=grad;c.fillRect(-1200,-80,3400,500);
  accents(c,motif,t,notes[0],density);
  const ink=c.createLinearGradient(330,0,980,0);
  ink.addColorStop(0,'#110e1900');ink.addColorStop(.23,'#110c17ef');ink.addColorStop(.88,'#110c17ec');ink.addColorStop(1,'#110c1750');
  c.fillStyle=ink;c.fillRect(310,0,900,330);
  if(motif==='tiger'){
    // 五道爪痕與重音同步，方向由左下向右上。
    for(let i=0;i<5;i++){
      const p=Math.min(1,Math.max(0,(t-.18-i*.06)*8));
      const x=220+i*29;
      if(p>0){
        c.save();c.translate(x+80*p,310-140*p);c.rotate(.5);
        stamp(c,'slash',0,0,54,325*p);c.restore();
      }
    }
  }
  c.restore();

  const art=evolved
    ? loadImage(evolvedArt(id,'attack'),attack(id))??loadImage(evolvedArt(id,'idle'),heroArt(id))
    : loadImage(attack(id))??loadImage(heroArt(id));
  if(art){
    const size=418;
    c.save();c.translate(222-(1-enter)*395,165);
    if(!evolved&&look!=='plain') c.filter=looks[look][1];
    c.drawImage(art,-size/2,-size/2,size,size);
    c.restore();
  }
  c.translate(681+(1-enter)*120,147);
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
  c.font='900 34px '+sans;
  c.fillStyle=color;c.fillText('◆  '+HERO_BY_ID[id].name+'  ◆',0,-85);
  c.save();
  c.rotate(-.047);
  const name=ULTIMATES[id].name;
  const width=Math.min(97,510/name.length);
  c.font='900 '+width+'px '+serif;
  const gold=c.createLinearGradient(0,-50,0,50);
  gold.addColorStop(0,'#fffef2');gold.addColorStop(.62,'#ffdf88');gold.addColorStop(1,'#ed9130');
  c.strokeStyle='#571f0b';c.lineWidth=7;c.fillStyle=gold;
  for(let i=0;i<name.length;i++){
    const v=calm?1:Math.min(1,Math.max(0,(t-.04-i*.022)*11));
    c.save();c.globalAlpha*=v;c.translate((i-(name.length-1)/2)*width,(i%2?3:-2)-20*(1-v));
    c.rotate((i%3-1)*.045);c.strokeText(name[i],0,0);c.fillText(name[i],0,0);c.restore();
  }
  c.restore();
  c.font='bold 37px '+sans;
  c.fillStyle='#fff9ec';c.fillText('「'+quote+'」',0,87,575);
  c.restore();
}

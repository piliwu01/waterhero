import { SCENES, type SceneId, type Motif } from '../data/ultimateScenes';
import { ULTIMATES } from '../data/ultimates';
import { HERO_BY_ID } from '../data/heroes';
import { looks, type Look } from '../core/collection';
import { enemyArt, heroArt, loadImage } from '../ui/portrait';
import { playSignature } from '../ui/sfx';

const attack=(id:string)=>'assets/heroes/attack/'+id+'.png';
export function warmScene(id:string) {
  loadImage(heroArt(id));
  loadImage(attack(id));
  if(id==='wusong')loadImage(enemyArt('tiger'));
}

export class UltimateShow {
  private queue:SceneId[]=[];
  private elapsed=0;
  private duration=0;
  constructor(private calm:boolean){}
  get active(){return this.queue.length>0}
  get playing(){return this.active && this.duration>0}
  get id(){return this.queue[0]}
  enqueue(id:string){
    if(!Object.hasOwn(SCENES,id))return;
    this.queue.push(id as SceneId);
    warmScene(id);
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
    playSignature(notes,motif);
  }
  draw(ctx:CanvasRenderingContext2D,w:number,h:number,look?:Look,density=1){
    if(this.playing)drawScene(ctx,w,h,this.id,this.elapsed/this.duration,this.calm,look,density);
  }
}

const tau=Math.PI*2;
const serif='"DFKai-SB","BiauKai","Kaiti TC","STKaiti","WH Serif",serif';
const sans='"Microsoft JhengHei","PingFang TC",sans-serif';
type Pen=CanvasRenderingContext2D;
function line(c:Pen,points:number[],width:number){
  c.beginPath();c.lineWidth=width;
  c.moveTo(points[0],points[1]);
  for(let j=2;j<points.length;j+=2)c.lineTo(points[j],points[j+1]);
  c.stroke();
}

// 以固定種子的位置畫粒子，避免低幀率下每幀重新閃爍。
function accents(c:Pen,m:Motif,t:number,color:string,seed:number,density:number){
  c.save();
  c.fillStyle=c.strokeStyle=color;
  c.globalAlpha*=.95;
  c.fillStyle=c.strokeStyle='#fff6d5';
  if(m==='tiger'){
    const tiger=loadImage(enemyArt('tiger'));
    if(tiger){
      c.save();c.globalAlpha*=.65;c.translate(515+35*t,-46);c.scale(-1,1);
      c.drawImage(tiger,0,0,445,445);c.restore();
    }

  }
  const rings=m==='quake'||m==='whirl'||m==='wave';
  const count=Math.ceil((rings?7:24)*density);
  for(let i=0;i<count;i++){
    const p=(i*.618+t*1.3+seed*.137)%1;
    const x=(i*193+seed*37)%(m==='bolt'?510:1000), y=(i*89+seed*11)%320;
    const r=6+i%5;
    c.save();
    c.globalAlpha*=Math.sin(p*Math.PI);
    switch(m){
      case 'snow': case 'leaf': case 'fire': case 'heal': case 'coin': case 'stars':{
        const down=m==='snow'||m==='leaf';
        c.translate(x+Math.sin(p*6+i)*45,down?p*340:340-360*p);
        if(m==='heal'){c.fillRect(-r,-3,2*r,6);c.fillRect(-3,-r,6,2*r)}
        if(m==='coin'){c.beginPath();c.arc(0,0,r,0,tau);c.rect(-3,-3,6,6);c.fill('evenodd')}
        if(m==='stars'||m==='snow'){line(c,[-r,0,r,0],3);line(c,[0,-r,0,r],3);if(m==='snow')c.fillRect(-3,-3,6,6)}
        if(m==='leaf'){c.rotate(t*5+i);c.fillRect(-10,-3,20,6)}
        if(m==='fire'){c.fillRect(0,0,r,25+55*p);c.fillStyle='#ffe27b';c.fillRect(2,20,4,26)}
        break;
      }
      case 'quake':case 'whirl':case 'wave':{
        c.translate(m==='wave'?x:225,m==='whirl'?155:300);
        const a=m==='whirl'?t*tau+i*1.83:Math.PI;
        c.beginPath();c.ellipse(0,0,55+410*p,35+p*(m==='whirl'?190:100),-.12,a,a+(m==='whirl'?1.95:Math.PI));
        c.lineWidth=9*(1-p)+1;c.stroke();break;
      }
      case 'bolt':{
        if(i%4)break;
        const dx=Math.sin(t*13+i)*39;
        c.strokeStyle=color;
        line(c,[x+95,0,x+dx,135,x+66+dx,119,x-34,320],14);
        c.strokeStyle='#fff';line(c,[x+95,0,x+dx,135,x+66+dx,119,x-34,320],5);break;
      }
      case 'flag':c.translate(x,300-245*p);c.rotate(-.21);c.fillRect(0,0,4,168);c.fillRect(4,0,42,27);break;
      case 'volley':case 'wind':case 'slash':case 'double':{
        const a=p*1250-120;
        const dy=m==='wind'?0:m==='volley'?-28:-100;
        line(c,[a-210,y-dy,a,y],m==='double'?5:3);
        if(m==='double')line(c,[a-210,y-dy+12,a,y+12],3);
        if(m==='volley')line(c,[a-15,y-4,a,y,a-12,y+8],4);
        break;
      }
    }
    c.restore();
  }
  c.restore();
}

export function drawScene(c:Pen,w:number,h:number,id:SceneId,time:number,calm:boolean,look:Look='plain',density=1){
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
  accents(c,motif,t,color,notes[0],density);
  const ink=c.createLinearGradient(330,0,980,0);
  ink.addColorStop(0,'#110e1900');ink.addColorStop(.23,'#110c17ef');ink.addColorStop(.88,'#110c17ec');ink.addColorStop(1,'#110c1750');
  c.fillStyle=ink;c.fillRect(310,0,900,330);
  if(motif==='tiger'){
    // 五道爪痕與重音同步，方向由左下向右上。
    for(let i=0;i<5;i++){
      const p=Math.min(1,Math.max(0,(t-.18-i*.06)*8));
      const x=220+i*29;
      c.strokeStyle='#fff3bc';line(c,[x,310,x+161*p,310-280*p],4);
    }
  }
  c.restore();

  const art=loadImage(attack(id))??loadImage(heroArt(id));
  if(art){
    const size=418;
    c.save();c.translate(222-(1-enter)*395,165);
    if(look!=='plain') c.filter=looks[look][1];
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

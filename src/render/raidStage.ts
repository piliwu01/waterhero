import { roster,type RaidStrike,type Snapshot } from '../core/raid';
import { HERO_BY_ID } from '../data/heroes';
import { enemyArt,heroArt,loadImage } from '../ui/portrait';
import { playHit } from '../ui/sfx';

const clamp=(t:number)=>Math.min(1,Math.max(0,t));
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)};
const attack=(id:string)=>'assets/heroes/attack/'+id+'.png';
const bossPose=(id:string)=>'assets/enemies/attack/'+id+'.png';

export function preloadRaid(id:string) {
  for(const src of [enemyArt(id),bossPose(id),...roster.flatMap(h=>[heroArt(h),attack(h)])]) loadImage(src);
}

interface Wave {hits:RaidStrike[];start:number;duration:number;landed:number}
export class RaidStage {
  private ctx:CanvasRenderingContext2D;
  private frame=0;
  private time=0;
  private last=0;
  private finish=-1;
  private paused=false;
  private calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  private queue:RaidStrike[]=[];
  private wave?:Wave;
  private hp:number;
  private flash=-1000;
  private crit=false;
  private lineup:string[];
  private lastSeq:number;
  private width=0;
  private height=0;
  private ratio=1;
  private observer:ResizeObserver;

  constructor(private canvas:HTMLCanvasElement,private boss:string,private max:number,initial:Snapshot,
    private impact:(hit:RaidStrike)=>void,private done:()=>void) {
    this.ctx=canvas.getContext('2d')!;
    this.hp=initial.hp;
    this.lineup=initial.lineup;
    this.lastSeq=initial.hits;
    this.paused=initial.phase==='paused';
    preloadRaid(boss);
    this.observer=new ResizeObserver(this.resize);
    this.observer.observe(canvas);
    this.resize();
    this.frame=requestAnimationFrame(this.loop);
  }
  get cursor(){return this.lastSeq}
  update(s:Snapshot) {
    this.paused=s.phase==='paused';
    for(const e of s.strikes) if(e.seq>this.lastSeq) {
      this.queue.push(e);
      this.lastSeq=e.seq;
    }
    if(s.phase==='won' && this.lastSeq<s.hits)this.done();
  }
  stop(){cancelAnimationFrame(this.frame);this.observer.disconnect()}
  private resize=()=>{
    const {width,height}=this.canvas.getBoundingClientRect();
    this.width=width;this.height=height;
    this.ratio=Math.min(1.5,devicePixelRatio);
    this.canvas.width=Math.round(width*this.ratio);
    this.canvas.height=Math.round(height*this.ratio);
    this.ctx.setTransform(this.ratio,0,0,this.ratio,0,0);
    this.ctx.imageSmoothingEnabled=false;
    this.draw();
  };
  private loop=(now:number)=>{
    if(now-this.last>=1000/32) {
      if(!this.paused){
        this.time+=Math.min(90,now-this.last);
        this.step();
        this.draw();
        if(this.finish>=0 && this.time-this.finish>=(this.calm?450:1600)) {
          this.done();return;
        }
      }
      this.last=now;
    }
    this.frame=requestAnimationFrame(this.loop);
  };
  private step(){
    if(!this.wave && this.queue.length) {
      const count=this.queue.length;
      const cap=this.width<680?4:8;
      const hits=this.queue.splice(0,Math.min(cap,count));
      const duration=this.calm?460:count>16?680:count>6?930:1250;
      this.wave={hits,duration,start:this.time,landed:0};
    }
    const wave=this.wave;
    if(!wave)return;
    const t=(this.time-wave.start)/wave.duration;
    while(wave.landed<wave.hits.length && t>=this.strikeAt(wave.landed,wave.hits.length)){
      const hit=wave.hits[wave.landed++];
      this.hp=hit.left;
      this.flash=this.time;
      this.crit=hit.critical;
      if(!hit.left)this.finish=this.time;
      playHit(!hit.left?'bossKill':hit.critical?'crit':'hit');
      this.impact(hit);
    }
    if(t>=1 && this.finish<0)this.wave=undefined;
  }
  private strikeAt(i:number,n:number){return this.calm?0:.38+.17*i/n}
  private sprite(img:HTMLImageElement|null,x:number,y:number,size:number,flip=false,angle=0){
    if(!img?.naturalWidth)return;
    const c=this.ctx;
    c.save();
    c.fillStyle='#24182255';c.beginPath();c.ellipse(x,y-size*.052,size*.31,size*.047,0,0,Math.PI*2);c.fill();
    c.translate(Math.round(x),Math.round(y-size*.44));c.rotate(angle);
    c.scale(flip?-1:1,1);
    c.drawImage(img,-size*.5,-size*.5,size,size);
    c.restore();
  }
  private label(text:string,x:number,y:number,size:number,color:string){
    const c=this.ctx;
    c.font='900 '+Math.round(size)+'px "Microsoft JhengHei",sans-serif';
    c.lineJoin='round';c.lineWidth=Math.max(3,size*.2);
    c.textAlign='center';c.strokeStyle='#28170f';c.fillStyle=color;
    c.strokeText(text,x,y);c.fillText(text,x,y);
  }
  private draw() {
    const c=this.ctx,w=this.width,h=this.height;
    if(!w||!h)return;
    const t=this.calm?0:this.time;
    const portrait=w<h*1.05;
    const unit=Math.min(w/1200,h/660);
    const x=portrait?w*.735:Math.min(w*.65,w*.746-Math.min(h*.59,w*.335)*.46), y=h*.79;
    const size=Math.min(h*.59,w*(portrait?.48:.335));
    const rage=this.hp<=this.max*.3;
    const elapsed=this.time-this.flash;
    const end=this.finish<0?0:this.time-this.finish;
    const fall=this.calm?0:smooth((end-200)/1080);
    c.clearRect(0,0,w,h);c.save();
    if(!this.calm && end){
      const zoom=1+.31*smooth(end/380)*(1-smooth((end-1050)/500));
      c.translate(x-w*.085,y-size*.45);c.scale(zoom,zoom);c.translate(-x+w*.085,-y+size*.45);
    }
    if(!this.calm){
      for(let i=0;i<38;i++){
        const a=(i*.617+t/6000)%1;
        c.fillStyle=i%2?'#ffdb87aa':'#fff2ad88';
        c.fillRect((i*.334+t/29000)%1*w,(1-a)*h,2+i%4,2+i%3);
      }
    }
    if(rage && !fall){
      const glow=c.createRadialGradient(x,y-size*.3,0,x,y-size*.3,size*.65);
      glow.addColorStop(0,'#f82605bb');glow.addColorStop(.55,'#fc4b1855');glow.addColorStop(1,'#ff460000');
      c.fillStyle=glow;c.fillRect(x-size,y-size*1.1,size*2,size*1.4);
      for(let i=0;i<28;i++){
        const a=(i*.37+t/1000)%1;
        c.fillStyle=i%2?'#ff4520':'#ffe464';
        c.fillRect(x+size*(.45*Math.cos(i*4)+Math.sin(a*6)*.035),y-size*(a*.75),size*.014,size*.034);
      }
    }
    const wave=this.wave;
    const actors=wave?.hits??[];
    const hurt=!this.calm && elapsed<155;
    c.save();
    if(hurt)c.filter=this.crit?'brightness(1.9) drop-shadow(0 0 12px #ffb234)':'brightness(1.45)';
    else if(rage && !fall)c.filter='saturate(1.5) drop-shadow(0 0 9px #ff4c18)';
    c.globalAlpha=1-fall;
    const pose=(rage && t%1500<680 && !end)?loadImage(bossPose(this.boss)):null;
    this.sprite(pose??loadImage(enemyArt(this.boss)),x+(hurt?size*.034:0)+fall*size*.16,
      y+Math.sin(t/(rage?105:300))*size*.009+size*fall*.13,size,true,fall*1.25);
    c.restore();
    const slotX=(i:number)=>w*(.078+i*.105);
    const slotY=(i:number)=>h*(i===1?.786:.681);
    const small=Math.min(h*.231,w*.131);
    if(actors.length<=2){
      this.lineup.forEach((id,k)=>{
        if(actors.some(a=>a.hero===id))return;
        const s=small;
        const bx=slotX(k),by=slotY(k);
        this.sprite(loadImage(heroArt(id)),bx,by+Math.sin(t/245+k)*s*.014,s);
        this.label(HERO_BY_ID[id].name,bx,by+s*.14,Math.max(13,18*unit),'#fff1ba');
      });
    }
    if(wave){
      const n=actors.length;
      const rows=n>1?2:1;
      const cols=Math.ceil(n/rows);
      const sizeLimit=Math.min(h*(n>1?.201:.273),w*.382/cols,w*.19);
      const progress=(this.time-wave.start-end*.84)/wave.duration;
      const numbers: (()=>void)[]=[];
      for(let row=0;row<rows;row++)actors.forEach((a,i)=>{
        if(i%rows!==row)return;
        const col=Math.floor(i/rows);
        const at=this.strikeAt(i,n);
        const age=progress-at;
        const slot=n<=2 && actors.findIndex(z=>z.hero===a.hero)===i?this.lineup.indexOf(a.hero):-1;
        const reach=x-size*.405-sizeLimit*(.355+col*1.045);
        const travel=this.calm?1:smooth((age+.38)/.38)*(1-smooth((age-.19)/.32));
        const s=slot<0?sizeLimit:small+(sizeLimit-small)*travel;
        const home=slot<0?-s*.6:slotX(slot);
        const bx=home+(reach-home)*travel;
        const ty=y+(rows===1?0:row===0?-s*.94:s*.1);
        const by=slot<0?ty:slotY(slot)+(ty-slotY(slot))*travel+Math.sin(travel*Math.PI)*s*.12;
        const jump=this.calm?0:Math.abs(Math.sin(age*34))*s*.05;
        const strike=age>=-.09&&age<=.18;
        const name=HERO_BY_ID[a.hero].name;
        this.sprite((strike?loadImage(attack(a.hero)):null)??loadImage(heroArt(a.hero)),bx,by-jump,s,age>.2&&!this.calm);
        const labelSize=Math.max(11,Math.min(s*.175,22*unit));
        this.label(a.team.split(' ').at(-1)+' · '+name,bx,by+(row===0&&rows===2?-s*1.27:labelSize*1.23),labelSize,'#ffefb1');
        if(age>=0 && age<.49)numbers.push(()=>{
          const u=age/.49;
          const sx=x-size*.41,sy=by-s*.51;
          if(!this.calm && u<.64){
            c.save();c.globalAlpha=1-u;
            for(let j=0;j<(a.critical?22:11);j++){
              const angle=j*2.4+i;
              const r=s*(.13+u*(.9+j%3*.3));
              c.fillStyle=j%2?'#ffb21a':'#fff8d1';
              c.fillRect(sx+Math.cos(angle)*r,sy+Math.sin(angle)*r,5*unit+2,5*unit+2);
            }
            c.restore();
          }
          const dx=cols===1?x-size*.5:reach;
          const dy=by-s*(rows===1?1.04:.81)-(this.calm?0:u*s*(rows===1?.34:.18));
          const tag=!a.left?'最後一擊 ':a.critical?'暴擊 ':a.assist?'合擊 ':a.boost?'助威 ':'';
          this.label(tag+'−'+a.damage,dx,dy,Math.max(13,Math.min(s*(cols>1?.18:.25),(a.critical?48:36)*unit)),a.critical||!a.left?'#ffe258':a.assist?'#99ffe9':'#fff');
        });
      });
      numbers.forEach(show=>show());
    }
    c.restore();
  }
}

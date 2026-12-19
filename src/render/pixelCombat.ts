import type { SceneId } from '../data/ultimateScenes';
import type { HeroUnit } from '../core/battle';
import type { Weapon } from '../ui/sfx';
import { styleOf, spirits, type Path } from '../core/awakening';
import { loadImage } from '../ui/portrait';
import { pixelRows } from './pixelRows';

type Effect = typeof pixelRows[number];
type Pen = CanvasRenderingContext2D;
export const sheets = [96,64,48].map(cell=>({cell,atlas:'assets/pixelfx/battle-'+cell+'.webp'}));
export const signatures = {
  wusong:'melee/claw-swipe gold', luzhishen:'impacts/ground-slam', likui:'melee/double-slash red',
  yangzhi:'melee/sword-slash blue', shixiu:'melee/heavy-cleave red', xiezhen:'melee/thrust gold',
  linchong:'melee/thrust blue', qinming:'melee/hammer-smash', huyanzhuo:'melee/whip-crack violet',
  guansheng:'melee/heavy-cleave jade', suochao:'impacts/heavy-landing', dongping:'melee/spear-sweep',
  ruanxiaoer:'water/splash', ruanxiaowu:'melee/thrust jade', ruanxiaoqi:'water/wave-crash',
  zhangshun:'melee/double-slash blue', lijun:'melee/scythe-reap blue', zhangheng:'explosions/small-explosion',
  songjiang:'holy/sunburst', wuyong:'arcane/mana-burst', gongsunsheng:'lightning/lightning-strike',
  huarong:'impacts/crit-hit', yanqing:'impacts/ricochet', daizong:'melee/uppercut jade',
  shiqian:'melee/dagger-flurry violet', andaoquan:'nature/leaf-storm',
} as const satisfies Record<SceneId,Effect>;
const weapons:Record<Weapon,Effect> = {
  arrow:'impacts/bullet-impact', spear:'melee/thrust gold', blunt:'impacts/blunt-hit',
  magic:'arcane/mana-burst', claw:'melee/claw-swipe gold', blade:'melee/sword-slash blue',
};
const elementHit:Record<Path,Effect>={storm:'lightning/zap-hit',blaze:'fire/flame-pillar',frost:'ice/ice-shatter'};
const aura:Record<Path,Effect>={storm:'lightning/charge-up',blaze:'fire/spirit-flame red',frost:'ice/snowflake-burst'};
const rows=new Map<Effect,number>(pixelRows.map((key,i)=>[key,i]));

export function projectile(id:string|undefined,w:Weapon):Effect {
  if(id==='shiqian'||id==='daizong')return 'projectiles/energy-disc';
  if(id==='andaoquan')return 'ice/ice-lance';
  return w==='magic'?'projectiles/magic-missile':'projectiles/arrow';
}

interface Clip {key:Effect;x:number;y:number;size:number;born:number;life:number;left:boolean;angle?:number}
export class PixelCombat {
  constructor(readonly sheet = sheets[0]) {}

  // 每排 12 格，左右各 24 排。只合成透明特效，不在戰鬥中運算粒子。
  paint(c:Pen,key:Effect,x:number,y:number,size:number,p:number,opacity=1,left=false){
    const {cell,atlas}=this.sheet;
    const image=loadImage(atlas);
    if(!image)return;
    const row=rows.get(key)!;
    const frame=Math.max(0,Math.min(11,Math.floor(p*12)));
    const sx=(Math.floor(row/24)*12+frame)*cell;
    c.save();
    c.imageSmoothingEnabled=false;
    c.globalAlpha*=opacity;
    c.translate(Math.round(x),Math.round(y));
    if(left)c.scale(-1,1);
    c.drawImage(image,sx,row%24*cell,cell,cell,-size/2,-size/2,size,size);
    c.restore();
  }

  mantle(c:Pen,h:HeroUnit,x:number,y:number,size:number,now:number,calm:boolean){
    const path=styleOf(h);
    if(!path&&!h.awakened)return;
    const t=calm ? .25 : ((now+h.uid*137)%1250)/1250;
    const key=path?aura[path]:'holy/blessing';
    this.paint(c,key,x,y-size*.52,size*1.35,t,calm ? .24 : .62);
  }

  private active:Clip[]=[];
  limit=24;
  reduced=false;

  add(key:Effect,x:number,y:number,size:number,born:number,life:number,left=false,angle?:number){
    while(this.active.length>=Math.max(1,this.limit))this.active.shift();
    this.active.push({key,x,y,size,born,life,left,angle});
  }

  link(x0:number,y0:number,x:number,y:number,now:number){
    const distance=Math.hypot(x-x0,y-y0);
    if(distance>8)this.add('lightning/chain-lightning',(x+x0)/2,(y+y0)/2,distance*1.2,now,225,false,Math.atan2(y-y0,x-x0));
  }

  hit(h:HeroUnit|undefined,weapon:Weapon,x:number,y:number,size:number,now:number,heavy:boolean,left:boolean){
    const id=h?.heroId as SceneId|undefined;
    const key=(id&&signatures[id])||weapons[weapon];
    const s=size*(heavy?1.42:1.16);
    if(this.reduced){
      this.add('impacts/hit-spark',x,y,size*.65,now,130,left);
      return;
    }
    const power=h?.awakened&&id?spirits[id].power:undefined;
    const path=h&&styleOf(h);
    const element=path||(power==='fire'?'blaze':power==='storm'||power==='frost'?power:undefined);
    const ground=key==='impacts/ground-slam'||key==='impacts/heavy-landing'||key==='melee/hammer-smash';
    const bolt=key==='lightning/lightning-strike';
    const offset=key.startsWith('melee/thrust') ? .24 : 0;
    const dy=ground ? .32 : bolt ? -.46 : 0;
    this.add(key,x+(left?1:-1)*offset*s,y+dy*size,s*(ground||bolt?1.5:1),now,heavy?360:265,left);
    if(!id)return;
    if(element)this.add(elementHit[element],x,y-(element==='blaze' ? .22 : 0)*size,s,now+48,360,left);
    else if(heavy||ground)this.add('impacts/hit-spark',x,y,size*.88,now,185,left);
  }

  draw(c:Pen,now:number){
    this.active=this.active.filter(f=>{
      const t=(now-f.born)/f.life;
      if(t>=1)return false;
      if(t<0)return true;
      if(f.angle!==undefined){
        c.save();
        c.translate(f.x,f.y);
        c.rotate(f.angle);
        c.scale(1,Math.min(1,120/f.size));
        this.paint(c,f.key,0,0,f.size,t,.9);
        c.restore();
      }else this.paint(c,f.key,f.x,f.y,f.size,t,Math.min(1,(1-t)*4),f.left);
      return true;
    });
  }
}

import {Battle,emptyBuffs} from '../core/battle'
import {Rng} from '../core/rng'
export const powers='狂暴 背水一戰 連斬 吸血 破甲 巨人化 九天雷劫 冰封千里 烈焰焚城 連鎖閃電 隕石 毒霧 身外化身 猛虎助陣 援軍 亡者復甦 傀儡 分裂 九命怪貓 金鐘罩 生命再生 反傷 神聖護盾 浴火重生'.split(' ')
export const effects=[
 '攻速提高 25%','半血以下傷害 +60%','每第三擊多造成 90% 傷害','傷害的 10% 化為生命','傷害 +12%，對有甲敵人再加 25%','體型變大，生命 +35%',
 '每 4 秒雷擊強敵 90 點','每 6 秒凍結敵軍 1 秒','每 4 秒焚燒全場 32 點','每 3 秒電擊前 3 敵各 30 點','每 5 秒轟擊敵群 85 點','每 2 秒全場中毒 16 點',
 '主將化身，攻擊與生命各 55%','召喚猛虎，攻擊 +60%','增援兩名弓兵','每級一次，陣亡時召出步兵','召喚四倍生命的傀儡','每級多一次擊殺後召出兩名水兵',
 '全隊共用一次殘血復活','所受傷害降低 18%','每 3 秒回復 5% 生命','反彈 65% 來襲傷害','每人抵擋前 2 次攻擊','全隊共用一次半血重生']
export class Expedition extends Battle{
 constructor({team,levels,seed,score,floor,node,vital}){
  const boss={mid:'yanshou',hidden:'tiger',final:'fangla'}[node]
  const enemy=['wolf','boar','villager','archer','shield','cavalry','guard'][Math.min(6,Math.floor(floor*.65))]
  const spawns=[{enemy,count:boss?2:3+Math.floor(floor/2),gap:.52,delay:0}]
  if(boss)spawns.push({enemy:boss,count:1,delay:1,gap:0})
  super({generals:team.map(heroId=>({heroId,copies:1})),spawns,scale:(1+floor*.32)*(node==='elite'?1.4:1),
   bossScale:node==='hidden'?.53:node==='mid'?2.85:2.18,fieldCap:8,gateHp:10,weaknessRevealed:false,buffs:emptyBuffs(),allyAttackMultiplier:.55+score*.3,correct:score},new Rng(seed))
  this.lv=levels
  this.lives=levels[18];this.rebirth=levels[23];this.split=levels[17];this.raise=levels[15]
  this.second=0
  for(const h of this.heroes){
   h.maxHp*=1+levels[5]*.35
   h.hp=h.maxHp*vital/100
   h.realmScale=1+.1*levels[5]
   h.interval/=1+.25*levels[0]
   h.shield=2*levels[22]
  }
  for(let i=0;i<3;i++){
   if(i<levels[12]&&this.heroes.length<8){
    const copy=this.addGeneral(team[0],1,18,25+i*24)
    copy.hp=copy.maxHp*=.55;copy.atk*=.55;copy.shield=2*levels[22]
   }
   if(i<levels[13])this.ally('ma',1.6,2,'tiger')
   if(i<levels[16])this.ally('bu',1,4,'puppet')
   if(i<levels[14])for(let j=0;j<2;j++)this.ally('jun')
  }
 }
 ally(id,atk=1,hp=1,art){
  if(this.aliveCount>=8)return
  const h=this.summonSoldier(id)
  if(h){
   h.atk*=atk;h.hp=h.maxHp*=hp;h.realmArt=art
   h.shield=2*this.lv[22]
  }
 }
 heroDamage(h,e){
  const hit=super.heroDamage(h,e),l=this.lv
  hit.dmg*=1+(h.hp<h.maxHp*.5?.6*l[1]:0)+(h.hits%3===2?.9*l[2]:0)+l[4]*(e.def.armor?.37:.12)
  return hit
 }
 damageEnemy(e,d,h,...args){
  if(!e.alive)return
  const dealt=Math.min(e.hp,d)
  super.damageEnemy(e,d,h,...args)
  if(h.alive)h.hp=Math.min(h.maxHp,h.hp+dealt*.1*this.lv[3])
  if(!e.alive&&this.split>0){this.split--;this.ally('shui');this.ally('shui')}
 }
 damageHero(h,d,e){
  if(!h.alive)return
  if(h.shield>0){h.shield--;return}
  super.damageHero(h,d*(1-.18*this.lv[19]),e)
  if(!h.alive){
   if(this.rebirth||this.lives){
    this.events.pop()
    h.alive=true
    if(this.rebirth){this.rebirth--;h.hp=h.maxHp*.5}else{this.lives--;h.hp=1}
    this.events.push({t:'summon',uid:h.uid,general:!!h.heroId})
   }else if(this.raise>0){this.raise--;this.ally('bu')}
  }
  if(this.lv[21]&&e.alive)this.damageEnemy(e,d*.65*this.lv[21],h)
 }
 step(dt){
  super.step(dt)
  if(this.done||this.time<this.second+1)return
  const t=++this.second,l=this.lv,heroes=this.heroes.filter(h=>h.alive)
  if(t%3===0)for(const h of heroes)h.hp=Math.min(h.maxHp,h.hp+.05*l[20]*h.maxHp)
  const h=heroes[0]
  if(!h)return
  for(let i=6;i<=11;i++){
   if(!l[i]||t%[4,6,4,3,5,2][i-6])continue
   let targets=this.enemies.filter(e=>e.alive).sort((a,b)=>a.x-b.x)
   if(!targets.length)continue
   if(i===6)targets=[targets.sort((a,b)=>b.hp-a.hp)[0]]
   if(i===9)targets=targets.slice(0,3)
   if(i===10)targets=targets.filter(e=>e.x-targets[0].x<18)
   this.events.push({t:'skill',side:'hero',uid:h.uid,name:powers[i]})
   for(const e of targets){
    if(i===7)e.stunUntil=Math.max(e.stunUntil,this.time+l[i])
    else this.damageEnemy(e,[90,0,32,30,85,16][i-6]*l[i],h,true)
   }
  }
 }
}

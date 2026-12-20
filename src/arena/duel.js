import {Battle,emptyBuffs} from '../core/battle'
import {Rng} from '../core/rng'
import {HERO_BY_ID as H} from '../data/heroes'
import {C} from '../data/constants'
export const enemies=[
 ['北興及時雨','穩守反擊','songjiang','luzhishen','linchong','bu','bu','jun'],
 ['嘉義小霸王','猛攻前排','likui','wusong','suochao','ma','ma','bu'],
 ['梁山第一喵','遠射奇謀','huarong','wuyong','yangzhi','jun','shui','bu']]
export const roster='linchong wusong huarong luzhishen likui wuyong songjiang yangzhi suochao guansheng gongsunsheng qinming'.split(' ')
export const title=id=>H[id]?.name||C.soldiers[id].name
export const ranged=id=>(H[id]||C.soldiers[id]).range>=10
export const formation=ids=>ids.map((id,i)=>({x:(ranged(id)?7:29)+(i<3?0:12),y:[9,49,89,12,52,92][i]}))
const advantage={bu:'ma',ma:'jun',jun:'shui',shui:'bu'}
export const commands={assault:'猛攻',guard:'固守',heal:'療傷'}
export function fraction(b){
 return b.heroes.reduce((a,h)=>a+Math.max(0,h.hp),0)/b.heroes.reduce((a,h)=>a+h.maxHp,0)
}
// 兩軍都由 Battle 處理己方武將，對面以鏡像座標共用同一份血量與狀態。
class Side extends Battle{
 constructor(ids,pos,score,seed){
  super({generals:ids.slice(0,3).map((heroId,i)=>({heroId,copies:4,...pos[i]})),
   soldiers:ids.slice(3).map((faction,i)=>({faction,...pos[i+3]})),generalCap:3,soldierCap:3,starMult:1.12,
   soldierBase:3,scale:1,spawns:[],gateHp:10,weaknessRevealed:false,buffs:emptyBuffs(),correct:score,
   allyAttackMultiplier:.88+.04*score},new Rng(seed))
  this.orders+=40
  this.heroes.forEach((h,i)=>{
   h.hp=h.maxHp=Math.round(h.maxHp*1.45)
   h.bornAt=i*3
   h.id=ids[i];h.damage=0
  })
 }
 connect(other){
  this.enemies=other.heroes.map((h,i)=>{
   const tags=[h.heroId?'elite':'troop',h.range>=10?'ranged':'melee',h.faction==='ma'?'cavalry':'foot']
   const e={uid:100+i,boss:null,faction:h.faction,def:{tags,armor:0,interval:h.interval,range:h.range,name:title(h.id),id:h.id},
    get x(){return 100-h.x},set x(v){h.x=Math.max(3,Math.min(97,100-v))},
    get y(){return h.y},set y(v){h.y=v},
    get alive(){return h.alive},set alive(v){h.alive=v},
    get hp(){return h.hp},set hp(v){other.damageHero(h,h.hp-v,e)},
    maxHp:h.maxHp,atk:h.atk,cd:0,stunUntil:0,slowUntil:0,hasteUntil:0,lastAttack:-1}
   h.mirror=e
   return e
  })
 }
 // 對手的移動和攻擊只執行一次。保留原引擎的灼燒、倒戈與擊退。
 enemyTarget(){return undefined}
 enemyFoe(){return undefined}
 separate(units){if(units[0]?.mirror)super.separate(units)}
 mobility(h){return super.mobility(h)*(h.mirror?.slowUntil>this.time ? .7 : 1)}
 ultTick(h){if(this.time>=(h.lassoUntil||0))super.ultTick(h)}
 heroSkillTick(h,dt){if(this.time>=(h.lassoUntil||0))super.heroSkillTick(h,dt)}
 damageEnemy(e,d,h,...rest){
  const before=e.hp
  super.damageEnemy(e,advantage[h.faction]===e.faction?d*1.2:d,h,...rest)
  const actual=Math.max(0,before-Math.max(0,e.hp))
  h.damage+=actual
  const hit=this.events.at(-1)?.t==='death'?this.events.at(-2):this.events.at(-1)
  if(hit?.t==='hit'&&hit.toUid===e.uid)hit.dmg=actual
 }
 step(){
  for(const h of this.heroes)h.lassoUntil=Math.max(h.lassoUntil||0,h.mirror.stunUntil,h.mirror.charmUntil||0)
  super.step()
 }
}
export class Duel{
 constructor(record){
  this.record=record
  const {ids,pos,score,seed,op}=record,foes=record.foe?.ids??enemies[op].slice(2)
  this.sides=[new Side(ids,pos,score,seed),new Side(foes,record.foe?.pos??formation(foes),3,seed^1317)]
  this.sides.forEach((b,i)=>b.connect(this.sides[1-i]))
  this.frame=0;this.ai=0;this.actions=[]
 }
 order(id){
  if(!this.done&&this.sides[0].command(id)){
   this.actions.push([this.frame,id]);return true
  }
 }
 tick(){
  if(this.done)return []
  const [a,b]=this.sides,out=[]
  if(this.frame===[90,300,510][this.ai]){
   const id=this.ai===0?'assault':fraction(b)<.77?'heal':'guard'
   if(b.command(id))out.push([1,{t:'command',id}])
   this.ai++
  }
  const first=(this.frame+this.record.seed)&1
  for(const side of [first,1-first]){
   const team=this.sides[side]
   if(team.aliveCount&&team.enemiesLeft)team.step()
   for(const e of team.drainEvents())if(e.from!=='enemy')out.push([side,e])
  }
  this.frame++
  this.done=this.frame>=1800||!a.aliveCount||!b.aliveCount
  if(this.done)this.result=Math.sign(fraction(a)-fraction(b))
  return out
 }
}

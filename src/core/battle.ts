import { COMBOS, type Combo } from '../data/combos';
import { gear, type Collection } from './collection';
import { C } from '../data/constants';
import { BOSSES, ENEMIES } from '../data/enemies';
import { HERO_BY_ID } from '../data/heroes';
import type { Boss, Enemy, FactionId, Skill, SpawnGroup } from '../data/types';
import { synergyValue } from '../data/synergies';
import { BONDS, bondValue, type BondEffect, type Bond } from '../data/bonds';
import type { Rng } from './rng';
import { starOf } from './roster';
import { SIGIL_VALUE, type SigilId } from '../data/sigils';
import { combineMods, type FieldMods, type TerrainId, type WeatherId } from '../data/terrain';
import { SOLDIER_JOBS, type SoldierJob } from '../data/soldierJobs';
import { ULTIMATES, type Ultimate, type UltKind } from '../data/ultimates';

const B = C.battle;
/** 縱向在畫面上比較扁：y 差距乘上這個比例，才和 x 格數同一把尺。 */
const YK = B.yScale;

export interface WaveBuffs {
  haste: boolean;
  focusHeroId: string | null;
  armor: boolean;
  slow: boolean;
}

export const emptyBuffs = (): WaveBuffs => ({ haste: false, focusHeroId: null, armor: false, slow: false });

export interface SoldierPosition {
  faction: FactionId;
  x: number;
  y: number;
  job?: SoldierJob;
}

export type Order = 'assault' | 'guard' | 'heal';
import { spirits, styleOf, type Path } from './awakening';
export type Incident = 'possession' | 'flood' | 'chest' | 'fire' | 'fog' | 'raid' | 'cart' | 'guest' | 'duel';
export interface BattleSetup {
  collection?: Collection;
  incidents?: true | Incident;
  correct?: number;
  generals: { heroId: string; copies: number; x?: number; y?: number }[]; // 自動出陣的武將（可帶上一波的位置）
  /** 上一波留下來的小兵（每波補滿血、回到崗位重新上陣；超過場上上限的不上場） */
  soldiers?: SoldierPosition[];
  spawns: SpawnGroup[];
  troopNames?: Record<string, string>;
  scale: number;
  /** 魔王、中頭目的數值倍率（預設 1） */
  bossScale?: number;
  finalChallenge?: boolean;
  /** 分階段出兵時，最後一批小兵倒下後再等幾秒讓頭目進場。 */
  bossAfterClearSeconds?: number;
  buffs: WaveBuffs; // 同一個物件，戰鬥中使用兵書會即時生效
  gateHp: number;
  weaknessRevealed: boolean;
  allyAttackMultiplier?: number;
  /** 審判波：敵兵攻擊加成（C.judgment.atkMult） */
  judgment?: boolean;
  fieldCap?: number; // 場上單位上限（預設 C.army.fieldCap）
  generalCap?: number;
  soldierCap?: number;
  starMult?: number; // 星宿天書會提高
  factionAtk?: Partial<Record<FactionId, number>>; // 天書的陣營攻擊加成
  /** 練兵等級（同一個物件，布陣時升級立刻生效） */
  soldierLv?: Partial<Record<FactionId, number>>;
  /** 升到 ★★ 後改學典故招式的武將（同一個物件，布陣時選了立刻生效） */
  altSkill?: Set<string>;
  /** ★★★ 絕技由玩家按按鈕施放（遊戲畫面）；沒設＝自動施放（模擬、測試） */
  manualUlt?: boolean;
  /** 武將身上的印記（同一個物件，布陣時得到立刻生效） */
  sigils?: Map<string, SigilId[]>;
  /** 寨門城防上限（聚義廳「寨牆」會提高；預設 C.gateHp） */
  gateMax?: number;
  /** 小兵基礎倍率（聚義廳「教頭」會提高；預設 1） */
  soldierBase?: number;
  /** 地形＋天氣的合併效果 */
  field?: FieldMods;
  terrain?: TerrainId;
  /** 這一波的天氣（畫面特效用） */
  weather?: WeatherId;
}

/** 我方單位：武將（heroId 有值）或兵符召喚的小兵。 */
export interface HeroUnit {
  realmScale?:number;
  realmArt?:'tiger'|'puppet';
  uid: number;
  heroId: string | null;
  faction: FactionId;
  soldierJob?: SoldierJob;
  guardHits?: number;
  star: number;
  x: number;
  y: number;
  homeX: number; // 布陣時擺放的崗位
  homeY: number;
  hp: number;
  maxHp: number;
  atk: number;
  interval: number;
  range: number;
  speed: number;
  cd: number;
  alive: boolean;
  path?:Path;
  awakened?:boolean;
  hits: number;
  kills: number;
  skillCd: number;
  bornAt: number;
  lastAttack: number;
  /** 被扈三娘紅綿套索套住，這個時間以前不能攻擊 */
  lassoUntil?: number;
  /** ★★★ 絕技本波已經發動 */
  ultDone?: boolean;
  /** 手動模式：索超按了絕技，下一擊發動 */
  ultArmed?: boolean;
  /** 林沖「雪夜上梁山」：本波攻擊、攻速提升 */
  rage?: number;
}

export interface EnemyUnit {
  uid: number;
  def: Enemy;
  boss: Boss | null;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  cd: number;
  engaged: boolean; // 正在和我方近身交戰（停下來）
  slowUntil: number;
  stunUntil: number;
  frozenUntil?: number; // 只供畫面識別冰封，行動仍由 stunUntil 控制。
  hasteUntil: number;
  skillTimers: number[];
  alive: boolean;
  lastAttack: number;
  /** 火焰灼燒（秦明、阮小五的絕技）：剩幾跳、下一跳時間、每跳傷害、施放者 */
  ember?: { left:number; next:number; dmg:number; src:number };
  burn?: { left: number; next: number; dmg: number; src: number };
  /** 吳用「智賺玉麒麟」：這個時間以前倒戈，替梁山打其他敵人 */
  charmUntil?: number;
}

/** 絕技的全隊增益（攻擊或攻速；faction 有值＝只限該陣營）。 */
interface UltBuff {
  until: number;
  atk: number;
  spd: number;
  faction?: FactionId;
}

export type BattleEvent =
  | { t: 'hit'; from: 'hero' | 'enemy'; fromUid: number; toUid: number; dmg: number; crit?: boolean; chainFrom?:number; burnTick?:boolean }
  | { t: 'death'; side: 'hero' | 'enemy'; uid: number }
  | { t: 'gate'; dmg: number; uid: number }
  | { t: 'wipe'; dmg: number }
  | { t: 'skill'; side: 'hero' | 'enemy'; uid: number; name: string }
  /** 武將招式發動（畫面播放招式特效）：skillId＝目前使用的招式；active＝主動技或開戰光環，一定要播 */
  | { t: 'proc'; uid: number; skillId: string; name: string; target?: number; active?: boolean }
  /** ★★★ 絕技發動：畫面播放大字與特效；targets＝受影響的單位 */
  | { t: 'ult'; evolved?:boolean; uid: number; heroId: string; name: string; kind: UltKind; targets: number[]; raidPoint?: { x: number; y: number }; ally?: boolean }
  | { t: 'spawn'; uid: number }
  | { t: 'summon'; uid: number; general: boolean; upgraded?: boolean };

export class Battle {
  time = 0;
  heroes: HeroUnit[] = [];
  enemies: EnemyUnit[] = [];
  gateHp: number;
  done = false;
  events: BattleEvent[] = [];
  breaches = 0;
  /** 本波擊倒的一般敵兵／精英數（戰功獎勵用，魔王不算）。 */
  slain = 0;
  slainElite = 0;
  /** 地形＋天氣（合併後）。 */
  readonly field: Required<FieldMods>;
  private queue: { at: number; id: string; ambush: boolean; y?: number; dx?: number }[] = [];
  private nextUid = 1;
  /** 開戰光環特效已經播過。 */
  private aurasShown = false;
  /** 絕技帶來的暫時增益。 */
  private ultBuffs: UltBuff[] = [];
  /** 絕技多賺的銀兩（時遷「祝家店偷雞」），波末結算。 */
  ultSilver = 0;

  orders = 0;
  assaultUntil = 0;
  guardUntil = 0;
  incident?: Incident;
  raiderUid?: number;
  // 只延後事件出場，保留原抽選時點。無開場喊話的戰局照常進行。
  openingCallPending = false;
  incidentAt = 0;
  fireX = 0;
  cartHits = 0;
  cartSilver = 0;
  guest?: HeroUnit;
  duel?: { hero: HeroUnit; boss: EnemyUnit; count: number; wins: number; streak: number };
  private planned?: Incident;
  paths:Record<string,Path>={};
  masters=new Set<string>();
  banner?:number;
  allowRescue=false;
  rescue=false;
  rescueSpent=false;
  immuneUntil=0;
  treasure='';
  possessed?: HeroUnit;

  empower(){
    for(const h of this.heroes) if(h.heroId){
      h.path=this.paths[h.heroId];
      h.awakened=this.possessed===h||this.masters.has(h.heroId);
    }
  }

  answerRescue(ok:boolean){
    if(!this.rescue)return;
    this.rescue=false;
    if(!ok){this.checkEnd();return}
    this.immuneUntil=this.time+3;
    for(const h of this.heroes){
      h.hp=h.maxHp*.45;
      h.alive=true;
      h.cd=.1;
      h.lassoUntil=0;
      this.events.push({t:'summon',uid:h.uid,general:!!h.heroId});
    }
    const team=this.heroes.filter(h=>h.heroId);
    if(!team.length)team.push(this.heroes[0]);
    const lead=team[0];
    for(const h of team){
      this.events.push({t:'skill',side:'hero',uid:h.uid,name:'絕境合擊'});
      for(const e of this.enemies)if(e.alive)this.damageEnemy(e,h.atk*1.5/Math.sqrt(team.length),h,true);
    }
    this.events.push({t:'skill',side:'hero',uid:lead.uid,name:'同心反攻・無敵 3 秒'});
  }

  takeChance(){
    if(this.done||!this.incidentLeft||this.treasure)return;
    if(this.incident==='chest'){
      if(this.rng.chance(.5)){
        this.orders+=40;
        this.treasure='軍令 +40';
      }else{
        this.cartSilver=25;
        this.treasure='銀兩 +25';
      }
    }
  }

  private endPossession(){
    const h=this.possessed;
    if(!h)return;
    h.awakened=this.masters.has(h.heroId!);
    this.possessed=undefined;
  }

  get incidentLeft() {
    const kind=this.incident;
    if(!kind||(kind==='possession'&&!this.possessed))return 0;
    const duration=kind==='possession'?10:
      kind==='chest'||kind==='flood'||kind==='fog'?8:
      kind==='cart'?7:kind==='fire'?6:3;
    return Math.max(0,this.incidentAt+duration-this.time);
  }

  canOrder(order: Order) {
    if (this.done || this.rescue || this.duel || this.challenge || this.orders < 40 || !this.aliveCount) return false;
    if (order === 'heal') return this.heroes.some(h => h.alive && h.hp < h.maxHp);
    return this.time >= (order === 'assault' ? this.assaultUntil : this.guardUntil);
  }

  command(order: Order) {
    if (!this.canOrder(order)) return false;
    this.orders -= 40;
    if (order === 'assault') this.assaultUntil = this.time + 5;
    else if (order === 'guard') this.guardUntil = this.time + 5;
    else for (const h of this.heroes) if (h.alive) h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.2);
    return true;
  }

  strikeCart() {
    if (this.done || this.incident !== 'cart' || !this.incidentLeft || this.cartSilver) return;
    if (++this.cartHits === 3) this.cartSilver = 20;
  }

  private readonly usedPairs = new Set<string>();
  combo?: Combo;
  private windUntil = 0;
  private nextPair = 2;
  challenge?: EnemyUnit;
  enraged?: EnemyUnit;
  duels = 0;
  victories = 0;

  private triggerPair() {
    if (this.time < this.nextPair || !this.setup.incidents) return;
    const live = this.enemies.filter(e=>e.alive).sort((a,b)=>a.x-b.x);
    if (!live.length) return;
    for (const combo of COMBOS) {
      if (this.usedPairs.has(combo.id)) continue;
      const [a,b] = combo.pair.map(id=>this.heroes.find(h=>h.heroId===id && h.alive));
      if (!a || !b) continue;
      const target = live.find(e=>e.boss) ?? live[0];
      if (combo.id==='aim' && !target.boss && this.queue.some(g=>BOSSES[g.id])) continue;
      if (combo.id==='rush' && live[0].x-Math.max(a.x,b.x)>20) continue;
      this.usedPairs.add(combo.id);
      this.nextPair = this.time+3;
      this.combo = combo;
      if (combo.id==='plan') this.orders+=40;
      else if (combo.id==='wind') this.windUntil=this.time+6;
      else {
        const foes = combo.id==='storm'?live:combo.id==='aim'?[target]:live.filter(e=>e.x-live[0].x<10);
        for (const h of [a,b]) {
          if (combo.id==='rush') h.x=Math.max(h.x,Math.min(h.x+7,live[0].x-B.frontGap));
          for (const e of foes) if(e.alive)
            this.damageEnemy(e,this.heroDamage(h,e).dmg*(combo.id==='storm'?1.2:combo.id==='aim'?2.5:1.5),h,true);
        }
        if(combo.id==='rush') for(const e of foes) e.x=Math.min(B.spawnX,e.x+(e.boss?2:7));
      }
      break;
    }
  }

  answerChallenge(ok:boolean) {
    const boss=this.challenge;
    if (!boss) return;
    this.challenge=undefined;
    if (ok) boss.stunUntil=Math.max(boss.stunUntil,this.time+3);
    else for (const h of this.heroes) if(h.alive) this.damageHero(h,boss.atk*.85,boss);
    this.checkEnd();
  }

  duelAnswer(ok: boolean) {
    const d = this.duel;
    if (!d) return;
    d.count++;
    d.streak = ok ? d.streak + 1 : 0;
    if (ok) {
      d.wins++;
      const fraction = [0, .05, .1, .2][d.streak];
      d.boss.hp = Math.max(1, d.boss.hp - d.boss.maxHp * fraction);
    } else d.hero.hp = Math.max(1, d.hero.hp - d.hero.maxHp * .15);
    if (d.count === 3) {
      this.duels++;
      if (d.wins>=2) this.victories++;
      if (d.wins >= 2) d.boss.stunUntil = this.time + 3;
      this.duel = undefined;
    }
  }

  private incidentTick() {
    if (this.incident || !this.setup.incidents || !this.aliveCount) return;
    const enemy = this.enemies.find(e => e.alive);
    if (!enemy) return;
    const boss = this.enemies.find(e => e.alive && e.boss);
    if (!this.planned) {
      // 先預留事件，頭目登場時才看誰能應戰，包含中途敲鐘召來的武將。
      const pending = this.queue.find(q => BOSSES[q.id]);
      const leader = boss?.boss ?? (pending && BOSSES[pending.id]);
      if (this.setup.incidents !== true) this.planned = this.setup.incidents;
      else if (leader && (!leader.mid || this.rng.chance(0.5))) this.planned = 'duel';
      else this.planned = this.rng.pick(['fire','fog','raid','cart','guest','possession','flood','chest'] as const);
    }
    if (this.openingCallPending || (this.planned === 'duel' && !boss)) return;
    if (this.planned !== 'duel' && this.time < 3) return;
    this.incidentAt = this.time;
    this.incident = this.planned;
    if (this.incident === 'duel') {
      const hero = this.heroes.filter(h => h.alive && h.heroId).sort((a,b) => b.hp - a.hp)[0];
      if (hero && boss) {
        this.duel = { hero, boss, count: 0, wins: 0, streak: 0 };
        return;
      }
      this.incident = 'guest';
    }
    const front = Math.max(...this.heroes.filter(h => h.alive).map(h => h.x));
    if(this.incident==='possession'){
      const live=this.enemies.filter(e=>e.alive&&!this.charmed(e));
      const candidates=this.heroes.filter(h=>h.alive&&h.heroId&&
        (ULTIMATES[h.heroId].mode!=='charm'||live.some(e=>!e.boss)));
      if(!candidates.length||!live.length){this.incident='chest';return}
      const h=this.rng.pick(candidates);
      this.possessed=h;
      h.awakened=true;
      this.castUlt(h,ULTIMATES[h.heroId!],live,true);
      return;
    }
    if(this.incident==='flood'){
      for(const e of this.enemies)if(e.alive&&!e.boss){
        e.x=Math.min(B.spawnX,e.x+15);
        e.slowUntil=this.time+3;
      }
    }else if (this.incident === 'raid') {
      this.raiderUid = this.spawn('raider', Math.max(B.ambushX, front + B.frontGap), enemy.y < 50 ? 80 : 20, true).uid;
    } else if (this.incident === 'guest') {
      const ids = Object.keys(HERO_BY_ID).filter(id => !this.heroes.some(h => h.heroId === id));
      this.guest = this.addGeneral(this.rng.pick(ids), 1, B.deployX, enemy.y);
    } else if (this.incident === 'fire') {
      this.fireX = (front + Math.min(...this.enemies.filter(e => e.alive).map(e => e.x))) / 2;
    }
  }

  private burnZone() {
    if (this.incident !== 'fire' || !this.incidentLeft || this.time < this.nextFlame) return;
    this.nextFlame = this.time + 1;
    for (const u of [...this.heroes, ...this.enemies]) {
      if (!u.alive || Math.abs(u.x - this.fireX) > 15) continue;
      const foe = 'def' in u;
      if(!foe && this.time<this.immuneUntil)continue;
      u.hp -= u.maxHp * .04 * (!foe && this.time < this.guardUntil ? .5 : 1);
      if (u.hp <= 0) {
        u.alive = false;
        if (foe && !u.boss) {
          if (u.def.tags.includes('elite')) this.slainElite++;
          else this.slain++;
        }
        this.events.push({ t: 'death', side: foe ? 'enemy' : 'hero', uid: u.uid });
      }
    }
  }
  private nextFlame = 0;

  private fogRange(range: number) {
    return this.incident === 'fog' && this.incidentLeft && range >= 10 ? Math.max(B.meleeGap, range * .6) : range;
  }

  constructor(readonly setup: BattleSetup, private rng: Rng) {
    this.orders = (setup.correct ?? 0) * 20;
    this.field = combineMods(setup.field ?? {});
    this.gateHp = setup.gateHp;
    const startingGenerals = setup.generalCap === undefined ? setup.generals : setup.generals.slice(0, setup.generalCap);
    if (startingGenerals.some((g) => this.skillOf(g.heroId).mech === 'timelyRain')) this.gateHp = Math.min(this.gateMax, this.gateHp + 1);
    startingGenerals.forEach((g) => this.addGeneral(g.heroId, g.copies, g.x, g.y));
    for (const s of setup.soldiers ?? []) this.summonSoldier(s.faction, s);
    for (const g of setup.spawns) {
      for (let i = 0; i < g.count; i++) {
        const isAmbush = (ENEMIES[g.enemy]?.tags ?? []).includes('ambush');
        this.queue.push({ at: B.graceSeconds + g.delay + i * g.gap, id: g.enemy, ambush: isAmbush });
      }
    }
    // 清場模式下，較晚抵達的小兵也要排在魔王之前。
    this.queue.sort((a, b) => {
      if (setup.bossAfterClearSeconds !== undefined)
        return Number(!!BOSSES[a.id]) - Number(!!BOSSES[b.id]) || a.at - b.at;
      return a.at - b.at;
    });
    this.formPacks();
  }

  /** 成群湧入：原定時間相近的小兵編成一群，從同一個高度一起衝進來。 */
  private formPacks() {
    let pack: { start: number; y: number; n: number } | null = null;
    for (const q of this.queue) {
      if (BOSSES[q.id]) { pack = null; continue; }
      if (q.ambush) { q.y = 15 + this.rng.next() * 70; continue; }
      if (!pack || pack.n >= B.pack || q.at - pack.start > B.packWindow) pack = { start: q.at, y: 28 + this.rng.next() * 44, n: 0 };
      const offset = [0, -13, 13][pack.n] ?? 0;
      q.at = pack.start + pack.n * 0.25;
      q.y = Math.max(8, Math.min(92, pack.y + offset + (this.rng.next() - 0.5) * 6));
      q.dx = pack.n * 2.5;
      pack.n++;
    }
    this.queue.sort((a, b) => {
      if (this.setup.bossAfterClearSeconds !== undefined)
        return Number(!!BOSSES[a.id]) - Number(!!BOSSES[b.id]) || a.at - b.at;
      return a.at - b.at;
    });
  }

  /** 武將目前使用的招式（原招式，或 ★★ 後改學的典故招式）。 */
  skillOf(heroId: string): Skill {
    const hero = HERO_BY_ID[heroId];
    return this.setup.altSkill?.has(heroId) ? hero.alt : hero.skill;
  }

  get weather(): WeatherId | null {
    return this.setup.weather ?? null;
  }

  /** 地形天氣調整後的射程（遠程才受影響，雙方都一樣）。 */
  /** 近戰要隔開 meleeGap 格才開打（角色圖不重疊）；遠程照原射程。 */
  private reach(range: number, job?: SoldierJob) {
    if (job === 'spear') return 13;
    return range < 10 ? Math.max(range, B.meleeGap) : this.fogRange(range);
  }

  private fieldRange(range: number) {
    return range >= 10 ? range * Math.max(0.3, 1 + this.field.range) : range;
  }

  /** 地形天氣調整後的我方移速。 */
  private fieldSpeed(f: FactionId) {
    return C.speed[f] * Math.max(0.3, 1 + (this.field.speed[f] ?? 0));
  }

  get gateMax() {
    return this.setup.gateMax ?? C.gateHp;
  }

  /** 武將身上某種印記的層數（小兵沒有印記）。 */
  sigil(h: HeroUnit, id: SigilId): number {
    if (!h.heroId) return 0;
    let n = 0;
    for (const x of this.setup.sigils?.get(h.heroId) ?? []) if (x === id) n++;
    return n;
  }

  /** 招式發動事件（給畫面播特效）。 */
  private proc(h: HeroUnit, target?: number, active = false) {
    if (!h.heroId) return;
    const sk = this.skillOf(h.heroId);
    this.events.push({ t: 'proc', uid: h.uid, skillId: sk.id, name: sk.name, target, active });
  }

  private mech(h: HeroUnit): string {
    return h.heroId ? this.skillOf(h.heroId).mech : '';
  }

  private hasSkill(mech: string) {
    return this.heroes.some((h) => h.alive && h.heroId && this.mech(h) === mech);
  }

  /** 聚義來歷：場上存活的同組不同武將數。 */
  bondCount(b: Bond) {
    return new Set(this.heroes.filter((h) => h.alive && h.heroId && b.members.includes(h.heroId)).map((h) => h.heroId)).size;
  }

  /** 某種來歷效果的加總值。 */
  private bond(effect: BondEffect) {
    let v = 0;
    for (const b of BONDS) if (b.effect === effect) v += bondValue(b, this.bondCount(b));
    return v;
  }

  /** 場上存活的同陣營不同武將數。 */
  synergyCount(faction: FactionId) {
    return new Set(this.heroes.filter((h) => h.alive && h.heroId && h.faction === faction).map((h) => h.heroId)).size;
  }

  synergy(faction: FactionId) {
    return synergyValue(faction, this.synergyCount(faction));
  }

  private hpMult() {
    return (this.hasSkill('timelyRain') ? 1.1 : 1) * (this.setup.buffs.armor ? 1.3 : 1);
  }

  /** 新單位的預設崗位：近戰在前、遠程在後，散開避免重疊。 */
  private defaultSpot(faction: FactionId, general: boolean): { x: number; y: number } {
    const melee = faction === 'bu' || faction === 'ma';
    const base = melee ? (general ? 36 : 42) : general ? 18 : 24;
    // 在自己的前／後排挑一個離其他人最遠的空位（避免新召喚的好漢疊在同一點）
    const others = this.heroes.filter((h) => h.alive);
    let best = { x: base, y: 50 }, bestD = -1;
    for (const dx of [0, 7, -7]) {
      for (const y of [50, 30, 70, 15, 85]) {
        const x = Math.max(B.deployX, Math.min(B.placeMaxX, base + dx));
        // 縱向在畫面上比較扁，距離換算時 y 打折
        const d = others.length ? Math.min(...others.map((h) => Math.hypot(h.x - x, (h.y - y) * 0.45))) : 99 - Math.abs(dx);
        if (d > bestD + 0.01) { bestD = d; best = { x, y }; }
      }
    }
    // 左右再錯開一點點，隊形不會太死板
    return { x: Math.max(B.deployX, Math.min(B.placeMaxX, best.x + this.rng.next() * 4 - 2)), y: best.y };
  }

  /** 布陣：把單位移到新位置（限制在可擺放範圍內）。 */
  moveUnit(uid: number, x: number, y: number) {
    const u = this.heroes.find((h) => h.uid === uid && h.alive);
    if (!u) return;
    u.x = u.homeX = Math.max(B.deployX, Math.min(B.placeMaxX, x));
    u.y = u.homeY = Math.max(0, Math.min(100, y));
  }

  private makeGeneral(heroId: string, copies: number, x: number, y: number): HeroUnit {
    const h = HERO_BY_ID[heroId];
    const star = starOf(copies);
    const sm = Math.pow(this.setup.starMult ?? C.army.starMult, star - 1);
    const P = C.army.power;
    const maxHp = h.hp * sm * P * this.hpMult();
    return {
      uid: this.nextUid++, heroId, faction: h.faction, star, x, y, homeX: x, homeY: y,
      hp: maxHp, maxHp, atk: h.atk * sm * P, interval: h.interval, range: this.fieldRange(h.range), speed: this.fieldSpeed(h.faction),
      path:this.paths[heroId], awakened:this.masters.has(heroId),
      cd: 0.3 + this.rng.next() * 0.4, alive: true, hits: 0, kills: 0, skillCd: 3, bornAt: this.time, lastAttack: -1,
    };
  }

  private addGeneral(heroId: string, copies: number, x?: number, y?: number) {
    const spot = x === undefined || y === undefined ? this.defaultSpot(HERO_BY_ID[heroId].faction, true) : { x, y };
    const u = this.makeGeneral(heroId, copies, spot.x, spot.y);
    this.heroes.push(u);
    this.events.push({ t: 'summon', uid: u.uid, general: true });
    return u;
  }

  /** 連線召喚武將。已在場上的同一武將吸收升星並補滿血；陣亡的直接重新上陣。 */
  summonGeneral(heroId: string, copies: number) {
    const old = this.heroes.find((h) => h.heroId === heroId);
    if (old && old === this.guest) {
      if (this.setup.generalCap !== undefined && this.generalCount >= this.setup.generalCap) return null;
      this.guest = undefined;
    }
    if (old && old.alive) {
      const fresh = this.makeGeneral(heroId, copies, old.x, old.y);
      Object.assign(old, { star: fresh.star, maxHp: fresh.maxHp, hp: fresh.maxHp, atk: fresh.atk });
      this.events.push({ t: 'summon', uid: old.uid, general: true, upgraded: true });
      return old;
    }
    if (!old && this.setup.generalCap !== undefined && this.generalCount >= this.setup.generalCap) return null;
    if (old) this.heroes.splice(this.heroes.indexOf(old), 1);
    return this.addGeneral(heroId, copies);
  }

  /** 兵符召喚小兵（場上小兵有上限）。 */
  summonSoldier(faction: FactionId, at?: { x: number; y: number; job?: SoldierJob }) {
    if (this.setup.soldierCap === undefined ? this.aliveCount >= this.fieldCap : this.soldierCount >= this.setup.soldierCap) return null;
    const s = C.soldiers[faction];
    const drill = this.drillMult(faction);
    const maxHp = s.hp * drill * this.hpMult();
    const spot = at ?? this.defaultSpot(faction, false);
    const u: HeroUnit = {
      uid: this.nextUid++, heroId: null, faction, star: 1, x: spot.x, y: spot.y, homeX: spot.x, homeY: spot.y,
      hp: maxHp, maxHp, atk: s.atk * drill, interval: s.interval, range: this.fieldRange(s.range), speed: this.fieldSpeed(faction),
      cd: 0.2 + this.rng.next() * 0.5, alive: true, hits: 0, kills: 0, skillCd: 0, bornAt: this.time, lastAttack: -1,
    };
    this.heroes.push(u);
    if (at?.job) this.assignSoldierJob(u, at.job);
    this.events.push({ t: 'summon', uid: u.uid, general: false });
    return u;
  }

  assignSoldierJob(unit: HeroUnit, job: SoldierJob) {
    if (unit.heroId || unit.soldierJob || unit.faction !== SOLDIER_JOBS[job].faction) return false;
    unit.soldierJob = job;
    if (job === 'shield') unit.guardHits = 3;
    if (job === 'spear') unit.range = 9.5;
    if (job === 'horseArcher') unit.range = this.fieldRange(17);
    if (job === 'archer') unit.interval = 0.85;
    if (job === 'crossbow') {
      unit.interval = 1.65;
      unit.atk *= 1.4;
    }
    return true;
  }

  soldierLevel(faction: FactionId) {
    return this.setup.soldierLv?.[faction] ?? 0;
  }

  get fieldCap() {
    if (this.setup.generalCap !== undefined && this.setup.soldierCap !== undefined) {
      return this.setup.generalCap + this.setup.soldierCap;
    }
    return this.setup.fieldCap ?? C.army.fieldCap;
  }

  get generalCount() { return this.heroes.filter(h => h.heroId && h !== this.guest).length; }

  get soldierCount() { return this.heroes.filter(h => !h.heroId).length; }

  /** 場上存活的單位數（武將＋小兵）。 */
  get aliveCount() {
    return this.heroes.filter((h) => h.alive).length;
  }

  /** 移除被吸收的武將。 */
  removeUnit(uid: number) {
    const i = this.heroes.findIndex((h) => h.uid === uid);
    if (i >= 0) this.heroes.splice(i, 1);
  }

  /** 戰鬥中使用鐵甲陣：在場的人血量也提高。 */
  /** 練兵倍率（小兵專用）。 */
  drillMult(faction: FactionId) {
    return (this.setup.soldierBase ?? 1) * (1 + this.soldierLevel(faction) * C.barracks.perLv);
  }

  /** 練兵升級：場上已有的同陣營小兵也跟著變強（from→to 為升級前後倍率）。 */
  applyDrill(faction: FactionId, from: number, to: number) {
    const k = to / from;
    for (const h of this.heroes) if (h.alive && !h.heroId && h.faction === faction) {
      h.atk *= k;
      h.maxHp *= k;
      h.hp *= k;
    }
  }

  applyArmor() {
    for (const h of this.heroes) if (h.alive) {
      h.maxHp *= 1.3;
      h.hp *= 1.3;
    }
  }

  repairGate(n: number) {
    this.gateHp = Math.min(this.gateMax, this.gateHp + n);
  }

  /** 還有敵兵沒出現或還活著。 */
  get enemiesLeft() {
    return this.queue.length + this.enemies.filter((e) => e.alive).length;
  }

  private clearedAt: number | null = null;

  private spawn(id: string, x: number, y?: number, summoned = false) {
    const boss = BOSSES[id] ?? null;
    const name = this.setup.troopNames?.[id];
    const def: Enemy = boss ?? (name ? { ...ENEMIES[id], name } : ENEMIES[id]);
    const s = boss ? (this.setup.bossScale ?? 1) : this.setup.scale * (summoned ? 0.6 : 1) * (this.setup.judgment ? C.judgment.scaleMult : 1);
    const e: EnemyUnit = {
      uid: this.nextUid++, def, boss, x, y: boss ? 50 : y === undefined ? 20 + this.rng.next() * 60 : Math.max(5, Math.min(95, y)),
      hp: def.hp * s * B.mixHp, maxHp: def.hp * s * B.mixHp, atk: def.atk * Math.sqrt(s) * (this.setup.judgment ? C.judgment.atkMult : 1), cd: def.interval, engaged: false,
      slowUntil: 0, stunUntil: 0, hasteUntil: 0, skillTimers: boss ? boss.skills.map((sk) => sk.every) : [], alive: true, lastAttack: -1,
    };
    this.enemies.push(e);
    this.events.push({ t: 'spawn', uid: e.uid });
    return e;
  }

  private equipment(h:HeroUnit) {
    return h.heroId && this.setup.collection?.gear.includes(h.heroId) ? gear[h.heroId][1] : undefined;
  }

  private heroDamage(h: HeroUnit, e: EnemyUnit): { dmg: number; crit: boolean } {
    const buffs = this.setup.buffs;
    let mult = 1 + (this.hasSkill('wiseStar') ? 0.1 : 0) + (this.setup.factionAtk?.[h.faction] ?? 0) + this.synergy('jun') + (h.faction === 'ma' ? this.synergy('ma') : 0);
    if (h.faction === 'shui' && this.hasSkill('earthGod')) mult += 0.1;
    if (h.faction === 'ma' && this.hasSkill('auraMa')) mult += 0.1;
    mult += this.bond('atk') + (h.range < 10 ? this.bond('atkMelee') : this.bond('atkRanged')) + (h.faction === 'shui' ? this.bond('shuiAtk') : 0);
    if (e.boss) mult += this.bond('boss');
    if(h.awakened&&e.def.tags.includes(spirits[h.heroId!].target))mult*=1.12;
    if (h.heroId && buffs.focusHeroId === h.heroId) mult += 0.5;
    mult += this.sigil(h, 'might') * SIGIL_VALUE.might;
    mult += (this.field.atk[h.faction] ?? 0) + (h.range >= 10 ? this.field.rangedAtk : 0);
    const item = this.equipment(h);
    if (item === 'rage') mult *= 1 + (1 - h.hp/h.maxHp)*.25;
    if (item === 'force') mult *= 1.1;
    if (item === 'boss' && e.boss) mult *= 1.2;
    mult += this.ultBonus(h, 'atk');
    const pierce = this.sigil(h, 'pierce');
    let crit = false;
    const skill = this.mech(h);
    if (skill === 'drunkFist') mult *= 1 + (1 - h.hp / h.maxHp);
    if (skill === 'heirloomBlade' && this.rng.chance(0.25)) {
      mult *= 2;
      crit = true;
    }
    if (skill === 'twoHeadSnake' && e.def.tags.includes('beast')) mult *= 1.5;
    if (skill === 'tigerSlayer' && (e.boss || e.def.tags.includes('beast'))) mult *= 1.6;
    if (skill === 'threePunches' && (h.hits + 1) % 3 === 0) {
      mult *= 3;
      crit = true;
    }
    if (skill === 'twinWhip' && (h.hits + 1) % 3 === 0) {
      mult *= 2;
      crit = true;
    }
    if (skill === 'livingYama' && e.def.tags.includes('ship')) mult *= 1.5;
    if (e.def.tags.includes('ship') && h.faction !== 'shui' && !pierce) mult *= 0.5;
    if (e.boss && !e.boss.mid && this.setup.weaknessRevealed && e.boss.weakness === h.faction) mult *= 1 + B.weaknessBonus;
    if (h.soldierJob === 'spear' && e.def.tags.includes('cavalry')) mult *= 1.35;
    if (h.soldierJob === 'lancer' && h.hits === 0) mult *= this.setup.terrain === 'plain' ? 1.8 : 1.5;
    const armor = e.def.armor * (h.soldierJob === 'crossbow' ? 0.5 : 1) * Math.max(0, 1 - pierce * SIGIL_VALUE.pierce);
    return { dmg: h.atk * mult * (1 - armor), crit };
  }

  private damageEnemy(e: EnemyUnit, dmg: number, h: HeroUnit, crit = false, visual?:{chainFrom:number}|{burnTick:true}) {
    if (!e.alive) return;
    if(h.faction==='shui'&&this.incident==='flood'&&this.incidentLeft)dmg*=1.35;
    dmg *= this.setup.allyAttackMultiplier ?? 1;
    if (this.setup.finalChallenge && !this.enraged && e.boss && !e.boss.mid) {
      dmg=Math.min(dmg,Math.max(0,e.hp-e.maxHp*.5));
    }
    e.hp -= dmg;
    this.events.push({ t: 'hit', from: 'hero', fromUid: h.uid, toUid: e.uid, dmg, crit, ...visual });
    const vamp = this.sigil(h, 'vamp');
    if (vamp && h.alive) h.hp = Math.min(h.maxHp, h.hp + dmg * vamp * SIGIL_VALUE.vamp);
    if (e.hp <= 0) {
      e.alive = false;
      h.kills++;
      if (!e.boss) {
        if (e.def.tags.includes('elite')) this.slainElite++;
        else this.slain++;
      }
      this.events.push({ t: 'death', side: 'enemy', uid: e.uid });
    }
  }

  private damageHero(h: HeroUnit, dmg: number, e: EnemyUnit) {
    if (!h.alive) return;
    if(this.time<this.immuneUntil)return;
    if(h.awakened&&spirits[h.heroId!].power==='guard')dmg*=.82;
    if (h.faction === 'bu') dmg *= 1 - this.synergy('bu');
    dmg *= 1 - this.bond('dmgTaken');
    dmg *= Math.max(0.4, 1 - this.sigil(h, 'iron') * SIGIL_VALUE.iron);
    dmg *= 1 + (this.field.taken[h.faction] ?? 0);
    if (h.guardHits) {
      h.guardHits--;
      dmg *= 0.65;
    }
    if (this.equipment(h) === 'guard') dmg *= .88;
    if (this.time < this.guardUntil) dmg *= .5;
    h.hp -= dmg;
    this.events.push({ t: 'hit', from: 'enemy', fromUid: e.uid, toUid: h.uid, dmg });
    if (h.hp <= 0) {
      h.alive = false;
      this.events.push({ t: 'death', side: 'hero', uid: h.uid });
    }
  }

  private enemySpeed(e: EnemyUnit) {
    let s = e.def.speed * (this.hasSkill('riverDragon') ? 0.9 : 1) * (this.setup.buffs.slow ? 0.8 : 1) * Math.max(0.3, 1 + this.field.enemySpeed);
    if (this.time < e.slowUntil) s *= 0.7;
    if (this.time < e.hasteUntil) s *= 1.3;
    return s;
  }

  private heroSpeedMult(h: HeroUnit) {
    const skill = this.mech(h);
    let m = (this.setup.buffs.haste ? 1.2 : 1) + (h.faction === 'shui' ? this.synergy('shui') : 0) + this.bond('speed');
    m += this.sigil(h, 'swift') * SIGIL_VALUE.swift;
    if (skill === 'desperado') m += Math.min(0.5, h.kills * 0.1);
    if (skill === 'vanguard' && this.time - h.bornAt < 5) m += 0.5;
    m += this.ultBonus(h, 'spd');
    const item = this.equipment(h);
    if (item === 'swift') m *= 1.12;
    if (item === 'pursuit') m *= 1 + Math.min(4,h.kills)*.08;
    if(this.time<this.windUntil) m*=1.6;
    return this.time < this.assaultUntil ? m * 1.4 : m;
  }

  /** 絕技增益：全隊／陣營的暫時加成，加上林沖的本波狂怒。 */
  private ultBonus(h: HeroUnit, k: 'atk' | 'spd') {
    let v = 0;
    for (const b of this.ultBuffs) if (this.time < b.until && (!b.faction || b.faction === h.faction)) v += b[k];
    if (h.rage) v += k === 'atk' ? h.rage : h.rage * 0.6;
    return v;
  }

  /** 是否倒戈中（吳用絕技）。 */
  private charmed(e: EnemyUnit) {
    return this.time < (e.charmUntil ?? 0);
  }

  /** 最強的敵人（魔王優先，其次血量最多）。 */
  private strongest(live: EnemyUnit[], n: number) {
    return [...live].sort((a, b) => (b.boss ? 1 : 0) - (a.boss ? 1 : 0) || b.hp - a.hp).slice(0, n);
  }

  /** 絕技是否該發動（每位 ★★★ 武將每波一次）。 */
  private ultTick(h: HeroUnit) {
    if (this.setup.manualUlt || !h.heroId || h.star < 3 || h.ultDone) return;
    const u = ULTIMATES[h.heroId];
    if (!u || u.mode === 'firstStrike') return; // 索超：第一擊時發動
    if (this.time - h.bornAt < 2) return;
    const live = this.enemies.filter((e) => e.alive && !this.charmed(e));
    const waited = this.time - h.bornAt >= 15;
    const allies = this.heroes.filter((x) => x.alive);
    let ready: boolean;
    switch (u.kind) {
      case 'heal':
        ready = u.mode === 'rescue'
          ? allies.some((x) => x.hp < x.maxHp * 0.4) || (waited && live.length > 0 && allies.some((x) => x.hp < x.maxHp * 0.7))
          : allies.some((x) => x.hp < x.maxHp * 0.4) || allies.reduce((s, x) => s + x.hp / x.maxHp, 0) / Math.max(1, allies.length) < 0.65;
        break;
      case 'trick':
        ready = u.mode === 'silver' || live.filter((e) => !e.boss).length >= 2 || (waited && live.some((e) => !e.boss));
        break;
      default: {
        if (!live.length) return;
        if (u.mode === 'combo' && !this.pickTarget(h)) return;
        if (u.mode === 'spin' && !this.around(h, live, 8).length) return;
        if (u.mode === 'capsize' || u.mode === 'allShips') {
          ready = live.some((e) => e.def.tags.includes('ship')) || live.some((e) => e.boss) || live.length >= 3 || waited;
          break;
        }
        const near = u.mode === 'spin' ? this.around(h, live, 8).length : live.length;
        ready = u.mode === 'spin' || live.some((e) => e.boss) || near >= 3 || waited;
      }
    }
    if (ready) this.castUlt(h, u, live);
  }

  /** 場上這位武將的單位（★★★ 才有絕技）。 */
  private ultUnit(heroId: string) {
    return this.heroes.find((x) => x.heroId === heroId && x.star >= 3);
  }

  /**
   * 絕技按鈕狀態：ready＝可以按；used＝本波已用；wait＝暫時不能按（武將倒下、還沒有敵人可打）；none＝沒有絕技。
   */
  ultState(heroId: string): 'ready' | 'used' | 'wait' | 'none' {
    const h = this.ultUnit(heroId);
    const u = ULTIMATES[heroId];
    if (!h || !u) return 'none';
    if (h.ultDone || h.ultArmed) return 'used';
    if (!h.alive || this.done) return 'wait';
    if (u.kind === 'heal' || u.mode === 'silver') return 'ready';
    const live = this.enemies.filter((e) => e.alive && !this.charmed(e));
    if (u.kind === 'trick') return live.some((e) => !e.boss) ? 'ready' : 'wait';
    return live.length ? 'ready' : 'wait';
  }

  /** 玩家按下絕技按鈕。成功回傳 true。 */
  castUltManual(heroId: string): boolean {
    if (this.ultState(heroId) !== 'ready') return false;
    const h = this.ultUnit(heroId)!;
    const u = ULTIMATES[heroId];
    if (u.mode === 'firstStrike') { h.ultArmed = true; return true; } // 索超：下一擊發動
    this.castUlt(h, u, this.enemies.filter((e) => e.alive && !this.charmed(e)));
    return true;
  }

  /** 我方單位周圍的敵人。 */
  private around(h: { x: number; y: number }, live: EnemyUnit[], r: number) {
    return live.filter((e) => Math.abs(e.x - h.x) <= r && (e.boss || Math.abs(e.y - h.y) <= 15));
  }

  private castUlt(h: HeroUnit, u: Ultimate, live: EnemyUnit[], fromPossession=false) {
    // 附體贈送的絕技獨立於三星絕技。近戰技能可投向最近的敵人，避免開場空揮。
    if(!fromPossession)h.ultDone = true;
    const nearest=()=>live.filter(e=>e.alive).sort((a,b)=>this.gap(h,a)-this.gap(h,b))[0];
    const targets: number[] = [];
    let raidPoint: { x: number; y: number } | undefined;
    let ally = false;
    const hit = (e: EnemyUnit, f: number) => {
      if (!e.alive) return;
      this.damageEnemy(e, this.heroDamage(h, e).dmg * f, h, true);
      targets.push(e.uid);
    };
    const P = u.power ?? 1;
    switch (u.mode) {
      case 'firstStrike':
        hit(nearest(),P);
        break;
      case 'combo':
        for (let i = 0; i < (u.hits ?? 1); i++) {
          const t = this.pickTarget(h)??(fromPossession?nearest():undefined);
          if (t) hit(t, P);
        }
        break;
      case 'stunAll':
        for (const e of live) {
          e.stunUntil = Math.max(e.stunUntil, this.time + (e.boss ? 0.5 : u.secs ?? 1));
          targets.push(e.uid);
        }
        break;
      case 'spin': {
        const center=fromPossession&&!this.around(h,live,8).length?nearest():h;
        for (let i = 0; i < (u.hits ?? 1); i++) for (const e of this.around(center, live, 8)) hit(e, P);
        break;
      }
      case 'strongest':
        for (const e of this.strongest(live, 1)) hit(e, P);
        break;
      case 'charge':
        for (const e of live) if (e.x >= h.x - 3 && e.x - h.x <= 35 && this.sameRow(h, e)) hit(e, P);
        if(fromPossession&&!targets.length)hit(nearest(),P);
        const limit = Math.min(B.spawnX - 5, ...live.filter(e => e.alive && this.sameRow(h, e)).map(e => e.x - B.frontGap));
        h.x = Math.max(h.x, Math.min(h.x + 10, limit));
        break;
      case 'rearmost':
        hit(live.reduce((a, b) => (a.x > b.x ? a : b)), P);
        break;
      case 'capsize': {
        const ships = live.filter((e) => e.def.tags.includes('ship'));
        const t = this.strongest(ships.length ? ships : live, 1)[0];
        hit(t, P);
        t.stunUntil = Math.max(t.stunUntil, this.time + (t.boss ? 0.5 : u.secs ?? 1));
        break;
      }
      case 'allShips': {
        const ships = live.filter((e) => e.def.tags.includes('ship'));
        if (ships.length) for (const e of ships) hit(e, P);
        else for (const e of this.strongest(live, 2)) hit(e, 1.5);
        break;
      }
      case 'raid': {
        const back = live.reduce((a, b) => (a.x > b.x ? a : b));
        raidPoint = { x: back.x - 2, y: back.y };
        for (const e of this.around(raidPoint, live, 6)) hit(e, P);
        break;
      }
      case 'fire': {
        const f = P * Math.max(0, 1 + this.field.fire);
        for (const e of live) {
          const ship = e.def.tags.includes('ship') ? u.bonus ?? 1 : 1;
          e.burn = { left: u.secs ?? 3, next: this.time + 0.4, dmg: this.heroDamage(h, e).dmg * f * ship, src: h.uid };
          targets.push(e.uid);
        }
        break;
      }
      case 'thunder':
        for (const t of this.strongest(live, u.targets ?? 1)) {
          hit(t, P);
          for (const e of live) if (e !== t && Math.abs(e.x - t.x) <= 4 && Math.abs(e.y - t.y) <= 10) hit(e, P * 0.5);
        }
        break;
      case 'arrows':
        for (const e of this.strongest(live, u.targets ?? 1)) hit(e, P);
        break;
      case 'rescue': {
        const low = this.heroes.filter((x) => x.alive).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        if (low) {
          low.hp = low.maxHp;
          targets.push(low.uid);
          this.events.push({ t: 'skill', side: 'hero', uid: low.uid, name: '冷箭救主 回滿血' });
        }
        for (const e of this.strongest(live, u.targets ?? 1)) hit(e, P);
        break;
      }
      case 'teamHeal':
        ally = true;
        for (const x of this.heroes) if (x.alive) {
          x.hp = Math.min(x.maxHp, x.hp + x.maxHp * (u.bonus ?? 0.5));
          targets.push(x.uid);
        }
        break;
      case 'charm':
        for (const e of live.filter((x) => !x.boss).sort((a, b) => a.x - b.x).slice(0, u.targets ?? 1)) {
          e.charmUntil = this.time + (u.secs ?? 5);
          e.engaged = false;
          targets.push(e.uid);
        }
        break;
      case 'silver':
        this.ultSilver += u.bonus ?? 0;
        ally = true;
        break;
      case 'selfRage':
        h.rage = u.bonus ?? 0.5;
        ally = true;
        targets.push(h.uid);
        break;
      default: {
        // 激勵：teamAtk、shuiAtk、teamSpeed、teamAtkGate
        ally = true;
        const until = this.time + (u.secs ?? 8);
        const bonus = u.bonus ?? 0;
        if (u.mode === 'teamSpeed') this.ultBuffs.push({ until, atk: 0, spd: bonus });
        else this.ultBuffs.push({ until, atk: bonus, spd: 0, faction: u.mode === 'shuiAtk' ? 'shui' : undefined });
        if (u.mode === 'teamAtkGate') this.repairGate(1);
        for (const x of this.heroes) if (x.alive && (u.mode !== 'shuiAtk' || x.faction === 'shui')) targets.push(x.uid);
      }
    }
    this.events.push({ t: 'ult', evolved:h.awakened, uid: h.uid, heroId: h.heroId!, name: u.name, kind: u.kind, targets: [...new Set(targets)], raidPoint, ally });
  }

  /** 兩個單位在畫面上的距離（以 x 格計）。頭目身形大，上下差距先扣掉一段。 */
  private gap(a: HeroUnit | EnemyUnit, b: HeroUnit | EnemyUnit) {
    const boss = ('boss' in a && !!a.boss) || ('boss' in b && !!b.boss);
    const dy = Math.max(0, Math.abs(a.y - b.y) - (boss ? B.bossBand : 0));
    return Math.hypot(a.x - b.x, dy * YK);
  }

  /** 同一橫帶（上下差距在 band 內）：橫掃、穿透類招式和隱形前線用。 */
  private sameRow(a: HeroUnit, b: EnemyUnit) {
    return !!b.boss || Math.abs(a.y - b.y) <= B.band;
  }

  /** 離這位好漢最近的敵人（自由混戰：近戰衝過去、遠程找射得到的）。 */
  private nearestEnemy(h: HeroUnit) {
    let best: EnemyUnit | undefined, bd = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || this.charmed(e)) continue;
      const d = this.gap(h, e);
      if (d < bd) [best, bd] = [e, d];
    }
    return best;
  }

  /** 換位移動的機動加成：馬弓手較快，沼澤裡的刀手也快。 */
  private mobility(u: HeroUnit | EnemyUnit) {
    const job = 'soldierJob' in u ? u.soldierJob : undefined;
    return job === 'horseArcher' ? 1.45 : job === 'cutter' && this.setup.terrain === 'marsh' ? 1.65 : 1;
  }

  /** 朝目標點走一步（畫面距離計速；y 方向依 YK 換算）。 */
  private walk(u: HeroUnit | EnemyUnit, gx: number, gy: number, v: number) {
    const dx = gx - u.x, dy = (gy - u.y) * YK, d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const k = Math.min(1, v / d);
    u.x += dx * k;
    u.y = Math.max(5, Math.min(95, u.y + (dy * k) / YK));
  }

  /** 同陣營互相讓開，不疊成一團：主要往上下散開。 */
  private separate(units: (HeroUnit | EnemyUnit)[]) {
    const g = B.bodyGap;
    for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
      const a = units[i], b = units[j];
      if (('boss' in a && a.boss) || ('boss' in b && b.boss)) continue;
      const dx = b.x - a.x, dy = (b.y - a.y) * YK, d = Math.hypot(dx, dy);
      if (d >= g) continue;
      const push = (g - d) / 2;
      // 主要往上下散開（像圍上去），橫向只推一點；同高度時依編號決定誰上誰下，避免每格亂跳
      const ny = Math.abs(dy) > 1e-3 ? Math.sign(dy) : a.uid < b.uid ? 1 : -1, nx = d < 1e-3 ? 0 : dx / d;
      a.x -= nx * push * 0.3; b.x += nx * push * 0.3;
      a.y = Math.max(5, Math.min(95, a.y - (ny * push * 0.9) / YK));
      b.y = Math.max(5, Math.min(95, b.y + (ny * push * 0.9) / YK));
    }
  }

  private pickTarget(h: HeroUnit): EnemyUnit | undefined {
    // 自由混戰：打得到的敵人裡，優先打最近的。
    const base = this.reach(h.range, h.soldierJob);
    const reach = base + (base < 10 ? B.meleeSlack : 0);
    const inRange = this.enemies.filter((e) => e.alive && !this.charmed(e) && this.gap(h, e) <= reach);
    if (!inRange.length) return undefined;
    const skill = this.mech(h);
    if (skill === 'hundredPaces') {
      const vip = inRange.filter((e) => e.def.tags.includes('elite') || e.boss);
      if (vip.length) return vip.reduce((a, b) => (this.gap(h, a) <= this.gap(h, b) ? a : b));
    }
    if (skill === 'repeatingBow') {
      const rng = inRange.filter((e) => e.def.tags.includes('ranged'));
      if (rng.length) return rng.reduce((a, b) => (this.gap(h, a) <= this.gap(h, b) ? a : b));
    }
    return inRange.reduce((a, b) => (this.gap(h, a) <= this.gap(h, b) ? a : b));
  }

  private heroAttack(h: HeroUnit) {
    const target = this.pickTarget(h);
    if (!target) return false;
    const skill = this.mech(h);
    h.lastAttack = this.time;
    let crit = false, stun = false;
    // 索超「東郭爭功」：★★★ 開戰第一擊加倍
    const ult = h.heroId && h.star >= 3 && !h.ultDone && (!this.setup.manualUlt || h.ultArmed) ? ULTIMATES[h.heroId] : undefined;
    const boost = ult?.mode === 'firstStrike' ? ult.power ?? 1 : 1;
    if (boost > 1) { h.ultDone = true; h.ultArmed = false; }
    const power=h.awakened?spirits[h.heroId!].power:undefined;
    const hitOnce = (e: EnemyUnit, factor = 1) => {
      const r = this.heroDamage(h, e);
      crit ||= r.crit || boost > 1;
      this.damageEnemy(e, r.dmg * factor * boost * (power==="rage" && h.hp<h.maxHp*.5 ? 1.45 : 1), h, r.crit || boost > 1);
      if (skill === 'shortLife' && this.rng.chance(0.2)) { e.stunUntil = this.time + 1; stun = true; }
      if (skill === 'whiteStreak') e.slowUntil = this.time + 2;
      if (h.soldierJob === 'warship' && this.setup.terrain === 'marsh') e.slowUntil = Math.max(e.slowUntil, this.time + 1.5);
    };
    if (skill === 'twinSpear') {
      hitOnce(target, 0.6);
      hitOnce(target, 0.6);
    } else if (skill === 'dragonBlade') {
      const near = this.enemies.filter((e) => e.alive && this.sameRow(h, e) && e.x >= h.x - 3 && e.x - h.x <= this.reach(h.range) + 2).sort((a, b) => a.x - b.x).slice(0, 2);
      for (const e of near) hitOnce(e);
    } else {
      hitOnce(target);
    }
    if (skill === 'thunderFire' || skill === 'boatFire') {
      const factor = (skill === 'thunderFire' ? 0.5 : 0.4) * Math.max(0, 1 + this.field.fire);
      const radius = skill === 'thunderFire' ? 6 : 5;
      for (const e of this.enemies) {
        if (e.alive && this.sameRow(h, e) && e !== target && Math.abs(e.x - target.x) <= radius) this.damageEnemy(e, this.heroDamage(h, e).dmg * factor, h);
      }
    }
    const item = this.equipment(h);
    if (item === 'pierce') {
      const rear = this.enemies.filter(e => e.alive && e !== target && this.sameRow(h,e) && e.x >= target.x && e.x <= target.x + 14).sort((a,b)=>a.x-b.x)[0];
      if (rear) hitOnce(rear,.5);
    }
    if (item === 'shock') for (const e of this.enemies) {
      if (e !== target && e.alive && Math.abs(e.x-target.x)<=8) hitOnce(e,.2);
    }
    if (item === 'repeat' && target.alive && this.rng.chance(.25)) hitOnce(target,.6);
    if (item === 'recover') h.hp = Math.min(h.maxHp,h.hp+h.maxHp*.02);
    h.hits++;
    const path=styleOf(h), third=h.hits%3===0;
    const splash=(count:number,mult:number,lightning=false)=>{
      const foes=this.enemies.filter(e=>e!==target&&e.alive&&!this.charmed(e));
      foes.sort((a,b)=>this.gap(target,a)-this.gap(target,b));
      let prev=target.uid;
      for(const e of foes.slice(0,count)){
        this.damageEnemy(e,this.heroDamage(h,e).dmg*mult,h,false,lightning?{chainFrom:prev}:undefined);
        prev=e.uid;
      }
    };
    if(path==='storm')splash(2,.28,true);
    if(path==='frost')target.slowUntil=Math.max(target.slowUntil,this.time+1.5);
    if(third&&(power==='frost'||path==='frost')){
      const until=this.time+(power==='frost'?1:0)+(path==='frost'?.6:0);
      target.frozenUntil=Math.max(target.frozenUntil??0,until);
      target.stunUntil=Math.max(target.stunUntil,until);
    }
    if(path==='blaze'||(power==='fire'&&third)){
      const dmg=this.heroDamage(h,target).dmg*((path==='blaze'?.09:0)+(power==='fire'&&third?.18:0));
      target.ember={left:3,next:target.ember?.next??this.time+.6,dmg,src:h.uid};
    }
    if(power==='storm'&&third)splash(2,.65,true);
    if(power==='rain'&&h.hits%4===0)splash(4,.4);
    if(power==='chase'&&!target.alive)splash(1,.8);
    if(power==='heal'&&h.hits%4===0){
      const low=this.heroes.filter(u=>u.alive).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
      if(low)low.hp=Math.min(low.maxHp,low.hp+.1*low.maxHp);
    }
    if (boost > 1) this.events.push({ t: 'ult', evolved:h.awakened, uid: h.uid, heroId: h.heroId!, name: ult!.name, kind: ult!.kind, targets: [target.uid] });
    // 招式特效：每次攻擊都會用到的招式（畫面會節流），或條件成立才發動的招式
    const tags = target.def.tags;
    const show =
      ['serpentSpear', 'twinAxe', 'twinSpear', 'dragonBlade', 'thunderFire', 'boatFire', 'whiteStreak'].includes(skill) ||
      (['heirloomBlade', 'threePunches', 'twinWhip'].includes(skill) && crit) ||
      (skill === 'shortLife' && stun) ||
      (skill === 'tigerSlayer' && (!!target.boss || tags.includes('beast'))) ||
      (skill === 'twoHeadSnake' && tags.includes('beast')) ||
      (skill === 'livingYama' && tags.includes('ship')) ||
      (skill === 'hundredPaces' && (!!target.boss || tags.includes('elite'))) ||
      (skill === 'repeatingBow' && tags.includes('ranged')) ||
      (skill === 'drunkFist' && h.hp < h.maxHp * 0.5) ||
      (skill === 'vanguard' && this.time - h.bornAt < 5) ||
      (skill === 'desperado' && !target.alive);
    if (show) this.proc(h, target.uid);
    return true;
  }

  private heroSkillTick(h: HeroUnit, dt: number) {
    const skill = this.mech(h);
    if (skill !== 'uproot' && skill !== 'windRain' && skill !== 'divineDoctor') return;
    h.skillCd -= dt * (this.heroes.some(u => u.alive && this.equipment(u) === 'strategy') ? 1.25 : 1);
    if (h.skillCd > 0) return;
    if (skill === 'divineDoctor') {
      const hurt = this.heroes.filter((x) => x.alive && x.hp < x.maxHp).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!hurt) return;
      hurt.hp = Math.min(hurt.maxHp, hurt.hp + hurt.maxHp * 0.3);
      h.skillCd = 4;
      this.proc(h, hurt.uid, true);
      this.events.push({ t: 'skill', side: 'hero', uid: hurt.uid, name: '神醫 +血' });
      return;
    }
    const live = this.enemies.filter((e) => e.alive);
    if (!live.length) return;
    if (skill === 'uproot') {
      const near = live.filter((e) => this.sameRow(h, e) && e.x >= h.x - 3 && e.x - h.x <= 8 && !e.boss);
      if (!near.length) return;
      for (const e of near) e.x += 6;
      h.skillCd = 6;
      this.proc(h, near[0].uid, true);
      this.events.push({ t: 'skill', side: 'hero', uid: h.uid, name: '倒拔垂楊柳' });
    } else {
      const lead = live.reduce((a, b) => (a.x < b.x ? a : b));
      for (const e of live) if (Math.abs(e.x - lead.x) <= 15) this.damageEnemy(e, this.heroDamage(h, e).dmg * 1.5, h);
      h.skillCd = 5;
      this.proc(h, lead.uid, true);
      this.events.push({ t: 'skill', side: 'hero', uid: h.uid, name: '呼風喚雨' });
    }
  }

  private bossSkill(e: EnemyUnit, id: string, name: string) {
    const alive = this.heroes.filter((h) => h.alive);
    this.events.push({ t: 'skill', side: 'enemy', uid: e.uid, name });
    switch (id) {
      case 'pounce':
      case 'cuju': {
        // 撲向／踢中後方的遠程單位
        const backs = alive.filter((h) => h.range > 10);
        const pool = backs.length ? backs : alive;
        if (pool.length) this.damageHero(this.rng.pick(pool), e.atk * (id === 'pounce' ? 2 : 1.5), e);
        break;
      }
      case 'roar':
        for (const x of this.enemies) if (x.alive) x.hasteUntil = this.time + 4;
        break;
      case 'charge':
        for (const h of alive) if (e.x - h.x <= 10 && h.x <= e.x + 3) {
          this.damageHero(h, e.atk * 2, e);
          h.x = Math.max(B.deployX, h.x - 4);
        }
        break;
      case 'summon':
        for (let i = 0; i < 3; i++) this.spawn('villager', e.x + 4 + i * 2, undefined, true);
        break;
      case 'chainHorse':
        for (let i = 0; i < 3; i++) this.spawn('cavalry', B.spawnX, 25 + i * 25, true);
        break;
      case 'whipSmash': {
        const t = this.enemyTarget(e);
        if (t && e.x - t.x <= this.reach(e.def.range) + 1) this.damageHero(t, e.atk * 3, e);
        break;
      }
      case 'reinforce':
        for (let i = 0; i < 2; i++) this.spawn('guard', B.spawnX, undefined, true);
        break;
      // ── 中頭目 ──
      case 'dash': {
        const t = this.enemyTarget(e) ?? alive.reduce<HeroUnit | undefined>((b, h) => (!b || h.x > b.x ? h : b), undefined);
        if (t) this.damageHero(t, e.atk * 2, e);
        e.hasteUntil = this.time + 3;
        break;
      }
      case 'lasso': {
        const free = alive.filter((h) => this.time >= (h.lassoUntil ?? 0));
        if (free.length) this.rng.pick(free).lassoUntil = this.time + 3;
        break;
      }
      case 'vanguardCharge':
        for (const h of alive) if (e.x - h.x <= 8 && h.x <= e.x + 3) {
          this.damageHero(h, e.atk * 1.6, e);
          h.x = Math.max(B.deployX, h.x - 3);
        }
        break;
      case 'fleet':
        this.spawn('ship', B.spawnX, undefined, true);
        break;
    }
  }

  /** 敵兵的攻擊距離（近戰至少隔 meleeGap，圖才不重疊）。 */
  private enemyReach(e: EnemyUnit) {
    return Math.max(B.meleeGap, this.fogRange(this.fieldRange(e.def.range)));
  }

  /** 敵兵打得到的我方單位：挑最近的。 */
  private enemyTarget(e: EnemyUnit): HeroUnit | undefined {
    let best: HeroUnit | undefined, bd = Infinity;
    const base = this.enemyReach(e);
    const reach = base + (base < 10 ? B.meleeSlack : 0);
    for (const h of this.heroes) {
      if (!h.alive) continue;
      const d = this.gap(h, e);
      if (d <= reach && d < bd) [best, bd] = [h, d];
    }
    return best;
  }

  /** 敵兵要衝過去的我軍：離自己最近的那位。 */
  private enemyFoe(e: EnemyUnit) {
    let best: HeroUnit | undefined, bd = Infinity;
    for (const h of this.heroes) {
      if (!h.alive) continue;
      const d = this.gap(h, e);
      if (d < bd) [best, bd] = [h, d];
    }
    return best;
  }

  endReason: 'cleared' | 'wiped' | 'timeout' | null = null;
  bossRemaining = false;
  get wiped() { return this.endReason === 'wiped'; }
  get timedOut() { return this.endReason === 'timeout'; }

  step(dt = B.dt) {
    if (this.done || this.duel || this.challenge || this.rescue) return;
    this.time += dt;
    if(this.possessed&&!this.incidentLeft)this.endPossession();
    // 開戰時：光環型招式（及時雨、智多星、立地太歲…）播一次特效
    if (!this.aurasShown) {
      this.aurasShown = true;
      const AURA = ['earthGod', 'riverDragon', 'wiseStar', 'timelyRain', 'fleaOnDrum', 'auraMa'];
      for (const h of this.heroes) if (h.alive && AURA.includes(this.mech(h))) this.proc(h, undefined, true);
    }

    while (this.queue.length && this.queue[0].at <= this.time) {
      const pause = this.setup.bossAfterClearSeconds;
      if (pause !== undefined && BOSSES[this.queue[0].id] && this.enemies.length) {
        if (this.enemies.some(e => e.alive)) break;
        this.clearedAt ??= this.time;
        if (this.time - this.clearedAt < pause) break;
      }
      this.clearedAt = null;
      const q = this.queue.shift()!;
      this.spawn(q.id, (q.ambush ? B.ambushX : B.spawnX) + (q.dx ?? 0), q.y);
    }

    this.incidentTick();
    if (this.duel) return;
    this.triggerPair();
    this.burnZone();

    // 敵兵：打得到我方就停下攻擊，否則朝最近的我軍衝過去
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.boss) {
        e.boss.skills.forEach((sk, i) => {
          e.skillTimers[i] -= dt;
          if (e.skillTimers[i] <= 0) {
            e.skillTimers[i] = sk.every;
            this.bossSkill(e, sk.id, sk.name);
          }
        });
      }
      if(e.ember&&this.time>=e.ember.next){
        const src=this.heroes.find(h=>h.uid===e.ember!.src);
        if(src)this.damageEnemy(e,e.ember.dmg,src,false,{burnTick:true});
        e.ember.next=this.time+.6;
        if(--e.ember.left<=0)e.ember=undefined;
        if(!e.alive)continue;
      }
      // 火焰灼燒：每 0.6 秒一跳
      if (e.burn && e.burn.left > 0 && this.time >= e.burn.next) {
        const src = this.heroes.find((x) => x.uid === e.burn!.src);
        if (src) this.damageEnemy(e, e.burn.dmg, src,false,{burnTick:true});
        e.burn.left--;
        e.burn.next = this.time + 0.6;
        if (!e.alive) continue;
      }
      if (this.time < e.stunUntil) continue;
      e.cd -= dt * (this.time < e.hasteUntil ? 1.3 : 1);
      // 倒戈：站在原地，攻擊身邊的其他敵人（傷害算在吳用身上）
      if (this.charmed(e)) {
        e.engaged = false;
        const foe = this.enemies.filter((x) => x.alive && x !== e && (Math.abs(x.y - e.y) <= B.band || x.boss) && !this.charmed(x) && Math.abs(x.x - e.x) <= 12).sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
        const wu = this.heroes.find((x) => x.heroId === 'wuyong');
        if (foe && wu && e.cd <= 0) {
          this.damageEnemy(foe, e.atk * 2, wu);
          e.cd = e.def.interval;
          e.lastAttack = this.time;
        }
        continue;
      }
      const t = this.enemyTarget(e);
      e.engaged = !!t && Math.abs(e.x - t.x) <= B.meleeGap;
      if (t) {
        if (e.cd <= 0) {
          this.damageHero(t, e.atk, e);
          if(e===this.enraged) {
            const second=this.heroes.find(h=>h.alive && h!==t);
            if(second) this.damageHero(second,e.atk*.35,e);
          }
          e.cd = e.def.interval;
          e.lastAttack = this.time;
        }
        continue;
      }
      // 自由混戰：朝最近的我軍斜衝過去，停在打得到的距離。頭目只前後移動。
      const foe = this.enemyFoe(e);
      if (!foe) continue;
      const v = this.enemySpeed(e) * dt;
      const reach = this.enemyReach(e);
      const stand = Math.max(B.frontGap, reach * 0.9);
      if (this.gap(foe, e) > stand) {
        const ranged = reach >= 10;
        const gy = e.boss ? e.y : ranged && Math.abs(foe.y - e.y) * YK <= reach * 0.7 ? e.y : foe.y;
        this.walk(e, foe.x + stand, gy, v);
      }
      e.x = Math.max(B.gateX + 2, e.x);
    }

    // 我方：射程內有敵人就攻擊，否則一直往前推進（不後退）
    for (const h of this.heroes) {
      if (!h.alive) continue;
      this.heroSkillTick(h, dt);
      this.ultTick(h);
      if (this.time < (h.lassoUntil ?? 0)) continue; // 被套索套住：站著不動
      h.cd -= dt * this.heroSpeedMult(h) * (h.awakened&&spirits[h.heroId!].power==='haste'?1.16:1);
      if (this.pickTarget(h)) {
        if (h.cd <= 0) {
          this.heroAttack(h);
          h.cd = h.interval;
        }
        continue;
      }
      if (h.cd < 0) h.cd = 0;
      const ahead = this.nearestEnemy(h);
      if (!ahead) continue;
      // 近戰斜衝向最近的敵人；遠程留在後方，射不到才往前或上下挪。
      const reach = this.reach(h.range, h.soldierJob);
      const stand = Math.max(B.frontGap, reach * 0.9);
      if (this.gap(h, ahead) <= stand) continue;
      const ranged = reach >= 10;
      const gy = ahead.boss || (ranged && Math.abs(ahead.y - h.y) * YK <= reach * 0.7) ? h.y : ahead.y;
      this.walk(h, ahead.x - stand, gy, h.speed * dt * this.mobility(h));
      h.x = Math.max(B.deployX, h.homeX - B.chaseBack, h.x);
    }

    this.separate(this.heroes.filter(h => h.alive));
    this.separate(this.enemies.filter(e => e.alive));
    this.holdFrontLine();

    if (this.heroes.length > 80) this.heroes = this.heroes.filter((h) => h.alive || h.heroId);
    if (this.enemies.length > 80) this.enemies = this.enemies.filter((e) => e.alive);

    if(this.setup.finalChallenge && !this.enraged && this.aliveCount && this.time<B.maxSeconds) {
      const boss=this.enemies.find(e=>e.alive && e.boss && !e.boss.mid && e.hp<=e.maxHp*.5);
      if(boss) this.challenge=this.enraged=boss;
    }
    this.checkEnd();
  }

  private checkEnd() {
    if (this.enemiesLeft === 0) {
      this.endReason = 'cleared';
    } else if (this.time > B.graceSeconds && this.aliveCount === 0) {
      if(this.allowRescue&&!this.rescueSpent&&this.heroes.length&&this.time<B.maxSeconds){
        this.rescue=this.rescueSpent=true;
        return;
      }
      this.endReason = 'wiped';
      const dmg = Math.min(this.gateHp, C.wipePenalty);
      this.gateHp -= dmg;
      this.breaches += dmg;
      this.events.push({ t: 'wipe', dmg });
    } else if (this.time >= B.maxSeconds) {
      this.endReason = 'timeout';
    } else return;

    this.done = true;
    this.endPossession();
    this.bossRemaining = this.enemies.some(e => e.alive && e.boss && !e.boss.mid)
      || this.queue.some(q => BOSSES[q.id] && !BOSSES[q.id].mid);
    if (this.timedOut) {
      for (const e of this.enemies) e.alive = false;
      this.queue = [];
    }
  }

  /**
   * 隱形前線（2026-12-12 老師要求「面對面對決」）：敵我中間隔著一條看不見的線，
   * 誰都不能越過對方最前面的人跑到身後，要先把前面的打倒才能往前推。
   * 我方不超過「最前面的敵兵 − frontGap」，敵兵不超過「我方最前面的人 + frontGap」。
   */
  private holdFrontLine() {
    const g = B.frontGap;
    // 只看上下 band 範圍內的對手：同一橫帶裡誰都不能越過對方最前面的人。
    for (const h of this.heroes) {
      if (!h.alive) continue;
      let front = Infinity;
      for (const e of this.enemies) if (e.alive && !this.charmed(e) && this.sameRow(h, e)) front = Math.min(front, e.x);
      if (front < Infinity) h.x = Math.max(B.deployX, Math.min(h.x, front - g));
    }
    for (const e of this.enemies) {
      if (!e.alive) continue;
      let front = -Infinity;
      for (const h of this.heroes) if (h.alive && this.sameRow(h, e)) front = Math.max(front, h.x);
      if (front > -Infinity) e.x = Math.max(e.x, front + g);
    }
  }

  runToEnd(): void {
    while (!this.done) {
      if(this.rescue)this.answerRescue(false);
      else if (this.challenge) this.answerChallenge(false);
      else if (this.duel) this.duelAnswer(false);
      else this.step();
      this.events.length = 0;
    }
  }

  drainEvents(): BattleEvent[] {
    const ev = this.events;
    this.events = [];
    return ev;
  }
}

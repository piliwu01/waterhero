import { C } from '../data/constants';
import { BOSSES, ENEMIES } from '../data/enemies';
import { HERO_BY_ID } from '../data/heroes';
import type { Boss, Enemy, FactionId, Skill, SpawnGroup } from '../data/types';
import { synergyValue } from '../data/synergies';
import { BONDS, bondValue, type BondEffect, type Bond } from '../data/bonds';
import type { Rng } from './rng';
import { starOf } from './roster';
import { SIGIL_VALUE, type SigilId } from '../data/sigils';
import { combineMods, type FieldMods, type WeatherId } from '../data/terrain';
import { ULTIMATES, type Ultimate, type UltKind } from '../data/ultimates';

const B = C.battle;

export interface WaveBuffs {
  haste: boolean;
  focusHeroId: string | null;
  armor: boolean;
  slow: boolean;
}

export const emptyBuffs = (): WaveBuffs => ({ haste: false, focusHeroId: null, armor: false, slow: false });

export interface BattleSetup {
  generals: { heroId: string; copies: number; x?: number; y?: number }[]; // 自動出陣的武將（可帶上一波的位置）
  /** 上一波留下來的小兵（每波補滿血、回到崗位重新上陣；超過場上上限的不上場） */
  soldiers?: { faction: FactionId; x: number; y: number }[];
  spawns: SpawnGroup[];
  scale: number;
  /** 魔王、中頭目的數值倍率（預設 1） */
  bossScale?: number;
  buffs: WaveBuffs; // 同一個物件，戰鬥中使用兵書會即時生效
  gateHp: number;
  weaknessRevealed: boolean;
  /** 審判波：敵兵攻擊加成（C.judgment.atkMult） */
  judgment?: boolean;
  fieldCap?: number; // 場上單位上限（預設 C.army.fieldCap）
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
  /** 這一波的天氣（畫面特效用） */
  weather?: WeatherId;
}

/** 我方單位：武將（heroId 有值）或兵符召喚的小兵。 */
export interface HeroUnit {
  uid: number;
  heroId: string | null;
  faction: FactionId;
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
  hasteUntil: number;
  skillTimers: number[];
  alive: boolean;
  lastAttack: number;
  /** 火焰灼燒（秦明、阮小五的絕技）：剩幾跳、下一跳時間、每跳傷害、施放者 */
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
  | { t: 'hit'; from: 'hero' | 'enemy'; fromUid: number; toUid: number; dmg: number; crit?: boolean }
  | { t: 'death'; side: 'hero' | 'enemy'; uid: number }
  | { t: 'gate'; dmg: number; uid: number }
  | { t: 'wipe'; dmg: number }
  | { t: 'skill'; side: 'hero' | 'enemy'; uid: number; name: string }
  /** 武將招式發動（畫面播放招式特效）：skillId＝目前使用的招式；active＝主動技或開戰光環，一定要播 */
  | { t: 'proc'; uid: number; skillId: string; name: string; target?: number; active?: boolean }
  /** ★★★ 絕技發動：畫面播放大字與特效；targets＝受影響的單位 */
  | { t: 'ult'; uid: number; heroId: string; name: string; kind: UltKind; targets: number[]; raidPoint?: { x: number; y: number }; ally?: boolean }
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
  private queue: { at: number; id: string; ambush: boolean }[] = [];
  private nextUid = 1;
  /** 開戰光環特效已經播過。 */
  private aurasShown = false;
  /** 絕技帶來的暫時增益。 */
  private ultBuffs: UltBuff[] = [];
  /** 絕技多賺的銀兩（時遷「祝家店偷雞」），波末結算。 */
  ultSilver = 0;

  constructor(readonly setup: BattleSetup, private rng: Rng) {
    this.field = combineMods(setup.field ?? {});
    this.gateHp = setup.gateHp;
    if (setup.generals.some((g) => this.skillOf(g.heroId).mech === 'timelyRain')) this.gateHp = Math.min(this.gateMax, this.gateHp + 1);
    setup.generals.forEach((g) => this.addGeneral(g.heroId, g.copies, g.x, g.y));
    for (const s of setup.soldiers ?? []) this.summonSoldier(s.faction, s);
    for (const g of setup.spawns) {
      for (let i = 0; i < g.count; i++) {
        const isAmbush = (ENEMIES[g.enemy]?.tags ?? []).includes('ambush');
        this.queue.push({ at: B.graceSeconds + g.delay + i * g.gap, id: g.enemy, ambush: isAmbush });
      }
    }
    this.queue.sort((a, b) => a.at - b.at);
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
  private reach(range: number) {
    return range < 10 ? Math.max(range, B.meleeGap) : range;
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
      for (const y of [50, 30, 70, 12, 88]) {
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
    if (old && old.alive) {
      const fresh = this.makeGeneral(heroId, copies, old.x, old.y);
      Object.assign(old, { star: fresh.star, maxHp: fresh.maxHp, hp: fresh.maxHp, atk: fresh.atk });
      this.events.push({ t: 'summon', uid: old.uid, general: true, upgraded: true });
      return old;
    }
    if (old) this.heroes.splice(this.heroes.indexOf(old), 1);
    return this.addGeneral(heroId, copies);
  }

  /** 兵符召喚小兵（場上小兵有上限）。 */
  summonSoldier(faction: FactionId, at?: { x: number; y: number }) {
    if (this.aliveCount >= this.fieldCap) return null;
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
    this.events.push({ t: 'summon', uid: u.uid, general: false });
    return u;
  }

  get fieldCap() {
    return this.setup.fieldCap ?? C.army.fieldCap;
  }

  /** 場上存活的單位數（武將＋小兵）。 */
  get aliveCount() {
    return this.heroes.filter((h) => h.alive).length;
  }

  /** 移除單位（小兵讓位、武將被吸收）。 */
  removeUnit(uid: number) {
    const i = this.heroes.findIndex((h) => h.uid === uid);
    if (i >= 0) this.heroes.splice(i, 1);
  }

  /** 戰鬥中使用鐵甲陣：在場的人血量也提高。 */
  /** 練兵倍率（小兵專用）。 */
  drillMult(faction: FactionId) {
    return (this.setup.soldierBase ?? 1) * (1 + (this.setup.soldierLv?.[faction] ?? 0) * C.barracks.perLv);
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

  private spawn(id: string, x: number, y?: number, summoned = false) {
    const boss = BOSSES[id] ?? null;
    const def: Enemy = boss ?? ENEMIES[id];
    const s = boss ? (this.setup.bossScale ?? 1) : this.setup.scale * (summoned ? 0.6 : 1) * (this.setup.judgment ? C.judgment.scaleMult : 1);
    const e: EnemyUnit = {
      uid: this.nextUid++, def, boss, x, y: y ?? 15 + this.rng.next() * 70,
      hp: def.hp * s, maxHp: def.hp * s, atk: def.atk * Math.sqrt(s) * (this.setup.judgment ? C.judgment.atkMult : 1), cd: def.interval, engaged: false,
      slowUntil: 0, stunUntil: 0, hasteUntil: 0, skillTimers: boss ? boss.skills.map((sk) => sk.every) : [], alive: true, lastAttack: -1,
    };
    this.enemies.push(e);
    this.events.push({ t: 'spawn', uid: e.uid });
  }

  private heroDamage(h: HeroUnit, e: EnemyUnit): { dmg: number; crit: boolean } {
    const buffs = this.setup.buffs;
    let mult = 1 + (this.hasSkill('wiseStar') ? 0.1 : 0) + (this.setup.factionAtk?.[h.faction] ?? 0) + this.synergy('jun') + (h.faction === 'ma' ? this.synergy('ma') : 0);
    if (h.faction === 'shui' && this.hasSkill('earthGod')) mult += 0.1;
    if (h.faction === 'ma' && this.hasSkill('auraMa')) mult += 0.1;
    mult += this.bond('atk') + (h.range < 10 ? this.bond('atkMelee') : this.bond('atkRanged')) + (h.faction === 'shui' ? this.bond('shuiAtk') : 0);
    if (e.boss) mult += this.bond('boss');
    if (h.heroId && buffs.focusHeroId === h.heroId) mult += 0.5;
    mult += this.sigil(h, 'might') * SIGIL_VALUE.might;
    mult += (this.field.atk[h.faction] ?? 0) + (h.range >= 10 ? this.field.rangedAtk : 0);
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
    const armor = e.def.armor * Math.max(0, 1 - pierce * SIGIL_VALUE.pierce);
    return { dmg: h.atk * mult * (1 - armor), crit };
  }

  private damageEnemy(e: EnemyUnit, dmg: number, h: HeroUnit, crit = false) {
    if (!e.alive) return;
    e.hp -= dmg;
    this.events.push({ t: 'hit', from: 'hero', fromUid: h.uid, toUid: e.uid, dmg, crit });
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
    if (h.faction === 'bu') dmg *= 1 - this.synergy('bu');
    dmg *= 1 - this.bond('dmgTaken');
    dmg *= Math.max(0.4, 1 - this.sigil(h, 'iron') * SIGIL_VALUE.iron);
    dmg *= 1 + (this.field.taken[h.faction] ?? 0);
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
    return m;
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
        ready = live.some((e) => e.boss) || near >= 3 || waited;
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
    return live.filter((e) => Math.abs(e.x - h.x) <= r && Math.abs(e.y - h.y) <= 15);
  }

  private castUlt(h: HeroUnit, u: Ultimate, live: EnemyUnit[]) {
    h.ultDone = true;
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
      case 'combo':
        for (let i = 0; i < (u.hits ?? 1); i++) {
          const t = this.pickTarget(h);
          if (t) hit(t, P);
        }
        break;
      case 'stunAll':
        for (const e of live) {
          e.stunUntil = Math.max(e.stunUntil, this.time + (e.boss ? 0.5 : u.secs ?? 1));
          targets.push(e.uid);
        }
        break;
      case 'spin':
        for (let i = 0; i < (u.hits ?? 1); i++) for (const e of this.around(h, live, 8)) hit(e, P);
        break;
      case 'strongest':
        for (const e of this.strongest(live, 1)) hit(e, P);
        break;
      case 'charge':
        for (const e of live) if (e.x >= h.x - 3 && e.x - h.x <= 35 && Math.abs(e.y - h.y) <= B.rowTol * 1.5) hit(e, P);
        const limit = Math.min(B.spawnX - 5, ...live.filter(e => e.alive).map(e => e.x - B.frontGap));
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
    this.events.push({ t: 'ult', uid: h.uid, heroId: h.heroId!, name: u.name, kind: u.kind, targets: [...new Set(targets)], raidPoint, ally });
  }

  /** 我方單位要去接戰的敵人：前方，或溜到身後、還在追擊範圍（崗位後方 chaseBack 格）內的（上下差距算 1.5 倍，優先找好對齊的）。 */
  private nearestEnemy(h: HeroUnit): EnemyUnit | undefined {
    let best: EnemyUnit | undefined, bd = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || this.charmed(e)) continue;
      if (e.x < h.x - 3 && e.x < h.homeX - B.chaseBack) continue; // 已經跑太遠，交給後排
      const d = Math.abs(e.x - h.x) + Math.abs(e.y - h.y) * 1.5;
      if (d < bd) [best, bd] = [e, d];
    }
    return best;
  }

  /** 同一橫列（上下差距在容許範圍內）才能互相攻擊。 */
  private sameRow(a: { y: number }, b: { y: number }) {
    return Math.abs(a.y - b.y) <= B.rowTol;
  }

  private pickTarget(h: HeroUnit): EnemyUnit | undefined {
    // 前方射程內，或身後射程內（溜過去的敵人也會回頭打）；先打最靠近寨門的
    const inRange = this.enemies.filter((e) => e.alive && !this.charmed(e) && this.sameRow(h, e) && e.x - h.x <= this.reach(h.range) && h.x - e.x <= this.reach(h.range));
    if (!inRange.length) return undefined;
    const skill = this.mech(h);
    if (skill === 'hundredPaces') {
      const vip = inRange.filter((e) => e.def.tags.includes('elite') || e.boss);
      if (vip.length) return vip.reduce((a, b) => (a.x < b.x ? a : b));
    }
    if (skill === 'repeatingBow') {
      const rng = inRange.filter((e) => e.def.tags.includes('ranged'));
      if (rng.length) return rng.reduce((a, b) => (a.x < b.x ? a : b));
    }
    return inRange.reduce((a, b) => (a.x < b.x ? a : b));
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
    const hitOnce = (e: EnemyUnit, factor = 1) => {
      const r = this.heroDamage(h, e);
      crit ||= r.crit || boost > 1;
      this.damageEnemy(e, r.dmg * factor * boost, h, r.crit || boost > 1);
      if (skill === 'shortLife' && this.rng.chance(0.2)) { e.stunUntil = this.time + 1; stun = true; }
      if (skill === 'whiteStreak') e.slowUntil = this.time + 2;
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
        if (e.alive && e !== target && Math.abs(e.x - target.x) <= radius) this.damageEnemy(e, this.heroDamage(h, e).dmg * factor, h);
      }
    }
    h.hits++;
    if (boost > 1) this.events.push({ t: 'ult', uid: h.uid, heroId: h.heroId!, name: ult!.name, kind: ult!.kind, targets: [target.uid] });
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
    h.skillCd -= dt;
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
      const near = live.filter((e) => e.x >= h.x - 3 && e.x - h.x <= 8 && !e.boss);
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
    return Math.max(B.meleeGap, this.fieldRange(e.def.range));
  }

  /** 敵兵打得到的我方單位：同一橫列、前後都算，挑最近的。 */
  private enemyTarget(e: EnemyUnit): HeroUnit | undefined {
    let best: HeroUnit | undefined, bd = Infinity;
    const reach = this.enemyReach(e);
    for (const h of this.heroes) {
      if (!h.alive || !this.sameRow(h, e)) continue;
      const d = Math.abs(e.x - h.x);
      if (d <= reach && d < bd) [best, bd] = [h, d];
    }
    return best;
  }

  /** 敵兵要去追的我方單位：全場最近的（上下差距也算進去）。2026-12-12 起敵兵不衝寨門，只找我方部隊打。 */
  private enemyFoe(e: EnemyUnit): HeroUnit | undefined {
    let best: HeroUnit | undefined, bd = Infinity;
    for (const h of this.heroes) {
      if (!h.alive) continue;
      const d = Math.abs(e.x - h.x) + Math.abs(e.y - h.y);
      if (d < bd) [best, bd] = [h, d];
    }
    return best;
  }

  endReason: 'cleared' | 'wiped' | 'timeout' | null = null;
  bossRemaining = false;
  get wiped() { return this.endReason === 'wiped'; }
  get timedOut() { return this.endReason === 'timeout'; }

  step(dt = B.dt) {
    if (this.done) return;
    this.time += dt;
    // 開戰時：光環型招式（及時雨、智多星、立地太歲…）播一次特效
    if (!this.aurasShown) {
      this.aurasShown = true;
      const AURA = ['earthGod', 'riverDragon', 'wiseStar', 'timelyRain', 'fleaOnDrum', 'auraMa'];
      for (const h of this.heroes) if (h.alive && AURA.includes(this.mech(h))) this.proc(h, undefined, true);
    }

    while (this.queue.length && this.queue[0].at <= this.time) {
      const q = this.queue.shift()!;
      this.spawn(q.id, q.ambush ? B.ambushX : B.spawnX);
    }

    // 隱形前線：敵兵往前走最多到「我方最前面的人 + frontGap」（不會因為別的橫列的敵兵往前，就把我方擠回去）
    let heroFront = -Infinity;
    for (const h of this.heroes) if (h.alive) heroFront = Math.max(heroFront, h.x);
    // 敵兵：面前有我方就停下攻擊，否則前進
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
      // 火焰灼燒：每 0.6 秒一跳
      if (e.burn && e.burn.left > 0 && this.time >= e.burn.next) {
        const src = this.heroes.find((x) => x.uid === e.burn!.src);
        if (src) this.damageEnemy(e, e.burn.dmg, src);
        e.burn.left--;
        e.burn.next = this.time + 0.6;
        if (!e.alive) continue;
      }
      if (this.time < e.stunUntil) continue;
      e.cd -= dt * (this.time < e.hasteUntil ? 1.3 : 1);
      // 倒戈：站在原地，攻擊身邊的其他敵人（傷害算在吳用身上）
      if (this.charmed(e)) {
        e.engaged = false;
        const foe = this.enemies.filter((x) => x.alive && x !== e && !this.charmed(x) && Math.abs(x.x - e.x) <= 12).sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];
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
          e.cd = e.def.interval;
          e.lastAttack = this.time;
        }
        continue;
      }
      // 不衝寨門：找全場最近的我方單位，上下對齊、前後靠過去（我方在背後也會回頭）
      const foe = this.enemyFoe(e);
      if (!foe) continue;
      const v = this.enemySpeed(e) * dt;
      e.y = e.y < foe.y ? Math.min(foe.y, e.y + v) : Math.max(foe.y, e.y - v);
      const stand = this.enemyReach(e) * 0.9;
      if (e.x - foe.x > stand) e.x = Math.max(foe.x + stand, heroFront + B.frontGap, Math.min(e.x, e.x - v));
      else if (foe.x - e.x > stand) e.x = Math.min(foe.x - stand, e.x + v);
      e.x = Math.max(B.gateX + 2, e.x);
    }

    let enemyFront = Infinity;
    for (const e of this.enemies) if (e.alive) enemyFront = Math.min(enemyFront, e.x);
    // 我方：射程內有敵人就攻擊，否則一直往前推進（不後退）
    for (const h of this.heroes) {
      if (!h.alive) continue;
      this.heroSkillTick(h, dt);
      this.ultTick(h);
      if (this.time < (h.lassoUntil ?? 0)) continue; // 被套索套住：站著不動
      h.cd -= dt * this.heroSpeedMult(h);
      if (this.pickTarget(h)) {
        if (h.cd <= 0) {
          this.heroAttack(h);
          h.cd = h.interval;
        }
        continue;
      }
      if (h.cd < 0) h.cd = 0;
      // 從布陣位置出發：場上有敵人就主動出擊，近戰貼上去打、遠程走到射程內；沒有敵人就回崗位
      // （不設交戰線：弓手、戰船、高俅會停在射程外放箭，設線的話兵將會一直站著不動）
      // 只打同一橫列：先上下移動對齊目標，再往前
      // 2026-12-12 老師：前排明明敵人就在眼前卻退回去 → 這一波還沒打完就只往前、不後退（遠程也不拉開距離），
      // 場上暫時沒敵人就原地等；整波打完才回崗位
      const ahead = this.nearestEnemy(h);
      let goal = this.enemiesLeft > 0 ? Math.max(h.x, h.homeX) : h.homeX, goalY = h.homeY;
      let chasing = false;
      if (ahead) {
        const reach = this.reach(h.range) * 0.9;
        if (ahead.x < h.x - 3) {
          // 敵人在身後（有隱形前線後幾乎不會發生）：回頭追，但最多追到崗位後方 chaseBack 格
          chasing = true;
          goal = Math.max(B.deployX, h.homeX - B.chaseBack, ahead.x + Math.min(reach, B.meleeGap * 0.9));
        } else goal = Math.max(h.x, h.homeX, ahead.x - reach);
        goalY = ahead.y;
      } else if (this.enemiesLeft > 0) goalY = h.y;
      goal = Math.min(goal, enemyFront - B.frontGap);
      if (h.x < goal - 0.2) h.x = Math.min(goal, h.x + h.speed * dt);
      else if (h.x > goal + 0.2) h.x = Math.max(goal, h.x - h.speed * dt * (chasing ? 1 : 0.6));
      const vy = h.speed * dt * 1.2;
      if (h.y < goalY - 0.2) h.y = Math.min(goalY, h.y + vy);
      else if (h.y > goalY + 0.2) h.y = Math.max(goalY, h.y - vy);
    }

    this.holdFrontLine();

    if (this.heroes.length > 80) this.heroes = this.heroes.filter((h) => h.alive || h.heroId);
    if (this.enemies.length > 80) this.enemies = this.enemies.filter((e) => e.alive);

    this.checkEnd();
  }

  private checkEnd() {
    if (this.enemiesLeft === 0) {
      this.endReason = 'cleared';
    } else if (this.time > B.graceSeconds && this.aliveCount === 0) {
      this.endReason = 'wiped';
      const dmg = Math.min(this.gateHp, C.wipePenalty);
      this.gateHp -= dmg;
      this.breaches += dmg;
      this.events.push({ t: 'wipe', dmg });
    } else if (this.time >= B.maxSeconds) {
      this.endReason = 'timeout';
    } else return;

    this.done = true;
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
    let eMin = Infinity;
    for (const e of this.enemies) if (e.alive) eMin = Math.min(eMin, e.x);
    if (eMin < Infinity) for (const h of this.heroes) if (h.alive && h.x > eMin - g) h.x = Math.max(B.deployX, eMin - g);
    let hMax = -Infinity;
    for (const h of this.heroes) if (h.alive) hMax = Math.max(hMax, h.x);
    if (hMax > -Infinity) for (const e of this.enemies) if (e.alive && e.x < hMax + g) e.x = hMax + g;
  }

  runToEnd(): void {
    while (!this.done) {
      this.step();
      this.events.length = 0;
    }
  }

  drainEvents(): BattleEvent[] {
    const ev = this.events;
    this.events = [];
    return ev;
  }
}

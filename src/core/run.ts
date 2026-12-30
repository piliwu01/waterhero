import { discover, acquire, type Collection } from './collection';
import { siegeWave, BOONS, type Boon } from './endless';
import { rosterPool } from '../data/volumes';
import { BOOK_BY_ID, BOOKS } from '../data/books';
import { BONDS, bondTiers, bondValue, type Bond } from '../data/bonds';
import { C } from '../data/constants';
import { FACTION_IDS } from '../data/factions';
import { BOSSES } from '../data/enemies';
import { HERO_BY_ID } from '../data/heroes';
import { hallEffects, type HallLevels } from '../data/hall';
import { SIGILS, type SigilId } from '../data/sigils';
import { SOLDIER_JOBS, type SoldierJob } from '../data/soldierJobs';
import { combineMods, DEFAULT_WEATHER, TERRAIN, WEATHER, WEATHER_IDS, type WeatherId } from '../data/terrain';
import { TIANSHU, tianshuFactionAtk } from '../data/tianshu';
import type { FactionId, Volume } from '../data/types';
import { Battle, emptyBuffs, type SoldierPosition, type WaveBuffs } from './battle';
import { QuizDeck, scoreAnswer, type DrawnQuestion, type Question } from './quiz';
import type { RunState } from './resume';
import type { Rng } from './rng';
import { Army, starOf } from './roster';
import { dropRefill, evaluate, fillMiddleRow, forceLine, mendColumns, nudgeColumn, rerollRow, rollGeneral, rotateBlock, spin, type Grid, type RollOpts, type SpinOutcome } from './slot';

export type Phase = 'quiz' | 'prep' | 'battle' | 'won' | 'lost';

export interface Summon {
  heroId: string;
  copies: number;
  isNew: boolean;
}

export interface WaveLog {
  wave: number;
  correct: number;
  asked: number;
  gateLost: number;
  gateRepaired: number;
  wiped: boolean;
}

const RARITY_VALUE = { common: 1, elite: 1.4, legend: 1.9 } as const;

/**
 * 一卷的完整狀態機：答題賺銀兩 → 布陣（花錢拉霸、微移、拖曳站位）
 * → 開戰 → 下一波／結算。場上單位（武將＋小兵）有上限。
 * 拉霸累計轉到指定次數時跳出天書三選一。
 */
export class Run {
  phase: Phase = 'quiz';
  wave = 0;
  gate: number = C.gateHp;
  silver: number = C.economy.startSilver;
  streak = 0;
  tokens = { reroll: 0 };
  army = new Army();
  books: string[] = [];
  /** 本波已使用的兵書（顯示用；note 是效果說明）。 */
  usedBooks: { id: string; note: string }[] = [];
  /** 練兵等級（整卷有效）。 */
  barracks: Record<FactionId, number> = { bu: 0, ma: 0, shui: 0, jun: 0 };
  buffs: WaveBuffs = emptyBuffs();
  weaknessRevealed = false;
  /** 已選的天書。 */
  tianshu: string[] = [];
  /** 待選的天書（三選一），選完才能繼續拉霸／答題。 */
  tianshuOffers: string[] = [];
  /** 整卷累計轉了幾次（決定天書何時出現）。 */
  totalSpins = 0;
  /** 已經發過幾次天書三選一。 */
  tianshuGiven = 0;
  /** 這次三選一已經試過答題重抽了。 */
  tianshuRerollTried = false;
  /** 重抽用的加考題（答完就清掉）。 */
  rerollQuestion: DrawnQuestion | null = null;
  /** 蓄勢篇：下一轉的折扣。 */
  spinDiscount = 0;
  /** 乾坤篇：本波剩下的旋轉次數。 */
  rotatesLeft = 0;
  /** 連環篇：這一轉結算後可以落下新格再結算一次。 */
  cascadeReady = false;
  private cascadeUsed = false;
  /** 連環篇剛落下的新格（顯示用）。 */
  freshCells: number[] = [];
  /** 這一轉觸發了哪些規則篇（顯示用，天書 id）。 */
  ruleHits: string[] = [];
  /** 乘勝篇：上一轉有連線的陣營。 */
  private lastLineFactions = new Set<string>();

  questions: DrawnQuestion[] = [];
  answers: (number | null)[] = [];
  /** 本波已經拉了幾轉（決定下一轉價格）。 */
  spinsThisWave = 0;
  /** 本波剩下的免費微移次數。 */
  nudgesLeft = 0;
  /** 本波答題賺到的銀兩（顯示用）。 */
  earnedThisWave = 0;
  /** 場上滿員時，沒出到的小兵數（每名改發銀兩，顯示用）。 */
  overflowTroops = 0;
  /** 武將上一波的站位，下一波沿用。 */
  positions = new Map<string, { x: number; y: number }>();
  /** 留在隊伍裡的小兵（2026-12-12 老師要求：小兵不再每波消失，每波結束補滿血、回崗位）。 */
  troops: SoldierPosition[] = [];
  private trainedFactions = new Set<FactionId>();
  /** 升到 ★★ 後改學典故招式的武將；branchDecided＝已經做過二選一的武將 */
  altSkill = new Set<string>();
  /** ★★★ 絕技要玩家手動按（遊戲畫面設 true；模擬維持自動）。 */
  manualUlt = false;
  paths:Record<string,import('./awakening').Path>={};
  rescueUsed=false;
  hiddenTried=false;
  get pendingPath(){
    return this.army.list().find(g=>starOf(g.copies)>=3&&!this.paths[g.heroId])?.heroId;
  }
  branchDecided = new Set<string>();
  /** 連續沒召喚到武將的轉數（保底用，跨波累計）。 */
  dryStreak = 0;
  /** 這一轉是保底觸發的。 */
  pityUsed = false;
  /** 剛通過審判波時的獎勵（顯示用）。 */
  judgmentReward: typeof C.judgment.reward | null = null;
  /** 上一波的結算獎勵（守城獎金＋戰功＋錢袋利息，顯示用）。 */
  waveReward: { gate: number; merit: number; slain: number; elite: number; interest: number } | null = null;
  /** 本波剩下的緊急敲鐘次數（戰鬥中拉霸）。 */
  emergencyLeft = 0;
  /** 武將身上的印記（heroId → 印記，可重複＝疊加）。 */
  sigils = new Map<string, SigilId[]>();
  /** 這一轉（或這次合併／招安）新得到的印記（顯示用）。 */
  newSigils: { heroId: string; id: SigilId }[] = [];
  /** 鎖定的主力武將，不會被拿去吸收。 */
  locked = new Set<string>();
  /** 這一波的天氣（每波答題前決定，答題時就能先看到）。 */
  weather: WeatherId = 'sunny';
  /** 本波已經用過招安令。 */
  recruitUsed = false;
  /** 聚義廳（局外升級）套用的數值。 */
  readonly meta: ReturnType<typeof hallEffects>;
  grid: Grid | null = null;
  lastOutcome: SpinOutcome | null = null;
  lastSummons: Summon[] = [];
  /** 最近一次結算啟動或升階的聚義來歷 */
  bondUps: { bond: Bond; tier: number }[] = [];
  /** 剛升到 ★★★、學會絕技的武將（介面跳出絕技卷軸後清空）。 */
  ultUps: string[] = [];
  collected = true;
  shopOffers: string[] = [];
  battle: Battle | null = null;

  asked = 0;
  correct = 0;
  duels=0;
  victories=0;
  wrongIds: string[] = [];
  log: WaveLog[] = [];
  private deck: QuizDeck;

  /** 這卷拉霸會出現的好漢（劇情名單 ∩ 已解鎖，主角直接可用）。 */
  unlocked: string[];

  constructor(public volume: Volume, questions: Question[], unlocked: string[], private rng: Rng, hall: HallLevels = {}) {
    this.unlocked = rosterPool(volume, unlocked);
    this.meta = hallEffects(hall);
    this.silver += this.meta.startSilver;
    this.gate = this.gateMax;
    this.deck = new QuizDeck(questions, volume, rng);
    this.startWave();
  }

  readonly boons = {attack:0,wall:0,income:0};
  boonPending=false;
  retryBoss=false;
  get endless(){return !!this.volume.endless}
  get weekly(){return this.volume.week!==undefined}
  /** 典故題要對到哪位魔王；主線由卷別決定。 */
  private get loreBoss(){return this.siege?.army.boss??(this.weekly?this.volume.boss:undefined)}
  get siege(){return this.endless?siegeWave(this.wave):null}
  get enemyArmy(){return this.siege?.army??this.volume}
  get spawns(){return this.siege?.spawns??this.volume.waves[this.wave]}
  get boss() {
    return BOSSES[this.enemyArmy.boss];
  }

  get isJudgmentWave() {
    return !this.endless && this.wave === C.judgment.wave;
  }

  get isBossWave() {
    return this.siege?.boss ?? (this.wave === C.wavesPerVolume - 1);
  }

  get waveCorrect() {
    return this.answers.filter((answer, i) => answer === this.questions[i].answer).length;
  }

  get waveAttackMultiplier() {
    return this.questions.length ? C.battleReadiness[this.waveCorrect] : 1;
  }

  has(tianshuId: string) {
    return this.tianshu.includes(tianshuId);
  }

  /** 聚義方面的加成只增加武將名額。 */
  get generalCap() {
    return C.army.generalCap + (this.has('juyi') ? 1 : 0) + this.meta.fieldCap + (this.volume.twist?.generals ?? 0);
  }

  readonly soldierCap = C.army.soldierCap;

  get fieldCap() { return this.generalCap + this.soldierCap; }

  /** 寨門城防上限（聚義廳「寨牆」提高）。 */
  get gateMax() {
    return Math.round((C.gateHp + this.meta.gateBonus) * (this.volume.twist?.gate ?? 1)) + this.boons.wall*5;
  }

  chooseBoon(id:Boon) {
    if(!this.boonPending || !BOONS.some(b=>b.id===id))throw Error('目前不能選擇守城強化');
    this.boonPending=false;
    this.boons[id]++;
    if(id==='wall')this.gate=Math.min(this.gateMax,this.gate+5);
    if(id==='income'){this.silver+=8;this.earnedThisWave+=8}
  }

  /** 武將超過上限，要先選一位被吸收。 */
  get needsMerge() {
    return this.army.size > this.generalCap;
  }

  private get rollOpts(): RollOpts {
    return { wildMult: this.has('tiangang') ? 2 : 1, heroes: this.unlocked };
  }

  // ── ① 天書與答題 ──
  private startWave() {
    this.phase = 'quiz';
    if(this.endless)this.weaknessRevealed=false;
    this.questions = this.deck.drawWave(this.wave,this.isBossWave,this.loreBoss);
    this.weather = this.rollWeather();
    this.answers = [];
    this.buffs = emptyBuffs();
    this.usedBooks = [];
    // 沒花完的銀兩保留；每波另有保底收入
    const base = C.economy.basePerWave + this.boons.income*8 + (this.has('naliang') ? 10 : 0);
    this.silver += base;
    this.earnedThisWave = base;
    this.spinsThisWave = 0;
    this.nudgesLeft = C.slot.nudgesPerWave + (this.has('nuoyi') ? 1 : 0) + this.meta.nudges;
    this.emergencyLeft = C.emergency.perWave;
    this.recruitUsed = false;
    this.newSigils = [];
    this.rotatesLeft = this.has('qiankun') ? 1 : 0;
    this.overflowTroops = 0;
    this.grid = null;
    this.collected = true;
    this.lastOutcome = null;
    this.lastSummons = [];
    this.shopOffers = this.rng.shuffle(BOOKS.map((b) => b.id)).slice(0, C.shop.offers);
    // 戰鬥中緊急敲鐘累計到天書轉數，留到下一波答題前三選一
    this.checkTianshu();
  }

  /** 依這一卷的天氣機率抽天氣。 */
  private rollWeather(): WeatherId {
    const w = { ...DEFAULT_WEATHER, ...this.volume.weather };
    let r = this.rng.next() * WEATHER_IDS.reduce((a, id) => a + w[id], 0);
    for (const id of WEATHER_IDS) if ((r -= w[id]) < 0) return id;
    return 'sunny';
  }

  get terrain() {
    return TERRAIN[this.volume.terrain];
  }

  get weatherInfo() {
    return WEATHER[this.weather];
  }

  /** 下一次天書在累計第幾轉（發完了就是 null）。 */
  get nextTianshuAt(): number | null {
    // 每轉 4 次一本；可選的天書都拿完了就不再給
    if (!TIANSHU.some((t) => !this.has(t.id) || (!this.endless && t.id === 'jintang'))) return null;
    return (this.tianshuGiven + 1) * C.tianshu.every;
  }

  /** 天罡級天書這次的抽中權重（地煞級為 1）。 */
  get tianWeight(): number {
    const w = C.tianshu.tianWeight as readonly number[];
    // 每兩本升一級，越後面越容易出天罡級
    return w[Math.min(w.length - 1, Math.max(0, Math.floor((this.tianshuGiven - 1) / 2)))];
  }

  private rollTianshu(avoid: readonly string[] = []) {
    const tw = this.tianWeight;
    const pool = TIANSHU.filter((t) => (!this.has(t.id) || (!this.endless && t.id === 'jintang')) && !avoid.includes(t.id))
      .map((t) => ({ id: t.id, w: t.tian ? tw : 1 }))
      .filter((x) => x.w > 0);
    // 依權重不放回抽三本
    const offers: string[] = [];
    while (offers.length < C.tianshu.offers && pool.length) {
      let r = this.rng.next() * pool.reduce((a, x) => a + x.w, 0);
      let i = 0;
      while (i < pool.length - 1 && (r -= pool[i].w) > 0) i++;
      offers.push(pool.splice(i, 1)[0].id);
    }
    // 可選的不夠三本，就從剛剛那幾本補
    for (const id of avoid) if (offers.length < C.tianshu.offers && !offers.includes(id)) offers.push(id);
    this.tianshuOffers = offers;
  }

  /** 累計轉數到了就發天書三選一。 */
  private checkTianshu() {
    const at = this.nextTianshuAt;
    if (at === null || this.totalSpins < at || this.tianshuOffers.length) return;
    this.tianshuGiven++;
    this.tianshuRerollTried = false;
    this.rerollQuestion = null;
    this.rollTianshu();
  }

  chooseTianshu(id: string) {
    if (!this.tianshuOffers.includes(id)) throw new Error('不能選這本天書');
    this.tianshuOffers = [];
    this.rerollQuestion = null;
    if (id === 'jintang') {
      this.gate = this.gateMax;
      if (this.battle && !this.battle.done) this.battle.repairGate(this.gateMax);
    }
    if(id!=='jintang'||this.endless)this.tianshu.push(id);
    if (id === 'juyi' && this.battle) {
      this.battle.setup.generalCap = this.generalCap;
      this.fillGeneralSlots(this.battle);
    }
    if (id === 'qiankun') this.rotatesLeft = 1;
    if (id === 'nuoyi') this.nudgesLeft++;
  }

  /** 對三本天書不滿意：加考一題，答對就重抽（每次三選一限 1 次）。 */
  startTianshuReroll(): DrawnQuestion {
    if (!this.tianshuOffers.length || this.tianshuRerollTried) throw new Error('現在不能重抽天書');
    this.tianshuRerollTried = true;
    this.rerollQuestion = this.deck.drawExtra(this.questions.map((q) => q.id));
    return this.rerollQuestion;
  }

  answerTianshuReroll(choice: number | null): boolean {
    const q = this.rerollQuestion;
    if (!q) throw new Error('沒有加考題');
    this.rerollQuestion = null;
    const ok = choice === q.answer;
    this.asked++;
    if (ok) {
      this.correct++;
      this.rollTianshu(this.tianshuOffers);
    } else this.wrongIds.push(q.id);
    return ok;
  }

  get currentQuestion(): DrawnQuestion | null {
    if (this.boonPending || this.tianshuOffers.length) return null;
    return this.answers.length < this.questions.length ? this.questions[this.answers.length] : null;
  }

  /** 每週軍情可能調整答對或答錯的銀兩。 */
  silverRate(correct: boolean) {
    return (correct ? this.volume.twist?.right : this.volume.twist?.wrong) ?? 1;
  }

  /** 作答；choice=null 代表超時。連對 3 題直接得到 1 張重轉令。 */
  answer(choice: number | null) {
    const q = this.currentQuestion;
    if (!q || this.phase !== 'quiz') throw new Error('目前不能作答');
    const r = scoreAnswer(q, choice, this.streak);
    r.silver = Math.round(r.silver * this.silverRate(r.correct));
    this.answers.push(choice);
    this.asked++;
    this.streak = r.streak;
    this.silver += r.silver;
    this.earnedThisWave += r.silver;
    if (r.correct) {
      this.correct++;
      if (q.revealsWeakness) this.weaknessRevealed = true;
    } else {
      this.wrongIds.push(q.id);
    }
    if (r.tokenEarned) this.tokens.reroll++;
    return r;
  }

  /** 答完題進入布陣：武將站回上一波的位置，可以花錢拉霸、拖曳站位。 */
  drawDuelQuestions(count=3) {
    const avoid = this.questions.map(q => q.id);
    return Array.from({ length: count }, () => {
      const q = this.deck.drawExtra(avoid);
      avoid.push(q.id);
      return q;
    });
  }

  finishQuiz(): Battle {
    if(this.boonPending)throw Error('請先選擇守城強化');
    if (this.tianshuOffers.length) throw new Error('請先選天書');
    if (this.phase !== 'quiz' || this.currentQuestion) throw new Error('題目還沒答完');
    this.phase = 'prep';
    this.battle = new Battle(
      {
        generals: this.army.list().map((g) => ({ ...g, ...this.positions.get(g.heroId) })),
        soldiers: this.troops,
        troopNames: this.enemyArmy.troopNames,
        spawns: this.isJudgmentWave
          ? this.volume.waves[this.wave].map((g) => (BOSSES[g.enemy] ? g : { ...g, count: Math.round(g.count * C.judgment.countMult), gap: g.gap * C.judgment.gapMult })) // 頭目不加倍
          : this.spawns,
        judgment: this.isJudgmentWave,
        scale: this.siege?.scale ?? this.volume.scale * (C.waveRamp.base + C.waveRamp.perWave * this.wave),
        bossAfterClearSeconds: this.isBossWave ? 0.65 : undefined,
        bossScale: this.siege?.bossScale ?? this.volume.bossScale ?? 1,
        buffs: this.buffs,
        gateHp: this.gate,
        weaknessRevealed: this.weaknessRevealed,
        collection: this.collection,
        finalChallenge: this.isBossWave,
        incidents: true, correct: this.waveCorrect,
        allyAttackMultiplier: this.waveAttackMultiplier*(1+.15*this.boons.attack+(this.volume.twist?.ally??0)),
        generalCap: this.generalCap,
        soldierCap: this.soldierCap,
        starMult: this.has('xingxiu') ? 1.8 : C.army.starMult,
        factionAtk: tianshuFactionAtk(this.tianshu),
        soldierLv: this.barracks,
        altSkill: this.altSkill,
        manualUlt: this.manualUlt,
        sigils: this.sigils,
        gateMax: this.gateMax,
        soldierBase: this.meta.soldierBase,
        field: combineMods(this.terrain.mods, this.weatherInfo.mods, this.volume.twist?.mods ?? {}),
        terrain: this.terrain.id,
        weather: this.weather,
      },
      this.rng,
    );
    return this.battle;
  }

  /** 布陣完成，按「開戰」。 */
  startBattle(): Battle {
    if (this.phase !== 'prep' || !this.battle) throw new Error('目前不能開戰');
    if (this.grid && !this.collected) this.collect();
    if (this.needsMerge) throw new Error('武將超過上限，請先選一位被吸收');
    if (this.pendingBranch.length) throw new Error('有武將升到 ★★，請先選招式');
    if (this.tianshuOffers.length) throw new Error('請先選天書');
    this.cascadeReady = false;
    this.sendFirstAid();
    this.savePositions();
    this.phase = 'battle';
    return this.battle;
  }

  /** 布陣時拖曳單位。 */
  moveUnit(uid: number, x: number, y: number) {
    if (this.phase !== 'prep' || !this.battle) throw new Error('只有布陣時能移動');
    this.battle.moveUnit(uid, x, y);
  }

  /** 第一波保底：招不到任何兵將時，梁山派 1 位武將支援，每局一次。值為派來的武將。 */
  firstAid: string | null = null;
  private sendFirstAid() {
    if (this.wave !== 0 || this.firstAid || !this.battle || this.battle.aliveCount) return;
    this.firstAid = rollGeneral(this.rng, this.unlocked, null);
    this.lastSummons.push(this.summonHero(this.firstAid));
  }

  private savePositions() {
    if (!this.battle) return;
    for (const h of this.battle.heroes) if (h.heroId && h !== this.battle.guest) this.positions.set(h.heroId, { x: h.homeX, y: h.homeY });
    this.troops = this.battle.heroes.filter((h) => !h.heroId)
      .map((h) => ({ faction: h.faction, x: h.homeX, y: h.homeY, job: h.soldierJob }));
  }

  // ── ② 布陣：花銀兩拉霸 ──
  get spinCost() {
    const discount = (this.has('jieyong') ? 2 : 0) + this.spinDiscount;
    return Math.max(3, C.economy.spinCost - discount + C.economy.spinCostStep * this.spinsThisWave);
  }

  get canSpin() {
    return this.phase === 'prep' && !this.needsMerge && !this.tianshuOffers.length && !this.cascadeReady && this.silver >= this.spinCost;
  }

  doSpin() {
    if (!this.canSpin) throw new Error('銀兩不夠或現在不能轉');
    if (!this.collected) this.collect();
    if (!this.canSpin) throw new Error('銀兩不夠或要先處理超過上限的武將');
    this.silver -= this.spinCost;
    return this.roll();
  }

  /** 緊急敲鐘的價格：目前的拉霸價格再加一點。 */
  get emergencyCost() {
    return this.spinCost + C.emergency.surcharge;
  }

  /** 戰鬥中可以緊急敲鐘：每波限次，武將超過上限或有天書沒選時不行。 */
  get canEmergencySpin() {
    return this.phase === 'battle' && !!this.battle && !this.battle.done && !this.battle.challenge && !this.battle.rescue && !this.battle.duel && this.emergencyLeft > 0 && this.collected
      && !this.needsMerge && !this.tianshuOffers.length && this.silver >= this.emergencyCost;
  }

  /** 緊急敲鐘：戰鬥中花較多銀兩轉一次，之後 collect() 出的兵直接上場。 */
  emergencySpin() {
    if (!this.canEmergencySpin) throw new Error('現在不能緊急敲鐘');
    this.silver -= this.emergencyCost;
    this.emergencyLeft--;
    return this.roll();
  }

  private roll() {
    this.spinDiscount = 0;
    this.spinsThisWave++;
    this.totalSpins++;
    this.grid = spin(this.rng, this.rollOpts);
    this.pityUsed = false;
    this.ruleHits = [];
    this.freshCells = [];
    this.cascadeUsed = false;
    this.cascadeReady = false;
    if (this.dryStreak >= C.slot.pityAfter && evaluate(this.grid).heroes.length === 0) {
      this.grid = forceLine(this.rng, this.grid, this.unlocked);
      this.pityUsed = true;
    }
    // 規則篇：沒連線時的補救
    if (!evaluate(this.grid).lines.length) {
      if (this.has('zaiqi') && this.spinsThisWave === 1) {
        this.grid = fillMiddleRow(this.rng, this.grid);
        this.ruleHits.push('zaiqi');
      } else if (this.has('buzhen')) {
        const m = mendColumns(this.grid);
        if (m.mended.length) {
          this.grid = m.grid;
          this.ruleHits.push('buzhen');
        }
      }
    }
    this.collected = false;
    return this.grid;
  }

  /** 乾坤篇：轉完、出兵前，把一個 2×2 區塊順時針轉 90 度。 */
  rotate(topLeft: number) {
    if (!this.grid || this.collected) throw new Error('轉完、出兵前才能旋轉');
    if (this.rotatesLeft <= 0) throw new Error('這一波的旋轉用完了');
    this.rotatesLeft--;
    this.grid = rotateBlock(this.grid, topLeft);
    return this.grid;
  }

  /** 連環篇：連線格消失、上方落下新格，之後要再 collect() 一次。 */
  cascade() {
    if (!this.cascadeReady || !this.grid || !this.lastOutcome) throw new Error('現在不能連環');
    this.cascadeReady = false;
    this.cascadeUsed = true;
    const r = dropRefill(this.rng, this.grid, [...new Set(this.lastOutcome.lines.flatMap((l) => l.cells))], this.rollOpts);
    this.grid = r.grid;
    this.freshCells = r.fresh;
    this.collected = false;
    this.ruleHits = ['lianhuan'];
    return this.grid;
  }

  /** 微移：轉完、出兵前，把一直行往下推一格。每波免費次數有限，用了就扣。 */
  nudge(col: number) {
    if (!this.grid || this.collected) throw new Error('轉完、出兵前才能微移');
    if (this.nudgesLeft <= 0) throw new Error('這一波的微移用完了');
    this.nudgesLeft--;
    this.grid = nudgeColumn(this.rng, this.grid, col, this.rollOpts);
    return this.grid;
  }

  reroll(row: number) {
    if (!this.grid || this.collected) throw new Error('目前不能重轉');
    if (this.tokens.reroll <= 0) throw new Error('沒有重轉令');
    this.tokens.reroll--;
    this.grid = rerollRow(this.rng, this.grid, row, this.rollOpts);
    return this.grid;
  }

  /**
   * 結算這一轉：連線出武將（重複就吸收升星），
   * 小兵名額有空位時兵符出小兵，另加銀兩與兵書。
   */
  collect(): SpinOutcome {
    if (!this.grid || this.collected) throw new Error('沒有可結算的盤面');
    const out = evaluate(this.grid);
    this.collected = true;
    this.lastOutcome = out;
    this.silver += out.silver;
    if (this.has('jubao')) this.silver += 2 * this.grid.filter((c) => c.kind === 'silver').length;
    this.books.push(...out.books);
    this.dryStreak = out.heroes.length ? 0 : this.dryStreak + 1; // 連續沒召喚到英雄的轉數
    const b = this.battle && !this.battle.done ? this.battle : null;

    this.lastSummons = [];
    this.newSigils = [];
    const tiersBefore = bondTiers((id) => this.army.has(id));
    for (const heroId of out.heroes) this.lastSummons.push(this.summonHero(heroId));
    // 這一轉讓哪些聚義來歷啟動或升階（介面跳出聚義卷軸）
    const tiersAfter = bondTiers((id) => this.army.has(id));
    this.bondUps = BONDS.filter((bd) => (tiersAfter.get(bd.id) ?? 0) > (tiersBefore.get(bd.id) ?? 0)).map((bd) => ({ bond: bd, tier: tiersAfter.get(bd.id)! }));

    // 乘勝篇：同陣營連續兩轉都連線，多 1 名該陣營小兵
    const lineFactions = new Set(out.lines.flatMap((l) => (l.faction ? [l.faction] : [])));
    if (this.has('chengsheng')) {
      const streak = [...lineFactions].filter((f) => this.lastLineFactions.has(f));
      if (streak.length) {
        out.soldiers.push(...(streak as FactionId[]));
        if (!this.ruleHits.includes('chengsheng')) this.ruleHits.push('chengsheng');
      }
    }
    this.lastLineFactions = lineFactions;
    // 蓄勢篇：沒連線，下一轉便宜（連環落下的那次不算）
    if (!out.lines.length && !this.cascadeUsed && this.has('xushi')) {
      this.spinDiscount = C.tianshu.xushiDiscount;
      this.ruleHits.push('xushi');
    }

    this.overflowTroops = 0;
    for (const sf of out.soldiers) {
      const f = sf ?? this.rng.pick(FACTION_IDS);
      if (!b?.summonSoldier(f)) this.overflowTroops++;
    }
    this.silver += this.overflowTroops * C.slot.overflowSilver;
    // 連環篇：每轉第一次連線後，可以再落一次
    this.cascadeReady = this.has('lianhuan') && !this.cascadeUsed && out.lines.length > 0 && this.phase === 'prep';
    // 銀兩不夠再轉，這一波已經招不到人了
    if (this.phase === 'prep' && !this.cascadeReady && this.silver < this.spinCost) this.sendFirstAid();
    // 戰鬥中（緊急敲鐘）不跳天書，留到下一波
    if (this.phase !== 'battle') this.checkTianshu();
    return out;
  }

  /** 武將進入名冊，有武將空位才上陣。同一位武將會吸收升星。 */
  collection?: Collection;
  onDiscovery?: (items:string[]) => void;
  private collectHero(id:string,copies:number,draw:boolean) {
    if (!this.collection) return;
    const items = acquire(this.collection,id,copies,draw ? this.rng.next() : undefined);
    if (items.length) this.onDiscovery?.(items);
  }

  recordDuelVictory(id:string) {
    if (this.collection && id==='luzhishen' && discover(this.collection,id,'monk')) this.onDiscovery?.(['花和尚覺醒']);
  }

  awardClear() {
    const c = this.collection;
    const news:string[] = [];
    if (!c || this.phase !== 'won' || this.log.length !== this.volume.waves.length) return news;
    if (this.volume.id===1 && this.log.every(w=>w.correct===C.questionsPerWave) && discover(c,'wusong','drunk')) news.push('醉武松');
    if (!c.banner && this.log.every(w=>w.gateLost===0)) {
      c.banner = true;
      news.push('金城不破軍旗');
    }
    return news;
  }

  recruitAtInn(id:string) {
    if (this.wave !== 0 || this.phase !== 'quiz' || this.army.size || !this.unlocked.includes(id)) return;
    this.summonHero(id);
  }

  private summonHero(heroId: string): Summon {
    const isNew = !this.army.has(heroId);
    const copies = this.army.absorb(heroId);
    this.collectHero(heroId,copies,true);
    if (starOf(copies) >= 3 && starOf(copies - 1) < 3) this.ultUps.push(heroId);
    if (!isNew) this.rollSigil(heroId);
    if (this.battle && !this.battle.done) this.battle.summonGeneral(heroId, copies);
    return { heroId, copies, isNew };
  }

  private fillGeneralSlots(battle: Battle) {
    for (const { heroId, copies } of this.army.list()) {
      if (battle.generalCount >= this.generalCap) break;
      if (!battle.heroes.some(h => h.heroId === heroId)) battle.summonGeneral(heroId, copies);
    }
  }

  /** 吸收時有機率烙上一個印記。 */
  private rollSigil(heroId: string) {
    const list = this.sigils.get(heroId) ?? [];
    if (list.length >= C.sigil.maxPerHero || !this.rng.chance(C.sigil.chance)) return;
    const id = this.rng.pick(SIGILS).id;
    this.sigils.set(heroId, [...list, id]);
    this.newSigils.push({ heroId, id });
  }

  /** 鎖定／解除鎖定主力武將（鎖定的不會被拿去吸收）。 */
  toggleLock(heroId: string) {
    if (!this.army.has(heroId)) throw new Error('沒有這位武將');
    if (this.locked.has(heroId)) this.locked.delete(heroId);
    else this.locked.add(heroId);
  }

  /** 招安令價格（依稀有度）。 */
  recruitPrice(heroId: string) {
    return C.recruit.price[HERO_BY_ID[heroId].rarity];
  }

  /** 招安令：布陣時花銀兩指定招募一位已解鎖的好漢（每波 1 次）。 */
  recruit(heroId: string): Summon {
    if (this.phase !== 'prep') throw new Error('只有布陣時能用招安令');
    if (this.recruitUsed) throw new Error('這一波已經用過招安令');
    if (!this.unlocked.includes(heroId)) throw new Error('還沒解鎖這位好漢');
    const price = this.recruitPrice(heroId);
    if (this.silver < price) throw new Error('銀兩不足');
    if (this.grid && !this.collected) this.collect();
    this.silver -= price;
    this.recruitUsed = true;
    this.newSigils = [];
    const s = this.summonHero(heroId);
    return s;
  }

  /** 武將超過上限時：from 被 into 吸收，張數全部轉給 into。 */
  mergeGeneral(from: string, into: string) {
    if (from === into || !this.army.has(from) || !this.army.has(into)) throw new Error('請選兩位不同的武將');
    if (this.locked.has(from)) throw new Error('鎖定的武將不能被吸收');
    const starBefore = starOf(this.army.copies.get(into) ?? 0);
    const copies = this.army.merge(from, into);
    this.collectHero(into,copies,false);
    if (starOf(copies) >= 3 && starBefore < 3) this.ultUps.push(into);
    // 被吸收的武將身上的印記轉給吸收者，另外再擲一次新印記
    const moved = [...(this.sigils.get(into) ?? []), ...(this.sigils.get(from) ?? [])].slice(0, C.sigil.maxPerHero);
    this.sigils.delete(from);
    if (moved.length) this.sigils.set(into, moved);
    this.locked.delete(from);
    this.newSigils = [];
    this.rollSigil(into);
    this.positions.delete(from);
    this.altSkill.delete(from);
    this.branchDecided.delete(from);
    const b = this.battle && !this.battle.done ? this.battle : null;
    const u = b?.heroes.find((h) => h.heroId === from);
    if (u) b!.removeUnit(u.uid);
    b?.summonGeneral(into, copies);
    if (b) this.fillGeneralSlots(b);
    return copies;
  }

  /** 升到 ★★ 但還沒選招式的武將。 */
  get pendingBranch(): string[] {
    return this.army.list().filter((g) => starOf(g.copies) >= 2 && !this.branchDecided.has(g.heroId)).map((g) => g.heroId);
  }

  /** 武將目前使用的招式。 */
  skillOf(heroId: string) {
    const hero = HERO_BY_ID[heroId];
    return this.altSkill.has(heroId) ? hero.alt : hero.skill;
  }

  /** ★★ 二選一：useAlt＝改學典故招式。 */
  chooseBranch(heroId: string, useAlt: boolean) {
    if (!this.pendingBranch.includes(heroId)) throw new Error('這位武將現在不能選招式');
    this.branchDecided.add(heroId);
    if (useAlt) this.altSkill.add(heroId);
  }

  /** 聚義來歷的每波銀兩（七星聚義）。 */
  get bondSilver() {
    let v = 0;
    for (const b of BONDS) if (b.effect === 'silver') v += bondValue(b, b.members.filter((id) => this.army.has(id)).length);
    return v;
  }

  /** 聚義來歷的每波重轉令（及時雨・智多星）。 */
  get bondReroll() {
    let v = 0;
    for (const b of BONDS) if (b.effect === 'reroll') v += bondValue(b, b.members.filter((id) => this.army.has(id)).length);
    return v;
  }

  // ── 商店（布陣時）與兵書（布陣與戰鬥中都能用）──
  buyBook(bookId: string) {
    if (this.phase !== 'prep') throw new Error('只有布陣時能購買');
    const bk = BOOK_BY_ID[bookId];
    const i = this.shopOffers.indexOf(bookId);
    if (i < 0 || this.silver < bk.price) throw new Error('買不起或已售出');
    this.silver -= bk.price;
    this.shopOffers.splice(i, 1);
    this.books.push(bookId);
  }

  /** 下一級練兵的價格（滿級為 null）。 */
  drillPrice(f: FactionId): number | null {
    return C.barracks.prices[this.barracks[f]] ?? null;
  }

  /** 練兵：布陣時花銀兩讓該陣營小兵攻擊與血量 +25%（整卷有效）。 */
  upgradeBarracks(f: FactionId) {
    if (this.phase !== 'prep') throw new Error('只有布陣時能練兵');
    const price = this.drillPrice(f);
    if (price === null || this.silver < price) throw new Error('已滿級或銀兩不足');
    const before = this.battle?.drillMult(f) ?? 1;
    this.silver -= price;
    this.barracks[f]++;
    this.battle?.applyDrill(f, before, this.battle.drillMult(f));
  }

  get eligibleSoldiers() {
    if (this.phase !== 'prep') return [];
    return this.battle?.heroes.filter(h => h.alive && !h.heroId && !h.soldierJob
      && !this.trainedFactions.has(h.faction) && this.drillPrice(h.faction) === null) ?? [];
  }

  promoteSoldier(uid: number, job: SoldierJob) {
    const soldier = this.eligibleSoldiers.find(h => h.uid === uid);
    if (!soldier || SOLDIER_JOBS[job]?.faction !== soldier.faction || !this.battle?.assignSoldierJob(soldier, job)) {
      throw new Error('請選擇尚未轉職的滿級小兵及其兵種職業');
    }
    this.trainedFactions.add(soldier.faction);
  }

  /** 武將戰力估計（激將法的對象、吸收時的建議）。 */
  generalValue(heroId: string) {
    const copies = this.army.copies.get(heroId) ?? 0;
    return RARITY_VALUE[HERO_BY_ID[heroId].rarity] * Math.pow(C.army.starMult, starOf(copies) - 1) + copies * 0.01;
  }

  /** 攻擊最強的武將（激將法的對象）。 */
  get strongestGeneral(): string | null {
    let best: string | null = null, bv = -1;
    for (const { heroId } of this.army.list()) {
      const v = this.generalValue(heroId);
      if (v > bv) [best, bv] = [heroId, v];
    }
    return best;
  }

  useBook(bookId: string) {
    const i = this.books.indexOf(bookId);
    if (i < 0) throw new Error('沒有這本兵書');
    const b = this.battle && !this.battle.done ? this.battle : null;
    let note = BOOK_BY_ID[bookId].desc;
    switch (bookId) {
      case 'haste': this.buffs.haste = true; note = '全隊攻速 +20%'; break;
      case 'repair':
        if (b) b.repairGate(3);
        else this.gate = Math.min(this.gateMax, this.gate + 3);
        note = '寨門 +3（已生效）';
        break;
      case 'focus': {
        const id = this.strongestGeneral;
        if (!id) throw new Error('還沒有武將');
        this.buffs.focusHeroId = id;
        note = `${HERO_BY_ID[id].name} 攻擊 +50%`;
        break;
      }
      case 'armor':
        if (!this.buffs.armor) b?.applyArmor();
        this.buffs.armor = true;
        note = '全軍血量 +30%';
        break;
      case 'rally': this.spinsThisWave = 0; note = '拉霸回到起價'; break;
      case 'slow': this.buffs.slow = true; note = '敵兵移速 −20%'; break;
    }
    this.books.splice(i, 1);
    this.usedBooks.push({ id: bookId, note });
  }

  /** 戰鬥結束後呼叫。 */
  endBattle() {
    const b = this.battle;
    if (!b || !b.done) throw new Error('戰鬥還沒結束');
    if (this.grid && !this.collected) this.collect();
    // 錢袋篇：開始結算前身上剩下的銀兩生利息
    const P = C.purse;
    const interest = this.has('qiandai') ? Math.min(P.max, Math.floor(this.silver / P.per) * P.gain) : 0;
    this.retryBoss=this.endless && this.isBossWave && (b.wiped||b.bossRemaining);
    if(this.retryBoss && !b.wiped){
      const penalty=Math.min(C.wipePenalty,b.gateHp);
      b.gateHp-=penalty;
      b.breaches+=penalty;
    }
    const before = b.setup.gateHp;
    this.gate = b.gateHp;
    this.log.push({ wave: this.wave, correct: this.waveCorrect, asked: this.questions.length, gateLost: b.breaches, gateRepaired: this.gate + b.breaches - before, wiped: b.wiped });
    this.duels+=b.duels;
    this.victories+=b.victories;
    this.savePositions(); // 也記下這一波新召喚、陣亡的小兵（下一波全員補滿血回崗位）
    this.battle = null;
    if (this.gate <= 0) {
      this.phase = 'lost';
      return;
    }
    // 時遷「鼓上蚤」、吳用「智取生辰綱」：每波 +6 兩；七星聚義另加
    for (const g of this.army.list()) if (this.skillOf(g.heroId).mech === 'fleaOnDrum') this.silver += 6;
    this.silver += this.bondSilver;
    this.tokens.reroll += this.bondReroll;
    this.silver += b.cartSilver;
    this.silver += b.ultSilver; // 時遷絕技「祝家店偷雞」
    // 守城獎金＋戰功
    const R = C.waveReward;
    const lost = b.breaches;
    const gateBonus = b.wiped || this.retryBoss ? 0 : lost === 0 ? R.flawless : lost <= R.minorMax ? R.minor : 0;
    const merit = Math.floor(b.slain / R.killsPerSilver) + b.slainElite * R.elite;
    this.waveReward = { gate: gateBonus, merit, slain: b.slain, elite: b.slainElite, interest };
    this.silver += gateBonus + merit + interest;
    this.judgmentReward = null;
    if (this.isJudgmentWave && !b.wiped) {
      const rw = C.judgment.reward;
      this.silver += rw.silver;
      this.tokens.reroll += rw.reroll;
      this.judgmentReward = rw;
    }
    if(this.endless){
      this.boonPending=this.isBossWave && !this.retryBoss;
      if(!this.retryBoss)this.wave++;
      this.startWave();
      return;
    }
    if (this.isBossWave) {
      // 魔王波要真的打倒魔王才算過關（全軍覆沒或時間到魔王還在＝失守）
      this.phase = b.wiped || b.bossRemaining ? 'lost' : 'won';
      return;
    }
    this.wave++;
    this.startWave();
  }

  /** 答題階段的完整狀態，供中途續玩。 */
  snapshot(): RunState {
    if (this.phase !== 'quiz' || this.endless) throw new Error('只有主線答題階段能存續玩進度');
    const next = this.questions[0];
    return structuredClone({
      wave: this.wave, gate: this.gate, silver: this.silver, streak: this.streak, reroll: this.tokens.reroll, earned: this.earnedThisWave,
      army: [...this.army.copies], books: this.books, barracks: this.barracks,
      tianshu: this.tianshu, offers: this.tianshuOffers, retried: this.tianshuRerollTried, given: this.tianshuGiven,
      spins: this.totalSpins, discount: this.spinDiscount, nudges: this.nudgesLeft, rotates: this.rotatesLeft, dry: this.dryStreak,
      factions: [...this.lastLineFactions],
      positions: [...this.positions].map(([id, p]): [string, number, number] => [id, p.x, p.y]),
      troops: this.troops, trained: [...this.trainedFactions],
      alt: [...this.altSkill], decided: [...this.branchDecided], locked: [...this.locked],
      paths: this.paths, sigils: [...this.sigils], weather: this.weather, shop: this.shopOffers,
      weakness: this.weaknessRevealed, rescued: this.rescueUsed, firstAid: this.firstAid,
      asked: this.asked, correct: this.correct, duels: this.duels, victories: this.victories,
      wrong: this.wrongIds, log: this.log,
      // 魔王波的典故題每卷只有一題，還沒答就留著下次再出
      seen: this.deck.seen.filter((id) => this.answers.length || !next?.revealsWeakness || id !== next.id),
      answered: this.answers.map((c, i): [string, number | null, number] => [this.questions[i].id, c, this.questions[i].answer]),
    });
  }

  /** 從續玩進度接著打：已作答的題目保留，還沒答的重新抽題。 */
  resume(state: RunState) {
    const s = structuredClone(state);
    this.wave = s.wave;
    this.gate = Math.min(s.gate, this.gateMax);
    this.silver = s.silver;
    this.streak = s.streak;
    this.tokens.reroll = s.reroll;
    this.earnedThisWave = s.earned;
    this.army.copies = new Map(s.army);
    this.books = s.books;
    this.barracks = s.barracks;
    this.tianshu = s.tianshu;
    this.tianshuOffers = s.offers;
    this.tianshuRerollTried = s.retried;
    this.tianshuGiven = s.given;
    this.totalSpins = s.spins;
    this.spinDiscount = s.discount;
    this.nudgesLeft = s.nudges;
    this.rotatesLeft = s.rotates;
    this.dryStreak = s.dry;
    this.lastLineFactions = new Set(s.factions);
    this.positions = new Map(s.positions.map(([id, x, y]) => [id, { x, y }]));
    this.troops = s.troops;
    this.trainedFactions = new Set(s.trained);
    this.altSkill = new Set(s.alt);
    this.branchDecided = new Set(s.decided);
    this.locked = new Set(s.locked);
    this.paths = s.paths;
    this.sigils = new Map(s.sigils);
    this.weather = s.weather;
    this.shopOffers = s.shop;
    this.rescueUsed = s.rescued;
    this.firstAid = s.firstAid;
    this.asked = s.asked;
    this.correct = s.correct;
    this.duels = s.duels;
    this.victories = s.victories;
    this.wrongIds = s.wrong;
    this.log = s.log;
    this.deck.seen = s.seen;
    this.questions = this.deck.drawWave(this.wave, this.isBossWave, this.loreBoss);
    s.answered.forEach(([id, , answer], i) => {
      const q = this.deck.find(id) ?? { id, text: '（題庫已更新，這題不再顯示）', options: ['', '', '', ''], difficulty: '中' as const };
      this.questions[i] = { ...q, answer, revealsWeakness: this.questions[i].revealsWeakness };
    });
    this.answers = s.answered.map(([, choice]) => choice);
    this.weaknessRevealed = s.weakness;
  }

  get accuracy() {
    return this.asked ? this.correct / this.asked : 0;
  }
}

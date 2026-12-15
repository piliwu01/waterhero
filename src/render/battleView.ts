import { AutoQuality } from './autoQuality';
import { UltimateShow, warmScene } from './ultimateScene';
import type { BellResult } from '../core/emergency';
import { looks } from '../core/collection';
import { LANES, laneOf } from '../core/battle';
import type { Battle, BattleEvent, EnemyUnit, HeroUnit } from '../core/battle';
import { C } from '../data/constants';
import { FACTIONS } from '../data/factions';
import { SIGILS } from '../data/sigils';
import { SOLDIER_JOBS } from '../data/soldierJobs';
import { HERO_BY_ID } from '../data/heroes';
import { enemyArt, heroArt, loadImage } from '../ui/portrait';
import { playHit } from '../ui/sfx';
import { drawSkillFx, FX_DUR, SKILL_FX, skillFxPath } from './skillFx';

/** 內嵌的思源宋體子集（public/assets/fonts/wh-serif.woff2）＋黑體（各系統內建） */
const SERIF = '"WH Serif", "Noto Serif TC", serif';
const SANS = '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", system-ui, sans-serif';

// 各卷像素風場景配色：天空上、天空下、遠山、草地、草地暗
const SCENE: Record<string, { sky: [string, string]; hill: string; grass: [string, string]; tree: string }> = {
  jingyang: { sky: ['#8fc3e8', '#cfe6f2'], hill: '#7e9d74', grass: ['#7fae55', '#5f8f3e'], tree: '#3f6e37' },
  zhujiazhuang: { sky: ['#e8b98f', '#f3dcc0'], hill: '#9a8a6a', grass: ['#9fae5c', '#7a8a40'], tree: '#55663a' },
  plain: { sky: ['#a9cbe0', '#e2edf0'], hill: '#a3a57a', grass: ['#b3b065', '#8d8a45'], tree: '#6c6e3c' },
  liangshan: { sky: ['#7fb3c9', '#cfe3e6'], hill: '#5f8a86', grass: ['#6fa070', '#4f7d55'], tree: '#355f48' },
};

interface Floater { x: number; y: number; text: string; color: string; born: number; big?: boolean; dmg?: boolean; /** 傷害數字跟著這個單位的血條跳出 */ uid?: number; jx?: number; /** 連續小傷害合併的累計值 */ sum?: number; /** 同一目標上第幾層（往上錯開） */ slot?: number }
type HitEvent = Extract<BattleEvent, { t: 'hit' }>;
/** 飛行中的箭／砲彈：到了才算打中（特效、數字、音效都等它到）。 */
interface Shot { x0: number; y0: number; side: 'hero' | 'enemy'; born: number; dur: number; ev: HitEvent; killed: boolean; melee?: boolean }
/** 出招動作時間軸（毫秒，一倍速）：近戰 蓄力→前揮（命中）→收招；遠程 放箭→後座→收手。 */
const SWING = { windup: 110, strike: 60, recover: 170, rangedHold: 230 };
/** 出招姿勢圖（Codex 畫）：揮下去那一瞬間換成這張。 */
/**
 * 戰場版面（占畫布寬高的比例；2026-12-12 老師給的標準）：
 * 上下：0～35% 遠景、35～60% 中景（地平線 60%）、60～95% 戰鬥移動區、95～100% 前景。
 * 左右：0～8% 寨門、8～42% 我方布陣、42～70% 交戰、70～95% 敵兵進場、95～100% 右邊界。
 */
const L = { horizon: 0.6, fieldTop: 0.6, fieldBot: 0.95, gateR: 0.08, fieldR: 0.95 };
/** 角色圖框邊長（× unit；unit ≈ 畫布高 / 107）。圖框裡身體約占七成，小兵約占五成半。 */
const SZ = { troop: 21, hero: 22, enemy: 20, elite: 24, midBoss: 38, boss: 41 };
/** 敵兵出招圖（Codex 畫的 public/assets/enemies/attack/；沒有就沿用站姿圖）。 */
const enemyAttackArt = (id: string) => `assets/enemies/attack/${id}.png`;
const attackArt = (heroId: string | null | undefined, faction: string) => (heroId ? `assets/heroes/attack/${heroId}.png` : `assets/soldiers/attack/${faction}.png`);
/** 打擊火花（螢幕座標，拋物線）。 */
interface Spark { x: number; y: number; vx: number; vy: number; born: number; life: number; color: string; size: number }
/** 刀光弧。 */
interface Slash { x: number; y: number; r: number; rot: number; born: number; color: string; heavy: boolean }
/** 被打飛的敵人：倒下時往後飛、轉一下、淡出。 */
/** 播放中的招式特效。 */
interface SkillFx { skillId: string; uid: number; target?: number; born: number; dur: number; big: boolean; tx: number; ty: number }
interface Corpse { x: number; y: number; size: number; art: HTMLImageElement | null; color: string; label: string; born: number; boss: boolean }

const HIT_STOP ={ crit: 55, kill: 45, bossHit: 70, bossKill: 260 }; // 頓幀（毫秒）
const whiteCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
/** 把角色圖做成純白剪影，命中瞬間蓋上去（不會像矩形那樣蓋到背景）。 */
function whiteOf(img: HTMLImageElement) {
  let c = whiteCache.get(img);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.drawImage(img, 0, 0, 256, 256);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 256, 256);
  whiteCache.set(img, c);
  return c;
}

const topCache = new WeakMap<HTMLImageElement, number>();
/** 圖片最上面一列不透明像素的位置（0～1），血條貼著頭頂放。 */
function artTop(img: HTMLImageElement | null): number {
  if (!img) return 0.15;
  let t = topCache.get(img);
  if (t !== undefined) return t;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(img, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data;
  t = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { t = Math.floor((i - 3) / 4 / 64) / 64; break; }
  topCache.set(img, t);
  return t;
}

const glowCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
/** 金色剪影（拖曳時的發光輪廓）。 */
function glowOf(img: HTMLImageElement) {
  let c = glowCache.get(img);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.drawImage(img, 0, 0, 256, 256);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#ffe9a0';
  x.fillRect(0, 0, 256, 256);
  glowCache.set(img, c);
  return c;
}

/**
 * 像素風戰場。battle 可以是正在進行的戰鬥，也可以是只有陣地沒有敵人的「預覽」。
 * 本身不計算任何規則，只讀模擬狀態繪製。
 */
export class BattleView {
  captain?:HTMLImageElement;
  paused = false;
  get duelReady() { return !this.entrance && !!this.battle.duel; }
  private ctx: CanvasRenderingContext2D;
  private floaters: Floater[] = [];
  private flash = new Map<number, number>();
  private raids = new Map<number, { x: number; y: number; born: number }>();
  private lunge = new Map<number, number>();
  private knock = new Map<number, { t: number; dir: number; heavy: boolean }>();
  private shots: Shot[] = [];
  private sparks: Spark[] = [];
  private slashes: Slash[] = [];
  private corpses: Corpse[] = [];
  private skillFx: SkillFx[] = [];
  /** 每位武將上次播招式特效的時間（被動招式節流，避免每一刀都跳）。 */
  private lastProc = new Map<number, number>();
  /** ★★★ 絕技發動的大字橫幅 */
  private arrivals = new Map<number, number>();
  private emergencyUnits=new Set<number>();
  private promotions=new Map<number,number>();

  /** 沿用兩列移動的速度限制，從寨門出發，不改動判定與下波陣形。 */
  reinforce(result:BellResult){
    const lanes=new Map<number,number>();
    for(const uid of result.restored)this.emergencyUnits.add(uid);
    for(const uid of result.arrivals){
      const unit=this.battle.heroes.find(u=>u.uid===uid);
      if(!unit)continue;
      this.emergencyUnits.add(uid);
      if(this.calm)continue;
      const lane=laneOf(unit.y), n=lanes.get(lane)??0;
      lanes.set(lane,n+1);
      this.displayed.set(uid,{x:L.gateR-n*.13,y:lane===LANES[0] ? .73 : .82,lane});
    }
    for(const uid of result.promotions){
      this.emergencyUnits.add(uid);
      if(!this.calm)this.promotions.set(uid,-1);
    }
  }
  private finaleAt: number | null = null;
  private finish: { target: EnemyUnit; start: number; impact: number | null; duration: number } | null = null;
  private fxPreloaded = false;
  private ro: ResizeObserver | null = null;
  private freezeUntil = 0;
  private entrance: { uid: number; progress: number } | null = null;
  private calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private show = new UltimateShow(this.calm);
  private endingEvents:BattleEvent[]=[];
  get showingUlt(){return this.show.playing}
  private raf = 0;
  private last = 0;
  private acc = 0;
  speed = 1;
  private gateShake = 0;
  bossBanner: string | null = null;
  /** 開戰時的卷軸橫幅（第幾波、頭目來襲…）；布陣結束、真正開打時播一次 */
  intro: { title: string; sub: string; tone: 'normal' | 'judge' | 'boss' } | null = null;
  private introAt = 0;
  private killBanner: { text: string; mid: boolean; at: number } | null = null;
  preview: string | null = null; // 預覽模式時顯示「下一波」文字
  onTick: (() => void) | null = null;
  /** 布陣模式：可拖曳我方單位（回呼收到戰場座標）。 */
  private deploy: ((uid: number, x: number, y: number) => void) | null = null;
  private dragUid: number | null = null;
  private dragOff = { x: 0, y: 0 };
  /** 最近一次出手或挨打的時間（交戰中才顯示血條）。 */
  private engagedAt = new Map<number, number>();
  /** 點選中的單位（顯示數值表）。 */
  private selected: number | null = null;
  private downAt: { sx: number; sy: number } | null = null;

  constructor(private canvas: HTMLCanvasElement, private battle: Battle, private background: string, private onDone: () => void, private quality = new AutoQuality()) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    // 版面改變（例如左欄內容變高變矮）時跟著調整畫布解析度，不然畫面會被拉伸
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(() => {
        const r = canvas.getBoundingClientRect();
        const dpr = this.quality.ratio(window.devicePixelRatio);
        if (Math.round(r.width * dpr) === canvas.width && Math.round(r.height * dpr) === canvas.height) return;
        this.resize();
        if(!this.paused)this.draw(performance.now());
      });
      this.ro.observe(canvas);
    }
    // 點一下角色看數值（布陣與戰鬥中都可以；拖曳不算點）
    canvas.addEventListener('pointerdown', this.onPick);
    canvas.addEventListener('pointerup', this.onPickUp);
  }

  private onPick = (ev: PointerEvent) => {
    this.downAt = this.local(ev);
  };

  private onPickUp = (ev: PointerEvent) => {
    const d = this.downAt;
    this.downAt = null;
    if (!d) return;
    const { sx, sy } = this.local(ev);
    if (Math.hypot(sx - d.sx, sy - d.sy) > 6) return;
    const hit = this.hitAny(sx, sy);
    this.selected = hit && hit !== this.selected ? hit : null;
  };

  /** 點到的單位（我方或敵方，前排優先）。 */
  private hitAny(sx: number, sy: number): number | null {
    let best: { uid: number; y: number } | null = null;
    const units: (HeroUnit | EnemyUnit)[] = [...this.battle.heroes, ...this.battle.enemies];
    for (const t of units) {
      if (!t.alive) continue;
      const y = this.syOf(t);
      if (this.hitsSprite(t, sx, sy, y) && (!best || y > best.y)) best = { uid: t.uid, y };
    }
    return best?.uid ?? null;
  }

  /** 戰場上固定大小文字（名字、數值卡、提示條）的放大倍率：跟著網頁根字級走（平板上要好讀，2026-12-12 老師回饋）。 */
  private tf = 1.15;
  private topInset = 0;

  resize() {
    this.topInset = parseFloat(getComputedStyle(this.canvas).getPropertyValue('--battle-inset')) || 0;
    const rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    this.tf = Math.min(1.6, Math.max(1.15, (rootFs / 16) * 1.15));
    this.quality.reset();
    const dpr = this.quality.ratio(window.devicePixelRatio);
    const r = this.canvas.getBoundingClientRect();
    this.feet.clear(); // 上一幀的腳底座標不適用於新尺寸。
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
    // 單挑與吸收武將會暫停繪製迴圈，轉動平板後仍需補畫戰場。
    if(this.paused)this.draw(performance.now());
  }

  /** 開戰：開始逐格模擬並繪製。 */
  start() {
    this.quality.reset();
    this.last = performance.now();
    this.finaleAt = null;
    this.finish = null;
    this.arrivals.clear();
    for (const hero of this.battle.heroes) {
      if (hero.alive && hero.heroId) this.arrivals.set(hero.uid, this.last);
    }
    const loop = (now: number) => {
      const frameMs = now - this.last;
      const elapsed = Math.min(0.1, frameMs / 1000);
      if (elapsed >= 1 / 31) {
        this.last = now;
        if (this.paused) {
          this.quality.reset();
          this.raf = requestAnimationFrame(loop);
          return;
        }
        if (document.hidden || this.battle.done || this.entrance) this.quality.reset();
        else if (this.quality.sample(frameMs)) this.resize();
        // 頓幀：重擊的瞬間戰場停一下下，手感才「打得到」
        if (this.entrance) {
          const entry = this.entrance;
          entry.progress = Math.min(1, entry.progress + Math.min(elapsed, 0.05) * this.speed / 0.95);
          if (entry.progress === 1) this.entrance = null;
        } else if (now >= this.freezeUntil) {
          this.acc += elapsed * this.speed * (this.show.playing && !this.calm ? .23 : 1);
          while (this.acc >= C.battle.dt && !this.battle.done) {
            const count = this.battle.enemies.length;
            this.battle.step();
            this.acc -= C.battle.dt;
            if (this.battle.enemies.length > count && !this.calm) {
              const boss = this.battle.enemies.slice(count).find(e => e.alive && e.boss);
              if (boss) {
                this.entrance = { uid: boss.uid, progress: 0 };
                break;
              }
            }
          }
        }
        if (!this.entrance) {
          const events=this.battle.drainEvents();
          for(const ev of events) if(ev.t==='ult') this.show.enqueue(ev.heroId);
          const blocked=!!(this.battle.duel || this.battle.challenge ||
            (!this.battle.done && this.show.active && this.canvas.parentElement?.querySelector('.bell-report:not([hidden]),.pair-cut:not([hidden])')));
          this.show.advance(elapsed*1000,blocked);
          // 最後一擊若同時觸發絕技，先播完特寫，再從命中那一刻播放波末鏡頭。
          if(this.battle.done && this.show.active) this.endingEvents.push(...events);
          else if(this.endingEvents.length){
            this.consume(this.endingEvents.concat(events),now);
            this.endingEvents=[];
          }else this.consume(events,now);
        }
        if (!this.entrance && !this.show.active && this.battle.done && now >= this.freezeUntil && !this.finishing(now)) {
          this.finaleAt ??= now;
          if (now - this.finaleAt >= this.finaleDuration) {
            this.stop();
            this.onDone();
            return;
          }
        }
        this.draw(now);
        this.onTick?.();
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** 預覽：只播放待機動畫，不推進模擬。 */
  idle() {
    const loop = (now: number) => {
      this.draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.setDeploy(null);
  }

  /** 開啟／關閉布陣拖曳。 */
  setDeploy(onMove: ((uid: number, x: number, y: number) => void) | null) {
    const c = this.canvas;
    if (onMove && !this.deploy) {
      c.addEventListener('pointerdown', this.onDown);
      c.addEventListener('pointermove', this.onMove);
      c.addEventListener('pointerup', this.onUp);
      c.addEventListener('pointercancel', this.onUp);
      c.style.touchAction = 'none';
    } else if (!onMove && this.deploy) {
      c.removeEventListener('pointerdown', this.onDown);
      c.removeEventListener('pointermove', this.onMove);
      c.removeEventListener('pointerup', this.onUp);
      c.removeEventListener('pointercancel', this.onUp);
      c.style.touchAction = '';
      c.style.cursor = '';
    }
    this.deploy = onMove;
    this.dragUid = null;
  }

  private local(ev: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { sx: ev.clientX - r.left, sy: ev.clientY - r.top };
  }

  /** 螢幕座標 → 戰場座標。 */
  private toWorld(sx: number, sy: number) {
    return { x: ((sx - this.w * L.gateR) / (this.w * (L.fieldR - L.gateR))) * 100, y: ((sy - this.hgt * L.fieldTop) / (this.hgt * (L.fieldBot - L.fieldTop))) * 100 };
  }

  private hitUnit(sx: number, sy: number): HeroUnit | null {
    let best: HeroUnit | null = null;
    for (const h of this.battle.heroes) {
      if (!h.alive) continue;
      const y = this.syOf(h);
      if (this.hitsSprite(h, sx, sy, y) && (!best || y > this.syOf(best))) best = h;
    }
    return best;
  }

  private hitsSprite(unit: HeroUnit | EnemyUnit, sx: number, sy: number, y: number) {
    const size = this.sizeOf(unit);
    if (Math.abs(sx - this.sxOf(unit)) > size * 0.4 || sy > y + this.unit * 3) return false;
    const path = 'def' in unit ? enemyArt(unit.def.id) :
      unit.heroId ? heroArt(unit.heroId) : `assets/soldiers/${unit.faction}.png`;
    return sy >= y - size * (1 - artTop(loadImage(path))) - this.unit;
  }

  private onDown = (ev: PointerEvent) => {
    const { sx, sy } = this.local(ev);
    const h = this.hitUnit(sx, sy);
    if (!h) return;
    this.dragUid = h.uid;
    this.dragOff = { x: this.sxOf(h) - sx, y: this.syOf(h) - sy };
    this.canvas.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  };

  private onMove = (ev: PointerEvent) => {
    const { sx, sy } = this.local(ev);
    if (this.dragUid === null) {
      this.canvas.style.cursor = this.hitUnit(sx, sy) ? 'grab' : '';
      return;
    }
    this.canvas.style.cursor = 'grabbing';
    const p = this.toWorld(sx + this.dragOff.x, sy + this.dragOff.y);
    this.deploy?.(this.dragUid, p.x, p.y);
  };

  private onUp = () => {
    this.dragUid = null;
    this.canvas.style.cursor = '';
  };

  private get w() { return this.canvas.getBoundingClientRect().width; }
  private get hgt() { return this.canvas.getBoundingClientRect().height; }
  private get groundTop() { return this.hgt * L.horizon; }
  private px(x: number) {
    return this.w * (L.gateR + (x / 100) * (L.fieldR - L.gateR));
  }
  private py(y: number) {
    return this.hgt * (L.fieldTop + (y / 100) * (L.fieldBot - L.fieldTop));
  }
  private get unit() {
    const span = this.topInset ? 138 : 160;
    return Math.max(2, Math.round(Math.min(this.w / span, this.hgt / 90)));
  }

  private consume(events: BattleEvent[], now: number) {
    // 清場才取最後一個死亡事件。援軍、頭目還在佇列中時不會開始特寫。
    if (!this.calm && !this.finish && this.battle.endReason === 'cleared' && this.battle.gateHp > 0) {
      for (let i = events.length - 1; i >= 0; i--) {
        const ev = events[i];
        if (ev.t !== 'death' || ev.side !== 'enemy') continue;
        const target = this.battle.enemies.find(e => e.uid === ev.uid);
        if (target) this.finish = { target, start: now, impact: null, duration: target.boss ? 1200 : 800 };
        break;
      }
    }
    for (const ev of events) {
      if (ev.t === 'hit') {
        this.lunge.set(ev.fromUid, now);
        const from = ev.from === 'hero' ? this.battle.heroes.find((h) => h.uid === ev.fromUid) : this.battle.enemies.find((e) => e.uid === ev.fromUid);
        const range = !from ? 0 : 'def' in from ? from.def.range : from.range;
        const target = this.targetOf(ev);
        if (from && target && range >= 10) {
          // 遠程：箭飛過去才算打中
          const dist = Math.abs(target.x - from.x);
          this.shots.push({ x0: from.x, y0: from.y, side: ev.from, born: now, dur: Math.min(260, 90 + dist * 4) / this.speed, ev, killed: false });
        } else if (from) {
          // 近戰：先蓄力後仰，刀揮到才算打中（特效、數字、音效都等那一下）
          this.shots.push({ x0: from.x, y0: from.y, side: ev.from, born: now, dur: SWING.windup / this.swingRate, ev, killed: false, melee: true });
        } else this.impact(ev, now);
      } else if (ev.t === 'death') {
        // 同一目標可能同時被數人擊中，死亡事件緊接在致命的那一擊之後。
        const pending = this.shots.slice().reverse().find(s => s.ev.toUid === ev.uid);
        if (pending) pending.killed = true; // 等箭到了再倒
        else this.die(ev.side, ev.uid, now);
      } else if (ev.t === 'wipe') {
        this.gateShake = now;
        playHit('gate');
        this.floaters.push({ x: -1, y: 40, text: `全軍覆沒！城防 −${ev.dmg}`, color: '#ff4d4d', born: now, big: true });
      } else if (ev.t === 'gate') {
        this.gateShake = now;
        playHit('gate');
        this.floaters.push({ x: -1, y: 40, text: `寨門 −${ev.dmg}`, color: '#ff4d4d', born: now, big: true });
      } else if (ev.t === 'summon' && this.emergencyUnits.has(ev.uid)) {
        if(!ev.upgraded&&!this.calm)this.arrivals.set(ev.uid,now);
      } else if (ev.t === 'summon' && ev.general) {
        const u = this.battle.heroes.find((h) => h.uid === ev.uid);
        if (u?.heroId && !ev.upgraded) this.arrivals.set(u.uid, now);
        if (u?.heroId) this.floaters.push({ x: u.x, y: u.y - 20, text: ev.upgraded ? `${HERO_BY_ID[u.heroId].name} 升${'★'.repeat(u.star)}` : `${HERO_BY_ID[u.heroId].name} 出陣！`, color: '#ffe08a', born: now, big: true });
      } else if (ev.t === 'proc') {
        this.onProc(ev, now);
      } else if (ev.t === 'ult') {
        this.onUlt(ev, now);
      } else if (ev.t === 'skill') {
        const u = ev.side === 'hero' ? this.battle.heroes.find((h) => h.uid === ev.uid) : this.battle.enemies.find((e) => e.uid === ev.uid);
        if (u) this.floaters.push({ x: u.x, y: u.y - 20, text: ev.name, color: ev.side === 'hero' ? '#ffe08a' : '#ff9b9b', born: now, big: true });
      }
    }
    this.emergencyUnits.clear();
    if (this.floaters.length > 40) this.floaters.splice(0, this.floaters.length - 40);
  }

  /** 招式發動：主動招式一定播；被動招式同一位武將 2.6 秒內只播一次。 */
  private onProc(ev: Extract<BattleEvent, { t: 'proc' }>, now: number) {
    if (!SKILL_FX[ev.skillId]) return;
    const last = this.lastProc.get(ev.uid) ?? -1e9;
    if (!ev.active && now - last < 2600 / this.speed) return;
    if (this.skillFx.length >= 10) return;
    this.lastProc.set(ev.uid, now);
    const u = this.battle.heroes.find((h) => h.uid === ev.uid);
    if (!u) return;
    const t = ev.target !== undefined ? this.battle.enemies.find((e) => e.uid === ev.target) ?? this.battle.heroes.find((h) => h.uid === ev.target) : undefined;
    const mode = SKILL_FX[ev.skillId];
    const big = !!ev.active && mode !== 'aura';
    this.skillFx.push({ skillId: ev.skillId, uid: ev.uid, target: ev.target, born: now, dur: FX_DUR[mode] / Math.min(this.speed, 1.5), big, tx: t?.x ?? u.x + 8, ty: t?.y ?? u.y });
    loadImage(skillFxPath(ev.skillId));
    this.floaters.push({ x: u.x, y: u.y - 26, text: `${ev.name}！`, color: '#ffe08a', born: now, big: big || mode === 'aura' });
  }

  /** ★★★ 絕技：畫面稍微變暗、跳出大字橫幅，並在每個目標身上播特效。 */
  private onUlt(ev: Extract<BattleEvent, { t: 'ult' }>, now: number) {
    if (ev.raidPoint) this.raids.set(ev.uid, { ...ev.raidPoint, born: now });
    this.hitStop(90, now);
    const skillId = `ult_${ev.kind}`;
    const mode = SKILL_FX[skillId];
    loadImage(skillFxPath(skillId));
    const u = this.battle.heroes.find((h) => h.uid === ev.uid);
    const list = ev.targets.length ? ev.targets.slice(0, 8) : [ev.uid];
    list.forEach((t, i) => {
      const tu = this.battle.enemies.find((e) => e.uid === t) ?? this.battle.heroes.find((h) => h.uid === t);
      const onAlly = mode === 'aura';
      this.skillFx.push({
        skillId, uid: onAlly ? t : ev.uid, target: onAlly ? undefined : t, born: now + i * 70 / this.speed,
        dur: FX_DUR[mode] * 1.2 / Math.min(this.speed, 1.5), big: true, tx: tu?.x ?? (u?.x ?? 30) + 8, ty: tu?.y ?? u?.y ?? 50,
      });
      if (ev.kind === 'trick' && !ev.ally && tu) this.floaters.push({ x: tu.x, y: tu.y - 20, text: '倒戈！', color: '#c4b5fd', born: now, big: true });
    });
    if (u && ev.kind === 'trick' && ev.ally) this.floaters.push({ x: u.x, y: u.y - 26, text: '銀兩 +15', color: '#ffe08a', born: now, big: true });
    if (this.skillFx.length > 24) this.skillFx.splice(0, this.skillFx.length - 24);
  }

  /** 先把場上武將的招式特效圖載進來，第一次發動時才不會漏畫。 */
  private preloadFx() {
    if (this.fxPreloaded || !this.battle.heroes.length) return;
    this.fxPreloaded = true;
    for (const h of this.battle.heroes) if (h.heroId) loadImage(skillFxPath(this.battle.skillOf(h.heroId).id));
    for (const h of this.battle.heroes) {
      if(h.heroId) warmScene(h.heroId);
      else loadImage(attackArt(h.heroId,h.faction));
    }
    for (const f of ['bu', 'ma', 'shui', 'jun']) loadImage(attackArt(undefined, f));
    for (const e of this.battle.enemies) loadImage(enemyAttackArt(e.def.id));
    // 這一波會出現的敵兵、頭目先載入，出場時不會先閃一個方塊
    for (const g of this.battle.setup.spawns) loadImage(enemyArt(g.enemy));
  }

  /** 畫招式特效（在角色之上）。 */
  private drawSkillFxAll(now: number) {
    this.skillFx = this.skillFx.filter((f) => now - f.born < f.dur);
    for (const f of this.skillFx) {
      if (now < f.born) continue; // 絕技的多個目標依序錯開播
      const img = loadImage(skillFxPath(f.skillId));
      if (!img) continue;
      const u = this.battle.heroes.find((h) => h.uid === f.uid);
      const t = f.target !== undefined ? this.battle.enemies.find((e) => e.uid === f.target) ?? this.battle.heroes.find((h) => h.uid === f.target) : undefined;
      if (t) { f.tx = t.x; f.ty = t.y; }
      const hx = u ? u.x : f.tx - 8, hy = u ? u.y : f.ty;
      drawSkillFx(this.ctx, {
        mode: SKILL_FX[f.skillId], img, p: (now - f.born) / f.dur,
        hx: this.px(hx), hy: this.py(hy), tx: this.px(f.tx), ty: this.py(f.ty),
        size: this.unit * 22, big: f.big, calm: this.calm,
      });
    }
  }

  private targetOf(ev: HitEvent): HeroUnit | EnemyUnit | undefined {
    return ev.from === 'hero' ? this.battle.enemies.find((e) => e.uid === ev.toUid) : this.battle.heroes.find((h) => h.uid === ev.toUid);
  }

  private formationScale = 1;

  private sizeOf(u: HeroUnit | EnemyUnit, scale = this.formationScale) {
    const unit = this.unit * scale;
    if ('def' in u) return unit * (u.boss ? (u.boss.mid ? SZ.midBoss : SZ.boss) : u.def.tags.includes('elite') ? SZ.elite : SZ.enemy);
    return unit * (u.heroId ? SZ.hero : SZ.troop);
  }

  private hitStop(ms: number, now: number) {
    if (this.calm) return;
    this.freezeUntil = Math.max(this.freezeUntil, now + ms / this.speed);
  }

  /** 打中的那一刻：閃白、擊退、刀光、火花、跳數字、音效。 */
  private impact(ev: HitEvent, now: number) {
    const t = this.targetOf(ev);
    if (!t) return;
    const u = this.unit, size = this.sizeOf(t);
    const boss = 'def' in t && !!t.boss;
    const heroSide = ev.from === 'hero';
    const heavy = !!ev.crit || ev.dmg >= t.maxHp * 0.22 || (boss && ev.dmg >= 25);
    this.flash.set(ev.toUid, now);
    this.engagedAt.set(ev.toUid, now);
    this.engagedAt.set(ev.fromUid, now);
    this.knock.set(ev.toUid, { t: now, dir: heroSide ? 1 : -1, heavy });
    const x = this.sxOf(t), y = this.syOf(t) - size * 0.45;
    const attacker = heroSide ? this.battle.heroes.find((h) => h.uid === ev.fromUid) : null;
    const color = heroSide ? (ev.crit ? '#ffd23f' : attacker ? FACTIONS[attacker.faction].color : '#ffffff') : '#ff5a4a';
    if (this.slashes.length < 24) this.slashes.push({ x, y, r: size * (heavy ? 0.55 : 0.4), rot: -1.2 + Math.random() * 0.9, born: now, color, heavy });
    const n = Math.round((heavy ? 12 : 5) * this.quality.particles);
    for (let i = 0; i < n && this.sparks.length < 180; i++) {
      const ang = (heroSide ? 0 : Math.PI) + (Math.random() - 0.5) * 2.4;
      const sp = (heavy ? 0.32 : 0.2) * (0.5 + Math.random());
      this.sparks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.12, born: now, life: 260 + Math.random() * 220, color: Math.random() < 0.4 ? '#ffffff' : color, size: u * (heavy ? 2 : 1.5) });
    }
    this.addDamageNumber(t.uid, t.x, t.y, size, ev.dmg, !!ev.crit, heavy, heroSide, now);
    if (heavy) {
      this.hitStop(boss ? HIT_STOP.bossHit : HIT_STOP.crit, now);
    }
    playHit(!heroSide ? 'hurt' : heavy ? 'crit' : 'hit');
  }

  /** 倒下：敵人被打飛、我方化作殘影；魔王倒下要停久一點。 */
  private die(side: 'hero' | 'enemy', uid: number, now: number) {
    const u = this.unit;
    if (side === 'hero') return;
    const e = this.battle.enemies.find((x) => x.uid === uid);
    if (!e) return;
    const size = this.sizeOf(e), boss = !!e.boss;
    if (this.finish?.target.uid === uid) this.finish.impact = now;
    this.corpses.push({ x: this.sxOf(e), y: this.syOf(e), size, art: loadImage(enemyArt(e.def.id)), color: '#6d4c41', label: e.def.name.slice(0, 1), born: now, boss });
    const cx = this.sxOf(e), cy = this.syOf(e) - size * 0.4;
    const count = Math.round((boss ? 40 : 10) * this.quality.particles);
    for (let i = 0; i < count && this.sparks.length < 220; i++) {
      const ang = Math.random() * Math.PI * 2, sp = (boss ? 0.45 : 0.22) * (0.4 + Math.random());
      this.sparks.push({ x: cx, y: cy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.1, born: now, life: 300 + Math.random() * (boss ? 600 : 250), color: boss ? (i % 2 ? '#ffd23f' : '#ffffff') : (i % 3 ? '#f4e4c1' : '#ffd23f'), size: u * (boss ? 2.5 : 1.5) });
    }
    if (boss) {
      this.killBanner = { text: `擊破 ${e.def.name}！`, mid: !!e.boss?.mid, at: now };
      this.hitStop(HIT_STOP.bossKill, now);
      playHit('bossKill');
    } else {
      this.hitStop(HIT_STOP.kill, now);
      playHit('kill');
    }
  }

  /** 箭、刀光、火花、被打飛的敵人（畫在角色之上）。 */
  private drawFx(now: number) {
    const { ctx } = this, u = this.unit;
    // 箭
    this.shots = this.shots.filter((s) => {
      const p = (now - s.born) / s.dur;
      const t = this.targetOf(s.ev);
      if (p >= 1 || !t) {
        this.impact(s.ev, now);
        if (s.killed) this.die(s.side === 'hero' ? 'enemy' : 'hero', s.ev.toUid, now);
        return false;
      }
      if (s.melee) return true; // 近戰沒有飛行物，等揮到再結算
      const tSize = this.sizeOf(t);
      const source = { uid: s.ev.fromUid, x: s.x0, y: s.y0 };
      const x0 = this.sxOf(source), y0 = this.syOf(source) - u * 10;
      const x1 = this.sxOf(t), y1 = this.syOf(t) - tSize * 0.45;
      const arc = Math.min(40, Math.abs(x1 - x0) * 0.15);
      const at = (q: number) => ({ x: x0 + (x1 - x0) * q, y: y0 + (y1 - y0) * q - Math.sin(q * Math.PI) * arc });
      const a = at(p), b = at(Math.max(0, p - 0.12));
      ctx.strokeStyle = s.side === 'hero' ? '#fff3c4' : '#ffb0a0';
      ctx.lineWidth = u;
      ctx.beginPath();
      ctx.moveTo(Math.round(b.x), Math.round(b.y));
      ctx.lineTo(Math.round(a.x), Math.round(a.y));
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(a.x - u), Math.round(a.y - u), u * 2, u * 2);
      return true;
    });
    // 被打飛的敵人
    this.corpses = this.corpses.filter((c) => now - c.born < (c.boss ? 900 : 450));
    for (const c of this.corpses) {
      const life = c.boss ? 900 : 450, t = (now - c.born) / life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      const travel = Math.min((c.boss ? 6 : 16) * u, Math.max(0, this.w - c.size * 0.45 - c.x));
      const fx = c.x + travel * t, fy = c.y - Math.sin(Math.min(1, t * 1.4) * Math.PI) * u * (c.boss ? 4 : 10);
      ctx.translate(Math.round(fx), Math.round(fy - c.size / 2));
      ctx.rotate((c.boss ? 0.25 : 0.9) * t);
      ctx.scale(-1, 1);
      // 命中閃白只留一瞬，避免慢放把敵人的外觀蓋住。
      const flash = this.finish?.impact === c.born ? (c.boss ? 45 : 18) : 90;
      if (c.art) ctx.drawImage(now - c.born < flash ? whiteOf(c.art) : c.art, -c.size / 2, -c.size / 2, c.size, c.size);
      else {
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.size * 0.25, -c.size * 0.25, c.size * 0.5, c.size * 0.5);
      }
      ctx.restore();
    }
    // 刀光
    this.slashes = this.slashes.filter((s) => now - s.born < 200);
    for (const s of this.slashes) {
      const t = (now - s.born) / 200;
      const sweep = 0.4 + t * 1.6;
      ctx.globalAlpha = 1 - t * t;
      ctx.lineCap = 'round';
      ctx.strokeStyle = s.color;
      ctx.lineWidth = u * (s.heavy ? 4 : 2.5) * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.8 + t * 0.3), s.rot, s.rot + sweep);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = u * (s.heavy ? 1.6 : 1) * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * (0.8 + t * 0.3), s.rot + sweep * 0.25, s.rot + sweep);
      ctx.stroke();
      ctx.lineCap = 'butt';
      if (s.heavy && t < 0.35) {
        // 重擊：命中點一圈白色爆光
        ctx.globalAlpha = 1 - t / 0.35;
        ctx.fillStyle = '#ffffff';
        pixelCircle(ctx, s.x, s.y, s.r * 0.22 * (0.6 + t * 1.5), u);
      }
    }
    ctx.globalAlpha = 1;
    // 火花
    this.sparks = this.sparks.filter((p) => now - p.born < p.life);
    for (const p of this.sparks) {
      const dt = now - p.born, k = 1 - dt / p.life;
      const x = p.x + p.vx * dt, y = p.y + p.vy * dt + 0.0006 * dt * dt;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.fillStyle = p.color;
      const s = Math.max(1, Math.round(p.size * (0.4 + k * 0.6)));
      ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * 明亮版背景：原圖是黃昏色調偏暗，這裡把暗部往上提、紅色收一點，像白天。
   * 每張圖只算一次；讀不到像素（例如檔案協定）就用原圖。
   */
  private brightCache = new WeakMap<HTMLImageElement, CanvasImageSource>();
  private brightBg(img: HTMLImageElement): CanvasImageSource {
    const hit = this.brightCache.get(img);
    if (hit) return hit;
    let out: CanvasImageSource = img;
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, c.width, c.height), d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        let r = d[i], gg = d[i + 1], b = d[i + 2];
        const l = 0.3 * r + 0.59 * gg + 0.11 * b;
        // 四張背景都已是白天版：只降一點飽和、輕輕提亮，讓地面柔和、角色更突出
        r = l + (r - l) * 0.85; gg = l + (gg - l) * 0.88; b = l + (b - l) * 0.92;
        // 提亮：暗部提得多、亮部提得少
        d[i] = 255 - (255 - r) * 0.9; d[i + 1] = 255 - (255 - gg) * 0.9; d[i + 2] = 255 - (255 - b) * 0.9;
      }
      g.putImageData(data, 0, 0);
      out = c;
    } catch { /* 用原圖 */ }
    this.brightCache.set(img, out);
    return out;
  }

  // ── 場景 ──
  private drawScene(now: number) {
    const { ctx } = this;
    const W = this.w, H = this.hgt, u = this.unit;
    const bgImg = loadImage(`assets/bg/${this.background}.png`);
    if (bgImg) {
      // 等比例填滿（cover）：背景圖比畫布寬時裁掉左右，比較高時裁掉上下，不拉伸變形
      const iw = bgImg.naturalWidth, ih = bgImg.naturalHeight;
      const sc = Math.max(W / iw, H / ih), sw = W / sc, sh = H / sc;
      ctx.drawImage(this.brightBg(bgImg), (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, W, H);
      return;
    }
    const s = SCENE[this.background] ?? SCENE.jingyang;
    // 天空：分段色帶（像素風）
    const bands = 6;
    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = mix(s.sky[0], s.sky[1], i / (bands - 1));
      ctx.fillRect(0, (this.groundTop * i) / bands, W, this.groundTop / bands + 1);
    }
    // 太陽
    const sunX = W * 0.62, sunY = this.groundTop * 0.72, sunR = Math.min(W, H) * 0.12;
    ctx.fillStyle = '#ffe9a6';
    pixelCircle(ctx, sunX, sunY, sunR, u * 2);
    // 雲
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 0.27 + now / 90000) % 1.2) * W - W * 0.1;
      const cy = this.groundTop * (0.25 + (i % 2) * 0.2);
      for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(cx + k * u * 7), Math.round(cy - (k % 2) * u * 3), u * 12, u * 5);
    }
    // 遠山
    ctx.fillStyle = s.hill;
    for (let x = 0; x < W; x += u * 4) {
      const hgt = (Math.sin(x / (W * 0.08)) * 0.5 + 0.5) * H * 0.08 + H * 0.04;
      ctx.fillRect(x, this.groundTop - hgt, u * 4, hgt);
    }
    // 樹
    for (const tx of [0.18, 0.85, 0.97]) this.drawTree(W * tx, this.groundTop, H * 0.3, s.tree);
    // 草地
    ctx.fillStyle = s.grass[0];
    ctx.fillRect(0, this.groundTop, W, H - this.groundTop);
    ctx.fillStyle = s.grass[1];
    for (let x = 0; x < W; x += u * 6) ctx.fillRect(x, this.groundTop, u * 3, u * 2);
    for (let i = 0; i < 40; i++) {
      const gx = ((i * 97) % 100) / 100 * W, gy = this.groundTop + ((i * 53) % 100) / 100 * (H - this.groundTop);
      ctx.fillRect(Math.round(gx), Math.round(gy), u * 2, u);
    }
    // 底部灌木
    ctx.fillStyle = s.tree;
    for (let x = 0; x < W; x += u * 10) ctx.fillRect(x, H - u * 4 - ((x / u) % 3) * u, u * 10, u * 6);
  }

  private drawTree(x: number, groundY: number, h: number, color: string) {
    const { ctx } = this, u = this.unit;
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(Math.round(x - u * 3), Math.round(groundY - h * 0.45), u * 6, h * 0.45);
    ctx.fillStyle = color;
    pixelCircle(ctx, x, groundY - h * 0.65, h * 0.32, u * 3);
    ctx.fillStyle = shade(color, 1.2);
    pixelCircle(ctx, x - h * 0.08, groundY - h * 0.72, h * 0.18, u * 3);
  }

  private drawGate(now: number) {
    const { ctx } = this, u = this.unit, H = this.hgt;
    const shake = now - this.gateShake < 250 ? Math.round(Math.sin(now / 20) * 2) * u : 0;
    const gw = this.w * 0.07;
    const gateImg = loadImage('assets/scene/gate.png'), flagImg = loadImage('assets/scene/flag.png');
    if (gateImg && flagImg) {
      // Codex 畫的寨門與大旗（gate 256×640、flag 192×384，底部都貼齊畫布底邊）
      ctx.imageSmoothingEnabled = false;
      const bottom = H * 0.97;
      // 寨門高度跟戰場高度走；左邊三成伸出畫面外，露出的寬度約等於戰場左側的寨門區
      const gh = H * 0.52, gwi = gh * 0.4, gx = shake - gwi * 0.3;
      const fh = H * 0.46, fw = fh / 2;
      const fx = gx + gwi * 0.45, fy = bottom - gh * 0.55 - fh;
      const wave = Math.round(Math.sin(now / 300) * u);
      const banner = this.battle.setup.collection?.banner;
      ctx.save();
      if (banner) ctx.filter='sepia(1) saturate(4) drop-shadow(0 0 4px gold)';
      ctx.drawImage(flagImg, Math.round(fx), Math.round(fy + wave), Math.round(fw), Math.round(fh));
      ctx.restore();
      // 旗面空白區：x 32～174、y 60～112（以 192×384 計）
      const k = fw / 192;
      ctx.fillStyle = '#8f1d14';
      ctx.font = `bold ${Math.max(9, Math.round(52 * k * 0.62))}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(banner ? '金城不破' : '替天行道', fx + 103 * k, fy + wave + 86 * k);
      ctx.textAlign = 'left';
      ctx.drawImage(gateImg, Math.round(gx), Math.round(bottom - gh), Math.round(gwi), Math.round(gh));
      return;
    }
    // 木柵寨牆
    for (let i = 0; i < 4; i++) {
      const x = shake + i * (gw / 4);
      ctx.fillStyle = i % 2 ? '#7a4e2a' : '#8d5d33';
      ctx.fillRect(Math.round(x), Math.round(this.groundTop - H * 0.18), Math.round(gw / 4) - u, Math.round(H * 0.62));
      ctx.fillStyle = '#5b3a1e';
      ctx.fillRect(Math.round(x), Math.round(this.groundTop - H * 0.18), Math.round(gw / 4) - u, u * 2);
    }
    // 旗幟「替天行道」
    const fx = shake + gw * 0.55;
    ctx.fillStyle = '#4a2f18';
    ctx.fillRect(Math.round(fx), Math.round(this.groundTop - H * 0.42), u * 2, Math.round(H * 0.26));
    ctx.fillStyle = '#c0392b';
    const wave = Math.round(Math.sin(now / 300) * u);
    ctx.fillRect(Math.round(fx + u * 2), Math.round(this.groundTop - H * 0.42 + wave), Math.round(gw * 0.5), Math.round(H * 0.16));
    ctx.fillStyle = '#ffe08a';
    ctx.font = `bold ${Math.max(9, Math.round(H * 0.032))}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tx = fx + u * 2 + gw * 0.25;
    ['替天', '行道'].forEach((t, i) => ctx.fillText(t, tx, this.groundTop - H * 0.37 + wave + i * H * 0.055));
    ctx.textAlign = 'left';
  }

  /** 審判波：背景要有緊張感。 */
  private get judgment() { return !!this.battle.setup.judgment; }

  /** 審判波天空：壓暗泛血紅（只蓋地平線以上，地面維持清楚），飄幾點火星。 */
  private drawJudgmentSky(now: number) {
    const { ctx, w } = this, H = this.hgt, top = this.groundTop;
    ctx.save();
    const g = ctx.createLinearGradient(0, 0, 0, top);
    g.addColorStop(0, 'rgba(60, 0, 0, .62)');
    g.addColorStop(0.7, 'rgba(150, 20, 10, .42)');
    g.addColorStop(1, 'rgba(200, 60, 20, .28)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, top);
    // 地面也稍微壓暗
    ctx.fillStyle = 'rgba(40, 0, 0, .16)';
    ctx.fillRect(0, top, w, H - top);
    // 火星：慢慢往上飄、一閃一閃（固定種子，不用存狀態）
    const u = this.unit, t = now / 1000;
    if (!this.calm) {
      for (let i = 0; i < 26; i++) {
        const sp = 0.04 + ((i * 37) % 10) / 160;
        const fx = (((i * 0.6180339) % 1) * w + Math.sin(t * 0.7 + i) * u * 6 + w) % w;
        const fy = H - ((t * sp + i / 26) % 1) * H;
        const a = 0.35 + 0.35 * Math.sin(t * 5 + i * 1.7);
        ctx.fillStyle = `rgba(255, ${140 + (i % 4) * 25}, 40, ${a.toFixed(2)})`;
        ctx.fillRect(Math.round(fx), Math.round(fy), u, u);
      }
    }
    ctx.restore();
  }

  /** 審判波四周：一明一暗的紅色暗角，像心跳。 */
  private drawJudgmentEdge(now: number) {
    const { ctx, w } = this, H = this.hgt;
    const beat = this.calm ? 0.5 : 0.5 + 0.5 * Math.pow(Math.max(0, Math.sin(now / 1000 * Math.PI * 1.1)), 6);
    ctx.save();
    const g = ctx.createRadialGradient(w / 2, H * 0.55, Math.min(w, H) * 0.35, w / 2, H * 0.55, Math.max(w, H) * 0.75);
    g.addColorStop(0, 'rgba(120, 0, 0, 0)');
    g.addColorStop(1, `rgba(140, 0, 0, ${(0.35 + 0.25 * beat).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, H);
    ctx.restore();
  }

  private drawChapterAir(now: number) {
    if (this.calm || this.quality.level === 2) return;
    const { ctx, w, hgt, background } = this;
    const t = now / 1000;
    ctx.save();
    ctx.scale(w / 900, hgt / 600);
    for (let i = 0; i < 18 * this.quality.particles; i++) {
      const phase = (i * .618 + t * (.075 + i % 4 * .012)) % 1;
      const x = (i * 347 + 130 * phase) % 900;
      ctx.globalAlpha = .68 * Math.sin(Math.PI * phase);
      if (background === 'jingyang') {
        ctx.save();
        ctx.translate(x + 23 * Math.sin(t + i), phase * 530);
        ctx.rotate(t * 2 + i);
        ctx.fillStyle = i % 2 ? '#c84313' : '#ffad30';
        ctx.fillRect(-4, -2, 8, 4);
        ctx.fillRect(-2, -4, 3, 8);
        ctx.restore();
      } else if (background === 'zhujiazhuang') {
        ctx.fillStyle = '#ffe39b';
        ctx.fillRect(x, 360 - phase * 260, 4, 4);
      } else if (background === 'plain') {
        ctx.fillStyle = '#fff1bc';
        ctx.fillRect(phase * 950 - 50, 363 + i * 53 % 213, 16 + i % 5 * 8, 2);
      } else if (background === 'liangshan') {
        ctx.fillStyle = '#fff';
        ctx.fillRect(110 + x * .56, 299 + i * 17 % 49, 6 + i % 5 * 3, 2);
      }
    }
    ctx.restore();
  }

  private finishing(now: number) {
    const shot = this.finish;
    return !!shot && (shot.impact === null || now < shot.impact + shot.duration);
  }

  /** 特寫只調整繪圖時鐘，命中之前照正常速度播放，拉回時恢復原速。 */
  private sceneTime(now: number) {
    const shot = this.finish;
    if (!shot || shot.impact === null) return now;
    const life = shot.target.boss ? 900 : 450;
    const t = Math.min(1, Math.max(0, (now - shot.impact) / shot.duration));
    return now - (shot.duration - life) * t * (2 - t);
  }

  private focusFinish(now: number) {
    const shot = this.finish;
    if (!shot) return;
    const smooth = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    const age = shot.impact === null ? 0 : (now - shot.impact) / shot.duration;
    const amount = smooth((now - shot.start) / 240) * (1 - smooth((age - 0.55) / 0.45));
    const e = shot.target;
    const zoom = 1 + (e.boss ? 0.58 : 0.42) * amount;
    // 平移範圍限於放大後多出的空間，靠近畫布邊緣也不會露出空白。
    const offset = (point: number, extent: number) =>
      -Math.max(0, Math.min(extent, extent / 2 + (point - extent / 2) * 2)) * (zoom - 1);
    this.ctx.translate(offset(this.sxOf(e), this.w), offset(this.syOf(e) - this.sizeOf(e) * 0.45, this.hgt));
    this.ctx.scale(zoom, zoom);
  }

  private draw(realNow: number) {
    const now = this.sceneTime(realNow);
    const closeUp = this.finishing(realNow);
    const { ctx } = this;
    // 整個畫面不晃動（老師覺得亂）：打擊感靠閃光、火花、擊退和頓幀
    ctx.save();
    if (closeUp) this.focusFinish(realNow);
    this.drawScene(now);
    this.drawChapterAir(now);
    if (this.judgment) this.drawJudgmentSky(now);
    this.drawGate(now);
    if(this.captain?.complete && this.captain.naturalWidth){
      const size=Math.round(Math.min(this.hgt*.19,this.w*.085));
      ctx.save();
      ctx.imageSmoothingEnabled=true;
      ctx.drawImage(this.captain,2,Math.round(this.hgt*.61-size),size,Math.round(size*26/24));
      ctx.restore();
    }
    if (this.deploy) this.drawDeployZone();
    this.updateSpread();
    const b = this.battle;
    if (!b.done && b.incidentLeft) {
      const height = this.hgt;
      ctx.save();
      if (b.incident === 'fire') {
        const x = this.px(b.fireX - 15), w = this.px(b.fireX + 15) - x;
        ctx.fillStyle = '#f654204d';
        ctx.fillRect(x, height * .35, w, height * .52);
        for (let i = 0; i < 26; i++) {
          const p = x + (i % 13) * w / 13, y = height * (i < 13 ? .83 : .56);
          const size = height * (.045 + .018 * Math.sin(i * 23 + (this.calm ? 0 : now / 100)));
          ctx.fillStyle = '#dd4418';
          ctx.fillRect(p, y - size, w / 16, size);
          ctx.fillStyle = '#ffda4c';
          ctx.fillRect(p + w / 60, y - size * .6, w / 32, size * .6);
        }
      } else if (b.incident === 'fog') {
        ctx.fillStyle = '#e2f6ff77';
        ctx.fillRect(0,0,this.w,height);
        ctx.fillStyle = '#ffffff66';
        for (let i = 0; i < 18; i++) ctx.fillRect(this.w * (((i * .37 + (this.calm ? 0 : now / 8500)) % 1.4) - .4), height * (.23 + i * .04), this.w * .4, height * .024);
      }
      ctx.restore();
    }
    this.drawShadows(now);
    this.drawArrivals(now);
    this.drawPromotions(now);
    const labels: (() => void)[] = [];
    const all: { y: number; draw: () => void }[] = [];
    for (const e of this.battle.enemies) {
      if (this.enemyVisible(e, now)) all.push({ y: this.syOf(e), draw: () => this.drawEnemy(e, now, labels) });
    }
    for (const h of this.battle.heroes) all.push({ y: this.syOf(h), draw: () => this.drawHero(h, now, labels) });
    all.sort((a, b) => a.y - b.y).forEach((d) => d.draw());
    for (const label of labels) label();
    this.preloadFx();
    this.drawFx(now);
    this.drawSkillFxAll(now);
    this.drawWeather(now);
    if (this.quality.level === 0) this.drawGrade();
    if (this.judgment) this.drawJudgmentEdge(now);
    if (!closeUp) this.drawInfo();


    // 飄字：傷害數字先彈大再縮回，往上飄
    this.floaters = this.floaters.filter((f) => now - f.born < 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    for (const f of this.floaters) {
      const t = (now - f.born) / 900;
      const pop = !f.dmg ? 1 : t < 0.08 ? 0.5 + (t / 0.08) * 0.9 : t < 0.2 ? 1.4 - ((t - 0.08) / 0.12) * 0.4 : 1;
      ctx.globalAlpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      const fs = Math.round((f.big ? (f.dmg ? 22 : 16) : 14) * pop);
      ctx.font = `900 ${fs}px ${SANS}`;
      // 傷害數字：從挨打者頭頂血條的位置跳出來（單位已倒下就用最後的位置）
      const head = f.uid !== undefined ? this.headTop(f.uid) : null;
      if (head) { f.x = head.gx; f.y = head.gy; }
      const x = f.x < 0 ? this.w * 0.12 : (head ? head.x : this.px(f.x)) + (f.jx ?? 0);
      const lift = (f.slot ?? 0) * fs * 0.85; // 同一目標的第二、三個數字往上一層
      const y = head ? head.y - lift - Math.min(t, 0.5) * 40 : f.uid !== undefined ? this.py(f.y) - this.unit * 14 - Math.min(t, 0.5) * 40 : this.py(f.y) - this.unit * 14 - (f.dmg ? Math.min(t, 0.5) * 36 : t * 20);
      ctx.strokeStyle = '#1b1208';
      ctx.lineWidth = f.big ? 4 : 3;
      ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.restore();

    if (closeUp) return;
    this.drawBanners(realNow);
    const bossH = this.drawBossBar();
    const banner = this.preview ?? this.bossBanner;
    if (banner) {
      const f = this.tf;
      ctx.font = `bold ${Math.round(13 * f)}px ${SANS}`;
      const tw = ctx.measureText(banner).width + 20 * f;
      const by = (bossH || this.topInset) + 8;
      ctx.fillStyle = 'rgba(30,18,8,.8)';
      ctx.fillRect(this.w - tw - 8, by, tw, 24 * f);
      ctx.fillStyle = '#ffe08a';
      ctx.textBaseline = 'middle';
      ctx.fillText(banner, this.w - tw - 8 + 10 * f, by + 12 * f);
    }
    if(this.show.playing) this.show.draw(ctx,this.w,this.hgt,this.battle.setup.collection?.wearing[this.show.id],this.quality.particles);
  }

  /**
   * 傷害數字不擠成一團：
   * 1. 同一個目標 0.35 秒內的一般傷害合併成一個數字（往上加，數字再彈一下）；爆擊另外跳。
   * 2. 同一目標同時最多 3 個數字，新的往上一層、左右交錯。
   * 3. 全場最多 28 個傷害數字，太多時先拿掉最舊的。
   */
  private addDamageNumber(uid: number, gx: number, gy: number, size: number, dmg: number, crit: boolean, heavy: boolean, heroSide: boolean, now: number) {
    const mine = this.floaters.filter((f) => f.dmg && f.uid === uid && now - f.born < 900);
    if (!crit) {
      const recent = mine.find((f) => f.sum !== undefined && now - f.born < 350);
      if (recent) {
        recent.sum! += dmg;
        recent.text = String(Math.round(recent.sum!));
        recent.big = recent.big || heavy || recent.sum! >= 30;
        recent.born = now - 40; // 重新彈一下，但不從最小開始
        return;
      }
    }
    if (mine.length >= 3) this.floaters.splice(this.floaters.indexOf(mine[0]), 1);
    const used = new Set(this.floaters.filter((f) => f.dmg && f.uid === uid).map((f) => f.slot ?? 0));
    let slot = 0;
    while (used.has(slot)) slot++;
    const side = slot % 2 ? 1 : -1;
    this.floaters.push({
      x: gx, y: gy, uid, slot, sum: crit ? undefined : dmg,
      jx: slot === 0 ? (Math.random() - 0.5) * size * 0.15 : side * size * (0.18 + 0.06 * slot),
      text: crit ? `${Math.round(dmg)}!` : String(Math.round(dmg)),
      color: heroSide ? (crit ? '#ffd23f' : '#ffffff') : '#ff6b6b', born: now, big: heavy || crit, dmg: true,
    });
    const all = this.floaters.filter((f) => f.dmg);
    if (all.length > 28) this.floaters.splice(this.floaters.indexOf(all[0]), 1);
  }

  /** 單位頭頂（血條）的位置：螢幕座標＋戰場座標。 */
  private headTop(uid: number) {
    const h = this.battle.heroes.find((x) => x.uid === uid);
    const e = h ? null : this.battle.enemies.find((x) => x.uid === uid);
    const unit = h ?? e;
    if (!unit) return null;
    const size = this.sizeOf(unit);
    const art = h ? loadImage(h.heroId ? heroArt(h.heroId) : `assets/soldiers/${h.faction}.png`) : loadImage(enemyArt(e!.def.id));
    const foot = this.syOf(unit);
    // 魔王的血條在畫面上方，數字就從魔王頭頂跳
    return { x: this.sxOf(unit), y: foot - size * (1 - artTop(art)) - this.unit * 2, gx: unit.x, gy: unit.y };
  }

  /** 魔王血條：畫面上方一長條（名字＋血量＋被打掉的白色殘影）。回傳占用的高度（沒有魔王就是 0）。 */
  private bossTrail = 1;
  private bossShown = -1;
  private drawBossBar(): number {
    // 魔王優先；沒有魔王時顯示中頭目
    const alive = this.battle.enemies.filter((e) => e.boss && e.alive);
    const boss = alive.find((e) => !e.boss!.mid) ?? alive[0];
    if (!boss) { this.bossTrail = 1; return 0; }
    const mid = !!boss.boss!.mid;
    if (this.bossShown !== boss.uid) { this.bossShown = boss.uid; this.bossTrail = boss.hp / boss.maxHp; }
    const { ctx } = this, u = this.unit;
    const r = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
    this.bossTrail = this.bossTrail < r ? r : this.bossTrail + (r - this.bossTrail) * 0.06;
    const bw = Math.min(this.w * 0.62, 760), bh = Math.max(14, Math.round(u * 4.5));
    const bx = Math.round((this.w - bw) / 2), by = 30 + this.topInset;
    ctx.save();
    if (this.entrance?.uid === boss.uid) ctx.globalAlpha *= this.entrance.progress;
    // 名字
    ctx.font = `900 ${Math.round(16 * this.tf)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1b1208';
    ctx.lineWidth = 4;
    const name = `${mid ? '頭目' : boss===this.battle.enraged?'狂暴':'魔王'}・${boss.def.name}`;
    ctx.strokeText(name, this.w / 2, by - 3);
    ctx.fillStyle = '#ffd0c8';
    ctx.fillText(name, this.w / 2, by - 3);
    // 外框＋底
    ctx.fillStyle = '#1b1208';
    ctx.fillRect(bx - 4, by - 4, bw + 8, bh + 8);
    ctx.fillStyle = '#e0a800';
    ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    ctx.fillStyle = '#2a1a10';
    ctx.fillRect(bx, by, bw, bh);
    // 被打掉的殘影（淡黃）→ 目前血量（紅）
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(bx, by, Math.round(bw * this.bossTrail), bh);
    const g = ctx.createLinearGradient(0, by, 0, by + bh);
    g.addColorStop(0, '#ff7a5a');
    g.addColorStop(0.5, '#e8432f');
    g.addColorStop(1, '#a3261a');
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, Math.round(bw * r), bh);
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.fillRect(bx, by, Math.round(bw * r), Math.max(2, Math.round(bh * 0.22)));
    // 血量數字
    ctx.font = `900 ${Math.max(11, bh - 3)}px ${SANS}`;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    const hpText = `${Math.ceil(boss.hp)} / ${Math.round(boss.maxHp)}`;
    ctx.strokeText(hpText, this.w / 2, by + bh / 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hpText, this.w / 2, by + bh / 2 + 1);
    ctx.restore();
    return by + bh + 4;
  }

  /** 天氣特效：晴微暖光、陰天灰暗、雨絲斜落、雪花飄落（像素方塊，不擋操作）。 */
  /** 開戰卷軸橫幅＋擊破頭目的金光橫幅。 */
  private drawPromotions(now:number){
    const ctx=this.ctx;
    for(const [uid,start] of this.promotions){
      const hero=this.battle.heroes.find(h=>h.uid===uid&&h.alive);
      if(!hero||this.battle.done){this.promotions.delete(uid);continue}
      if(start<0)this.promotions.set(uid,now);
      const t=start<0?0:(now-start)/1350;
      if(t>=1){this.promotions.delete(uid);continue}
      const hot=hero.star>=3, size=this.sizeOf(hero), x=this.sxOf(hero), y=this.syOf(hero);
      const pixel=Math.max(2,Math.round(size/24));
      ctx.save();
      ctx.globalAlpha=Math.min(1,t*10,(1-t)*3);
      const glow=ctx.createRadialGradient(x,y-size*.47,0,x,y-size*.47,size*.8);
      glow.addColorStop(0,'#fff8ba');
      glow.addColorStop(.55,hot?'#ff6514c9':'#ffce45bf');
      glow.addColorStop(1,hot?'#ff371000':'#ffcf2900');
      ctx.fillStyle=glow;
      ctx.fillRect(x-size,y-size*1.4,size*2,size*1.8);
      for(let i=0;i<22;i++){
        const phase=(i*.618+t*1.8)%1;
        const dx=((i*13)%23-11)*pixel;
        const px=Math.round(x+dx+Math.sin(i+t*16)*pixel);
        const py=Math.round(y-size*phase*(1.1+Math.abs(dx)/size));
        ctx.fillStyle=hot?(phase<.55?'#ff5a19':'#ffd140'):'#ffe660';
        ctx.fillRect(px,py,pixel,hot?pixel*(5-3*phase):pixel);
        ctx.fillStyle='#fff9c9';
        ctx.fillRect(px,py+pixel,pixel,pixel);
        if(!hot)ctx.fillRect(px-pixel,py,pixel*3,pixel);
      }
      ctx.restore();
    }
  }

  private drawArrivals(now: number) {
    if (this.calm || !this.arrivals.size) return;
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = '#ffe099';
    ctx.fillStyle = '#fff1bb';
    for (const [uid, born] of this.arrivals) {
      const age = (now - born) / 720;
      const hero = this.battle.heroes.find((unit) => unit.uid === uid && unit.alive);
      if (!hero || age >= 1) {
        this.arrivals.delete(uid);
        continue;
      }
      const x = this.sxOf(hero), y = this.syOf(hero);
      const radius = this.unit * (9 + age * 12);
      ctx.globalAlpha = (1 - age) * .8;
      ctx.lineWidth = Math.max(1, this.unit);
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * .3, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const dx = Math.cos(i * Math.PI / 3) * radius;
        ctx.fillRect(x + dx, y - this.unit * (5 + 18 * age + i % 3 * 3), 2, 3);
      }
    }
    ctx.restore();
  }

  private get finaleDuration() {
    return this.battle.endReason === 'cleared' && this.battle.gateHp > 0 ? 1550 : 650;
  }

  private drawBanners(now: number) {
    if (this.finaleAt !== null && this.finaleDuration > 650) {
      const age = now - this.finaleAt;
      const defeatedBoss = this.killBanner;
      if (defeatedBoss && age < 650) {
        this.scrollBanner(age, 650, defeatedBoss.text, defeatedBoss.mid ? '頭目敗退' : '魔王伏誅！', '#6b4a00');
      } else {
        const delay = defeatedBoss ? 650 : 0;
        const flawless = this.battle.breaches === 0;
        this.scrollBanner(age - delay, this.finaleDuration - delay, flawless ? '無損守城' : '守住梁山',
          `城防 ${this.battle.gateHp} / ${this.battle.gateMax}`, '#244950');
      }
      return;
    }
    if (this.intro && !this.deploy) {
      if (!this.introAt) this.introAt = now;
      const t = now - this.introAt;
      if (t > 2000) this.intro = null;
      else {
        const col = this.intro.tone === 'boss' ? '#7a0a0a' : this.intro.tone === 'judge' ? '#3f1a5c' : '#4a1d0c';
        this.scrollBanner(t, 2000, this.intro.title, this.intro.sub, col);
      }
    }
    const kb = this.killBanner;
    if (kb) {
      const t = now - kb.at;
      if (t > 1800) this.killBanner = null;
      else {
        // 擊破瞬間：整個畫面閃一下金光
        if (t < 260) {
          const { ctx } = this;
          ctx.save();
          ctx.globalAlpha = (1 - t / 260) * (kb.mid ? 0.35 : 0.6);
          ctx.fillStyle = '#fff1b8';
          ctx.fillRect(-20, -20, this.w + 40, this.hgt + 40);
          ctx.restore();
        }
        this.scrollBanner(t, 1800, kb.text, kb.mid ? '頭目敗退' : '魔王伏誅！', '#6b4a00');
      }
    }
  }

  /** 一條從中間往兩邊展開的卷軸橫幅：大標＋小字，最後淡出。 */
  private scrollBanner(t: number, life: number, title: string, sub: string, color: string) {
    const { ctx, w } = this, H = this.hgt;
    const open = this.calm ? 1 : Math.min(1, t / 280), ease = 1 - (1 - open) ** 3;
    const fade = t > life - 350 ? Math.max(0, (life - t) / 350) : 1;
    const bh = Math.max(70, Math.min(110, H * 0.16)), bw = w * 0.92 * ease;
    const cx = w / 2, cy = H * 0.42;
    ctx.save();
    ctx.globalAlpha = fade;
    // 底色帶＋上下金邊
    const g = ctx.createLinearGradient(0, cy - bh / 2, 0, cy + bh / 2);
    g.addColorStop(0, color); g.addColorStop(0.5, '#1b0c06'); g.addColorStop(1, color);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(cx - bw / 2, cy - bh / 2 + 6, bw, bh);
    ctx.fillStyle = g;
    ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
    ctx.fillStyle = '#e9b949';
    ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, 4);
    ctx.fillRect(cx - bw / 2, cy + bh / 2 - 4, bw, 4);
    // 兩端的卷軸軸頭
    for (const sgn of [-1, 1]) {
      const x = cx + sgn * bw / 2;
      ctx.fillStyle = '#5a2c10';
      ctx.fillRect(x - 7, cy - bh / 2 - 10, 14, bh + 20);
      ctx.fillStyle = '#e9b949';
      ctx.fillRect(x - 9, cy - bh / 2 - 14, 18, 6);
      ctx.fillRect(x - 9, cy + bh / 2 + 8, 18, 6);
    }
    if (open >= 1) {
      const pop = !this.calm && t < 420 ? 1 + 0.25 * (1 - (t - 280) / 140) : 1;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.font = `900 ${Math.round(bh * 0.42 * Math.max(1, pop))}px ${SERIF}`;
      ctx.strokeStyle = '#1b0c06';
      ctx.lineWidth = 6;
      ctx.strokeText(title, cx, cy - bh * 0.1);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(title, cx, cy - bh * 0.1);
      ctx.font = `700 ${Math.round(bh * 0.2)}px ${SERIF}`;
      ctx.lineWidth = 4;
      ctx.strokeText(sub, cx, cy + bh * 0.3);
      ctx.fillStyle = '#fff6dc';
      ctx.fillText(sub, cx, cy + bh * 0.3);
    }
    ctx.restore();
  }

  /** 調色＋暗角：依天氣給整個戰場一層色調，四周壓暗，視線集中在中間。 */
  private drawGrade() {
    const { ctx, w } = this, H = this.hgt;
    const tone: Record<string, [string, number]> = {
      sunny: ['255,236,190', 0.03], cloudy: ['150,165,185', 0.05], rain: ['110,140,185', 0.07], snow: ['200,220,245', 0.05],
    };
    const [rgb, a] = tone[this.battle.weather ?? ''] ?? ['255,200,150', 0.04];
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = `rgba(${rgb},${a * 3})`;
    ctx.fillRect(-20, -20, w + 40, H + 40);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(${rgb},${a})`;
    ctx.fillRect(-20, -20, w + 40, H + 40);
    // 暗角：中間透明，四角壓暗
    const r = Math.hypot(w, H) / 2;
    const g = ctx.createRadialGradient(w / 2, H * 0.55, r * 0.45, w / 2, H * 0.55, r * 1.05);
    g.addColorStop(0, 'rgba(20,8,4,0)');
    g.addColorStop(1, 'rgba(20,8,4,0.12)'); // 明亮版：四角只稍微收一點
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, w + 40, H + 40);
    ctx.restore();
  }

  private drawWeather(now: number) {
    const wx = this.battle.weather;
    if (!wx) return;
    const { ctx, w } = this, H = this.hgt, t = now / 1000;
    const density = (this.calm ? .3 : 1) * this.quality.particles;
    // 固定的偽隨機種子，粒子位置每格畫面都能算出來，不用存狀態
    const rnd = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    ctx.save();
    if (wx === 'sunny') {
      // 晴天：整體再亮一點；陽光不照進戰場（不畫光束、光暈、地面閃光）
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = 'rgba(255,248,225,0.12)';
      ctx.fillRect(0, 0, w, H);
      ctx.globalCompositeOperation = 'source-over';
    } else if (wx === 'cloudy') {
      ctx.fillStyle = 'rgba(90,100,120,0.08)';
      ctx.fillRect(0, 0, w, H);
    } else if (wx === 'rain') {
      ctx.fillStyle = 'rgba(70,90,120,0.1)';
      ctx.fillRect(0, 0, w, H);
      const n = Math.round((w / 10) * density);
      const len = Math.max(10, this.unit * 3.5), px = Math.max(1, Math.round(this.unit * 0.35));
      ctx.strokeStyle = 'rgba(190,215,255,0.55)';
      ctx.lineWidth = px;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const sp = 0.9 + rnd(i, 3) * 0.5;
        const y = ((rnd(i, 1) + t * sp * 1.6) % 1) * (H + len) - len;
        const x = ((rnd(i, 2) * (w + H * 0.3)) - y * 0.3 + w) % (w + 40) - 20;
        ctx.moveTo(Math.round(x), Math.round(y));
        ctx.lineTo(Math.round(x - len * 0.3), Math.round(y + len));
      }
      ctx.stroke();
    } else if (wx === 'snow') {
      ctx.fillStyle = 'rgba(225,235,255,0.14)';
      ctx.fillRect(0, 0, w, H);
      const n = Math.round((w / 14) * density);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < n; i++) {
        const size = Math.max(2, Math.round(this.unit * (0.5 + rnd(i, 4) * 0.6)));
        const y = ((rnd(i, 1) + t * (0.08 + rnd(i, 3) * 0.08)) % 1) * (H + 10) - 10;
        const x = (rnd(i, 2) * w + Math.sin(t * 1.3 + i) * this.unit * 2 + w) % w;
        ctx.fillRect(Math.round(x), Math.round(y), size, size);
      }
    }
    ctx.restore();
  }

  /** 點選角色的數值表（跟著角色走，超出畫面就往內推）。 */
  private drawInfo() {
    if (this.selected === null) return;
    const hero = this.battle.heroes.find((h) => h.uid === this.selected && h.alive);
    const foe = hero ? null : this.battle.enemies.find((e) => e.uid === this.selected && e.alive);
    const t = hero ?? foe;
    if (!t) {
      this.selected = null;
      return;
    }
    const { ctx } = this, u = this.unit;
    let title: string, sub: string, atk: number, interval: number, speed: number, range: number, color: string;
    if (hero) {
      const g = hero.heroId ? HERO_BY_ID[hero.heroId] : null;
      const job = hero.soldierJob && SOLDIER_JOBS[hero.soldierJob];
      title = g ? g.name : job ? job.name : C.soldiers[hero.faction].name;
      sub = FACTIONS[hero.faction].name + (g ? '' : `・練兵 Lv. ${this.battle.soldierLevel(hero.faction)}`);
      ({ atk, interval, speed, range } = hero);
      color = FACTIONS[hero.faction].color;
    } else {
      const e = foe!;
      title = e.def.name;
      sub = e.boss ? (e.boss.mid ? '中頭目' : '魔王') : e.def.tags.includes('elite') ? '精英敵兵' : '敵兵';
      atk = e.atk;
      interval = e.def.interval;
      speed = e.def.speed;
      range = e.def.range;
      color = '#c0392b';
    }
    const rows: [string, string, string][] = [
      ['血', `${Math.ceil(t.hp)} / ${Math.round(t.maxHp)}`, '#ff6b5a'],
      ['攻', `${+atk.toFixed(1)}（每 ${interval} 秒）`, '#ffd23f'],
      ['速', `${speed}`, '#6ad1ff'],
      ['距', hero?.soldierJob === 'spear' ? '13（近戰）' : `${+range.toFixed(1)}${range >= 10 ? '（遠程）' : '（近戰）'}`, '#ffb070'],
    ];
    if (hero?.heroId) {
      const marks = SIGILS.map((sg) => [sg, this.battle.sigil(hero, sg.id)] as const).filter(([, n]) => n > 0);
      if (marks.length) rows.push(['印', marks.map(([sg, n]) => sg.name + (n > 1 ? `×${n}` : '')).join('、'), '#e6b3ff']);
    }
    const f = this.tf;
    const stars = hero?.heroId ? '★'.repeat(hero.star) + '☆'.repeat(3 - hero.star) : '';
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `bold ${Math.round(14 * f)}px ${SANS}`;
    let w = ctx.measureText(title).width;
    ctx.font = `${Math.round(12 * f)}px ${SANS}`;
    w = Math.max(w, ctx.measureText(sub).width + (stars ? ctx.measureText(stars).width + 8 : 0));
    for (const r of rows) w = Math.max(w, 22 * f + ctx.measureText(r[1]).width);
    const pad = 9 * f, lh = 19 * f;
    const bw = Math.ceil(w + pad * 2), bh = Math.ceil(pad * 2 + (22 + 16) * f + rows.length * lh);
    const size = this.sizeOf(t);
    const ux = this.sxOf(t), uy = this.syOf(t);
    let bx = Math.round(ux + size * 0.45), by = Math.round(uy - size - bh * 0.5);
    if (bx + bw > this.w - 4) bx = Math.round(ux - size * 0.45 - bw);
    bx = Math.max(4, Math.min(this.w - bw - 4, bx));
    by = Math.max(4, Math.min(this.hgt - bh - 4, by));
    // 選取記號：頭頂小三角
    const img = hero ? loadImage(hero.heroId ? heroArt(hero.heroId) : `assets/soldiers/${hero.faction}.png`) : loadImage(enemyArt(foe!.def.id));
    const mx = Math.round(ux), my = Math.round(uy - size * (1 - artTop(img)) - Math.max(u * 6, size * 0.34) / 4 - u * 2);
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(mx - u * 2, my - u * 2);
    ctx.lineTo(mx + u * 2, my - u * 2);
    ctx.lineTo(mx, my);
    ctx.fill();
    // 底板
    ctx.fillStyle = 'rgba(22,14,8,.92)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.fillStyle = color;
    ctx.fillRect(bx, by, bw, 3);
    ctx.strokeStyle = '#c9a25a';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    let cy = by + pad + 10 * f;
    ctx.font = `bold ${Math.round(14 * f)}px ${SANS}`;
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(title, bx + pad, cy);
    cy += 18 * f;
    ctx.font = `${Math.round(12 * f)}px ${SANS}`;
    ctx.fillStyle = '#c9b48a';
    ctx.fillText(sub, bx + pad, cy);
    if (stars) {
      ctx.fillStyle = '#ffd23f';
      ctx.textAlign = 'right';
      ctx.fillText(stars, bx + bw - pad, cy);
      ctx.textAlign = 'left';
    }
    cy += 6 * f;
    ctx.fillStyle = 'rgba(201,162,90,.5)';
    ctx.fillRect(bx + pad, cy, bw - pad * 2, 1);
    cy += 4 + lh / 2;
    for (const [k, v, c] of rows) {
      ctx.font = `bold ${Math.round(12 * f)}px ${SANS}`;
      ctx.fillStyle = c;
      ctx.fillText(k, bx + pad, cy);
      ctx.font = `${Math.round(12 * f)}px ${SANS}`;
      ctx.fillStyle = '#fff7e0';
      ctx.fillText(v, bx + pad + 22 * f, cy);
      cy += lh;
    }
    ctx.restore();
  }

  /** 布陣可擺放範圍（半透明框）。 */
  private drawDeployZone() {
    const { ctx } = this, u = this.unit;
    const x0 = this.px(C.battle.deployX), x1 = this.px(C.battle.placeMaxX);
    const y0 = this.py(0) - u * 18, y1 = this.py(100) + u * 2;
    ctx.fillStyle = 'rgba(255,224,138,.14)';
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = 'rgba(255,224,138,.8)';
    ctx.lineWidth = u;
    ctx.setLineDash([u * 3, u * 2]);
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.beginPath();
    ctx.moveTo(x0, this.py(50));
    ctx.lineTo(x1, this.py(50));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 用相對座標保存上一幀的站位，視窗縮放時可以直接換算。
  private displayed = new Map<number, { x: number; y: number; lane: number }>();
  /** 布陣結束時畫布會重建，同一場戰鬥從原來的落腳點出發。 */
  inheritFormation(previous: BattleView) {
    if (this.battle !== previous.battle) return;
    this.displayed = new Map(previous.displayed);
    this.layoutTime = previous.layoutTime;
    this.formationScale = previous.formationScale;
  }
  private layoutTime = 0;
  private layoutWidth = 0;
  private layoutHeight = 0;
  private sxOf(u: { uid: number; x: number }) {
    const p = this.displayed.get(u.uid);
    return p ? p.x * this.w : this.px(u.x);
  }
  private syOf(u: { uid: number; y: number }) {
    const p = this.displayed.get(u.uid);
    return p ? p.y * this.hgt : this.py(u.y);
  }

  /** 每列各自分配橫向空間。上下列靠近，讓相同橫向位置的兩個角色略為重疊。 */
  private updateSpread() {
    type Unit = HeroUnit | EnemyUnit;
    const width = this.w, height = this.hgt;
    if (!width || !height) return;
    const heroes = this.battle.heroes.filter(h => h.alive);
    const enemies = this.battle.enemies.filter(e => e.alive);
    // 兩批敵人間的清場空檔，沿用上一幀的位置與大小。
    if (!enemies.length && this.battle.enemies.length && width === this.layoutWidth && height === this.layoutHeight
      && heroes.every(h => this.displayed.has(h.uid))) {
      this.layoutTime = this.battle.time;
      return;
    }
    this.layoutWidth = width;
    this.layoutHeight = height;
    const boss = enemies.find(e => e.boss);
    const prep = this.battle.time === 0 && !!this.deploy;
    const left = prep ? this.px(C.battle.deployX) : width * 0.025;
    const right = prep ? this.px(C.battle.placeMaxX) : width - left;
    const bodyWidth = (u: Unit) => this.sizeOf(u, 1) * ('def' in u ? 0.94 : u.heroId ? 1 : 0.73);
    const span = (units: Unit[]) => units.reduce((sum, u) => sum + bodyWidth(u), 0);
    const visualLanes = new Map<number, number>();
    const slotX = new Map<number, number>();
    const spreadMelee = (units: Unit[], direction: number) => {
      // 靠近時就分排。先延續原站位，只有人數差超過一人才從後方補到較空的一排。
      const melee = units.filter(u => 'def' in u ? !u.boss && u.def.range < 10 : u.range < 10)
        .sort((a, b) => direction * (a.x - b.x) || a.uid - b.uid);
      for (let i = 0; i < melee.length;) {
        const start = i++;
        while (i < melee.length) {
          const a = melee[i - 1], b = melee[i];
          const gap = Math.abs(this.px(a.x) - this.px(b.x));
          if (gap > Math.max(this.px(C.battle.meleeGap) - this.px(0), (bodyWidth(a) + bodyWidth(b)) / 2)) break;
          i++;
        }
        if (i === start + 1) continue;
        const group = melee.slice(start, i);
        const positions = group.map(u => u.x);
        // 速度略快的近戰追上同伴時，沿用畫面上的前後順序，避免兩人反覆互穿。
        group.sort((a, b) => direction * (this.sxOf(a) - this.sxOf(b)) || a.uid - b.uid);
        const limit = Math.ceil(group.length / 2);
        let upper = 0, lower = 0;
        for (const [index, u] of group.entries()) {
          slotX.set(u.uid, positions[index]);
          const preferred = this.displayed.get(u.uid)?.lane ?? laneOf(u.y);
          const lane = upper >= limit ? LANES[1] : lower >= limit ? LANES[0] : preferred;
          visualLanes.set(u.uid, lane);
          if (lane === LANES[0]) upper++;
          else lower++;
        }
      }
    };
    if (!prep && enemies.length) {
      spreadMelee(heroes, -1);
      spreadMelee(enemies, 1);
    }
    const displayLane = (u: Unit) => visualLanes.get(u.uid) ?? laneOf(u.y);
    const targetX = (u: Unit) => slotX.get(u.uid) ?? u.x;
    const rows = LANES.map(lane => {
      const allies = heroes.filter(h => displayLane(h) === lane).sort((a, b) => targetX(b) - targetX(a) || this.sxOf(b) - this.sxOf(a) || a.uid - b.uid);
      const foes = enemies.filter(e => !e.boss && displayLane(e) === lane).sort((a, b) => targetX(a) - targetX(b) || this.sxOf(a) - this.sxOf(b) || a.uid - b.uid);
      const split = boss ? foes.filter(e => targetX(e) < boss.x || targetX(e) === boss.x && e.uid < boss.uid).length : foes.length;
      return { allies, before: foes.slice(0, split), after: foes.slice(split) };
    });
    const frontSpace = Math.max(...rows.map(r => span(r.allies) + span(r.before)));
    const backSpace = Math.max(...rows.map(r => span(r.after)));
    const bossSpace = boss ? this.sizeOf(boss, 1) * 1.04 : 0;
    const scale = Math.min(1, (right - left) / Math.max(1, frontSpace + bossSpace + backSpace));
    this.formationScale = scale;
    const bossLeft = boss ? Math.min(right - (bossSpace + backSpace) * scale,
      Math.max(left + frontSpace * scale, this.px(boss.x) - bossSpace * scale / 2)) : right;

    const elapsed = Math.max(0, Math.min(0.08, this.battle.time - this.layoutTime));
    this.layoutTime = this.battle.time;
    const ease = 1 - Math.exp(-12 * elapsed);
    const rowGap = Math.min(height * 0.105, this.unit * 10 * scale);
    const rowY = (u: Unit) => {
      const y = prep ? laneOf(u.y) : visualLanes.get(u.uid) ?? Math.max(LANES[0], Math.min(LANES[1], u.y));
      return this.py(50) + (y - 50) / (LANES[1] - LANES[0]) * rowGap;
    };
    const place = (u: Unit, x: number, y: number) => {
      const prev = this.displayed.get(u.uid);
      // 排完隊才移動，任何邊界、換列和補位都不能繞過最後的速度限制。
      if (prev && !prep && this.entrance?.uid !== u.uid) {
        const dx = x - prev.x * width, dy = y - prev.y * height;
        const distance = Math.hypot(dx, dy);
        const step = width * Math.min(0.025, elapsed * 0.4);
        const fraction = distance <= step && distance < 0.5 ? 1 : Math.min(ease, step / distance);
        x = prev.x * width + dx * fraction;
        y = prev.y * height + dy * fraction;
      }
      this.displayed.set(u.uid, { x: x / width, y: y / height, lane: displayLane(u) });
    };
    const arrange = (units: Unit[], direction: number, start: number, end: number) => {
      let remaining = span(units) * scale;
      let edge = start * direction;
      let entryEdge = start;
      for (const unit of units) {
        const space = bodyWidth(unit) * scale;
        const desired = this.px(targetX(unit));
        const preferred = direction * desired - space / 2;
        edge = Math.max(edge, Math.min(preferred, end * direction - remaining));
        let x = direction * (edge + space / 2);
        // 援軍從隊尾走進畫面，前一名還沒走開時不在他身上生成。
        if (direction === 1 && !this.displayed.has(unit.uid) && unit.x >= C.battle.spawnX - 1) {
          x = Math.max(x, entryEdge + space / 2);
        }
        place(unit, x, rowY(unit));
        entryEdge = this.sxOf(unit) + space / 2;
        edge += space;
        remaining -= space;
      }
    };
    // 同一處的兩排共用前線，避免其中一排只有敵兵時，整排突然往左補空位。
    const front = Math.max(left, ...heroes.map(h => this.px(h.x)));
    const rear = Math.min(bossLeft, ...enemies.map(e => this.px(e.x)));
    const sharedLine = Math.min(bossLeft - Math.max(...rows.map(r => span(r.before))) * scale,
      Math.max(left + Math.max(...rows.map(r => span(r.allies))) * scale, (front + rear) / 2));
    for (const { allies, before, after } of rows) {
      const shared = visualLanes.has(allies[0]?.uid) || visualLanes.has(before[0]?.uid);
      const midpoint = shared ? sharedLine :
        ((allies.length ? this.px(allies[0].x) : left) + (before.length ? this.px(before[0].x) : bossLeft)) / 2;
      const line = prep ? right : Math.min(bossLeft - span(before) * scale,
        Math.max(left + span(allies) * scale, midpoint));
      arrange(allies, -1, line, left);
      arrange(before, 1, line, bossLeft);
      arrange(after, 1, bossLeft + bossSpace * scale, right);
    }
    if (boss) {
      const end = bossLeft + bossSpace * scale / 2;
      const entry = this.entrance;
      const start = width + bossSpace * scale / 2;
      const x = entry?.uid === boss.uid ? end + (start - end) * (1 - entry.progress) ** 1.5 : end;
      place(boss, x, height * 0.84);
    }
    // 倒下的角色與特效沿用最後站位，直到模擬移除該單位。
    const present = new Set([...this.battle.heroes, ...this.battle.enemies].map(u => u.uid));
    for (const uid of this.displayed.keys()) if (!present.has(uid)) this.displayed.delete(uid);
  }

  /** 腳下的影子：先全部畫完再畫角色，影子不會蓋到別人身上。跳起、前衝時影子跟著縮小變淡。 */
  /** 每個單位這一幀實際畫在哪裡（地面位置、大小、用的圖），給影子對準腳底用。 */
  private feet = new Map<number, { x: number; y: number; size: number; lift: number; art: HTMLImageElement | null; flipped: boolean; alpha: number }>();
  /** 圖裡腳的位置（離底部多少、左右偏多少，都是佔圖寬的比例）：每張圖量一次。 */
  private footCache = new WeakMap<HTMLImageElement, { b: number; cx: number }>();
  private footOf(img: HTMLImageElement | null) {
    const dflt = { b: 0.078, cx: 0 };
    if (!img || !img.complete || !img.naturalWidth) return dflt;
    const hit = this.footCache.get(img);
    if (hit) return hit;
    let res = dflt;
    try {
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, w, h).data;
      let bot = -1;
      for (let y = h - 1; y >= 0 && bot < 0; y--) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { bot = y; break; }
      if (bot >= 0) {
        // 腳的左右中心：最底下 6% 高度裡不透明像素的範圍
        let lo = w, hi = -1;
        for (let y = Math.max(0, Math.round(bot - h * 0.06)); y <= bot; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (x < lo) lo = x; if (x > hi) hi = x; }
        res = { b: (h - 1 - bot) / h, cx: hi >= lo ? (lo + hi + 1) / 2 / w - 0.5 : 0 };
      }
    } catch { /* 讀不到像素就用預設值 */ }
    this.footCache.set(img, res);
    return res;
  }

  /** 腳下的影子：對準上一幀實際畫出來的腳底（差一幀看不出來）。 */
  private enemyVisible(e: EnemyUnit, now: number) {
    return e.alive || this.endingEvents.some(ev=>ev.t==='death' && ev.side==='enemy' && ev.uid===e.uid) || this.shots.some(s => s.killed && s.ev.toUid === e.uid && now - s.born < s.dur);
  }

  private drawShadows(now: number) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = '#1a0f06';
    const alive = new Set<number>();
    for (const e of this.battle.enemies) if (this.enemyVisible(e, now)) alive.add(e.uid);
    for (const h of this.battle.heroes) if (h.alive) alive.add(h.uid);
    for (const [uid, f] of this.feet) {
      if (!alive.has(uid)) { this.feet.delete(uid); continue; }
      const ft = this.footOf(f.art);
      const x = f.x + (f.flipped ? -1 : 1) * ft.cx * f.size;
      const y = f.y - ft.b * f.size; // 腳底那一條線
      const k = Math.max(0.55, 1 - f.lift / (f.size * 0.5));
      ctx.globalAlpha = f.alpha * k;
      ctx.beginPath();
      // 影子中心略高於腳底，腳踩在影子裡
      ctx.ellipse(Math.round(x), Math.round(y - f.size * 0.012), f.size * 0.3 * k, f.size * 0.07 * k, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSprite(x: number, y: number, size: number, opts: { color: string; label: string; art: HTMLImageElement | null; flipped: boolean; flashed: boolean; ghost?: boolean; squash?: number; glow?: boolean; rot?: number; sx?: number; sy?: number; smear?: number }) {
    const { ctx } = this, u = this.unit;
    ctx.save();
    if (opts.ghost) ctx.globalAlpha = 0.3;
    // 影子另外在 drawShadows 先畫好
    if (opts.art) {
      // 挨打時壓扁一下（以腳底為軸）
      const q = opts.squash ?? 0;
      const dir = opts.flipped ? -1 : 1;
      // 出招殘影：揮出去的瞬間，身後留兩道淡淡的影子
      if (opts.smear) {
        for (const [back, a] of [[0.22, 0.28], [0.12, 0.45]] as const) {
          ctx.save();
          ctx.globalAlpha *= a * opts.smear;
          ctx.translate(Math.round(x - dir * size * back), Math.round(y));
          ctx.rotate(dir * (opts.rot ?? 0) * 0.5);
          ctx.scale(dir, 1);
          ctx.drawImage(opts.art, -size / 2, -size, size, size);
          ctx.restore();
        }
      }
      ctx.translate(Math.round(x), Math.round(y));
      // 以腳底為軸前傾／後仰
      if (opts.rot) ctx.rotate(dir * opts.rot);
      ctx.scale(dir * (1 + q * 0.16) * (opts.sx ?? 1), (1 - q * 0.14) * (opts.sy ?? 1));
      if (opts.glow) {
        // 拖曳中：金色剪影往八方各偏一點＋柔光，形成發光的輪廓邊
        const g = glowOf(opts.art), o = Math.max(2, u * 0.7);
        ctx.save();
        ctx.shadowColor = 'rgba(255,214,90,.95)';
        ctx.shadowBlur = u * 4;
        for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, -o], [-o, o], [o, o]]) ctx.drawImage(g, -size / 2 + dx, -size + dy, size, size);
        ctx.restore();
      }
      ctx.drawImage(opts.art, -size / 2, -size, size, size);
      if (opts.flashed) {
        ctx.globalAlpha *= 0.7;
        ctx.drawImage(whiteOf(opts.art), -size / 2, -size, size, size);
      }
      ctx.restore();
      return;
    } else {
      const bw = Math.round(size * 0.46), bh = Math.round(size * 0.38), hs = Math.round(size * 0.4);
      const bx = Math.round(x - bw / 2), by = Math.round(y - bh - u);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(bx + u, by + bh - u, u * 2, u * 2);
      ctx.fillRect(bx + bw - u * 3, by + bh - u, u * 2, u * 2);
      ctx.fillStyle = opts.color;
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#f2c79a';
      ctx.fillRect(Math.round(x - hs / 2), by - hs + u, hs, hs);
      ctx.fillStyle = '#2b1d0e';
      ctx.fillRect(Math.round(x - hs / 2), by - hs + u, hs, u * 2);
      const eyeX = opts.flipped ? x - hs * 0.25 : x + hs * 0.1;
      ctx.fillRect(Math.round(eyeX), by - hs * 0.45, u, u * 2);
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.max(9, Math.round(bh * 0.6))}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.label, x, by + bh / 2 + 1);
    }
    ctx.restore();
    if (opts.flashed) {
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.fillRect(Math.round(x - size * 0.3), Math.round(y - size * 0.9), Math.round(size * 0.6), Math.round(size * 0.85));
    }
  }

  /** 加速時動作也跟著快一點（最多 2.5 倍，免得看不清楚）。 */
  private get swingRate() { return Math.min(2.5, Math.max(1, this.speed)); }

  /**
   * 出招姿勢：近戰 蓄力（後仰、往後縮）→ 前揮（往前衝、身體前傾、換出招圖）→ 收招；
   * 遠程 放箭瞬間換出招圖、往後一頓。dx 單位為像素格，rot 為弧度（正＝往前傾）。
   */
  private pose(uid: number, range: number, now: number) {
    const t = (now - (this.lunge.get(uid) ?? -1e9)) * this.swingRate;
    const S = SWING;
    const rest = { dx: 0, rot: 0, sx: 1, sy: 1, attack: false, smear: 0 };
    if (this.calm) return t >= 0 && t < (range >= 10 ? S.rangedHold : S.windup + S.strike + S.recover) ? { ...rest, attack: t > (range >= 10 ? 0 : S.windup) } : rest;
    if (range >= 10) {
      if (t < 0 || t > S.rangedHold) return rest;
      const k = t < 60 ? t / 60 : 1 - (t - 60) / (S.rangedHold - 60);
      return { dx: -1.6 * k, rot: -0.07 * k, sx: 1 + 0.03 * k, sy: 1 - 0.03 * k, attack: true, smear: 0 };
    }
    const end = S.windup + S.strike + S.recover;
    if (t < 0 || t > end) return rest;
    if (t < S.windup) {
      const k = Math.sin((t / S.windup) * Math.PI / 2); // 蓄力：慢慢後仰
      return { dx: -2.2 * k, rot: -0.16 * k, sx: 1 - 0.05 * k, sy: 1 + 0.05 * k, attack: false, smear: 0 };
    }
    if (t < S.windup + S.strike) {
      const k = (t - S.windup) / S.strike; // 前揮：一口氣衝出去
      const e = 1 - (1 - k) ** 3;
      return { dx: -2.2 + 9.2 * e, rot: -0.16 + 0.42 * e, sx: 1 + 0.1 * e, sy: 1 - 0.08 * e, attack: true, smear: 1 - k * 0.3 };
    }
    const k = (t - S.windup - S.strike) / S.recover; // 收招：慢慢回來
    const e = k * k * (3 - 2 * k);
    return { dx: 7 * (1 - e), rot: 0.26 * (1 - e), sx: 1 + 0.1 * (1 - e), sy: 1 - 0.08 * (1 - e), attack: k < 0.65, smear: k < 0.3 ? 0.7 - k * 2 : 0 };
  }

  /** 挨打：往後彈開再回來，同時壓扁。 */
  private recoil(uid: number, now: number) {
    const k = this.knock.get(uid);
    if (!k) return { dx: 0, squash: 0 };
    const len = k.heavy ? 220 : 140, t = (now - k.t) / len;
    if (t >= 1) return { dx: 0, squash: 0 };
    const e = (1 - t) * (1 - t);
    return { dx: k.dir * e * (k.heavy ? 6 : 3), squash: t < 0.5 ? (k.heavy ? 1 : 0.6) * (1 - t * 2) : 0 };
  }

  /** 頭頂骨頭血條：寬度不超過頭部，只在交戰中（3 秒內出手或挨打）或被點選時顯示。 */
  /**
   * 頭頂血量條：好漢（貓）是小魚乾、敵人（狗）是雞腿。
   * 先畫啃光的骨頭，再把有肉的那張依血量從左邊裁一段蓋上去：肉越少、骨頭露越多。
   * 食物用原色；血量低於三成時整條閃紅光。
   */
  private hpBar(uid: number, x: number, top: number, size: number, ratio: number, now: number, kind: 'fish' | 'leg') {
    if (this.selected !== uid && now - (this.engagedAt.get(uid) ?? -1e9) > 3000) return;
    const { ctx } = this, u = this.unit;
    const r = Math.max(0, Math.min(1, ratio));
    const bw = Math.max(u * 7, Math.round(size * 0.4)), bh = Math.round(bw / 4);
    const bx = Math.round(x - bw / 2), by = Math.round(top - bh - u * 0.5);
    const full = loadImage(`assets/ui/hp-${kind}-full.png`), bone = loadImage(`assets/ui/hp-${kind}-bone.png`);
    if (!full || !bone) {
      // 圖還沒載入：簡單的長條
      ctx.fillStyle = '#1b1208'; ctx.fillRect(bx, by + bh * 0.25, bw, bh * 0.5);
      ctx.fillStyle = kind === 'fish' ? '#dea846' : '#c4682c'; ctx.fillRect(bx, by + bh * 0.25, bw * r, bh * 0.5);
      return;
    }
    const SRC_W = 64, SRC_H = 16;
    const meat = kind === 'fish' ? 64 : 46; // 圖裡「有肉」那一段的寬度（雞腿的骨頭握把不算）
    const cut = Math.ceil(meat * r);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (r > 0 && r < 0.3) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 130);
      ctx.shadowColor = `rgba(255, 60, 40, ${0.55 + 0.4 * pulse})`;
      ctx.shadowBlur = u * (2 + 2 * pulse);
    }
    ctx.drawImage(bone, bx, by, bw, bh);
    ctx.shadowBlur = 0;
    if (cut > 0) ctx.drawImage(full, 0, 0, cut, SRC_H, bx, by, (bw * cut) / SRC_W, bh);
    ctx.restore();
  }

  /**
   * 朝向：面向最近的對手（上下差距算 1.5 倍）。我方預設朝右、敵兵預設朝左；
   * 對手跑到背後就轉身（2026-12-12 起雙方都會回頭追打）。
   */
  private facesLeft(u: { uid: number; x: number; y: number }, foes: readonly { alive: boolean; x: number; y: number }[], defLeft: boolean) {
    let best: { x: number } | undefined, bd = Infinity;
    for (const f of foes) {
      if (!f.alive) continue;
      const d = Math.abs(f.x - u.x) + Math.abs(f.y - u.y) * 1.5;
      if (d < bd) [best, bd] = [f, d];
    }
    if (!best) return defLeft;
    if (best.x < u.x - 1) return true;
    if (best.x > u.x + 1) return false;
    return defLeft;
  }

  private drawHero(h: HeroUnit, now: number, labels: (() => void)[]) {
    const hero = h.heroId ? HERO_BY_ID[h.heroId] : null;
    const u = this.unit, size = this.sizeOf(h);
    const k = this.recoil(h.uid, now);
    const ps = this.pose(h.uid, h.range, now);
    const left = h.alive && this.facesLeft(h, this.battle.enemies, false);
    const dx = (left ? -ps.dx : ps.dx) * u + k.dx * u;
    const moving = h.alive && now - (this.lunge.get(h.uid) ?? 0) > 1200;
    const bob = Math.round(Math.abs(Math.sin(now / (moving ? 160 : 300) + h.uid))) * u;
    let x = this.sxOf(h) + Math.max(-u, Math.min(u, dx)), y = this.syOf(h) - bob;
    const raid = this.raids.get(h.uid);
    if (raid) {
      const progress = (now - raid.born) * Math.min(this.speed, 1.5) / 480;
      if (progress >= 1 || !h.alive) this.raids.delete(h.uid);
      else {
        const travel = Math.sin(progress * Math.PI);
        x += Math.min(u, this.px(raid.x) - x) * travel;
        y -= u * travel;
      }
    }
    const label = hero ? hero.name.slice(-1) : FACTIONS[h.faction].short;
    const art = hero ? loadImage(heroArt(hero.id)) : loadImage(`assets/soldiers/${h.faction}.png`);
    const strikeArt = ps.attack && h.alive ? loadImage(attackArt(hero?.id, h.faction)) : null;
    if (h.alive) this.feet.set(h.uid, { x, y: y + bob, size, lift: bob, art: strikeArt ?? art, flipped: left, alpha: 0.32 });
    const look = hero && this.battle.setup.collection?.wearing[hero.id];
    const ctx = this.ctx;
    if (look && look !== 'plain') {
      ctx.save();
      const awakened = look === 'heaven' || look === 'monk';
      const age = this.battle.time-h.bornAt;
      const color = look === 'monk' ? '#eaa6ff' : look === 'rare' ? '#7bffff' : look === 'drunk' ? '#ff916e' : '#ffd35c';
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1,size/48);
      if (awakened) {
        // 像素羽翼隨入場展開，保留名字與血條的空間。
        const pixel = Math.max(1,Math.round(size/34));
        const spread = this.calm ? 1 : Math.min(1,age*2.5);
        for (const side of [-1,1]) for (let row=0;row<4;row++) {
          for (let i=0;i<10-row*2;i++) {
            const ax = x+side*(6+i*spread)*pixel, ay=y-(12+Math.floor(i*.9)-row*2)*pixel;
            ctx.fillStyle = i%3 ? color : '#fff5cc';
            ctx.fillRect(Math.round(ax),Math.round(ay),pixel,pixel*2);
          }
        }
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x,y-size*.5,size*.36,0,Math.PI*2);
        ctx.stroke();
        for(let i=0;i<8;i++) {
          const a=i*Math.PI/4 + (this.calm ? 0 : age*.55);
          const r=size*(.41+(!this.calm && age<1 ? (1-age)*.42 : 0));
          ctx.fillRect(x+r*Math.cos(a)-2,y-size*.5+r*Math.sin(a)-2,4,4);
        }
      }
      ctx.filter = looks[look][1];
    }
    this.drawSprite(x, y, size, { color: FACTIONS[h.faction].color, label, art: strikeArt ?? art, flipped: left, flashed: now - (this.flash.get(h.uid) ?? 0) < 70, ghost: !h.alive, squash: k.squash, glow: this.dragUid === h.uid, rot: ps.rot, sx: ps.sx, sy: ps.sy, smear: ps.smear });
    if (look && look !== 'plain') ctx.restore();
    if (!h.alive) return;
    const ground = this.syOf(h);
    const head = y - size * (1 - artTop(art)) + 2;
    if (this.battle.time < (h.lassoUntil ?? 0)) this.drawLasso(x, y - size * 0.35, size, now);
    labels.push(() => {
      this.hpBar(h.uid, x, head, size, h.hp / h.maxHp, now, 'fish');
      const nameY = ground < this.py(50) ? head - Math.round(15 * this.tf) - size * 0.1 : ground - size * 0.08 + 2;
      if (hero) {
        this.drawHeroName(look === 'drunk' ? '醉武松' : look === 'monk' ? '花和尚' : hero.name, h.star, x, nameY, now);
      } else if (h.soldierJob) {
        const job = SOLDIER_JOBS[h.soldierJob];
        this.drawSoldierTitle(`${job.icon} ${job.name}`, x, nameY, Math.max(11, Math.round(10 * this.tf)));
      } else if (this.battle.soldierLevel(h.faction) === C.barracks.prices.length) {
        this.drawSoldierTitle(`精銳${C.soldiers[h.faction].name}`, x, nameY, Math.max(10, Math.round(9 * this.tf)));
      }
    });
  }

  private drawSoldierTitle(text: string, x: number, y: number, size: number) {
    const { ctx } = this;
    ctx.save();
    ctx.font = `bold ${size}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#241308';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#e8f6ee';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  private drawHeroName(name: string, star: number, x: number, y: number, now: number) {
    const { ctx } = this;
    const fontSize = Math.round(11 * this.tf);
    ctx.save();
    ctx.font = `bold ${fontSize}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    if (star === 3) {
      const width = ctx.measureText(name).width;
      const base = y + fontSize * 0.48;
      const flame = ctx.createLinearGradient(0, y - fontSize, 0, base);
      flame.addColorStop(0.25, '#f03413');
      flame.addColorStop(0.7, '#ff751e');
      flame.addColorStop(1, '#ffcf5d');
      ctx.fillStyle = flame;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const center = x + (i - 1) * width / 3;
        const t = (this.calm ? 0 : now / 135) + i * 2.1;
        const height = fontSize * (1.17 + 0.22 * Math.sin(t));
        const lean = fontSize * 0.17 * Math.sin(t + 0.9);
        const half = fontSize * 0.36;
        ctx.moveTo(center - half, base);
        ctx.bezierCurveTo(center - half, base - height * 0.45, center + lean - half, base - height * 0.42, center + lean, base - height);
        ctx.bezierCurveTo(center + lean - half * 0.12, base - height * 0.48, center + half, base - height * 0.67, center + half, base);
        ctx.closePath();
      }
      ctx.strokeStyle = '#a0300c';
      ctx.lineWidth = Math.max(1, fontSize * 0.09);
      ctx.stroke();
      ctx.fill();
    } else if (star === 2) {
      ctx.strokeStyle = '#ffcb55';
      ctx.lineWidth = fontSize * 0.32;
      ctx.shadowColor = '#ffb000';
      ctx.shadowBlur = fontSize * 0.65 * ctx.getTransform().a;
      ctx.strokeText(name, x, y);
      ctx.shadowBlur = 0;
    }

    ctx.lineWidth = Math.max(2, fontSize * 0.18);
    ctx.strokeStyle = '#241308';
    ctx.strokeText(name, x, y);
    ctx.fillStyle = '#fff7e0';
    if (star === 2) {
      ctx.fillStyle = '#ffdf7a';
    } else if (star === 3) {
      const heat = ctx.createLinearGradient(0, y + fontSize * 0.2, 0, y + fontSize);
      heat.addColorStop(0, '#fff9d2');
      heat.addColorStop(1, '#ff9c45');
      ctx.fillStyle = heat;
    }
    ctx.fillText(name, x, y);
    ctx.restore();
  }

  /** 扈三娘的紅綿套索：套在好漢身上的紅繩圈（會微微晃動） */
  private drawLasso(x: number, y: number, size: number, now: number) {
    const { ctx } = this, u = this.unit;
    const wob = Math.sin(now / 90) * u * 0.6;
    ctx.save();
    ctx.strokeStyle = '#5a0a0a';
    ctx.lineWidth = Math.max(3, u * 1.6);
    ctx.beginPath();
    ctx.ellipse(x, y + wob, size * 0.34, size * 0.11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = Math.max(2, u * 0.9);
    ctx.setLineDash([u * 2, u]);
    ctx.lineDashOffset = -now / 40;
    ctx.stroke();
    ctx.restore();
  }

  private drawEnemy(e: EnemyUnit, now: number, labels: (() => void)[]) {
    const u = this.unit;
    const size = this.sizeOf(e);
    const k = this.recoil(e.uid, now);
    const heavyBody = e.boss ? 0.35 : 1; // 魔王比較重，擊退少一點
    const ps = this.pose(e.uid, e.def.range, now);
    const left = this.facesLeft(e, this.battle.heroes, true);
    const dx = (left ? -ps.dx : ps.dx) * u * (e.boss ? 0.6 : 1) + k.dx * u * heavyBody;
    const step = Math.round(Math.abs(Math.sin(now / 160 + e.uid))) * u;
    const x = this.sxOf(e) + Math.max(-u, Math.min(u, dx)), y = this.syOf(e) - (e.engaged ? 0 : step);
    const color = e.boss ? '#2b2b2b' : e.def.tags.includes('ship') ? '#1f4e79' : e.def.tags.includes('beast') ? '#7a5a3a' : '#6d4c41';
    const lift = e.engaged ? 0 : step;
    const art = (ps.attack ? loadImage(enemyAttackArt(e.def.id)) : null) ?? loadImage(enemyArt(e.def.id));
    this.feet.set(e.uid, { x, y: y + lift, size, lift, art, flipped: left, alpha: e.def.tags.includes('ship') ? 0.18 : 0.32 });
    if(e===this.battle.enraged) {
      this.ctx.save();
      this.ctx.filter='sepia(.55) saturate(2.6) drop-shadow(0 0 7px #ff3c0a)';
    }
    this.drawSprite(x, y, size, { color, label: e.def.name.slice(0, 1), art, flipped: left, flashed: now - (this.flash.get(e.uid) ?? 0) < 70, squash: k.squash * heavyBody, rot: ps.rot * (e.boss ? 0.5 : 1), sx: ps.sx, sy: ps.sy, smear: ps.smear });
    if(e===this.battle.enraged) this.ctx.restore();
    const ground = this.syOf(e);
    // 魔王的血條改在畫面上方（drawBossBar），頭頂不再畫小血條
    if (!e.boss) {
      const head = y - size * (1 - artTop(loadImage(enemyArt(e.def.id)))) + 2;
      labels.push(() => this.hpBar(e.uid, x, head, size, e.hp / e.maxHp, now, 'leg'));
    }
    if (e.boss) {
      const { ctx } = this;
      ctx.font = `bold ${Math.round(13 * this.tf)}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#1b1208';
      ctx.fillText(e.def.name, x + 1, ground - size * 0.08 + 3);
      ctx.fillStyle = '#ffd0c8';
      ctx.fillText(e.def.name, x, ground - size * 0.08 + 2);
      ctx.textAlign = 'left';
    }
  }
}

function pixelCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, step: number) {
  for (let y = -r; y <= r; y += step) {
    const half = Math.sqrt(Math.max(0, r * r - y * y));
    ctx.fillRect(Math.round((cx - half) / step) * step, Math.round((cy + y) / step) * step, Math.round((half * 2) / step) * step, step);
  }
}

function hex(c: string) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a: string, b: string, t: number) {
  const [r1, g1, b1] = hex(a), [r2, g2, b2] = hex(b);
  return `rgb(${Math.round(r1 + (r2 - r1) * t)},${Math.round(g1 + (g2 - g1) * t)},${Math.round(b1 + (b2 - b1) * t)})`;
}
function shade(c: string, k: number) {
  const [r, g, b] = hex(c).map((v) => Math.min(255, Math.round(v * k)));
  return `rgb(${r},${g},${b})`;
}

import type { Battle, BattleEvent, EnemyUnit, HeroUnit } from '../core/battle';
import { C } from '../data/constants';
import { FACTIONS } from '../data/factions';
import { SIGILS } from '../data/sigils';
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
  private ultBanners: { hero: string; name: string; born: number }[] = [];
  private fxPreloaded = false;
  private ro: ResizeObserver | null = null;
  private freezeUntil = 0;
  private calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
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

  constructor(private canvas: HTMLCanvasElement, private battle: Battle, private background: string, private onDone: () => void) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    // 版面改變（例如左欄內容變高變矮）時跟著調整畫布解析度，不然畫面會被拉伸
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(() => {
        const r = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (Math.round(r.width * dpr) === canvas.width && Math.round(r.height * dpr) === canvas.height) return;
        this.resize();
        this.draw(performance.now());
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
      const size = this.sizeOf(t);
      const x = this.sxOf(t), y = this.syOf(t);
      if (Math.abs(sx - x) <= size * 0.4 && sy <= y + this.unit * 3 && sy >= y - size) {
        if (!best || t.y > best.y) best = { uid: t.uid, y: t.y };
      }
    }
    return best?.uid ?? null;
  }

  /** 戰場上固定大小文字（名字、數值卡、提示條）的放大倍率：跟著網頁根字級走（平板上要好讀，2026-12-12 老師回饋）。 */
  private tf = 1.15;

  resize() {
    const rootFs = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    this.tf = Math.min(1.6, Math.max(1.15, (rootFs / 16) * 1.15));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** 開戰：開始逐格模擬並繪製。 */
  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      const elapsed = Math.min(0.1, (now - this.last) / 1000);
      if (elapsed >= 1 / 31) {
        this.last = now;
        // 頓幀：重擊的瞬間戰場停一下下，手感才「打得到」
        if (now >= this.freezeUntil) {
          this.acc += elapsed * this.speed;
          while (this.acc >= C.battle.dt && !this.battle.done) {
            this.battle.step();
            this.acc -= C.battle.dt;
          }
        }
        this.consume(this.battle.drainEvents(), now);
        this.draw(now);
        this.onTick?.();
        if (this.battle.done && now >= this.freezeUntil) {
          this.stop();
          setTimeout(this.onDone, 600);
          return;
        }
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
    const u = this.unit;
    let best: HeroUnit | null = null;
    for (const h of this.battle.heroes) {
      if (!h.alive) continue;
      const size = u * (h.heroId ? SZ.hero : SZ.troop);
      const x = this.sxOf(h), y = this.syOf(h);
      if (Math.abs(sx - x) <= size * 0.4 && sy <= y + u * 4 && sy >= y - size) {
        if (!best || h.y > best.y) best = h; // 前面（y 大）的優先
      }
    }
    return best;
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
    return Math.max(2, Math.round(Math.min(this.w / 160, this.hgt / 90)));
  }

  private consume(events: BattleEvent[], now: number) {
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
        const pending = this.shots.find((s) => s.ev.toUid === ev.uid);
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
      } else if (ev.t === 'summon' && ev.general) {
        const u = this.battle.heroes.find((h) => h.uid === ev.uid);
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
    this.ultBanners.push({ hero: HERO_BY_ID[ev.heroId]?.name ?? '', name: ev.name, born: now });
    if (this.ultBanners.length > 2) this.ultBanners.shift();
    playHit('crit');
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

  /** 絕技橫幅：畫面上方一條墨色長幅，寫「好漢・絕技名」。 */
  private drawUltBanner(now: number) {
    const D = 1500 / Math.min(this.speed, 1.5);
    this.ultBanners = this.ultBanners.filter((b) => now - b.born < D);
    const b = this.ultBanners[this.ultBanners.length - 1];
    if (!b) return;
    const { ctx } = this;
    const t = (now - b.born) / D;
    const a = t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1;
    ctx.save();
    // 稍微壓暗，讓絕技跳出來
    ctx.globalAlpha = 0.22 * a;
    ctx.fillStyle = '#0b1018';
    ctx.fillRect(0, 0, this.w, this.hgt);
    const bh = Math.max(40, this.hgt * 0.11), by = this.hgt * 0.16;
    const slide = this.calm ? 0 : (1 - Math.min(1, t / 0.15)) * this.w * 0.08;
    ctx.globalAlpha = 0.85 * a;
    const g = ctx.createLinearGradient(0, 0, this.w, 0);
    g.addColorStop(0, 'rgba(120,20,12,0)');
    g.addColorStop(0.2, 'rgba(120,20,12,.92)');
    g.addColorStop(0.8, 'rgba(120,20,12,.92)');
    g.addColorStop(1, 'rgba(120,20,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, by, this.w, bh);
    ctx.fillStyle = '#e8b04a';
    ctx.fillRect(this.w * 0.15, by, this.w * 0.7, 2);
    ctx.fillRect(this.w * 0.15, by + bh - 2, this.w * 0.7, 2);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fs = Math.round(bh * 0.5);
    ctx.font = `900 ${Math.round(fs * 0.55)}px ${SANS}`;
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(`${b.hero}・★★★ 絕技`, this.w / 2 + slide, by + bh * 0.24);
    ctx.font = `900 ${fs}px ${SANS}`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#3a0d08';
    ctx.strokeText(b.name, this.w / 2 + slide, by + bh * 0.64);
    ctx.fillStyle = '#fff4d6';
    ctx.fillText(b.name, this.w / 2 + slide, by + bh * 0.64);
    ctx.restore();
  }

  /** 先把場上武將的招式特效圖載進來，第一次發動時才不會漏畫。 */
  private preloadFx() {
    if (this.fxPreloaded || !this.battle.heroes.length) return;
    this.fxPreloaded = true;
    for (const h of this.battle.heroes) if (h.heroId) loadImage(skillFxPath(this.battle.skillOf(h.heroId).id));
    for (const h of this.battle.heroes) loadImage(attackArt(h.heroId, h.faction));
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

  private sizeOf(u: HeroUnit | EnemyUnit) {
    if ('def' in u) return this.unit * (u.boss ? (u.boss.mid ? SZ.midBoss : SZ.boss) : u.def.tags.includes('elite') ? SZ.elite : SZ.enemy);
    return this.unit * (u.heroId ? SZ.hero : SZ.troop);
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
    const n = heavy ? 12 : 5;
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
    this.corpses.push({ x: this.sxOf(e), y: this.syOf(e), size, art: loadImage(enemyArt(e.def.id)), color: '#6d4c41', label: e.def.name.slice(0, 1), born: now, boss });
    const cx = this.sxOf(e), cy = this.syOf(e) - size * 0.4;
    for (let i = 0; i < (boss ? 40 : 10) && this.sparks.length < 220; i++) {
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
      const x0 = this.px(s.x0), y0 = this.py(s.y0) - u * 10;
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
      const fx = c.x + (c.boss ? 6 : 16) * u * t, fy = c.y - Math.sin(Math.min(1, t * 1.4) * Math.PI) * u * (c.boss ? 4 : 10);
      ctx.translate(Math.round(fx), Math.round(fy - c.size / 2));
      ctx.rotate((c.boss ? 0.25 : 0.9) * t);
      ctx.scale(-1, 1);
      if (c.art) ctx.drawImage(now - c.born < 90 ? whiteOf(c.art) : c.art, -c.size / 2, -c.size / 2, c.size, c.size);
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
      ctx.drawImage(flagImg, Math.round(fx), Math.round(fy + wave), Math.round(fw), Math.round(fh));
      // 旗面空白區：x 32～174、y 60～112（以 192×384 計）
      const k = fw / 192;
      ctx.fillStyle = '#8f1d14';
      ctx.font = `bold ${Math.max(9, Math.round(52 * k * 0.62))}px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('替天行道', fx + 103 * k, fy + wave + 86 * k);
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

  private draw(now: number) {
    const { ctx } = this;
    // 整個畫面不晃動（老師覺得亂）：打擊感靠閃光、火花、擊退和頓幀
    ctx.save();
    this.drawScene(now);
    if (this.judgment) this.drawJudgmentSky(now);
    this.drawGate(now);
    if (this.deploy) this.drawDeployZone();
    this.updateSpread();
    this.drawShadows(now);
    const all: { y: number; draw: () => void }[] = [];
    for (const e of this.battle.enemies) if (e.alive) all.push({ y: e.y, draw: () => this.drawEnemy(e, now) });
    for (const h of this.battle.heroes) all.push({ y: h.y, draw: () => this.drawHero(h, now) });
    all.sort((a, b) => a.y - b.y).forEach((d) => d.draw());
    this.preloadFx();
    this.drawFx(now);
    this.drawSkillFxAll(now);
    this.drawWeather(now);
    this.drawGrade();
    if (this.judgment) this.drawJudgmentEdge(now);
    this.drawInfo();
    this.drawUltBanner(now);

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

    this.drawBanners(now);
    const bossH = this.drawBossBar();
    const banner = this.preview ?? this.bossBanner;
    if (banner) {
      const f = this.tf;
      ctx.font = `bold ${Math.round(13 * f)}px ${SANS}`;
      const tw = ctx.measureText(banner).width + 20 * f;
      const by = bossH ? bossH + 8 : 8;
      ctx.fillStyle = 'rgba(30,18,8,.8)';
      ctx.fillRect(this.w - tw - 8, by, tw, 24 * f);
      ctx.fillStyle = '#ffe08a';
      ctx.textBaseline = 'middle';
      ctx.fillText(banner, this.w - tw - 8 + 10 * f, by + 12 * f);
    }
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
    const bx = Math.round((this.w - bw) / 2), by = 30;
    ctx.save();
    // 名字
    ctx.font = `900 ${Math.round(16 * this.tf)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1b1208';
    ctx.lineWidth = 4;
    const name = `${mid ? '頭目' : '魔王'}・${boss.def.name}`;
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
  private drawBanners(now: number) {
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
    const open = Math.min(1, t / 280), ease = 1 - (1 - open) ** 3;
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
      const pop = t < 420 ? 1 + 0.25 * (1 - (t - 280) / 140) : 1;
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
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      const n = Math.round((w / 10) * (calm ? 0.3 : 1));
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
      const n = Math.round((w / 14) * (calm ? 0.3 : 1));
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
      title = g ? g.name : C.soldiers[hero.faction].name;
      sub = FACTIONS[hero.faction].name + (g ? '' : '・小兵');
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
      ['距', `${range}${range >= 10 ? '（遠程）' : '（近戰）'}`, '#ffb070'],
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
    ctx.setLineDash([]);
  }

  /** 像素小人：有正式圖用圖，沒有就畫色塊小人。 */
  /** 畫面上的分散偏移（像素）：只影響畫在哪裡，不影響戰鬥計算。 */
  private spread = new Map<number, { ox: number; oy: number }>();
  private sxOf(u: { uid: number; x: number }) { return this.px(u.x) + (this.spread.get(u.uid)?.ox ?? 0); }
  private syOf(u: { uid: number; y: number }) { return this.py(u.y) + (this.spread.get(u.uid)?.oy ?? 0); }

  /**
   * 近戰分散包圍：擠在一起的單位在畫面上互相推開。
   * 同一邊的人上下錯開（幾個好漢圍住一個敵人時會排成上中下包圍），
   * 敵我之間左右拉開一點，看得到誰在打誰。偏移慢慢滑過去，不會跳動。
   */
  private updateSpread() {
    type P = { uid: number; side: number; bx: number; by: number; size: number; w: number; tx: number; ty: number };
    const ps: P[] = [];
    for (const h of this.battle.heroes) if (h.alive) ps.push({ uid: h.uid, side: 0, bx: this.px(h.x), by: this.py(h.y), size: this.sizeOf(h), w: 1, tx: 0, ty: 0 });
    for (const e of this.battle.enemies) if (e.alive) ps.push({ uid: e.uid, side: 1, bx: this.px(e.x), by: this.py(e.y), size: this.sizeOf(e), w: e.boss ? 0.25 : 1, tx: 0, ty: 0 });
    for (let it = 0; it < 5; it++) {
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        let dx = b.bx + b.tx - (a.bx + a.tx), dy = b.by + b.ty - (a.by + a.ty);
        const r = (a.size + b.size) * 0.3;
        const dist = Math.hypot(dx, dy * 2);
        if (dist >= r) continue;
        const push = (r - dist) / 2;
        if (dy === 0) dy = a.uid < b.uid ? 1 : -1; // 完全重疊：依編號決定誰上誰下
        const sum = a.w + b.w, ka = a.w / sum, kb = b.w / sum;
        if (a.side === b.side) {
          // 同一邊：主要上下錯開
          const sy = Math.sign(dy);
          a.ty -= sy * push * 1.6 * ka * 2; b.ty += sy * push * 1.6 * kb * 2;
          a.tx -= Math.sign(dx || 1) * push * 0.3 * ka * 2; b.tx += Math.sign(dx || 1) * push * 0.3 * kb * 2;
        } else {
          // 敵我：好漢往左、敵人往右拉開，順便上下錯一點
          const hero = a.side === 0 ? a : b, foe = a.side === 0 ? b : a;
          const kh = hero.w / sum, kf = foe.w / sum;
          hero.tx -= push * 1.2 * kh * 2; foe.tx += push * 1.2 * kf * 2;
          const sy = Math.sign(foe.by + foe.ty - hero.by - hero.ty) || 1;
          hero.ty -= sy * push * 0.4 * kh * 2; foe.ty += sy * push * 0.4 * kf * 2;
        }
      }
      for (const p of ps) {
        // 可以散開的範圍：左右約半個身體、上下約一個身體，但不能跑出地面
        p.tx = Math.max(-p.size * 0.7, Math.min(p.size * 0.7, p.tx));
        p.ty = Math.max(-p.size * 1.1, Math.min(p.size * 1.1, p.ty));
        p.ty = Math.max(this.groundTop + p.size * 0.35 - p.by, Math.min(this.hgt - 6 - p.by, p.ty));
      }
    }
    const next = new Map<number, { ox: number; oy: number }>();
    for (const p of ps) {
      const cur = this.spread.get(p.uid) ?? { ox: 0, oy: 0 };
      next.set(p.uid, { ox: cur.ox + (p.tx - cur.ox) * 0.18, oy: cur.oy + (p.ty - cur.oy) * 0.18 });
    }
    // 倒下的單位保留最後的偏移（屍體、飄字位置不會跳）
    for (const [uid, o] of this.spread) if (!next.has(uid)) next.set(uid, o);
    if (next.size > 300) for (const uid of [...next.keys()].slice(0, next.size - 300)) next.delete(uid);
    this.spread = next;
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
  private drawShadows(_now: number) {
    const { ctx } = this;
    ctx.save();
    ctx.fillStyle = '#1a0f06';
    const alive = new Set<number>();
    for (const e of this.battle.enemies) if (e.alive) alive.add(e.uid);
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

  private drawHero(h: HeroUnit, now: number) {
    const hero = h.heroId ? HERO_BY_ID[h.heroId] : null;
    const u = this.unit, size = u * (hero ? SZ.hero : SZ.troop);
    const k = this.recoil(h.uid, now);
    const ps = this.pose(h.uid, h.range, now);
    const left = h.alive && this.facesLeft(h, this.battle.enemies, false);
    const dx = (left ? -ps.dx : ps.dx) * u + k.dx * u;
    const moving = h.alive && now - (this.lunge.get(h.uid) ?? 0) > 1200;
    const bob = Math.round(Math.abs(Math.sin(now / (moving ? 160 : 300) + h.uid))) * u;
    let x = this.sxOf(h) + dx, y = this.syOf(h) - bob;
    const raid = this.raids.get(h.uid);
    if (raid) {
      const progress = (now - raid.born) * Math.min(this.speed, 1.5) / 480;
      if (progress >= 1 || !h.alive) this.raids.delete(h.uid);
      else {
        const travel = Math.sin(progress * Math.PI);
        x += (this.px(raid.x) - x) * travel;
        y += (this.py(raid.y) - y) * travel;
      }
    }
    const label = hero ? hero.name.slice(-1) : FACTIONS[h.faction].short;
    const art = hero ? loadImage(heroArt(hero.id)) : loadImage(`assets/soldiers/${h.faction}.png`);
    const strikeArt = ps.attack && h.alive ? loadImage(attackArt(hero?.id, h.faction)) : null;
    if (h.alive) this.feet.set(h.uid, { x, y: y + bob, size, lift: bob, art: strikeArt ?? art, flipped: left, alpha: 0.32 });
    this.drawSprite(x, y, size, { color: FACTIONS[h.faction].color, label, art: strikeArt ?? art, flipped: left, flashed: now - (this.flash.get(h.uid) ?? 0) < 70, ghost: !h.alive, squash: k.squash, glow: this.dragUid === h.uid, rot: ps.rot, sx: ps.sx, sy: ps.sy, smear: ps.smear });
    if (!h.alive) return;
    const ground = this.syOf(h);
    this.hpBar(h.uid, x, y - size * (1 - artTop(art)) + 2, size, h.hp / h.maxHp, now, 'fish');
    if (this.battle.time < (h.lassoUntil ?? 0)) this.drawLasso(x, y - size * 0.35, size, now);
    if (!hero) return;
    const { ctx } = this;
    const text = `${hero.name}${'★'.repeat(h.star)}`;
    ctx.font = `bold ${Math.round(11 * this.tf)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1b1208';
    ctx.fillText(text, x + 1, ground - size * 0.08 + 3);
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(text, x, ground - size * 0.08 + 2);
    ctx.textAlign = 'left';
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

  private drawEnemy(e: EnemyUnit, now: number) {
    const u = this.unit;
    const size = this.sizeOf(e);
    const k = this.recoil(e.uid, now);
    const heavyBody = e.boss ? 0.35 : 1; // 魔王比較重，擊退少一點
    const ps = this.pose(e.uid, e.def.range, now);
    const left = this.facesLeft(e, this.battle.heroes, true);
    const dx = (left ? -ps.dx : ps.dx) * u * (e.boss ? 0.6 : 1) + k.dx * u * heavyBody;
    const step = Math.round(Math.abs(Math.sin(now / 160 + e.uid))) * u;
    const x = this.sxOf(e) + dx, y = this.syOf(e) - (e.engaged ? 0 : step);
    const color = e.boss ? '#2b2b2b' : e.def.tags.includes('ship') ? '#1f4e79' : e.def.tags.includes('beast') ? '#7a5a3a' : '#6d4c41';
    const lift = e.engaged ? 0 : step;
    const art = (ps.attack ? loadImage(enemyAttackArt(e.def.id)) : null) ?? loadImage(enemyArt(e.def.id));
    this.feet.set(e.uid, { x, y: y + lift, size, lift, art, flipped: left, alpha: e.def.tags.includes('ship') ? 0.18 : 0.32 });
    this.drawSprite(x, y, size, { color, label: e.def.name.slice(0, 1), art, flipped: left, flashed: now - (this.flash.get(e.uid) ?? 0) < 70, squash: k.squash * heavyBody, rot: ps.rot * (e.boss ? 0.5 : 1), sx: ps.sx, sy: ps.sy, smear: ps.smear });
    const ground = this.syOf(e);
    // 魔王的血條改在畫面上方（drawBossBar），頭頂不再畫小血條
    if (!e.boss) this.hpBar(e.uid, x, y - size * (1 - artTop(loadImage(enemyArt(e.def.id)))) + 2, size, e.hp / e.maxHp, now, 'leg');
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

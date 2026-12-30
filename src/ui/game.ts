import { heldOptions } from '../core/options';
import {task,teaching} from './mentor';
import {album,earnAnswer,milestone} from '../core/recruit';
import { paths, train, awakened, spirits, hiddenReady } from '../core/awakening';
import { choosePath, celebrate, guardianButton } from './awakening';
import { defeatReport, spareSilver, type Defeat } from '../core/advice';
import { siegeResult, chooseUpgrade, siegeSummary } from './siege';
import { ruleLines } from './weekly';
import { beatsBest, siegeScore } from '../core/endless';
import { grade, grades, recordGrade, feats } from '../core/progress';
import { collectEmergency } from '../core/emergency';
import { Cinema } from './cinema';
import { openGuide } from './guide';
import { collection } from '../core/collection';
import { commandBar, openDuel, openChallenge } from './command';
import { Battle, emptyBuffs } from '../core/battle';
import { moraleOf, type DrawnQuestion, type Question } from '../core/quiz';
import { Rng } from '../core/rng';
import { starOf } from '../core/roster';
import { Run } from '../core/run';
import { evaluate, LINES, nearLines, nudgeHints, ROTATE_CORNERS, rollCell, type Cell, type LineHit, type NearLine } from '../core/slot';
import { BOOK_BY_ID } from '../data/books';
import { BOSSES } from '../data/enemies';
import { C } from '../data/constants';
import { FACTION_IDS, FACTIONS } from '../data/factions';
import { SOLDIER_JOB_IDS, SOLDIER_JOBS } from '../data/soldierJobs';
import { HERO_BY_ID } from '../data/heroes';
import { SYNERGIES, synergyTier } from '../data/synergies';
import { TIANSHU_BY_ID } from '../data/tianshu';
import { BONDS, bondByArmy, bondDesc, bondTiers, bondValue, type Bond } from '../data/bonds';
import type { FactionId, Volume } from '../data/types';
import { AutoQuality } from '../render/autoQuality';
import { BattleView } from '../render/battleView';
import type { SavedRun } from '../core/resume';
import { recordClear, recordWrong, type SaveData } from '../save/save';
import { meritPoints } from '../data/hall';
import { SIGIL_BY_ID, type SigilId } from '../data/sigils';
import { HEROES } from '../data/heroes';
import { describeMods, type FieldMods } from '../data/terrain';
import { asset, h, icon, iconize, modal, toast } from './dom';
import { enemyName, heroFace, heroToken } from './portrait';
import { openHeroCard } from './heroCard';
import { ULTIMATES } from '../data/ultimates';
import { WANTED } from '../data/bounties';
import { charges,rally,settleCaptain } from '../core/captain';
import { encounters } from '../data/companions';
import { meeting } from './captain';
import { portrait } from '../render/captain';
import { CHAPTERS } from '../data/chapters';
import { VOLUMES } from '../data/volumes';
import { epilogue, sceneCard } from './chronicle';
import { playHit, setSfxOn, sfxOn, warmStrikes } from './sfx';
import { battleTrack, gameTrack, musicButton, playMusic, preloadMusic } from './music';

export interface GameCtx {
  recordKey:string;
  reward?: import('./crossroads').Reward;
  save: SaveData;
  persist: (credit?:import('../save/protocol').Credit) => void;
  questions: Question[];
  exit: () => void;
  retry: () => void;
  next?: () => void;
  /** 中途續玩的進度。 */
  resume?: SavedRun;
}

/** 肉球格子與腳印圖（Codex 畫）；用 CSS 變數帶路徑，才會跟著網站的 base 路徑走。 */
const PAW_VARS = ['cell:paw-cell', 'hero:paw-cell-hero', 'lit:paw-cell-lit', 'print:paw-print'].map((p) => { const [k, f] = p.split(':'); return `--paw-${k}:url("${asset(`assets/ui/${f}.png`)}")`; }).join(';');
const LINE_HINTS_KEY = 'waterhero.lineHintsOpen';

/** 轉輪符號圖示（Codex 畫的像素圖）；圖片載入失敗就退回文字方塊。 */
/** 兵書道具圖（Codex 畫的 public/assets/books/）。 */
function bookArt(id: string): HTMLElement {
  const img = h('img', { class: 'book-art', src: asset(`assets/books/${id}.png`), alt: '', draggable: 'false' });
  img.addEventListener('error', () => img.remove());
  return img;
}

/** face＝先用正面大頭圖示（public/assets/icons/face），沒有就退回原本的側面圖示。 */
function slotIcon(id: string, fallback: HTMLElement, face = false): HTMLElement {
  const img = h('img', { class: `slot-icon${face ? ' face' : ''}`, src: face ? `assets/icons/face/${id}.png` : `assets/icons/${id}.png`, alt: '', draggable: 'false' }) as HTMLImageElement;
  let tried = !face;
  img.addEventListener('error', () => {
    if (!tried) { tried = true; img.src = `assets/icons/${id}.png`; return; }
    img.replaceWith(fallback);
  });
  return img;
}

/** 連線的中文名稱。 */
function lineName(cells: number[]): string {
  const [a, , c] = cells;
  if (Math.floor(a / 3) === Math.floor(c / 3)) return `第 ${Math.floor(a / 3) + 1} 橫列`;
  if (a % 3 === c % 3) return `第 ${(a % 3) + 1} 直行`;
  return a === 0 ? '左上斜線' : '右上斜線';
}

/** 地形／天氣圖示（Codex 畫的 public/assets/ui/terrain、weather）；載入失敗就移除。 */
function fieldArt(kind: 'terrain' | 'weather', id: string, cls = 'field-art'): HTMLElement {
  const img = h('img', { class: cls, src: asset(`assets/ui/${kind}/${id}.png`), alt: '', draggable: 'false' });
  img.addEventListener('error', () => img.remove());
  return img;
}

const FACTION_NAMES = Object.fromEntries(FACTION_IDS.map((f) => [f, FACTIONS[f].name])) as Record<FactionId, string>;

/** 效果的優劣勢兩行（綠色有利、紅色不利）。 */
function modLines(m: FieldMods): HTMLElement {
  const { good, bad } = describeMods(m, FACTION_NAMES);
  return h('div', { class: 'mod-lines' },
    good.length ? h('span', { class: 'mod-good' }, '▲ ' + good.join('、')) : null,
    bad.length ? h('span', { class: 'mod-bad' }, '▼ ' + bad.join('、')) : null,
    !good.length && !bad.length ? h('span', { class: 'mod-none' }, '沒有特別影響') : null);
}

/** 九宮格每一格的位置名稱。 */
const CELL_NAME = ['左上', '上中', '右上', '左中', '正中', '右中', '左下', '下中', '右下'];
const facName = (f: FactionId | null) => (f ? FACTIONS[f].name : '帥旗');

/** 一條連線會得到什麼。 */
function lineResult(l: LineHit): string {
  if (l.heroes.length) return `召喚${l.heroes.map((id) => HERO_BY_ID[id].name).join('、')}`;
  return l.faction ? `出 1 名${FACTIONS[l.faction].troop}` : '出 1 名隨機小兵';
}

const PAY = (q: Question) => C.economy.correct[q.difficulty] ?? C.economy.correct['中'];

export class GameScreen {
  run: Run;
  private el = h('div', { class: 'game' });
  private timer = 0;
  private cinema: Cinema;
  private answered: { q: DrawnQuestion; choice: number | null; correct: boolean; silver: number; mult: number; lostStreak: number } | null = null;
  private readonly quality = AutoQuality.forDevice();
  private view: BattleView | null = null;
  private spinning = false;
  /** 連環篇正在落下新格。 */
  private cascading = false;
  /** 天書三選一視窗開著。 */
  private tianshuOpen = false;
  private discoveries:string[] = [];
  private newUnlocks: string[] = [];
  /** 剛打完的那一波的結算（顯示結算畫面，按繼續才進入下一波答題）。 */
  private settlement: {
    wave: number; lost: number; gate: number; slain: number; elite: number; wiped: boolean;
    rows: [string, number][]; reroll: number; judgment: boolean; leftover: number; total: number;
    mvp: { name: string; kills: number } | null;
  } | null = null;
  /** 這一卷得到的聚義點（結算畫面顯示）。 */
  private meritGain = 0;
  private ticketGain=0;
  private creditWave='';
  private get book(){return album(this.ctx.save,this.ctx.recordKey)}
  private get captain(){return this.ctx.save.captains?.[this.ctx.recordKey]}
  private news='';
  private partners:string[]=[];
  private reportCaptain(){
    return this.news?h('div',{class:'cap-news'},this.news):null;
  }
  private lineHintsOpen = true;
  private battleHintsOpen = false;
  private parts: { hud: HTMLElement; left: HTMLElement; army: HTMLElement } | null = null;

  constructor(root: HTMLElement, private volume: Volume, private ctx: GameCtx) {
    void warmStrikes();
    this.run = new Run(volume, ctx.questions, [...ctx.save.unlocked], new Rng(), ctx.save.hall);
    this.cinema = new Cinema(this.el,this.run,this.onResize);
    this.run.collection = collection(ctx.save);
    this.run.onDiscovery = items => {
      this.discoveries.push(...items);
      ctx.persist();
      toast('新收藏　'+items.join('、'),3500);
    };
    ctx.reward?.(this.run);
    if (ctx.resume) {
      this.run.resume(ctx.resume);
      this.wrongKept = this.run.wrongIds.length;
      this.creditWave = ctx.resume.credit;
      this.ticketGain = ctx.resume.tickets;
    }
    try { this.lineHintsOpen = localStorage.getItem(LINE_HINTS_KEY) !== '0'; } catch { /* 儲存不可用時，這一局仍會記住選擇 */ }
    root.replaceChildren(this.el);
    window.addEventListener('resize', this.onResize);
    this.render();
  }

  private closeDuel?: () => void;
  private refreshOrders?: () => void;

  destroy() {
    this.cinema.destroy();
    this.closeDuel?.();
    clearInterval(this.timer);
    this.view?.stop();
    window.removeEventListener('resize', this.onResize);
  }

  private onResize = () => { this.fitField(); this.view?.resize(); };

  /**
   * 寬螢幕：戰場外框剛好包住 3:2 的戰場（不留空白），
   * 取「剩下的高度 × 1.5」與「扣掉左欄最小寬度後的寬度」較小者，多出來的寬度給左欄。
   */
  private fitField() {
    if(this.cinema.active)return;
    const stage = this.el.querySelector<HTMLElement>('.stage');
    const right = stage?.querySelector<HTMLElement>('.right');
    const field = right?.querySelector<HTMLElement>('.field');
    const dock = right?.querySelector<HTMLElement>('.dock');
    if (!stage || !right || !field || !dock) return;
    if (!window.matchMedia('(min-width: 901px)').matches) { stage.style.removeProperty('--rw'); return; }
    const num = (v: string) => parseFloat(v) || 0;
    const fs = getComputedStyle(field), ss = getComputedStyle(stage);
    const padX = num(fs.paddingLeft) + num(fs.paddingRight) + num(fs.borderLeftWidth) + num(fs.borderRightWidth);
    const padY = num(fs.paddingTop) + num(fs.paddingBottom) + num(fs.borderTopWidth) + num(fs.borderBottomWidth);
    // 左欄（轉輪）至少占畫面寬 27%、最少 330px（平板上重轉鈕才夠大）；右欄 = 戰場 + 右側直排按鈕（--rail 寬）
    const rail = num(getComputedStyle(right).paddingRight);
    const stageW = stage.clientWidth - num(ss.paddingLeft) - num(ss.paddingRight);
    const innerW = stageW - num(ss.columnGap) - Math.max(330, stageW * 0.27) - rail;
    // 下方「本波兵書」平常會撐到底（和左欄對齊），量高度時先恢復原本大小，不然會越量越矮
    dock.style.flex = 'none';
    // 右欄變窄時下方圖示列可能多折一行、變高，所以量個兩三次直到穩定
    for (let i = 0; i < 3; i++) {
      const availH = stage.clientHeight - num(ss.paddingTop) - num(ss.paddingBottom) - dock.offsetHeight - (field.querySelector<HTMLElement>('.orders')?.offsetHeight ?? 0) - num(getComputedStyle(right).rowGap) - padY;
      const rw = `${Math.floor(Math.max(240, Math.min(availH * 1.5, innerW - padX)) + padX + rail)}px`;
      if (stage.style.getPropertyValue('--rw') === rw) break;
      stage.style.setProperty('--rw', rw);
    }
    dock.style.removeProperty('flex');
  }

  // ── 版面 ──
  /** 重建整個畫面（換階段時）。 */
  render() {
    this.closeDuel?.();
    this.closeDuel = undefined;
    this.refreshOrders = undefined;
    clearInterval(this.timer);
    const r = this.run;
    if(r.phase!=='battle')this.cinema.set(false);
    this.cueMusic();
    const previousView = this.view;
    this.view?.stop();
    this.view = null;
    this.el.style.setProperty('--chapter-bg', 'url("' + asset('assets/bg/' + this.volume.background + '.webp') + '")');
    const hud = this.hud(), left = this.leftPanel(), army = this.armyPanel();
    this.parts = { hud, left, army };
    // 戰場畫布固定 3:2（老師指定約 1.46:1），開戰按鈕放在下方軍情欄
    const box = h('div', { class: 'battle-box' }, h('canvas', { class: 'battle-canvas', 'aria-label': '戰場' }));
    const field = h('div', { class: 'field frame' }, box);
    if (r.phase === 'battle') box.append(h('div', { class: 'field-tools' }, musicButton('btn small'), this.sfxButton(), this.speedButton()));
    if (r.phase === 'prep' || r.phase === 'battle') box.append(this.floatHints());
    if (r.phase === 'battle') {
      this.refreshOrders = commandBar(r.battle!, field, box);
      this.cinema.mount(box,()=>this.doSpin());
    }
    const stage = h('div', { class: 'stage' }, left, h('div', { class: 'right' }, field, army));
    this.el.dataset.phase=r.phase;
    if(r.phase==='prep')this.el.dataset.arrange='prep';
    this.el.replaceChildren(hud, stage);
    this.fitField();
    if (r.phase === 'quiz') this.el.append(this.settlement ? this.settlementOverlay() : this.showsBounty ? this.bountyOverlay() : this.quizOverlay());
    if (r.phase === 'won' || r.phase === 'lost') this.el.append(this.resultOverlay());
    if (r.phase === 'battle') this.startBattleView(previousView);
    else if (r.phase === 'prep') this.startDeployView();
    else this.startPreview();
  }

  /** 依目前階段換配樂，布陣時先下載這一波的戰鬥曲。 */
  private cueMusic() {
    const r = this.run, st = this.settlement;
    const scene = {
      phase: r.phase, volume: this.volume.base ?? this.volume.id, endless: !!r.endless, boss: r.isBossWave, judgment: r.isJudgmentWave,
      finale: !r.endless && this.volume.id === VOLUMES.at(-1)?.id,
      bounty: this.showsBounty,
      settled: st ? (st.wiped || st.lost > 0 && r.retryBoss ? 'lose' as const : 'win' as const) : undefined,
    };
    playMusic(gameTrack(scene));
    if (r.phase === 'prep') preloadMusic(battleTrack(scene));
  }
  private get showsBounty() {
    const r = this.run;
    return r.phase === 'quiz' && !r.endless && !r.weekly && !this.bountySeen && r.wave === 0 && !r.answers.length;
  }

  /** 布陣與戰鬥中只更新狀態列、轉輪與武將列，不動戰場畫布。 */
  private update() {
    if (!this.parts) return this.render();
    const next = { hud: this.hud(), left: this.leftPanel(), army: this.armyPanel() };
    this.parts.hud.replaceWith(next.hud);
    this.parts.left.replaceWith(next.left);
    this.parts.army.replaceWith(next.army);
    this.parts = next;
    if(this.run.phase==='battle')this.cinema.refresh(this.view?.showingUlt);
    this.fitField();
    this.el.querySelector('.field .lh-slot')?.replaceWith(this.floatHints());
  }

  private sfxButton() {
    const label = () => (sfxOn() ? '音效' : '靜音');
    const btn = h('button', { class: 'btn small sfx-btn', 'aria-pressed': String(sfxOn()), onclick: () => {
      setSfxOn(!sfxOn());
      btn.textContent=label();
      btn.setAttribute('aria-pressed', String(sfxOn()));
    } }, label());
    return btn;
  }

  private speedButton() {
    const btn = h('button', { class: 'btn small speed', onclick: () => {
      if (!this.view) return;
      this.view.speed = this.view.speed === 1 ? 2 : 1;
      label();
    } });
    // 顯示目前速度，不是按下後的速度
    const label = () => {
      const now = this.view?.speed ?? 1;
      btn.textContent = `速度 ×${now}`;
      btn.title = `目前 ${now} 倍速，點一下切換`;
    };
    label();
    return btn;
  }

  private hud() {
    const r = this.run;
    const dots = h('div', { class: 'wave-dots', 'aria-label': `第 ${r.wave + 1} / ${C.wavesPerVolume} 波` });
    if(r.endless){
      const label='第 '+(r.wave+1)+' 波 ・ '+(r.isBossWave?'魔王':r.siege?.mid?'中頭目':'守寨');
      dots.append(h('b',{class:'siege-wave'},label));
      dots.setAttribute('aria-label',label);
    }else for (let i = 0; i < C.wavesPerVolume; i++) {
      const kind = i === C.wavesPerVolume - 1 ? '魔王' : i === C.judgment.wave ? '審判' : i === C.midBossWave ? '頭目' : '';
      dots.append(h('span', {
        class: `dot${i < r.wave ? ' done' : ''}${i === r.wave ? ' now' : ''}${kind === '魔王' ? ' boss' : kind === '審判' ? ' judge' : ''}`,
        title: `第 ${i + 1} 波${kind ? `・${kind}` : ''}`,
      }, kind ? kind[0] : String(i + 1)));
    }
    const gate = r.battle ? Math.max(0, r.battle.gateHp) : r.gate;
    return h(
      'header',
      { class: 'hud' },
      h('button', { class: 'btn ghost small', onclick: () => this.confirmExit() }, '← 大廳'),
      h('div', { class: 'hud-title' }, h('b', null, `${this.volume.name}〈${this.volume.title}〉`)),
      dots,
      h(
        'div',
        { class: 'hud-stats' },
        h('span', { class: 'stat gate', title: '寨門城防' }, h('i', null, '🏯'), String(gate)),
        h('span', { class: 'stat', title: '銀兩' }, h('i', null, '💰'), String(r.silver)),
        h('span', { class: 'stat', title: '收服的武將' }, h('i', null, '👥'), String(r.army.list().length)),
        h('span', { class: 'stat', title: '重轉令' }, h('i', null, '🔄'), String(r.tokens.reroll)),
        h('span', { class: 'stat', title: '連續答對' }, h('i', null, '🔥'), String(r.streak)),
        r.battle
          ? h('span', { class: `stat${r.waveAttackMultiplier < 1 ? ' readiness-low' : r.waveAttackMultiplier > 1 ? ' readiness-high' : ''}`, title: '本波軍心：全軍攻擊力。下一波重新計算。' }, `軍心・攻 ×${r.waveAttackMultiplier}`)
          : null,
        h('button', { class: 'stat field-chip', title: `地形：${r.terrain.name}・天氣：${r.weatherInfo.name}（點一下看對各軍種的影響）`, onclick: () => this.openField() },
          fieldArt('terrain', r.terrain.id, 'ic'), r.terrain.name, fieldArt('weather', r.weather, 'ic'), r.weatherInfo.name),
        musicButton('stat field-chip'),
      ),
    );
  }

  /** 地形與天氣說明。 */
  private fieldPanel(): HTMLElement {
    const r = this.run, t = r.terrain, w = r.weatherInfo;
    return h('div', { class: 'field-panel' },
      h('div', { class: 'field-row' }, fieldArt('terrain', t.id), h('div', null, h('b', null, `地形：${t.name}`), h('p', null, t.story), modLines(t.mods))),
      h('div', { class: 'field-row' }, fieldArt('weather', w.id), h('div', null, h('b', null, `第 ${r.wave + 1} 波天氣：${w.name}`), h('p', null, w.story), modLines(w.mods))),
      ruleLines(this.volume.week));
  }

  private openField() {
    const close = modal(h('div', null, h('h3', null, '🗺 戰場地形與天氣'), this.fieldPanel(),
      h('p', { class: 'note' }, '地形整卷不變，天氣每波答題前決定。依地形天氣挑軍種、擺陣型，打起來更輕鬆！'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => close() }, '知道了'))), { closable: true });
  }

  private confirmExit() {
    if (this.run.phase === 'won' || this.run.phase === 'lost') return this.ctx.exit();
    const saved = this.run.endless ? undefined : this.savedRuns[this.volume.id];
    const kept = saved ? `進度已存，下次可從第 ${saved.wave + 1} 波接續，這一波的布陣和戰鬥要重來。` : '守住第 1 波後才會存進度，現在離開要從第 1 波重新開始。';
    const close = modal(
      h('div', null,
        h('h3', null, this.run.endless?'結束本次死守梁山？':'離開這一卷？'),
        h('p', null, this.run.endless?'保留已結算的最佳紀錄，下次從第 1 波開始。':kept+'答錯的題目會收進錯題本。'),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => close() }, '繼續玩'), h('button', { class: 'btn danger', onclick: () => { close(); if (this.keepWrong()) this.ctx.persist(); this.ctx.exit(); } }, '離開')),
      ),
    );
  }

  // ── 左：轉輪機＋兵書 ──
  /** inLine＝在成立的連線上；dim＝轉完但沒連上（變暗）；stamp＝英雄格蓋的印章文字。 */
  private cellEl(c: Cell, i: number, inLine: boolean, dim = false, stamp = ''): HTMLElement {
    const el = h('div', { class: `cell cell-${c.kind}${inLine ? ' line' : ''}${dim ? ' dim' : ''}${stamp ? ' summoned' : ''}`, 'aria-label': `第 ${i + 1} 格` });
    let name = '空格';
    // 同陣營的肉球同一個顏色（兵符與英雄格都是），一眼看出誰能連線
    if (c.kind === 'troop' || c.kind === 'hero') el.classList.add(`f-${c.faction}`);
    if (c.kind === 'troop') {
      const f = FACTIONS[c.faction];
      name = f.troop;
      el.append(slotIcon(c.faction, h('span', { class: 'troop', style: `--fc:${f.color}` }, f.short), true));
    } else if (c.kind === 'hero') {
      el.classList.add('cell-hero');
      el.style.setProperty('--fc', FACTIONS[c.faction].color);
      name = HERO_BY_ID[c.heroId].name;
      el.append(heroFace(c.heroId, 'slot-hero',awakened(this.captain,c.heroId)));
    } else if (c.kind === 'wild') {
      name = '帥旗';
      el.append(slotIcon('wild', h('span', { class: 'troop wild' }, '帥'), true));
    } else if (c.kind === 'silver') {
      name = '銀兩';
      el.append(slotIcon('silver', h('span', { class: 'sym' }, '💰'), true));
    } else if (c.kind === 'book') {
      name = BOOK_BY_ID[c.bookId].name;
      el.append(slotIcon('book', h('span', { class: 'sym' }, '📜'), true));
    } else {
      el.append(h('span', { class: 'sym dim' }, '・'));
    }
    el.title = name;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `第 ${i + 1} 格，${name}${stamp ? '，' + stamp : ''}`);
    return el;
  }

  /** 在轉輪上畫出成立的連線：一串陣營色的小腳印，從第一格一路走到第三格。 */
  private lineOverlay(lines: { cells: number[]; faction: FactionId | null }[]): HTMLElement {
    const pt = (i: number) => [((i % 3) * 2 + 1) * 50 / 3, (Math.floor(i / 3) * 2 + 1) * 50 / 3];
    // 腳印（Codex 畫的 paw-print.png，白色部分染成陣營色）踩在格子之間的縫上，不蓋住頭像：每道縫左右腳各一步
    const STEPS = [0.22, 0.28, 0.72, 0.78];
    const el = h('div', { class: 'line-overlay', 'aria-hidden': 'true' });
    lines.forEach((l, li) => {
      const [x1, y1] = pt(l.cells[0]), [x2, y2] = pt(l.cells[2]);
      const color = l.faction ? FACTIONS[l.faction].color : '#e0a800';
      const ang = Math.atan2(y2 - y1, x2 - x1), deg = (ang * 180) / Math.PI + 90;
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      STEPS.forEach((t, k) => {
        const side = k % 2 ? 5.5 : -5.5; // 左右腳交錯，分開一點避開格子中間的字
        const x = x1 + (x2 - x1) * t + nx * side, y = y1 + (y2 - y1) * t + ny * side;
        el.append(h('span', { class: 'paw', style: `left:${x.toFixed(2)}%;top:${y.toFixed(2)}%;--rot:${deg.toFixed(1)}deg;--fc:${color};animation-delay:${(li * STEPS.length + k) * 90}ms` },
          h('img', { src: asset('assets/ui/paw-print.png'), alt: '', draggable: 'false' })));
      });
    });
    return el;
  }

  private leftPanel(): HTMLElement {
    const r = this.run;
    const prepping = r.phase === 'prep';
    const out = r.collected ? r.lastOutcome : null;
    const lineCells = new Set(out && r.grid ? [...out.lines.flatMap((l) => l.cells), ...(out.silverLines ?? []).flat()] : []);
    // 銀兩連線：轉完就亮金色（不用等按「出兵！」）
    if (!out && r.grid && !this.spinning && !this.cascading) for (const l of evaluate(r.grid).silverLines) l.forEach((i) => lineCells.add(i));
    const grid = h('div', { class: `reels${this.spinning ? ' spinning' : ''}` });
    const cells = r.grid ?? Array.from({ length: 9 }, () => ({ kind: 'empty' }) as Cell);
    // 轉完之後：沒連上的兵符、英雄、帥旗變暗；召喚到的英雄格蓋「出陣！」或「升星！」
    const summoned = new Map(r.lastSummons.map((s) => [s.heroId,
      s.isNew ? (r.battle?.heroes.some(h => h.heroId === s.heroId) ? '出陣！' : '待編入') : '升星！']));
    const fresh = new Set(r.collected ? [] : r.freshCells);
    // 連線提示：差一格的線（轉完才算，轉動中不能先洩漏結果）
    const showHints = !!r.grid && !this.spinning && !this.cascading;
    const near: NearLine[] = showHints ? nearLines(r.grid!).slice(0, r.collected ? 2 : 3) : [];
    const nearCells = new Set(near.flatMap((n) => n.cells.filter((i) => i !== n.missing)));
    const missing = new Set(near.map((n) => n.missing));
    cells.forEach((c, i) => {
      const inLine = lineCells.has(i);
      const dim = !!out && !inLine && (c.kind === 'troop' || c.kind === 'hero' || c.kind === 'wild');
      const stamp = out && inLine && c.kind === 'hero' ? summoned.get(c.heroId) ?? '' : '';
      const el = this.cellEl(c, i, inLine, dim, stamp);
      if (fresh.has(i)) el.classList.add('fresh');
      if (!inLine && missing.has(i) && !(r.collected && out?.lines.length)) el.classList.add('missing');
      else if (!inLine && nearCells.has(i) && !r.collected) el.classList.add('near');
      grid.append(el);
    });
    if (out && r.grid && out.lines.length) grid.append(this.lineOverlay(out.lines));
    // 乾坤篇：格子交界處的 ⟳，把那個 2×2 區塊順時針轉 90 度
    if (prepping && r.grid && !r.collected && r.rotatesLeft > 0 && !this.spinning && !this.cascading) {
      const layer = h('div', { class: 'rotate-layer' });
      for (const tl of ROTATE_CORNERS) {
        const x = ((tl % 3) + 1) * 100 / 3, y = (Math.floor(tl / 3) + 1) * 100 / 3;
        layer.append(h('button', { class: 'rotate', style: `left:${x.toFixed(2)}%;top:${y.toFixed(2)}%`, title: '乾坤篇：把這個 2×2 區塊順時針轉 90 度', 'aria-label': `旋轉第 ${Math.floor(tl / 3) + 1} 列第 ${(tl % 3) + 1} 行起的 2×2 區塊`, onclick: () => { r.rotate(tl); this.update(); } }, '⟳'));
      }
      grid.append(layer);
    }

    const canReroll = prepping && r.grid && !r.collected && r.tokens.reroll > 0;
    const rerolls = h('div', { class: 'reroll-col' });
    for (let row = 0; row < 3; row++) {
      rerolls.append(h('button', { class: 'reroll', disabled: !canReroll, title: `重轉第 ${row + 1} 列`, 'aria-label': `重轉第 ${row + 1} 列`, onclick: () => { r.reroll(row); this.update(); } }, '↻'));
    }

    const inBattle = r.phase === 'battle';
    const canSpin = (r.canSpin || r.canEmergencySpin) && !this.spinning;
    // 鐘槌：敲鐘就轉石碣
    const lever = h('button', { class: `mallet${canSpin ? '' : ' off'}${this.spinning ? ' striking' : ''}`, disabled: !canSpin, 'aria-label': '敲鐘轉陣', title: '敲鐘轉陣' },
      h('img', { class: 'bell-img', src: asset(inBattle?'assets/ui/orders/bell.webp':'assets/ui/bell.png'), alt: '', draggable: 'false' }),
      h('img', { class: 'mallet-img', src: 'assets/ui/mallet.png', alt: '', draggable: 'false' }));
    lever.addEventListener('click', () => this.doSpin());

    // 微移：每個直行下面一顆 ↓
    const canNudge = prepping && r.grid && !r.collected && r.nudgesLeft > 0 && !this.spinning;
    const suggestions = canNudge && r.grid ? nudgeHints(r.grid) : [];
    const nudges = h('div', { class: 'nudge-row' });
    for (let col = 0; col < 3; col++) {
      const hint = suggestions.find((entry) => entry.col === col);
      const label = `微移第 ${col + 1} 直行`;
      const title = hint ? `${label}可連成${hint.factions.map(facName).join('、')}` : `${label}（往下推一格）`;
      nudges.append(h('button', { class: hint ? 'nudge recommended' : 'nudge', disabled: !canNudge, title, 'aria-label': title, onclick: () => { r.nudge(col); this.update(); } }, '⇩'));
    }
    const roster = `武將 ${r.battle?.generalCount ?? Math.min(r.army.size, r.generalCap)}/${r.generalCap}・小兵 ${r.battle?.soldierCount ?? r.troops.length}/${r.soldierCap}`;
    const nextTs = r.nextTianshuAt;
    const machine = h(
      'section',
      { class: 'machine frame' },
      h('div', { class: 'machine-top' }, h('span', { class: 'spins' }, `💰 ${r.silver} 兩`), h('span', { class: 'note light' }, inBattle ? `緊急敲鐘剩 ${r.emergencyLeft} 次` : `第 ${r.spinsThisWave+1} 轉 ${r.spinCost} 兩${r.spinDiscount ? '（蓄勢）' : ''}・微移 ${r.nudgesLeft}${r.has('qiankun') ? `・乾坤 ${r.rotatesLeft}` : ''}`)),
      h('div', { class: 'roster-count note' }, roster),
      h('div', { class: 'ts-count', title: `拉霸每累計轉 ${C.tianshu.every} 次，九天玄女授天書三選一` }, nextTs === null ? `📖 天書已授完（共 ${r.tianshu.length} 本）` : `📖 再轉 ${nextTs - r.totalSpins} 次得天書`),
      h('div', { class: 'machine-body stele-body' },
        h('div', { class: 'stele', style: PAW_VARS }, h('img', { class: 'stele-img', src: 'assets/ui/stele.png', width: 600, height: 760, alt: '天命石碣', draggable: 'false' }), h('div', { class: 'stele-face' }, grid), rerolls, nudges)),
    );

    machine.append(h('div', { class: 'nudge-advice' },
      ...suggestions.map(({ col, factions }) => h('span', null, `⇩ 第 ${col + 1} 直行可連成${factions.map(facName).join('、')}`))));

    if(prepping&&!this.spinning&&!this.cascading&&r.grid)this.el.dataset.arrange=r.collected?'deploy':'grid';
    const ctrl = h('div', { class: 'machine-ctrl' });
    if (this.spinning) {
      ctrl.append(h('button', { class: 'btn primary', disabled: true }, '轉動中…'));
    } else if (this.cascading) {
      ctrl.append(h('button', { class: 'btn primary', disabled: true }, '⛓ 連環落下中…'));
    } else if (prepping && r.tianshuOffers.length) {
      ctrl.append(h('button', { class: 'btn primary go', onclick: () => this.openTianshu() }, '📖 選一本天書'));
    } else if (prepping && r.cascadeReady && !this.spinning) {
      ctrl.append(h('button', { class: 'btn primary go', onclick: () => this.runCascade() }, '⛓ 連環落下！'));
    } else if (prepping && r.grid && !r.collected && !this.spinning) {
      ctrl.append(h('button', { class: 'btn primary', onclick: () => { r.collect(); this.afterCollect(); } }, '出兵！'));
    } else {
      const label = inBattle
        ? (r.canEmergencySpin ? `🚨 緊急敲鐘 💰${r.emergencyCost}` : r.emergencyLeft <= 0 ? '本波緊急敲鐘用完了' : r.needsMerge ? '武將超限中，不能敲鐘' : `銀兩不夠緊急敲鐘（要 💰${r.emergencyCost}）`)
        : !prepping ? '答完題才能拉霸' : r.needsMerge ? '先選一位武將被吸收' : canSpin ? `🔔 敲鐘轉陣（💰${r.spinCost}）` : '銀兩不夠了';
      ctrl.append(h('button', { class: `btn primary${inBattle && r.canEmergencySpin ? ' emergency' : ''}`, disabled: !canSpin, onclick: () => (r.needsMerge && prepping ? this.openMerge() : this.doSpin()) }, label));
    }
    // 預留收穫欄高度，轉動中與停下後的石碣尺寸一致。
    const gains = h('div', { class: 'machine-gains' });
    machine.append(gains);
    // 還沒按「出兵！」：石碣下方先列出這一轉會拿到什麼（角色、小兵、銀兩、兵書）
    if (prepping && r.grid && !r.collected && !this.spinning && !this.cascading) {
      const ev = evaluate(r.grid);
      const parts: string[] = [];
      for (const id of ev.heroes) parts.push(`🎉 ${HERO_BY_ID[id].name}${r.army.has(id) ? '升星' : '出陣'}`);
      const troops = new Map<string, number>();
      for (const f of ev.soldiers) { const name = f ? FACTIONS[f].troop : '小兵'; troops.set(name, (troops.get(name) ?? 0) + 1); }
      for (const [name, n] of troops) parts.push(`⚔ ${name} ×${n}`);
      if (ev.silver) parts.push(`💰+${ev.silver}${ev.silverLines.length ? '（銀兩連線加倍）' : ''}`);
      if (ev.books.length) parts.push(`📜${ev.books.map((b) => BOOK_BY_ID[b].name).join('、')}`);
      if (ev.heroes.length) {
        const before = bondTiers((id) => r.army.has(id)), after = bondTiers((id) => r.army.has(id) || ev.heroes.includes(id));
        for (const bd of BONDS) if ((after.get(bd.id) ?? 0) > (before.get(bd.id) ?? 0)) parts.push(`🤝 湊成「${bd.name}」`);
      }
      if (!ev.lines.length) parts.push('沒有兵種連線，不出兵');
      gains.append(h('div', { class: 'gains preview' }, h('b', null, '這一轉可得：'), ...parts.map((t) => h('span', { class: 'gain' }, t))));
    }
    // 鐘放在敲鐘大按鈕左邊（不占石碑的寬高，石碑才能放到最大；2026-12-12 老師回饋）
    ctrl.prepend(lever);
    machine.append(ctrl);
    if (r.phase === 'prep' || r.phase === 'battle') machine.append(this.floatHints(true));

    if (out && r.grid && !this.spinning && !this.cascading) {
      // 一行摘要：誰出陣、出了哪些小兵、拿到什麼；連線細節放在滑鼠提示
      const parts: string[] = [];
      for (const s of r.lastSummons) parts.push(`🎉 ${HERO_BY_ID[s.heroId].name}${s.isNew ? '出陣' : `升${'★'.repeat(starOf(s.copies))}`}`);
      const troopCount = new Map<string, number>();
      for (const f of out.soldiers) { const name = f ? FACTIONS[f].troop : '小兵'; troopCount.set(name, (troopCount.get(name) ?? 0) + 1); }
      let overflow = r.overflowTroops;
      for (const [name, n] of troopCount) { const shown = Math.max(0, n - overflow); overflow = Math.max(0, overflow - n); if (shown) parts.push(`⚔ ${name} ×${shown}`); }
      if (r.overflowTroops) parts.push(`小兵滿員 💰+${r.overflowTroops * C.slot.overflowSilver}`);
      if (out.silver) parts.push(`💰+${out.silver}${out.silverLines?.length ? '（銀兩連線加倍）' : ''}`);
      if (out.books.length) parts.push(`📜${out.books.map((b) => BOOK_BY_ID[b].name).join('、')}`);
      for (const sg of r.newSigils) parts.push(`🔖${HERO_BY_ID[sg.heroId].name}得到印記「${SIGIL_BY_ID[sg.id].name}」`);
      if (r.pityUsed) parts.unshift('🍀保底');
      if (r.lastSummons.some((s) => s.isNew && s.heroId === r.firstAid)) parts.unshift('🛡 梁山支援');
      const detail = out.lines.map((l) => `${lineName(l.cells)}（${l.faction ? FACTIONS[l.faction].name : '任意陣營'}${l.heroes.length ? '・' + l.heroes.map((id) => HERO_BY_ID[id].name).join('、') : '・小兵'}）`).join('、');
      gains.append(h('div', { class: 'gains', title: detail ? `連線：${detail}` : '' }, ...(parts.length ? parts : ['沒有連線，這一轉沒有出兵']).map((t) => h('span', { class: 'gain' }, t))));
    }

    return h('div', { class: 'left' }, machine, this.itemTray());
  }

  /** 寬螢幕顯示在戰場左上，窄螢幕顯示在石碣下方。 */
  private floatHints(inline = false): HTMLElement {
    const r = this.run;
    const ready = r.grid && !this.spinning && !this.cascading;
    const content = ready
      ? this.lineHints(nearLines(r.grid!).slice(0, r.collected ? 2 : 3), r.phase === 'prep' && !r.collected && r.nudgesLeft > 0)
      : h('div', { class: 'line-hints' }, this.spinning || this.cascading ? '轉輪停下後顯示結果' : '敲鐘後顯示連線和微移建議');
    const inBattle = r.phase === 'battle';
    const panel = h('details', { class: `lh-slot${inline ? ' lh-compact' : ''}`, open: inBattle ? this.battleHintsOpen : this.lineHintsOpen },
      h('summary', null, '連線提示'), content);
    panel.addEventListener('toggle', () => {
      if (!panel.isConnected || (inBattle ? this.battleHintsOpen : this.lineHintsOpen) === panel.open) return;
      if (inBattle) this.battleHintsOpen = panel.open;
      else this.lineHintsOpen = panel.open;
      for (const other of this.el.querySelectorAll<HTMLDetailsElement>('details.lh-slot')) {
        other.open = panel.open;
      }
      if (!inBattle) {
        try { localStorage.setItem(LINE_HINTS_KEY, panel.open ? '1' : '0'); } catch { /* 當局狀態仍有效 */ }
      }
    });
    return panel;
  }

  /** 拉霸後的連線提示：現在會出什麼、微移建議、差一格的線。 */
  private lineHints(near: NearLine[], canNudge: boolean): HTMLElement {
    const r = this.run, g = r.grid!;
    const items: HTMLElement[] = [];
    const lines = r.collected ? r.lastOutcome?.lines ?? [] : evaluate(g).lines;
    for (const l of lines) items.push(h('li', { class: 'ok' }, `✔ ${lineName(l.cells)}：${facName(l.faction)}三格連線 → ${lineResult(l)}`));
    if (!r.collected && canNudge) {
      for (const nh of nudgeHints(g).slice(0, 2)) items.push(h('li', { class: 'tip' }, `⇩ 按第 ${nh.col + 1} 直行下面的 ⇩ 微移，可以連成${nh.factions.map(facName).join('、')}`));
    }
    if (!r.collected || !lines.length) {
      for (const n of near) {
        const cur = g[n.missing];
        const why = cur.kind === 'troop' || cur.kind === 'hero' ? `被${FACTIONS[cur.faction].name}擋住` : '不是兵符';
        items.push(h('li', { class: 'near' }, `${r.collected ? '差一點' : '差一格'}：${lineName(n.cells)}的${facName(n.faction)}，「${CELL_NAME[n.missing]}」那格${why}`));
      }
    }
    if (!items.length) items.push(h('li', { class: 'none' }, '這一轉沒有差一格的線，再敲一次鐘吧！'));
    const rule = '同顏色的肉球是同陣營（紅步軍、橘馬軍、藍水軍、紫軍師營，金色帥旗可代替任何陣營），三格連成橫、直、斜一線就出兵。';
    return h('div', { class: 'line-hints', title: rule },
      h('ul', null, ...items.slice(0, 4)),
      // 剛開始玩的前幾轉才顯示規則，之後放在滑鼠提示
      r.totalSpins <= 3 ? h('small', { class: 'lh-rule' }, rule) : null);
  }

  /** 商店內容（彈窗裡）。 */
  private shopBody(refresh: () => void): HTMLElement {
    const r = this.run;
    const shop = h('div', { class: 'book-row' });
    for (const id of r.shopOffers) {
      const b = BOOK_BY_ID[id];
      shop.append(h('button', { class: 'book', disabled: r.phase !== 'prep' || r.silver < b.price, title: b.desc, onclick: () => { r.buyBook(id); toast(`買了〈${b.name}〉，放進我的兵書`, 1800); this.update(); refresh(); } }, bookArt(id), h('b', null, b.name), h('small', null, b.desc), h('span', { class: 'price' }, `💰${b.price}`)));
    }
    if (!r.shopOffers.length) shop.append(h('p', { class: 'note' }, '商店賣完了'));
    // 練兵：整卷有效的小兵升級
    const drill = h('div', { class: 'book-row drill-row' });
    const pct = Math.round(C.barracks.perLv * 100);
    for (const f of FACTION_IDS) {
      const lv = r.barracks[f], price = r.drillPrice(f), max = C.barracks.prices.length;
      const s = C.soldiers[f];
      const now = 1 + lv * C.barracks.perLv;
      const img = h('img', { class: 'book-art', src: asset(`assets/soldiers/${f}.png`), alt: '', draggable: 'false' });
      drill.append(h('button', {
        class: 'book drill', disabled: price === null || r.phase !== 'prep' || r.silver < price,
        title: `${s.name}攻擊與血量 +${pct}%`,
        onclick: () => {
          r.upgradeBarracks(f);
          toast(`${FACTIONS[f].name}練兵到 Lv${r.barracks[f]}，${s.name}更強了！`, 1800);
          this.update();
          refresh();
        },
      }, img, h('b', null, `${s.name} Lv${lv}/${max}`),
        h('small', null, `攻 ${+(s.atk * now).toFixed(1)}・血 ${Math.round(s.hp * now)}`),
        h('span', { class: 'price' }, price === null ? '滿級' : `💰${price}`)));
    }
    const pool = HEROES.filter((x) => r.unlocked.includes(x.id));
    const cheapest = Math.min(...pool.map((x) => r.recruitPrice(x.id)));
    const recruit = h('button', {
      class: 'book recruit', disabled: r.phase !== 'prep' || r.recruitUsed || r.silver < cheapest,
      onclick: () => this.openRecruit(refresh),
    }, bookArt('recruit'), h('b', null, '招安令'), h('small', null, r.recruitUsed ? '這一波用過了' : '指定一位好漢加入（重複的就升星）'),
      h('span', { class: 'price' }, `💰${C.recruit.price.common}～${C.recruit.price.legend}`));
    const promotions = r.eligibleSoldiers.length ? h('button', {
      class: 'btn primary soldier-promote',
      onclick: () => this.openSoldierPromotion(refresh),
    }, '替滿級小兵轉職') : null;
    return h('div', { class: 'dock-panel' },
      h('h3', null, '🏪 兵書商店'), h('p', { class: 'note' }, `布陣時才能買，每波換貨。目前有 💰${r.silver} 兩。`), shop,
      h('h3', { class: 'drill-title' }, '⚔ 練兵'), h('p', { class: 'note' }, `每升一級，該陣營小兵攻擊與血量 +${pct}%，整卷有效，場上的小兵也立刻變強。`), drill,
      h('p', { class: 'note' }, '兵種練到滿級後，每卷可挑一名同兵種的小兵免費轉職。'), promotions,
      h('h3', { class: 'drill-title' }, '🏳 招安令'), h('p', { class: 'note' }, '不靠拉霸碰運氣，直接挑一位已解鎖的好漢。每波限 1 次，價格依稀有度（普通／精英／傳奇）。'), h('div', { class: 'book-row' }, recruit));
  }

  private openSoldierPromotion(refresh: () => void) {
    const r = this.run;
    const content = h('div', { class: 'branch soldier-jobs' });
    let close = () => {};
    const title = h('h3', null, '精銳小兵轉職');
    const cancel = h('button', { class: 'btn', onclick: () => close() }, '取消');
    const spotName = (y: number) => y < 38 ? '上方' : y < 62 ? '中間' : '下方';
    const eligible = [...r.eligibleSoldiers].sort((a, b) => a.homeY - b.homeY || b.homeX - a.homeX);
    const list = h('div', { class: 'pick-list' });
    for (const [index, soldier] of eligible.entries()) {
      const lane = spotName(soldier.homeY);
      const order = eligible.slice(0, index).filter(h => spotName(h.homeY) === lane).length + 1;
      const spot = `${lane}・第 ${order} 名可轉職小兵`;
      const name = C.soldiers[soldier.faction].name;
      list.append(h('button', { class: 'pick', onclick: () => {
        const choices = h('div', { class: 'branch-list' });
        for (const id of SOLDIER_JOB_IDS.filter(id => SOLDIER_JOBS[id].faction === soldier.faction)) {
          const job = SOLDIER_JOBS[id];
          choices.append(h('button', { class: 'branch-card soldier-job', onclick: () => {
            r.promoteSoldier(soldier.uid, id);
            close();
            toast(`${name}已轉職為${job.name}`);
            this.update();
            refresh();
          } }, h('b', null, h('img',{class:'job-mark',alt:'',src:asset('assets/fx/field/'+id+'.webp')}),job.name), h('small', null, job.detail)));
        }
        content.replaceChildren(title, h('p', { class: 'note' }, `${spot}・精銳${name}`), choices,
          h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: showSoldiers }, '返回挑選小兵'), cancel));
      } }, h('img', { class: 'book-art', src: asset(`assets/soldiers/${soldier.faction}.png`), alt: '' }),
      h('b', null, `精銳${name}`), h('small', null, spot)));
    }
    const showSoldiers = () => content.replaceChildren(title, h('p', { class: 'note' }, '選一名小兵。轉職保留練兵加成，持續到這一卷結束。'), list,
      h('div', { class: 'actions' }, cancel));
    showSoldiers();
    close = modal(content, { closable: true });
  }

  /** 招安令：挑一位已解鎖的好漢。 */
  private openRecruit(refresh: () => void) {
    const r = this.run;
    const RAR = { common: '普通', elite: '精英', legend: '傳奇' } as const;
    const list = h('div', { class: 'pick-list recruit-list' });
    let close = () => {};
    for (const hero of HEROES.filter((x) => r.unlocked.includes(x.id))) {
      const price = r.recruitPrice(hero.id);
      const copies = r.army.copies.get(hero.id) ?? 0;
      list.append(h('button', { class: 'pick recruit-pick', disabled: r.silver < price, title: `${hero.skill.name}：${hero.skill.desc}`, onclick: () => {
        const sm = r.recruit(hero.id);
        task('spin');
        close();
        toast(sm.isNew ? `🏳 ${hero.name} 受招安，加入梁山！` : `🏳 ${hero.name} 受招安，升到 ${'★'.repeat(starOf(sm.copies))}`, 2400);
        this.sigilToasts();
        this.flushUltUps();
        refresh();
        this.update();
        if (r.needsMerge) this.openMerge();
        else if (r.pendingBranch.length || r.pendingPath) this.openBranch();
      } }, heroToken(hero.id, { size: 'sm', star: copies ? starOf(copies) : undefined, face: true, evolved:awakened(this.captain,hero.id) }),
        h('small', null, `${RAR[hero.rarity]}・💰${price}`), copies ? h('small', { class: 'dim' }, '已在隊上（升星）') : null));
    }
    close = modal(h('div', { class: 'merge' }, h('h3', null, '🏳 招安令：挑一位好漢'), h('p', { class: 'note' }, `目前有 💰${r.silver} 兩。已經在隊上的好漢會吸收升星，也可能得到印記。`), list,
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => close() }, '取消'))), { closable: true });
  }

  /** 新印記的提示。 */
  private sigilToasts() {
    for (const sg of this.run.newSigils) toast(`🔖 ${HERO_BY_ID[sg.heroId].name} 得到印記「${SIGIL_BY_ID[sg.id].name}」：${SIGIL_BY_ID[sg.id].desc}`, 3000);
  }

  /** 印記徽章（同種疊加顯示 ×n）。 */
  private sigilBadges(heroId: string): HTMLElement | null {
    const list = this.run.sigils.get(heroId);
    if (!list?.length) return null;
    const count = new Map<SigilId, number>();
    for (const id of list) count.set(id, (count.get(id) ?? 0) + 1);
    return h('span', { class: 'sigils' }, ...[...count].map(([id, n]) => {
      // Codex 畫的印記徽章；載入失敗就退回單字
      const img = h('img', { class: 'sigil-img', src: asset(`assets/ui/sigils/${id}.png`), alt: SIGIL_BY_ID[id].glyph, draggable: 'false' });
      const badge = h('span', { class: `sigil s-${id}`, title: `${SIGIL_BY_ID[id].name}${n > 1 ? ` ×${n}` : ''}：${SIGIL_BY_ID[id].desc}（每層）` }, img, n > 1 ? h('sub', null, String(n)) : null);
      img.addEventListener('error', () => { img.replaceWith(SIGIL_BY_ID[id].glyph); badge.classList.add('text'); });
      return badge;
    }));
  }

  /**
   * 轉盤下方：已得到的「規則篇」天書（改寫拉霸連線規則，整卷有效）。
   * 2026-12-12 老師要求：只放規則篇；兵書照舊在右側「兵書」鈕。還沒有規則篇就不顯示。
   */
  private itemTray(): HTMLElement | null {
    const r = this.run;
    const rules = r.tianshu.filter((id) => TIANSHU_BY_ID[id].kind === 'rule');
    if (!rules.length) return null;
    const tray = h('section', { class: 'item-tray frame', 'aria-label': '規則篇天書' },
      h('b', { class: 'tray-title' }, '📖 規則篇天書（整卷有效）'),
      h('div', { class: 'tray-row' }, ...rules.map((id) => {
        const t = TIANSHU_BY_ID[id];
        const extra = id === 'qiankun' ? `・本波剩 ${r.rotatesLeft} 次` : '';
        return h('span', { class: `tray-ts${t.tian ? ' tian' : ''}`, title: `${t.name}：${t.desc}` }, h('b', null, t.name + extra), h('small', null, t.desc));
      })));
    const compact = h('button', { class: 'btn tray-toggle', onclick: () => {
      const close = modal(h('div', { class: 'summary' }, tray.cloneNode(true),
        h('button', { class: 'btn', onclick: () => close() }, '關閉')), { closable: true });
    } }, `📖 規則篇天書 ×${rules.length}　查看`);
    return h('div', { class: 'tray-container' }, compact, tray);
  }

  /** 我的兵書（彈窗裡）：布陣與戰鬥中都能用。 */
  private booksBody(close: () => void): HTMLElement {
    const r = this.run;
    const active = r.phase === 'prep' || r.phase === 'battle';
    const inv = h('div', { class: 'book-row' });
    // 同一種兵書合併成一張，標 ×2、×3…（2026-12-12 老師要求）
    const count = new Map<string, number>();
    for (const id of r.books) count.set(id, (count.get(id) ?? 0) + 1);
    for (const [id, n] of count) {
      const b = BOOK_BY_ID[id];
      inv.append(h('button', { class: 'book owned', disabled: !active, title: b.desc, 'aria-label': `使用${b.name}${n > 1 ? `（共 ${n} 本）` : ''}`, onclick: () => { close(); this.useBook(id); } },
        bookArt(id), h('b', null, `使用 ${b.name}`), h('small', null, b.desc), n > 1 ? h('span', { class: 'book-n' }, `×${n}`) : null));
    }
    if (!r.books.length) inv.append(h('p', { class: 'note' }, '還沒有兵書。轉到 📜 兵書格，或在商店購買。'));
    return h('div', { class: 'dock-panel' }, h('h3', null, '📜 我的兵書'), h('p', { class: 'note' }, '布陣和戰鬥中都能使用。'), inv);
  }

  /** 打開圖示列的彈窗；body 會在買東西後重畫。 */
  private openDock(kind: 'shop' | 'books' | 'army' | 'rule') {
    if(kind==='rule')return this.showRules();
    const wrap = h('div',{'data-dock':kind});
    let close = () => {};
    const draw = () => {
      const body = kind === 'shop' ? this.shopBody(draw) : kind === 'books' ? this.booksBody(() => close()) : this.armyBody();
      wrap.replaceChildren(body, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => close() }, '關閉')));
    };
    draw();
    close = modal(wrap, { closable: true });
  }

  /** 石碣規則（第一次布陣自動跳出，之後按 ？ 再看）。 */
  private showRules() {
    const r=this.run;
    openGuide('石碣怎麼玩',[
      ['敲鐘連線','bell',[
        ['先敲鐘，再看連線','每波首轉 '+C.economy.spinCost+' 兩。下一轉多花 '+C.economy.spinCostStep+' 兩，下一波回到起價。'],
        ['同色 3 格排成一線','橫、直、斜共 8 條線。兵符和英雄格都算，金色帥旗可補任何一色。紅色是步軍、橘色是馬軍、藍色是水軍、紫色是軍師營。'],
        ['連線能得什麼？','線上有好漢頭像就召喚那位武將，重複召喚能升星。沒有頭像就出 1 名小兵。'],
        ['銀兩也能連線','3 格銀兩排成一線，線上這幾格的銀兩加倍。']]],
      ['微移招兵','reroll',[
        ['差一格就按 ⇩','每波有 '+C.slot.nudgesPerWave+' 次免費微移，能將一整行往下移。也可以花重轉令，按 ↻ 重轉一列。'],
        ['何時一定會出武將？','連續 '+C.slot.pityAfter+' 轉沒召喚到武將，下一轉保證連到英雄格。'],
        ['武將、小兵分開算','武將可上場 '+r.generalCap+' 位，小兵可上場 '+r.soldierCap+' 名。小兵滿員後再招，每名改發 '+C.slot.overflowSilver+' 兩。'],
        ['招安令','每波可在商店花銀兩指定 1 位已解鎖的好漢。']]],
      ['升星與鎖定','star',[
        ['滿員時怎麼辦？','武將超過名額時，先選一位讓其他武將吸收，再繼續出戰。'],
        ['先鎖定主力','在武將清單按 🔒，鎖住的好漢不會被吸收。'],
        ['印記可以疊加','重複召喚或吸收武將時，有 '+Math.round(C.sigil.chance*100)+'% 機率得到神力、神行、鐵布衫、破甲或回春印記。每人最多 '+C.sigil.maxPerHero+' 個。'],
        ['三星絕技','湊到 '+C.army.starCopies[2]+' 張就升到三星，學會原著典故絕技，每波自動發動 1 次。']]],
      ['練兵與天書','tianshu',[
        ['商店練兵','花銀兩提升一個陣營的小兵。每級攻擊與血量增加 '+Math.round(C.barracks.perLv*100)+'%，最多 '+C.barracks.prices.length+' 級，整卷有效。'],
        ['九天玄女授天書','石碣每累計轉 '+C.tianshu.every+' 次，可從 3 本天書挑 1 本。若都不想要，可加考 1 題，答對就換 3 本。越到後面越容易遇到天罡級天書。'],
        ['看天氣再布陣','本卷地形為「'+r.terrain.name+'」。每波答題前會決定晴、陰、雨、雪，影響不同軍種。點上方地形天氣查看加成與限制。']]],
      ['兩軍混戰','gate',[
        ['自由布陣、近身混戰','布陣區內可任意拖曳站位，下一波沿用。開戰後近戰衝向最近的敵人，遠程留在後方射擊。敵兵成群湧入，誰都不能越過對方前排繞到身後。'],
        ['守住就有獎勵','敵人只追我方部隊。全軍覆沒扣 '+C.wipePenalty+' 點城防，歸零就失守。時間到仍有人存活就算守住，獲得 '+C.waveReward.flawless+' 兩。每擊倒 '+C.waveReward.killsPerSilver+' 名敵兵加 1 兩，每名精英加 '+C.waveReward.elite+' 兩。'],
        ['緊急敲鐘','戰鬥中每波可再敲 '+C.emergency.perWave+' 次鐘，比布陣時貴 '+C.emergency.surcharge+' 兩，援軍直接上場。']]],
      ['軍令與單挑','battle',[
        ['軍令當波用完','答對 1 題得 20 點，每次下令花 40 點。突擊加快攻速，固守減傷，各持續 5 秒。擂鼓回復存活友軍 20% 體力。'],
        ['突發事件','每波最多 1 次。留意火區、濃霧、側翼援軍或好漢相助。看到糧草車時點 3 次，可得 20 兩。'],
        ['武將單挑','頭目登場時若有武將存活，中頭目有 50% 機率叫陣，魔王必定叫陣。體力最高的武將迎戰，每題 30 秒，答對 2 題可讓敵將暈眩 3 秒。單挑另計，答錯會記入錯題本。']]]
    ]);
  }

  // ── 右：戰場下方的圖示列 ──
  private armyBody(): HTMLElement {
    const r = this.run;
    const list = h('div', { class: 'army-list' });
    const generals = r.army.list().sort((a, b) => b.copies - a.copies);
    for (const g of generals) {
      const fresh = r.lastSummons.some((s) => s.heroId === g.heroId);
      const sk = r.skillOf(g.heroId);
      const locked = r.locked.has(g.heroId);
      list.append(h('div', { class: `general-wrap${locked ? ' locked' : ''}` }, h('button', {
        class: `general${fresh ? ' fresh' : ''}`, title: `${sk.name}：${sk.desc}${starOf(g.copies) >= 3 && ULTIMATES[g.heroId] ? `\n🔥 絕技「${ULTIMATES[g.heroId].name}」：${ULTIMATES[g.heroId].desc}` : ''}（點一下看數值）`, 'aria-label': `${HERO_BY_ID[g.heroId].name}的詳細數值`,
        onclick: () => openHeroCard(g.heroId, { captain:this.captain, collection:r.collection, copies: g.copies, starMult: r.has('xingxiu') ? 1.8 : C.army.starMult, usingAlt: r.altSkill.has(g.heroId), branchDecided: r.branchDecided.has(g.heroId) }),
      }, heroToken(g.heroId, { size: 'sm', star: starOf(g.copies), face: true, evolved:awakened(this.captain,g.heroId) }), h('small', { class: `skill-tag${r.altSkill.has(g.heroId) ? ' alt' : ''}` }, sk.name+(r.paths[g.heroId]&&starOf(g.copies)>=3?'・'+paths[r.paths[g.heroId]][0]:'')+(awakened(this.captain,g.heroId)?'・覺':'')), starOf(g.copies) >= 3 && ULTIMATES[g.heroId] ? h('small', { class: 'skill-tag ult' }, `🔥${ULTIMATES[g.heroId].name}`) : null, this.sigilBadges(g.heroId)),
        h('button', { class: `lock-btn${locked ? ' on' : ''}`, title: locked ? '已鎖定：不會被吸收（點一下解除）' : '鎖定主力，避免被吸收', 'aria-label': `${locked ? '解除鎖定' : '鎖定'}${HERO_BY_ID[g.heroId].name}`, onclick: (ev: Event) => {
          r.toggleLock(g.heroId);
          const btn = ev.currentTarget as HTMLElement;
          const on = r.locked.has(g.heroId);
          btn.classList.toggle('on', on);
          btn.replaceChildren(...iconize(on ? '🔒' : '🔓'));
          btn.closest('.general-wrap')?.classList.toggle('locked', on);
        } }, locked ? '🔒' : '🔓')));
    }
    if (!generals.length) list.append(h('p', { class: 'note' }, '還沒有武將。拉霸湊出同陣營三連線就能召喚！'));
    else list.append(h('p', { class: 'note hc-hint' }, '點武將可以看攻擊、血量等詳細數值。'));

    const buffs: string[] = [];
    if (r.buffs.haste) buffs.push('攻速+20%');
    if (r.buffs.focusHeroId) buffs.push(`${HERO_BY_ID[r.buffs.focusHeroId].name}攻+50%`);
    if (r.buffs.armor) buffs.push('全軍血+30%');
    if (r.buffs.slow) buffs.push('敵移速−20%');

    const legend = h('div', { class: 'legend' }, ...FACTION_IDS.map((f) => h('span', { class: 'legend-item' }, h('span', { class: 'troop mini', style: `--fc:${FACTIONS[f].color}` }, FACTIONS[f].short), `${FACTIONS[f].troop}・${FACTIONS[f].role}`)));

    return h('div', { class: 'dock-panel army' },
      h('div', { class: 'army-head' }, h('h3', null, `👥 梁山武將（${generals.length}）`), h('small', { class: 'note' }, `武將 ${r.generalCap} 位・小兵 ${r.soldierCap} 名。每波沿用上次的布陣。`)),
      list,
      this.synergyPanel(),
      this.bondPanel(),
      r.tianshu.length ? h('p', { class: 'buffs' }, '📖 天書：' + r.tianshu.map((id) => `${TIANSHU_BY_ID[id].name}（${TIANSHU_BY_ID[id].desc}）`).join('、')) : null,
      buffs.length ? h('p', { class: 'buffs' }, '本波加成：' + buffs.join('、')) : null,
      legend,
    );
  }

  /** 戰場下方：審判波／魔王提示＋圖示按鈕列。 */
  private armyPanel(): HTMLElement {
    const r = this.run;
    const icon = (kind: 'shop' | 'books' | 'army' | 'rule', emoji: string, label: string, badge?: number, off = false) =>
      h('button', { class: `dock-btn${off ? ' off' : ''}`, onclick: () => this.openDock(kind), 'aria-label': label },
        h('span', { class: 'dock-emoji' }, emoji), h('span', { class: 'dock-label' }, label), badge ? h('span', { class: 'dock-badge' }, String(badge)) : null);
    const fieldN = r.battle?.generalCount ?? Math.min(r.army.size, r.generalCap);
    const wave = r.spawns;
    const foe = r.isBossWave ? r.boss.id : wave?.[0]?.enemy;
    return h('section', { class: 'dock' },
      r.isJudgmentWave ? h('p', { class: 'boss-warn judge' }, `⚖ 審判波：大軍壓境（軍團波）：敵兵 10 人以上，單兵較弱，小心被包圍。守住獎勵：💰+${C.judgment.reward.silver}、重轉令 +${C.judgment.reward.reroll}`) : null,
      r.isBossWave ? h('p', { class: 'boss-warn' }, `👹 魔王「${r.boss.name}」：${r.boss.skills.map((s) => s.name).join('、')}。` + (r.weaknessRevealed ? `弱點：${FACTIONS[r.boss.weakness].name}（傷害 +30%）` : '弱點未揭露')) : null,
      h('div', { class: 'dock-row' },
        // 寬螢幕時這四顆移到戰場右側排成直的一列（參考老師給的版面圖）
        h('div', { class: 'dock-rail' },
          icon('shop', '🏪', '商店', r.phase === 'prep' ? r.shopOffers.length : 0, r.phase !== 'prep'),
          icon('books', '📜', '兵書', r.books.length),
          icon('army', '👥', `武將 ${fieldN}/${r.generalCap}`, 0),
          icon('rule', '❓', '玩法')),
        h('div', { class: 'war-info' }, this.activeBooks(),
          wave && foe ? h('div', { class: 'scout' },
            h('img', { src: asset('assets/enemies/' + (r.isBossWave ? 'face/' : '') + foe + '.png'), alt: '' }),
            h('div', null, h('b', null, '敵情報告'), h('small', null, this.wavePreview()))) : null),
      ),
      r.phase === 'prep' && !this.spinning && spareSilver(r) ? h('p', { class: 'spare-silver', role: 'status' }, `💰 剩 ${r.silver} 兩，${spareSilver(r)}`) : null,
      // 直向與窄螢幕的石碣在下方，提供捷徑，不必自己往下找
      r.phase === 'prep' ? h('div', { class: 'go-row' },
        h('button', { class: 'btn to-bell', onclick: () => this.el.querySelector('.machine')?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, '🔔 到下方敲鐘'),
        h('button', { class: 'btn primary big go-btn', onclick: () => this.beginBattle() }, '⚔ 開戰')) : null,
    );
  }

  /** 圖示列右邊：本波已使用的兵書，一眼看到目前有哪些加成。 */
  private activeBooks(): HTMLElement {
    const used = this.run.usedBooks;
    return h('div', { class: 'active-books' },
      h('b', { class: 'ab-title' }, '本波兵書'),
      used.length
        ? h('div', { class: 'ab-list' }, ...used.map(({ id, note }) => h('span', { class: 'ab-chip', title: BOOK_BY_ID[id].desc }, bookArt(id), h('span', null, h('b', null, BOOK_BY_ID[id].name), h('small', null, note)))))
        : h('small', { class: 'ab-empty' }, '尚未使用，點「兵書」啟用'));
  }

  /** 陣營羈絆：戰鬥中算場上存活的武將，整備時算已擁有的武將。 */
  private synergyPanel(): HTMLElement {
    const r = this.run;
    const b = r.battle && !r.battle.done ? r.battle : null;
    const owned = r.army.list();
    return h('div', { class: 'synergy' }, ...FACTION_IDS.map((f) => {
      const n = b ? b.synergyCount(f) : owned.filter((g) => HERO_BY_ID[g.heroId].faction === f).length;
      const tier = synergyTier(n);
      const ths = C.synergy.thresholds;
      const syn = SYNERGIES[f];
      const status = tier ? syn.desc(C.synergy.values[f][tier - 1]) : `${ths[0]} 位啟動`;
      const nextTip = tier < ths.length ? `，${ths[tier]} 位：${syn.desc(C.synergy.values[f][tier])}` : '（最高階）';
      return h('span', { class: `syn${tier ? ' on' : ''}`, style: `--fc:${FACTIONS[f].color}`, title: `${FACTIONS[f].name}羈絆「${syn.name}」：目前 ${n} 位${nextTip}` },
        h('b', null, `${FACTIONS[f].name}・${syn.name} ${n}位`), h('small', null, status));
    }));
  }

  /** 聚義來歷：只列出已有成員的組別。 */
  private bondPanel(): HTMLElement | null {
    const r = this.run;
    const b = r.battle && !r.battle.done ? r.battle : null;
    const shown = BONDS.filter((bd) => bd.members.some((id) => r.army.has(id)));
    if (!shown.length) return null;
    return h('div', { class: 'bonds' }, h('b', { class: 'bonds-title' }, '聚義來歷'), ...shown.map((bd) => {
      const n = bondByArmy(bd) || !b ? bd.members.filter((id) => r.army.has(id)).length : b.bondCount(bd);
      const v = bondValue(bd, n);
      const next = bd.thresholds.find((t) => t > n);
      const names = bd.members.map((id) => (r.army.has(id) ? `【${HERO_BY_ID[id].name}】` : HERO_BY_ID[id].name)).join('');
      return h('span', { class: `bond${v ? ' on' : ''}`, title: `${bd.story}\n成員：${names}` },
        h('b', null, `${bd.name} ${n}/${next ?? bd.thresholds[bd.thresholds.length - 1]}`),
        h('small', null, v ? bondDesc(bd, v) : `${bd.thresholds[0]} 位：${bondDesc(bd, bd.values[0])}`),
        h('small', { class: 'dim' }, names));
    }));
  }

  /** 升到 ★★：原招式或典故招式二選一。 */
  private openBranch() {
    const r = this.run;
    if(!r.pendingBranch.length && r.pendingPath){
      const id=r.pendingPath, view=r.phase==='battle'?this.view:null;
      if(view)view.paused=true;
      choosePath(id,key=>{
        r.paths[id]=key;
        r.battle?.empower();
        this.update();
        if(r.pendingPath)this.openBranch();
        else if(view&&!this.closeDuel)view.paused=false;
      });
      return;
    }
    const id = r.pendingBranch[0];
    if (!id) return;
    const hero = HERO_BY_ID[id];
    const view=r.phase==='battle'?this.view:null;
    if(view)view.paused=true;
    const pick = (alt: boolean) => {
      r.chooseBranch(id, alt);
      toast(`${hero.name}${alt ? `改學「${hero.alt.name}」` : `專精「${hero.skill.name}」`}`, 2400);
      close();
      this.update();
      if (r.pendingBranch.length || r.pendingPath) this.openBranch();
      else if(view&&!this.closeDuel)view.paused=false;
    };
    const card = (alt: boolean) => {
      const sk = alt ? hero.alt : hero.skill;
      return h('button', { class: `btn big branch-card${alt ? ' alt' : ''}`, onclick: () => pick(alt) },
        h('span', { class: 'tag' }, alt ? '典故招式' : '原招式'), h('b', null, sk.name), h('small', null, sk.desc));
    };
    const close = modal(h('div', { class: 'branch' },
      h('h3', null, `${hero.name}升到 ★★！選一個招式`),
      heroToken(id, { size: 'md', star: 2, face: true, evolved:awakened(this.captain,id) }),
      h('p', { class: 'note' }, '選了就不能改，整卷有效。'),
      h('div', { class: 'branch-list' }, card(false), card(true)),
    ));
  }

  private wavePreview(): string {
    const counts = new Map<string, number>();
    const mult = this.run.isJudgmentWave ? C.judgment.countMult : 1;
    for (const g of this.run.spawns) counts.set(g.enemy, (counts.get(g.enemy) ?? 0) + Math.round(g.count * mult));
    return `第 ${this.run.wave + 1} 波：` + [...counts].map(([id, n]) => `${this.run.enemyArmy.troopNames?.[id] ?? enemyName(id)}×${n}`).join('、');
  }

  /** 布陣：戰場畫面可拖曳我方單位。 */
  private startDeployView() {
    const canvas = this.el.querySelector('canvas') as HTMLCanvasElement | null;
    const r = this.run;
    if (!canvas || !r.battle) return;
    this.view = new BattleView(canvas, r.battle, this.volume.background, () => {}, this.quality);
    this.view.cardLooks=this.book.equipped;
    this.view.preview = '拖曳調整站位：近戰在前、遠程在後';
    this.view.setDeploy((uid, x, y) => r.moveUnit(uid, x, y));
    this.view.idle();
  }

  private startPreview() {
    const canvas = this.el.querySelector('canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const r = this.run;
    const preview = new Battle({ collection:r.collection, generals: r.army.list(), spawns: [], scale: 1, buffs: emptyBuffs(), gateHp: r.gate, weaknessRevealed: false, weather: r.weather }, new Rng(1));
    for (let i = 0; i < 60; i++) preview.step(); // 讓武將走到待命線
    preview.paths = r.paths;
    preview.masters = new Set(Object.keys(spirits).filter(id=>awakened(this.captain,id)));
    preview.empower();
    preview.events.length = 0;
    this.view = new BattleView(canvas, preview, this.volume.background, () => {}, this.quality);
    this.view.cardLooks=this.book.equipped;
    this.view.preview = r.phase === 'won' || r.phase === 'lost' ? null : this.wavePreview();
    this.view.idle();
  }

  // ── 答題（全螢幕視窗） ──
  private quizOverlay(): HTMLElement {
    const r = this.run;
    const q = this.answered ? this.answered.q : r.currentQuestion;
    const box = h('div', { class: `quiz briefing${this.answered ? ' answered' : ''}` });
    const overlay = h('div', { class: 'quiz-overlay', role: 'dialog', 'aria-label': '整備答題' },
      h('div', { class: 'quiz-banner' }, h('b', null, `${r.endless ? "死守梁山 ・ " : r.weekly ? this.volume.title + " ・ " : ""}第 ${r.wave + 1} 波・整備答題`),
        h('span', null, `全軍攻擊力｜答對 3 題 ×1、4 題 ×${C.battleReadiness[4]}、全對 ×${C.battleReadiness[5]}`), musicButton('btn small')),
      box,
    );
    if (r.tianshuOffers.length) {
      box.append(this.tianshuPicker(() => this.render()));
      return overlay;
    }
    if (!q) {
      box.append(this.quizSummary());
      return overlay;
    }
    const n = this.answered ? r.answers.length : r.answers.length + 1;
    // 題目上的銀兩已含這題答對時的士氣加成，和實際入帳一致
    const pay = this.answered?.correct ? this.answered.silver : Math.round(PAY(q) * (this.answered ? 1 : moraleOf(r.streak + 1)?.mult ?? 1) * r.silverRate(true));
    const timeBar = h('div', { class: 'timebar' }, h('div', { class: 'timebar-fill' }));
    const timeText = h('span', { class: 'time-text' }, `${C.answerSeconds} 秒`);
    const progress = h('div', { class: 'q-progress' }, ...r.questions.map((_, i) => h('span', { class: `qp${i < r.answers.length ? (r.answers[i] === r.questions[i].answer ? ' ok' : ' ng') : ''}${i === n - 1 ? ' now' : ''}` })));
    box.append(
      h('div', { class: 'quiz-head' }, h('span', null, `第 ${n} / ${r.questions.length} 題`), progress, h('span', { class: `diff diff-${q.difficulty}` }, `${q.difficulty}・💰${pay}`), this.moraleBadge(), h('span', {title:'答對每題 +20，每 40 點可下令一次'}, '軍令 '+r.waveCorrect * 20), q.revealsWeakness ? h('span', { class: 'lore' }, '典故題：答對揭露魔王弱點') : null, timeText),
      timeBar,
      h('h2', { class: 'q-text' }, q.text),
    );
    if (q.image) {
      const src = q.image.startsWith('http') ? q.image : asset(q.image);
      const img = h('img', { class: 'q-img', src, alt: '題目圖片', onclick: () => modal(h('img', { class: 'q-img-full', src, alt: '題目圖片（放大）' }), { closable: true }) });
      img.addEventListener('error', () => img.replaceWith(h('div', { class: 'note' }, '（圖片載入失敗，請直接依文字作答）')));
      box.append(img);
    }
    const opts = h('div', { class: 'options' });
    const lay = heldOptions(q);
    lay.slots.forEach(({ i, letter, text }) => {
      const b = h('button', { class: 'option', onclick: () => this.answer(i) }, h('b', null, letter), h('span', null, text));
      if (this.answered) {
        b.setAttribute('disabled', '');
        if (i === q.answer) b.classList.add('correct');
        else if (i === this.answered.choice) b.classList.add('wrong');
      }
      opts.append(b);
    });
    box.append(opts);
    if (this.answered) {
      box.append(h('div', { class: `feedback ${this.answered.correct ? 'ok' : 'ng'}`, role: 'status' },
        h('b', null, this.answered.correct ? `答對了！💰+${this.answered.silver}${this.answered.mult > 1 ? `（士氣 ×${this.answered.mult}）` : ''}` : this.answered.choice === null ? `時間到！正解是 ${lay.letter(q.answer)}（💰+${this.answered.silver}）` : `答錯了，正解是 ${lay.letter(q.answer)}（💰+${this.answered.silver}）`),
        !this.answered.correct && this.answered.lostStreak >= 2 ? h('p', { class: 'morale-lost' }, `連對 ${this.answered.lostStreak} 題中斷，士氣歸零。下一題重新累積！`) : null,
        lay.why ? h('p', { class: 'explain' }, lay.why) : null,
        h('button', { class: 'btn primary', onclick: () => this.nextQuestion() }, r.answers.length < r.questions.length ? '下一題 →' : '看結果 →'),
      ));
    } else {
      let left = C.answerSeconds;
      const fill = timeBar.firstElementChild as HTMLElement;
      this.timer = window.setInterval(() => {
        if(teaching())return;
        left--;
        timeText.textContent = `${left} 秒`;
        fill.style.width = `${(left / C.answerSeconds) * 100}%`;
        if (left <= 10) timeBar.classList.add('urgent');
        if (left <= 0) this.answer(null);
      }, 1000);
    }
    return overlay;
  }

  /** 連對士氣徽章：火焰隨連對數變旺，並提示下一階還差幾題。 */
  private moraleBadge(): HTMLElement {
    const s = this.run.streak;
    const m = moraleOf(s);
    const next = C.morale.find((x) => x.streak > s);
    const lv = m ? C.morale.findIndex((x) => x.streak === m.streak) + 2 : s > 0 ? 1 : 0;
    const text = m ? `🔥 ${m.name}・連對 ${s}・銀兩 ×${m.mult}` : `🔥 連對 ${s}`;
    const tip = next ? `再對 ${next.streak - s} 題：${next.name}（銀兩 ×${next.mult}）` : '士氣最高！';
    return h('span', { class: `morale m${lv}`, title: `答錯或超時會歸零。${tip}` }, h('b', null, text), h('small', null, tip));
  }

  private answer(choice: number | null) {
    if (this.answered) return;
    clearInterval(this.timer);
    const q = this.run.currentQuestion!;
    const res = this.run.answer(choice);
    if(choice!==null)task('answer');
    if(this.run.answers.length===1)this.creditWave=crypto.randomUUID();
    if(res.correct){
      const gained=earnAnswer(this.book,this.run.answers.length===5&&this.run.waveCorrect===5);
      this.ticketGain+=gained;
      if(gained)toast('招賢令 +'+gained+'　回江山圖可招賢');
      this.keepRun();
      this.ctx.persist({kind:'answer',question:q.id,choice:choice!,wave:this.creditWave,position:this.run.answers.length});
    }else{
      this.keepWrong();
      this.keepRun();
      this.ctx.persist();
    }
    this.answered = { q, choice, correct: res.correct, silver: res.silver, mult: res.mult, lostStreak: res.lostStreak };
    if (res.tokenEarned) toast(`連對 ${res.streak} 題！得到 1 張重轉令 🔄`, 2600);
    const m = moraleOf(res.streak);
    if (res.correct && m && m.streak === res.streak) toast(`🔥 ${m.name}！這題起答對的銀兩 ×${m.mult}`, 2600);
    if (res.correct && q.revealsWeakness) toast(`揭露弱點：${this.run.boss.name}怕${FACTIONS[this.run.boss.weakness].name}！`, 3200);
    this.render();
    this.el.querySelector('.feedback')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** 把還沒存過的答錯題記進錯題本；中途離開或重新整理也不會遺失。有新增時回傳 true，由呼叫端存檔。 */
  private wrongKept = 0;
  private keepWrong(): boolean {
    const fresh = this.run.wrongIds.slice(this.wrongKept);
    this.wrongKept = this.run.wrongIds.length;
    recordWrong(this.ctx.save, fresh);
    return fresh.length > 0;
  }

  private get savedRuns() {
    return (this.ctx.save.runs ??= {})[this.ctx.recordKey] ??= {};
  }
  /** 主線守住第 1 波後，每波結算與每答一題都更新續玩進度；打完一卷就清掉。由呼叫端存檔。 */
  private keepRun() {
    const r = this.run;
    if (r.endless) return;
    if (r.phase === 'quiz' && r.wave > 0) this.savedRuns[this.volume.id] = { ...r.snapshot(), credit: this.creditWave, tickets: this.ticketGain, week: this.volume.week };
    else if (r.phase === 'won' || r.phase === 'lost') delete this.savedRuns[this.volume.id];
  }

  private nextQuestion() {
    this.answered = null;
    this.render();
  }

  /** 天書三選一（拉霸累計轉到指定次數）。可以答一題加考題重抽一次。 */
  private tianshuPicker(onDone: () => void): HTMLElement {
    const r = this.run;
    const box = h('div', { class: 'summary tianshu' });
    let fb: { q: DrawnQuestion; ok: boolean } | null = null;
    const TAG = { economy: '經濟', power: '戰力', rule: '規則' } as const;
    const draw = () => {
      const q = r.rerollQuestion;
      if (q) {
        let img: HTMLElement | null = null;
        if (q.image) {
          const src = q.image.startsWith('http') ? q.image : asset(q.image);
          img = h('img', { class: 'q-img', src, alt: '題目圖片' });
        }
        box.replaceChildren(
          h('h2', null, '📝 加考一題'),
          h('p', { class: 'note' }, '答對就換三本新的天書；答錯維持原本三本。'),
          h('div', { class: 'q-text' }, q.text),
          img ?? '',
          h('div', { class: 'options' }, ...heldOptions(q).slots.map(({ i, letter, text }) => h('button', { class: 'option', onclick: () => {
            fb = { q, ok: r.answerTianshuReroll(i) };
            draw();
          } }, h('b', null, letter), h('span', null, text)))),
        );
        return;
      }
      box.replaceChildren(
        h('h2', null, '📖 九天玄女授天書'),
        h('p', { class: 'note' }, `石碣累計轉了 ${r.totalSpins} 次。三本天書選一本，效果整卷有效。`),
        fb ? h('div', { class: `feedback ${fb.ok ? 'ok' : 'ng'}` },
          h('b', null, fb.ok ? '答對了！天書換成三本新的。' : `答錯了，正解是 ${heldOptions(fb.q).letter(fb.q.answer)}，天書維持原本三本。`),
          !fb.ok && fb.q.explanation ? h('p', { class: 'explain' }, heldOptions(fb.q).why) : '') : '',
        h('div', { class: 'tianshu-list' }, ...r.tianshuOffers.map((id) => {
          const t = TIANSHU_BY_ID[id];
          return h('button', { class: `btn big tianshu-card ts-${t.kind}${t.tian ? ' tian' : ''}`, onclick: () => { r.chooseTianshu(id); toast(`得到天書〈${t.name}〉：${t.desc}`, 3000); onDone(); } },
            t.tian ? h('span', { class: 'tier' }, '★ 天罡級') : null,
            h('b', null, t.name), h('small', null, t.desc), h('span', { class: 'tag' }, TAG[t.kind]));
        })),
        r.tianshuRerollTried ? '' : h('button', { class: 'btn ts-reroll', onclick: () => { r.startTianshuReroll(); draw(); } }, '📝 都不想要？答一題重抽'),
      );
    };
    draw();
    return box;
  }

  /** 布陣時轉到天書次數：跳出三選一視窗。 */
  private openTianshu() {
    if (!this.run.tianshuOffers.length || this.tianshuOpen) return;
    this.tianshuOpen = true;
    const close = modal(this.tianshuPicker(() => {
      this.tianshuOpen = false;
      close();
      this.update();
    }));
  }

  /** 連環篇：連線格消失、上方落下新格，再結算一次。 */
  private runCascade() {
    if (this.cascading || !this.run.cascadeReady) return;
    this.cascading = true;
    this.update();
    window.setTimeout(() => {
      const r = this.run;
      if (!r.cascadeReady) { this.cascading = false; this.update(); return; }
      r.cascade();
      toast('⛓ 連環篇：連線格消失，新格落下！', 2000);
      this.update();
      window.setTimeout(() => {
        this.cascading = false;
        if (!r.collected) {
          r.collect();
          this.afterCollect();
        } else this.update();
      }, 750);
    }, 700);
  }

  /** 規則篇觸發時的提示。 */
  private ruleToasts(ids: readonly string[]) {
    const MSG: Record<string, string> = {
      zaiqi: '📖 再起篇：中間一列連成一線！',
      buzhen: '📖 補陣篇：中間那格補上了！',
      chengsheng: '📖 乘勝篇：連勝多出 1 名小兵！',
      xushi: `📖 蓄勢篇：下一轉便宜 ${C.tianshu.xushiDiscount} 兩`,
    };
    for (const id of ids) if (MSG[id] && this.run.ruleHits.includes(id)) toast(MSG[id], 2200);
  }

  /** 武將超過上限：先選誰被吸收，再選誰吸收他。 */
  private openMerge() {
    const r = this.run;
    if (!r.needsMerge) return;
    if (r.phase === 'battle' && this.view) this.view.paused = true;
    let from: string | null = null;
    const body = h('div', { class: 'merge' });
    const draw = () => {
      const ids = r.army.list().map((g) => g.heroId).sort((a, b) => r.generalValue(b) - r.generalValue(a));
      body.replaceChildren(
        h('h3', null, from ? `把 ${HERO_BY_ID[from].name} 交給誰吸收？` : `武將超過 ${r.generalCap} 位！選一位被吸收`),
        h('p', { class: 'note' }, from ? `被選中的武將會得到他全部的升星張數和印記，還有 ${Math.round(C.sigil.chance * 100)}% 機率得到新印記。` : '被吸收的武將會離開，他的升星張數轉給另一位武將。🔒 鎖定的主力不能被吸收。'),
        h('div', { class: 'pick-list' }, ...ids.filter((id) => id !== from).map((id) => {
          const locked = !from && r.locked.has(id);
          return h('button', { class: `pick${locked ? ' locked' : ''}`, disabled: locked, title: locked ? '已鎖定（到武將清單解除）' : '', onclick: () => {
            if (!from) { from = id; draw(); return; }
            const n = r.mergeGeneral(from, id);
            toast(`⭐ ${HERO_BY_ID[id].name} 吸收了 ${HERO_BY_ID[from].name}，升到 ${'★'.repeat(starOf(n))}`, 2600);
            this.sigilToasts();
            this.flushUltUps();
            close();
            this.update();
            if (r.needsMerge) this.openMerge();
            else {
              if (this.view) this.view.paused = false;
              if (r.pendingBranch.length || r.pendingPath) this.openBranch();
            }
          } }, heroToken(id, { size: 'sm', star: starOf(r.army.copies.get(id) ?? 1), face: true, evolved:awakened(this.captain,id) }), locked ? h('small', null, '🔒 鎖定') : null, this.sigilBadges(id));
        })),
      );
      if (from) body.append(h('button', { class: 'btn', onclick: () => { from = null; draw(); } }, '← 重選'));
    };
    draw();
    const close = modal(body);
  }

  /** 每波守住後的結算畫面。 */
  private settlementOverlay(): HTMLElement {
    const st = this.settlement!, r = this.run;
    const go = () => { if(!r.boonPending){this.settlement = null; this.render()} };
    const retry=r.retryBoss;
    return h('div', { class: 'quiz-overlay', role: 'dialog', 'aria-label': '戰後結算' },
      h('div', { class: 'quiz-banner' }, h('b', null, `第 ${st.wave} 波・戰後結算`), h('span', null, `${retry?"重整隊伍":"下一波備戰"} · ${st.total} 兩`)),
      h('div', { class: 'quiz wave-result' },
      h('h2', null, retry ? `魔王未倒，城防 −${st.lost}，重挑第 ${st.wave} 波` : st.wiped ? `${st.judgment ? '⚖ 審判波' : `第 ${st.wave} 波`}全軍覆沒……城防 −${C.wipePenalty}` : st.judgment ? `⚖ 審判波守住了！` : `第 ${st.wave} 波守住了！`),
      h('div', { class: 'wr-stats' },
        h('span', null, h('b', null, '🏯 城防'), ` ${st.gate}${st.lost ? `（−${st.lost}）` : '（無損）'}`),
        h('span', null, h('b', null, '⚔ 擊倒'), ` ${st.slain + st.elite} 名${st.elite ? `（精英 ${st.elite}）` : ''}`),
        st.mvp ? h('span', null, h('b', null, '⭐ MVP'), ` ${st.mvp.name}（擊倒 ${st.mvp.kills}）`) : null),
      r.boonPending?chooseUpgrade(r,go):null,
      this.reportCaptain(),
      r.endless?siegeSummary(r,this.ctx.save.siegeRecords?.[this.ctx.recordKey]):r.weekly?null:sceneCard(CHAPTERS[this.volume.id].pages[r.wave], `第 ${r.wave + 1} 波前情`),
      h('table', { class: 'wr-table' },
        h('tr', null, h('td', null, '上一波沒花完的銀兩'), h('td', null, `💰${st.leftover}`)),
        ...st.rows.map(([k, v]) => h('tr', null, h('td', null, k), h('td', { class: 'plus' }, `+${v}`))),
        st.reroll ? h('tr', null, h('td', null, '審判波獎勵：重轉令'), h('td', { class: 'plus' }, `+${st.reroll} 張`)) : null,
        h('tr', { class: 'sum' }, h('td', null, retry?'帶回本波':'帶進下一波'), h('td', null, `💰${st.total}`))),
      h('h3', null, `${retry?"重新答題":"下一波"}：第 ${r.wave + 1} 波${r.isJudgmentWave ? '（⚖ 審判波）' : r.isBossWave ? `（👹 魔王${r.boss.name}）` : ''}`),
      h('p', { class: 'note' }, this.wavePreview()),
      this.fieldPanel(),
      r.endless?null:h('p',{class:'note'},'進度已自動存檔，中途離開可從這一波接續。'),
      r.boonPending?null:h('button', { class: 'btn primary big', onclick: go }, retry?'重新答 5 題 →':'繼續：前往答題 →'),
      r.endless?h('button',{class:'btn',onclick:()=>this.confirmExit()},'結束挑戰'):null));
  }

  private quizSummary(): HTMLElement {
    const r = this.run;
    const readiness = Math.round(r.waveAttackMultiplier * 100);
    const base = C.economy.basePerWave + r.boons.income * 8 + (r.has('naliang') ? 10 : 0);
    return h('div', { class: 'summary' },
      h('h2', null, `答對 ${r.waveCorrect} / ${r.questions.length} 題`),
      h('p', { class: `quiz-readiness${readiness < 100 ? ' readiness-low' : ''}` }, `本波軍心：全軍攻擊力 ${readiness}%`,
        h('small', null, `本波攻擊 ×${r.waveAttackMultiplier}，軍令 ${r.waveCorrect * 20} 點（每次 40 點），下一波重新計算。`)),
      this.captain?h('p',{class:'cap-news'},this.captain.name+'・護陣 '+r.waveCorrect+'/5　'+(charges(r.waveCorrect)?'開戰時每人前 '+charges(r.waveCorrect)+' 次受擊減傷 35%':'答對 3 題護陣，5 題加倍')):null,
      r.boons.attack?h('p',{class:'note'},'振奮軍心另加 '+r.boons.attack*15+'% 基礎攻擊，本波合計 ×'+Number((r.waveAttackMultiplier*(1+.15*r.boons.attack)).toFixed(3))):null,
      h('p', { class: 'big-number' }, `這一波收入 💰${r.earnedThisWave}，共有 💰${r.silver} 兩`),
      h('p', { class: 'note' }, `本波收入＝保底 ${base} 兩＋答題 ${r.earnedThisWave - base} 兩。答題前原有 ${r.silver - r.earnedThisWave} 兩。`),
      r.isBossWave ? h('p', { class: 'boss-warn' }, r.weaknessRevealed ? `魔王「${r.boss.name}」來襲！弱點：${FACTIONS[r.boss.weakness].name}（${r.boss.weaknessReason}），傷害 +30%` : `魔王「${r.boss.name}」來襲！弱點還沒揭露。`) : null,
      r.isJudgmentWave ? h('p', { class: 'boss-warn judge' }, `審判波：大軍壓境（軍團波）：敵兵 10 人以上，單兵較弱，小心被包圍。守住獎勵：💰+${C.judgment.reward.silver}、重轉令 +${C.judgment.reward.reroll}`) : null,
      this.fieldPanel(),
      h('p', null, `${this.wavePreview()}。先花銀兩拉霸招兵，再把兵將拖到想要的位置，按「開戰」迎敵。`),
      h('button', { class: 'btn primary big', onclick: () => this.startPrep() }, '前往布陣 →'),
    );
  }

  // ── 戰鬥 ──
  private startPrep() {
    this.run.finishQuiz();
    this.render();
  }

  /** 魔王戰前銀兩還很多時問一次；同一波只問一次。 */
  private sparedWave = -1;
  private askSpare(advice: string) {
    const close = modal(h('div', { class: 'summary' },
      h('h3', null, '魔王戰前，銀兩還沒用完'),
      h('p', null, `還有 💰${this.run.silver} 兩，${advice}。`),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => { close(); this.beginBattle(); } }, '直接開戰'),
        h('button', { class: 'btn primary', onclick: () => close() }, '回去補強'))));
  }

  /** 最後一戰的敗因，只在全卷失敗時顯示。 */
  private defeat: Defeat | null = null;
  private defeatPanel(): HTMLElement | null {
    const d = this.defeat;
    if (!d) return null;
    return h('section', { class: 'defeat', 'aria-label': '敗因與建議' },
      h('h3', null, '敗因與建議'),
      h('ul', null, ...d.tips.map((t) => h('li', null, t))),
      h('dl', null, ...d.facts.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))));
  }

  private beginBattle() {
    if (this.spinning) return;
    const r = this.run;
    if (r.grid && !r.collected) {
      r.collect();
      this.afterCollect();
      if(r.needsMerge||r.pendingBranch.length||r.pendingPath||r.tianshuOffers.length)return;
    }
    if (r.needsMerge) return this.openMerge();
    if (r.pendingBranch.length || r.pendingPath) return this.openBranch();
    if (this.cascading) return;
    if (r.tianshuOffers.length) return this.openTianshu();
    const spare = r.isBossWave && this.sparedWave !== r.wave ? spareSilver(r) : null;
    if (spare) {
      this.sparedWave = r.wave;
      return this.askSpare(spare);
    }
    const aided=r.firstAid;
    const battle=r.startBattle();
    if(r.firstAid&&!aided)toast(`場上沒有兵將，${HERO_BY_ID[r.firstAid].name}趕來支援！`,3000);
    if(battle.aliveCount)task('deploy');
    battle.paths=r.paths;
    battle.allowRescue=!r.rescueUsed;
    battle.banner=this.captain?.banner;
    battle.masters=new Set(Object.keys(spirits).filter(id=>awakened(this.captain,id)));
    battle.empower();
    if(this.captain)this.partners=rally(this.captain,battle,r.waveCorrect);
    this.battleHintsOpen = false;
    this.cinema.set(true);
    this.render();
  }

  private doSpin() {
    const r = this.run;
    const emergency = r.phase === 'battle';
    if (!(emergency ? r.canEmergencySpin : r.canSpin) || this.spinning) return;
    this.spinning = true;
    const previous = r.grid?.slice();
    const final = emergency ? r.emergencySpin() : r.doSpin();
    if(emergency)playHit('bell');
    const phase = r.phase, battle=r.battle;
    const tmp = new Rng();
    this.update();
    // 開獎感：三直行一起高速翻動，越轉越慢，由左到右依序停下；
    // 前兩行已經「聽牌」（差最後一格就連線）時，第三行多吊一下胃口
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tease = !calm && teaseLastColumn(final);
    const STOP = calm ? [120, 180, 240] : [800, 1150, tease ? 2050 : 1500];
    const reels = this.el.querySelector('.reels')!;
    const cells = Array.from(reels.children) as HTMLElement[];
    // 每行是一條連續的長卷，從舊盤面向下滑到已抽出的結果。
    const strips = STOP.map((duration, col) => {
      const indices = [col, col + 3, col + 6];
      const track = h('div', { class: 'reel-track' });
      const mask = h('div', { class: 'reel-mask', 'aria-hidden': 'true' }, track);
      const count = 9 + col * 3;
      for (const i of indices) {
        cells[i].style.visibility = 'hidden';
        track.append(this.cellEl(final[i], i, false));
      }
      for (let j = 0; j < count; j++)
        track.append(this.cellEl(rollCell(tmp, { heroes: r.unlocked }), col, false));
      for (const i of indices) track.append(this.cellEl(previous?.[i] ?? { kind: 'empty' }, i, false));
      reels.append(mask);
      const first = cells[col], pitch = cells[col + 3].offsetTop - first.offsetTop;
      mask.style.cssText = 'left:' + first.offsetLeft + 'px;top:' + first.offsetTop + 'px;width:' + first.offsetWidth + 'px;height:' + (2 * pitch + first.offsetHeight) + 'px';
      track.style.gridAutoRows = first.offsetHeight + 'px';
      track.style.rowGap = (pitch - first.offsetHeight) + 'px';
      if (!calm) track.animate([
        { transform: 'translateY(-' + (count + 3) * pitch + 'px)', easing: 'cubic-bezier(.2,.46,.42,1)' },
        { transform: 'translateY(4px)', offset: .94 },
        { transform: 'translateY(0)' },
      ], { duration, fill: 'both' });
      return { mask, indices, duration, stopped: false, next: 0 };
    });
    const start = performance.now();
    const tick = () => {
      const t = performance.now() - start;
      for (const strip of strips) {
        if (strip.stopped) continue;
        if (t >= strip.duration) {
          strip.stopped = true;
          strip.mask.remove();
          for (const i of strip.indices) {
            cells[i].style.visibility = '';
            cells[i].classList.add('landed');
          }
          if(!emergency)playHit('reelStop');
        } else if (t >= strip.next) {
          strip.next = t + 35 + 225 * (t / strip.duration) ** 2.2;
          if(!emergency)playHit('reelTick');
        }
      }
      if (!strips[2].stopped || t < STOP[2] + 180) {
        requestAnimationFrame(tick);
        return;
      }
      this.spinning = false;
      // 轉動中這一波就打完了（緊急敲鐘）：結算時已經出過兵
      if (r.phase !== phase || battle!==r.battle || !this.el.isConnected) return;
      r.grid = final;
      this.ruleToasts(['zaiqi', 'buzhen']);
      // 緊急敲鐘直接出兵；布陣時沒有重轉令、微移、旋轉也直接出兵，否則讓學生決定要不要先調整
      if (!r.collected && (emergency || (r.tokens.reroll === 0 && r.nudgesLeft === 0 && r.rotatesLeft === 0))) {
        if(emergency){
          if(r.battle?.done)return; // 波末由 endBattle 統一結算，避免在特寫時插入招式選單。
          const report=collectEmergency(r);
          this.view?.reinforce(report);
          this.cinema.announce(report);
        }else r.collect();
        this.afterCollect();
      } else this.update();
    };
    requestAnimationFrame(tick);
  }

  /**
   * 聚義卷軸：湊成（或升階）聚義來歷時，在畫面上方跳出一張卷軸，
   * 寫出原著的來歷和效果，順便複習人物關係。幾秒後自動收起，點一下也能關。
   */
  private showBondUps(ups: { bond: Bond; tier: number }[], ults: string[] = [], waited = 0) {
    // 有對話框（選招式、吸收武將、天書）開著就先等，關掉後再跳，避免蓋住
    if (document.querySelector('.modal-back, .bell-report:not([hidden]), .showing-ult') && waited < 60000) {
      setTimeout(() => this.showBondUps(ups, ults, waited + 300), 300);
      return;
    }
    document.querySelectorAll('.bond-scroll').forEach((el) => el.remove());
    const cards: HTMLElement[] = [];
    // ★★★ 絕技卷軸：學會原著典故的絕技
    for (const id of ults) {
      const u = ULTIMATES[id];
      if (!u) continue;
      cards.push(h('div', { class: 'bond-scroll ult-scroll', role: 'status' },
        h('small', null, `${HERO_BY_ID[id].name}升到 ★★★・習得絕技`),
        h('b', null, `🔥 ${u.name}`),
        h('p', { class: 'bs-story' }, u.story),
        h('p', { class: 'bs-effect' }, `每波戰鬥自動發動一次：${u.desc}`),
      ));
    }
    for (const { bond, tier } of ups) {
      const v = bond.values[tier - 1];
      const max = tier >= bond.thresholds.length;
      cards.push(h('div', { class: 'bond-scroll', role: 'status' },
        h('small', null, tier > 1 ? '聚義升階' : '聚義來歷'),
        h('b', null, `🤝 ${bond.name}`),
        h('p', { class: 'bs-members' }, bond.members.map((id) => HERO_BY_ID[id].name).join('・')),
        h('p', { class: 'bs-story' }, bond.story),
        h('p', { class: 'bs-effect' }, `${bondDesc(bond, v)}${max ? '' : `（湊滿 ${bond.thresholds[tier]} 位：${bondDesc(bond, bond.values[tier])}）`}`),
      ));
    }
    cards.slice(0, 3).forEach((card, i) => {
      card.style.setProperty('--i', String(i));
      card.onclick = () => card.remove();
      document.body.append(card);
      setTimeout(() => card.classList.add('show'), 30 + i * 500);
      setTimeout(() => { card.classList.remove('show'); setTimeout(() => card.remove(), 400); }, 6200 + i * 500);
    });
  }

  /** 剛學會絕技的武將跳出卷軸（招安、吸收時用；拉霸出兵走 afterCollect）。 */
  private flushUltUps() {
    const r = this.run;
    if (!r.ultUps.length) return;
    const ults = r.ultUps;
    r.ultUps = [];
    setTimeout(() => this.showBondUps([], ults), 60);
  }

  private afterCollect() {
    const r = this.run;
    if(r.lastSummons.length||(r.lastOutcome?.soldiers.length??0)>r.overflowTroops)task('spin');
    if(r.phase!=='battle')for (const s of r.lastSummons) toast(s.isNew ? `🎉 ${HERO_BY_ID[s.heroId].name} 加入梁山！` : `⭐ ${HERO_BY_ID[s.heroId].name} 升到 ${'★'.repeat(starOf(s.copies))}`, 2200);
    if (r.bondUps.length || r.ultUps.length) { const ups = r.bondUps, ults = r.ultUps; r.ultUps = []; setTimeout(() => this.showBondUps(ups, ults), 60); } // 等下面的對話框先開，再決定要不要等
    this.sigilToasts();
    this.ruleToasts(['chengsheng', 'xushi']);
    this.update();
    if (r.needsMerge) this.openMerge();
    else if (r.pendingBranch.length || r.pendingPath) this.openBranch();
    else if (r.cascadeReady) this.runCascade();
    else if (r.tianshuOffers.length && r.phase === 'prep') this.openTianshu();
  }

  private useBook(id: string) {
    try {
      this.run.useBook(id);
    } catch (e) {
      return toast((e as Error).message);
    }
    toast(`使用了 ${BOOK_BY_ID[id].name}`);
    this.update();
  }

  private startBattleView(previous: BattleView | null) {
    const canvas = this.el.querySelector('canvas') as HTMLCanvasElement;
    const r = this.run;
    const view: BattleView = new BattleView(canvas, r.battle!, this.volume.background, () => {
      if (this.view !== view || !r.battle) return; // 已被新的戰場畫面取代
      const b = r.battle;
      const attempted=r.wave+1;
      const leftover = r.silver;
      const wasJudgment = r.isJudgmentWave;
      // 本波 MVP：擊倒最多的武將
      const best = b.heroes.filter((u) => u.heroId && u.kills > 0).sort((x, y) => y.kills - x.kills)[0];
      const mvp = best ? { name: HERO_BY_ID[best.heroId!].name, kills: best.kills } : null;
      const lateBell = r.grid && !r.collected ? collectEmergency(r) : null;
      const bellSilver = r.silver - leftover;
      this.keepWrong(); // 單挑、魔王挑戰與逆轉題也算
      const c=this.captain;
      if(c){
        const speaker=r.endless||r.weekly?undefined:CHAPTERS[this.volume.id].pages[0][0];
        this.news=settleCaptain(c,r.waveCorrect,b.heroes.flatMap(u=>u.heroId?[u.heroId]:[]),speaker);
        const decision=c.memories[this.volume.id];
        if(speaker && attempted===1 && decision){
          this.news=HERO_BY_ID[speaker].name+'：「'+c.name+'，'+encounters[this.volume.id][decision+2]+'」 '+this.news;
        }
        const progress=train(c,b,r.waveCorrect);
        if(progress)this.news+='　'+progress;
        const newIds=c.sworn.filter(id=>!b.masters.has(id)&&awakened(c,id));
        if(newIds.length)celebrate(newIds[0],newIds.slice(1));
      }
      if(b.rescueSpent)r.rescueUsed=true;
      const defeat = defeatReport(r);
      r.endBattle();
      this.defeat = r.phase === 'lost' ? defeat : null;
      if(b.endReason==='cleared')task('win');
      const lost=b.breaches;
      if(r.endless){
        const records=this.ctx.save.siegeRecords??={};
        const score=siegeScore(r.log);
        if(beatsBest(score,records[this.ctx.recordKey]))records[this.ctx.recordKey]=score;
        this.ctx.persist();
      }
      this.view = null;
      if (r.phase === 'won' || r.phase === 'lost') {
        if(!r.endless)this.finishVolume();
      }
      else {
        if(!r.endless){this.keepRun();this.ctx.persist()}
        // 守住了：先看結算畫面，按繼續才進入下一波答題
        const wr = r.waveReward!;
        const rows: [string, number][] = [];
        if (bellSilver) rows.push(['緊急敲鐘', bellSilver]);
        if (b.cartSilver) rows.push([b.incident==='chest'?'神秘寶箱':'截獲糧草車', b.cartSilver]);
        if (wr.gate) rows.push(['守城獎金（守住這一波）', wr.gate]);
        if (wr.merit) rows.push([`戰功（擊倒 ${wr.slain}${wr.elite ? `、精英 ${wr.elite}` : ''}）`, wr.merit]);
        if (wr.interest) rows.push(['錢袋篇利息', wr.interest]);
        if (r.judgmentReward) rows.push(['⚖ 審判波守住大獎', r.judgmentReward.silver]);
        const base = r.earnedThisWave;
        const listed = rows.reduce((a, [, v]) => a + v, 0);
        const other = r.silver - leftover - base - listed;
        if (other > 0) rows.push(['武將技能、聚義來歷', other]);
        rows.push([r.retryBoss?'重挑保底收入':'下一波保底收入', base]);
        this.settlement = {
          wave: attempted, lost, gate: r.gate, slain: wr.slain, elite: wr.elite, wiped: b.wiped, rows,
          reroll: wasJudgment && r.judgmentReward ? r.judgmentReward.reroll : 0, judgment: wasJudgment, leftover, total: r.silver, mvp,
        };
      }
      this.render();
      if (lateBell) toast('緊急敲鐘　'+lateBell.detail,3500);
    }, this.quality);
    if(this.captain)view.captain=portrait(this.captain);
    if (previous) view.inheritFormation(previous);
    view.cardLooks=this.book.equipped;
    this.view = view;
    if (r.isBossWave && r.weaknessRevealed) view.bossBanner = `弱點：${FACTIONS[r.boss.weakness].name}傷害 +30%`;
    {
      // 開戰卷軸：第幾波＋這波的看點（魔王、頭目、審判波）
      const mid = r.spawns.map((g) => BOSSES[g.enemy]).find((b) => b?.mid);
      const sub = r.isBossWave ? `魔王 ${r.boss.name} 親自出陣！`
        : mid ? `${r.isJudgmentWave ? '審判波・' : ''}頭目 ${mid.name} 來襲！`
        : r.isJudgmentWave ? '審判波：敵兵更多更兇，別被打得全軍覆沒！' : '擊退來犯的官兵！';
      view.intro = { title: r.isBossWave && !r.endless ? '最終決戰' : `第 ${r.wave + 1} 波`, sub, tone: r.isBossWave ? 'boss' : r.isJudgmentWave || mid ? 'judge' : 'normal' };
    }
    const openingBattle = r.battle!;
    openingBattle.openingCallPending = !!this.captain;
    let called=false,warning=false;
    const speak=(id:string|undefined,line:string)=>{
      const box=canvas.parentElement;
      if(!box){
        openingBattle.openingCallPending=false;
        return;
      }
      box.querySelector('.cap-call')?.remove();
      const call=h('div',{class:'cap-call',role:'status'},id?heroFace(id,'cap-face',awakened(this.captain,id)):null,line);
      box.append(call);
      setTimeout(()=>{
        call.remove();
        openingBattle.openingCallPending=false;
      },2700);
    };
    view.onTick = () => {
      const c=this.captain,b=r.battle;
      if(c&&b&&(!called||(!warning&&b.gateHp<=3))&&!b.done&&!view.intro&&!view.showingUlt&&!view.paused){
        const friend=(!called&&this.partners[0])||b.heroes.find(u=>u.heroId&&u.alive)?.heroId||undefined;
        const who=friend?HERO_BY_ID[friend].name:'守寨軍士';
        if(!called){
          called=true;
          speak(friend,who+'：「'+c.name+'，'+(this.partners.length?'今日你我同心守寨！全軍多護 1 次！':charges(r.waveCorrect)?'收到號令，弟兄們列陣！':'守住陣腳，咱們還有機會！')+'」');
        }else if(!warning && b.gateHp<=3 && !b.openingCallPending && !b.incidentLeft){
          warning=true;
          speak(friend,who+'：「'+c.name+'，寨門告急！快看還有沒有軍令！」');
        }
      }
      this.tickHud();
      this.refreshOrders?.();
      this.cinema.refresh(view.showingUlt);
      if ((view.duelReady || r.battle?.challenge || r.battle?.rescue) && !this.closeDuel && r.collected && !r.needsMerge && !r.pendingBranch.length && !r.pendingPath) {
        view.paused = true;
        this.closeDuel = (r.battle?.challenge||r.battle?.rescue ? openChallenge : openDuel)(r, () => {
          this.closeDuel = undefined;
          view.paused = false;
        });
      }
    };
    view.start();
  }

  // ── 開場懸賞令 ──
  /** 這一卷的懸賞令看過了（按「接下懸賞」才開始第 1 波答題，答題計時也從那時才開始）。 */
  private bountySeen = false;

  private bountyOverlay(): HTMLElement {
    const v = this.volume, boss = BOSSES[v.boss];
    const mid = v.waves[C.midBossWave].map((g) => BOSSES[g.enemy]).find((b) => b?.mid);
    const face = (id: string, cls: string) => {
      const img = h('img', { class: cls, src: asset(`assets/enemies/face/${id}.png`), alt: '', draggable: 'false' }) as HTMLImageElement;
      img.addEventListener('error', () => { img.src = asset(`assets/enemies/${id}.png`); }, { once: true });
      return img;
    };
    const w = WANTED[boss.id];
    const next = VOLUMES.find(other => other.id === v.id + 1);
    const recruits = v.unlocks.filter(id => !this.ctx.save.unlocked.includes(id));
    const reward = recruits.length ? `過關聚義・${recruits.map(id => HERO_BY_ID[id].name).join('、')}`
      : next ? `過關後開啟${next.name}〈${next.title}〉` : '終卷・過關後閱讀梁山尾聲';
    const [speaker, heading, line] = CHAPTERS[v.id].pages[0];
    const go = () => {
      const begin=()=>{this.bountySeen=true;this.render()};
      if(this.captain)meeting(this.captain,v.id,begin);
      else begin();
    };
    const paper = h('div', { class: 'bounty', style: `--paper:url("${asset('assets/ui/bounty-paper.png')}")` },
      h('div', { class: 'bounty-head' }, '懸賞'),
      h('div', { class: 'bounty-vol' }, `${v.name}〈${v.title}〉`),
      face(boss.id, 'bounty-face'),
      h('div', { class: 'bounty-name' }, h('small', null, w?.title ?? '魔王'), h('b', null, boss.name)),
      h('div', { class: 'bounty-text' },
        h('p', { class: 'bounty-crime', title: w?.crime }, h('b', null, heading + '　'), line),
        h('p', { class: 'bounty-line' }, h('b', null, '絕招：'), boss.skills.map((k) => k.name).join('、')),
        h('p', { class: 'bounty-line' }, h('b', null, '弱點：'), '？？？', h('small', null, '（答對典故題可以揭露）')),
        h('p', { class: 'bounty-reward' }, reward)),
      mid ? h('div', { class: 'bounty-mid' }, face(mid.id, 'bounty-mid-face'), h('div', null, h('small', null, `頭目・第 ${C.midBossWave + 1} 波`), h('b', null, mid.name), h('small', null, WANTED[mid.id]?.title ?? '頭目'))) : null,
      h('img', { class: 'bounty-seal', src: asset('assets/ui/bounty-seal.png'), alt: '', draggable: 'false' }),
    );
    return h('div', { class: 'bounty-overlay', role: 'dialog', 'aria-label': `懸賞令：${boss.name}` },
      paper,
      h('button', { class: 'btn primary big bounty-go', onclick: go, title: HERO_BY_ID[speaker].name + '・' + heading }, '📜 接下懸賞'));
  }

  /** 戰鬥中城防變化時刷新狀態列。 */
  private lastGate = -1;
  private tickHud() {
    const g = this.run.battle ? Math.max(0, this.run.battle.gateHp) : this.run.gate;
    if (g === this.lastGate || !this.parts) return;
    this.lastGate = g;
    const next = this.hud();
    this.parts.hud.replaceWith(next);
    this.parts.hud = next;
  }

  // ── 結算 ──
  private finishVolume() {
    const r = this.run;
    if (r.weekly) return this.finishWeekly();
    this.discoveries.push(...r.awardClear(), ...recordGrade(this.ctx.save,r));
    this.keepWrong();
    this.keepRun();
    if(r.phase==='won'){
      this.ticketGain+=milestone(this.book,'clear',this.volume.id);
      if(grade(r).rank===5)this.ticketGain+=milestone(this.book,'sss',this.volume.id);
    }
    if (r.phase === 'won') this.newUnlocks = recordClear(this.ctx.save, this.volume.id, this.volume.unlocks);
    this.meritGain = meritPoints(r.phase === 'won', r.correct);
    this.ctx.save.merit = (this.ctx.save.merit ?? 0) + this.meritGain;
    this.ctx.persist(r.phase==='won'?{kind:'finish',volume:this.volume.id}:undefined);
  }

  /** 每週軍情只記本週首通獎勵與聚義點，不影響主線的通關、評價與解鎖。 */
  private finishWeekly() {
    const r = this.run, won = r.phase === 'won', week = this.volume.week!;
    this.keepWrong();
    this.keepRun();
    if (won) this.ticketGain += milestone(this.book, 'weekly', week);
    this.meritGain = meritPoints(won, r.correct);
    this.ctx.save.merit += this.meritGain;
    this.ctx.persist(won ? { kind: 'weekly', week } : undefined);
  }

  private resultOverlay(): HTMLElement {
    const r = this.run;
    if(r.endless)return siegeResult(r,this.ctx,this.news,this.defeatPanel());
    const won = r.phase === 'won';
    const report=grade(r);
    const [rank,title]=grades[report.rank];
    const pct = Math.round(r.accuracy * 100);
    return h('div', { class: 'quiz-overlay', role: 'dialog', 'aria-label': '全卷結算' }, h('div', { class: `result frame ${won ? 'won' : 'lost'}` },
      h('h2', null, won ? `${this.volume.name}〈${this.volume.title}〉過關！` : r.gate <= 0 ? '城防歸零，梁山失守……' : `沒能打倒${r.boss.name}……`),
      r.weekly?null:this.captain&&hiddenReady(won,report.correct,report.questions)?
        guardianButton(r,this.captain,this.volume.id,ids=>{recordWrong(this.ctx.save,ids);this.ctx.persist()}):
        won?h('p',{class:'note'},'整備答對率達 90% 可挑戰隱藏魔王，贏取限定戰旗。'):null,
      h('div',{class:'rank-card'},h('strong',null,won?rank+'　'+title:'C　再接再厲'),
        h('div',null,'整備 '+report.correct+' / '+report.questions+'　城防損失 '+report.loss+'　單挑 '+(r.duels?r.victories+' 勝 / '+r.duels+' 場':'未觸發')),
        report.earned.length?h('small',null,report.earned.map(id=>feats[id]).join('　◆　')):null),
      this.defeatPanel(),
      this.reportCaptain(),
      won && !r.weekly ? sceneCard(CHAPTERS[this.volume.id].ending, this.volume.name + '・卷末') : null,
      won && this.volume.id === VOLUMES.at(-1)?.id ? epilogue() : null,
      h('dl', { class: 'campaign-stats' },
        h('div', null, h('dt', null, '答對率'), h('dd', null, `${pct}%`), h('small', null, `${r.correct} / ${r.asked} 題`)),
        h('div', null, h('dt', null, '剩餘城防'), h('dd', null, String(r.gate))),
        h('div', null, h('dt', null, '收服武將'), h('dd', null, `${r.army.list().length} 位`))),
      !won ? h('p', null, `撐到第 ${r.wave + 1} 波。已解鎖的好漢都還在，再挑戰一次吧！`) : null,
      this.newUnlocks.length ? h('div', { class: 'unlocks' }, h('h3', null, '新好漢上梁山！之後的卷可以轉到他們'), h('div', { class: 'pick-list' }, ...this.newUnlocks.map((id) => heroToken(id, { size: 'lg', face: true })))) : null,
      this.discoveries.length ? h('p',{class:'merit-gain'},'新收藏　'+this.discoveries.join('、')) : null,
      this.ticketGain?h('p',{class:'merit-gain'},icon('tianshu'),' 本卷招賢令 +'+this.ticketGain+'（現有 '+this.book.tickets+' 枚）'):null,
      this.meritGain ? h('p', { class: 'merit-gain' }, icon('merit'), ` 得到聚義點 +${this.meritGain}（共 ${this.ctx.save.merit} 點），回大廳到「聚義廳」升級，之後每一卷都有效。`) : null,
      r.wrongIds.length ? h('p', { class: 'note' }, `這一卷答錯 ${r.wrongIds.length} 題，已收進錯題本。`) : null,
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => this.ctx.exit() }, '回大廳'),
        h('button', { class: won && this.ctx.next ? 'btn' : 'btn primary', onclick: () => this.ctx.retry() }, won ? '再玩一次' : '重新挑戰'),
        won && this.ctx.next ? h('button', { class: 'btn primary', onclick: this.ctx.next }, '接續下一卷 →') : null),
    ));
  }
}

/** 前兩直行已經差最後一格就能連線（第三直行那格是關鍵）。 */
function teaseLastColumn(g: readonly Cell[]): boolean {
  const ok = (c: Cell) => c.kind === 'troop' || c.kind === 'hero' || c.kind === 'wild';
  const fac = (c: Cell) => (c.kind === 'troop' || c.kind === 'hero' ? c.faction : null);
  return LINES.some((line) => {
    const first = line.filter((i) => i % 3 !== 2);
    if (first.length !== 2 || !first.every((i) => ok(g[i]))) return false;
    const fs = new Set(first.map((i) => fac(g[i])).filter((f) => f));
    return fs.size <= 1;
  });
}

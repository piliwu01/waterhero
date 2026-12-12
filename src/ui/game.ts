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
import { HERO_BY_ID } from '../data/heroes';
import { SYNERGIES, synergyTier } from '../data/synergies';
import { TIANSHU_BY_ID } from '../data/tianshu';
import { BONDS, bondByArmy, bondDesc, bondTiers, bondValue, type Bond } from '../data/bonds';
import type { FactionId, Volume } from '../data/types';
import { BattleView } from '../render/battleView';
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
import { playHit, setSfxOn, sfxOn } from './sfx';

export interface GameCtx {
  save: SaveData;
  persist: () => void;
  questions: Question[];
  exit: () => void;
  retry: () => void;
}

/** 肉球格子與腳印圖（Codex 畫）；用 CSS 變數帶路徑，才會跟著網站的 base 路徑走。 */
const PAW_VARS = ['cell:paw-cell', 'hero:paw-cell-hero', 'lit:paw-cell-lit', 'print:paw-print'].map((p) => { const [k, f] = p.split(':'); return `--paw-${k}:url("${asset(`assets/ui/${f}.png`)}")`; }).join(';');
const RULE_SEEN_KEY = 'waterhero.slotRuleSeen';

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
const PAY_WRONG = (q: Question) => Math.round(PAY(q) * C.economy.wrongRatio);

export class GameScreen {
  run: Run;
  private el = h('div', { class: 'game' });
  private timer = 0;
  private answered: { q: DrawnQuestion; choice: number | null; correct: boolean; silver: number; mult: number; lostStreak: number } | null = null;
  private view: BattleView | null = null;
  private spinning = false;
  /** 連環篇正在落下新格。 */
  private cascading = false;
  /** 天書三選一視窗開著。 */
  private tianshuOpen = false;
  private newUnlocks: string[] = [];
  /** 剛打完的那一波的結算（顯示結算畫面，按繼續才進入下一波答題）。 */
  private settlement: {
    wave: number; lost: number; gate: number; slain: number; elite: number; wiped: boolean;
    rows: [string, number][]; reroll: number; judgment: boolean; leftover: number; total: number;
    mvp: { name: string; kills: number } | null;
  } | null = null;
  /** 這一卷得到的聚義點（結算畫面顯示）。 */
  private meritGain = 0;
  private parts: { hud: HTMLElement; left: HTMLElement; army: HTMLElement } | null = null;

  constructor(root: HTMLElement, private volume: Volume, private ctx: GameCtx) {
    this.run = new Run(volume, ctx.questions, [...ctx.save.unlocked], new Rng(), ctx.save.hall);
    root.replaceChildren(this.el);
    window.addEventListener('resize', this.onResize);
    this.render();
  }

  destroy() {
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
      const availH = stage.clientHeight - num(ss.paddingTop) - num(ss.paddingBottom) - dock.offsetHeight - num(getComputedStyle(right).rowGap) - padY;
      const rw = `${Math.floor(Math.max(240, Math.min(availH * 1.5, innerW - padX)) + padX + rail)}px`;
      if (stage.style.getPropertyValue('--rw') === rw) break;
      stage.style.setProperty('--rw', rw);
    }
    dock.style.removeProperty('flex');
  }

  // ── 版面 ──
  /** 重建整個畫面（換階段時）。 */
  render() {
    clearInterval(this.timer);
    const r = this.run;
    this.view?.stop();
    this.view = null;
    const hud = this.hud(), left = this.leftPanel(), army = this.armyPanel();
    this.parts = { hud, left, army };
    // 戰場畫布固定 3:2（老師指定約 1.46:1），按鈕與提示疊在畫布框裡
    const box = h('div', { class: 'battle-box' }, h('canvas', { class: 'battle-canvas', 'aria-label': '戰場' }));
    const field = h('div', { class: 'field frame' }, box);
    if (r.phase === 'battle') box.append(h('div', { class: 'field-tools' }, this.sfxButton(), this.speedButton()));
    if (r.phase === 'prep') box.append(h('button', { class: 'btn primary big go-btn', onclick: () => this.beginBattle() }, '⚔ 繼續（開戰）'));
    if (r.phase === 'prep' || r.phase === 'battle') box.append(this.floatHints());
    const stage = h('div', { class: 'stage' }, left, h('div', { class: 'right' }, field, army));
    this.el.replaceChildren(hud, stage);
    this.fitField();
    if (r.phase === 'quiz') this.el.append(this.settlement ? this.settlementOverlay() : !this.bountySeen && r.wave === 0 && !r.answers.length ? this.bountyOverlay() : this.quizOverlay());
    if (r.phase === 'won' || r.phase === 'lost') this.el.append(this.resultOverlay());
    if (r.phase === 'battle') this.startBattleView();
    else if (r.phase === 'prep') this.startDeployView();
    else this.startPreview();
  }

  /** 布陣與戰鬥中只更新狀態列、轉輪與武將列，不動戰場畫布。 */
  private update() {
    if (!this.parts) return this.render();
    const next = { hud: this.hud(), left: this.leftPanel(), army: this.armyPanel() };
    this.parts.hud.replaceWith(next.hud);
    this.parts.left.replaceWith(next.left);
    this.parts.army.replaceWith(next.army);
    this.parts = next;
    this.fitField();
    this.el.querySelector('.field .lh-slot')?.replaceWith(this.floatHints());
  }

  private sfxButton() {
    const label = () => (sfxOn() ? '🔊 音效' : '🔇 靜音');
    const btn = h('button', { class: 'btn small sfx-btn', 'aria-pressed': String(sfxOn()), onclick: () => {
      setSfxOn(!sfxOn());
      btn.replaceChildren(...iconize(label()));
      btn.setAttribute('aria-pressed', String(sfxOn()));
    } }, label());
    return btn;
  }

  private speedButton() {
    const btn = h('button', { class: 'btn small speed', onclick: () => {
      if (!this.view) return;
      this.view.speed = this.view.speed === 1 ? 2 : 1;
      btn.replaceChildren(...iconize(this.view.speed === 1 ? '▶▶ 2 倍速' : '▶ 1 倍速'));
    } }, '▶▶ 2 倍速');
    return btn;
  }

  private hud() {
    const r = this.run;
    const dots = h('div', { class: 'wave-dots', 'aria-label': `第 ${r.wave + 1} / ${C.wavesPerVolume} 波` });
    for (let i = 0; i < C.wavesPerVolume; i++) {
      dots.append(h('span', { class: `dot${i < r.wave ? ' done' : ''}${i === r.wave ? ' now' : ''}${i === C.wavesPerVolume - 1 ? ' boss' : ''}${i === C.judgment.wave ? ' judge' : ''}` }, i === C.wavesPerVolume - 1 ? '魔' : i === C.judgment.wave ? '審' : String(i + 1)));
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
        h('button', { class: 'stat field-chip', title: `地形：${r.terrain.name}・天氣：${r.weatherInfo.name}（點一下看對各軍種的影響）`, onclick: () => this.openField() },
          fieldArt('terrain', r.terrain.id, 'ic'), r.terrain.name, fieldArt('weather', r.weather, 'ic'), r.weatherInfo.name),
      ),
    );
  }

  /** 地形與天氣說明。 */
  private fieldPanel(): HTMLElement {
    const r = this.run, t = r.terrain, w = r.weatherInfo;
    return h('div', { class: 'field-panel' },
      h('div', { class: 'field-row' }, fieldArt('terrain', t.id), h('div', null, h('b', null, `地形：${t.name}`), h('p', null, t.story), modLines(t.mods))),
      h('div', { class: 'field-row' }, fieldArt('weather', w.id), h('div', null, h('b', null, `第 ${r.wave + 1} 波天氣：${w.name}`), h('p', null, w.story), modLines(w.mods))));
  }

  private openField() {
    const close = modal(h('div', null, h('h3', null, '🗺 戰場地形與天氣'), this.fieldPanel(),
      h('p', { class: 'note' }, '地形整卷不變，天氣每波答題前決定。依地形天氣挑軍種、擺陣型，打起來更輕鬆！'),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => close() }, '知道了'))), { closable: true });
  }

  private confirmExit() {
    if (this.run.phase === 'won' || this.run.phase === 'lost') return this.ctx.exit();
    const close = modal(
      h('div', null,
        h('h3', null, '離開這一卷？'),
        h('p', null, '這一卷的進度不會保留，下次要從第 1 波重新開始。'),
        h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => close() }, '繼續玩'), h('button', { class: 'btn danger', onclick: () => { close(); this.ctx.exit(); } }, '離開')),
      ),
    );
  }

  // ── 左：轉輪機＋兵書 ──
  /** inLine＝在成立的連線上；dim＝轉完但沒連上（變暗）；stamp＝英雄格蓋的印章文字。 */
  private cellEl(c: Cell, i: number, inLine: boolean, dim = false, stamp = ''): HTMLElement {
    const el = h('div', { class: `cell cell-${c.kind}${inLine ? ' line' : ''}${dim ? ' dim' : ''}${stamp ? ' summoned' : ''}`, 'aria-label': `第 ${i + 1} 格` });
    if (stamp) el.append(h('span', { class: 'stamp' }, stamp));
    // 同陣營的肉球同一個顏色（兵符與英雄格都是），一眼看出誰能連線
    if (c.kind === 'troop' || c.kind === 'hero') el.classList.add(`f-${c.faction}`);
    if (c.kind === 'troop') {
      const f = FACTIONS[c.faction];
      el.append(slotIcon(c.faction, h('span', { class: 'troop', style: `--fc:${f.color}` }, f.short), true), h('small', null, f.troop));
    } else if (c.kind === 'hero') {
      el.classList.add('cell-hero');
      el.style.setProperty('--fc', FACTIONS[c.faction].color);
      el.append(heroFace(c.heroId, 'slot-hero'), h('small', null, HERO_BY_ID[c.heroId].name));
    } else if (c.kind === 'wild') el.append(slotIcon('wild', h('span', { class: 'troop wild' }, '帥'), true), h('small', null, '帥旗'));
    else if (c.kind === 'silver') el.append(slotIcon('silver', h('span', { class: 'sym' }, '💰'), true), h('small', null, '銀兩'));
    else if (c.kind === 'book') el.append(slotIcon('book', h('span', { class: 'sym' }, '📜'), true), h('small', null, BOOK_BY_ID[c.bookId].name));
    else el.append(h('span', { class: 'sym dim' }, '・'));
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
    const summoned = new Map(r.lastSummons.map((s) => [s.heroId, s.isNew ? '出陣！' : '升星！']));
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
    const lever = h('button', { class: `mallet${canSpin ? '' : ' off'}${this.spinning ? ' striking' : ''}`, disabled: !canSpin, 'aria-label': '敲鐘轉石碣', title: '敲鐘轉石碣' },
      h('img', { class: 'bell-img', src: 'assets/ui/bell.png', alt: '', draggable: 'false' }),
      h('img', { class: 'mallet-img', src: 'assets/ui/mallet.png', alt: '', draggable: 'false' }));
    lever.addEventListener('click', () => this.doSpin());

    // 微移：每個直行下面一顆 ↓
    const canNudge = prepping && r.grid && !r.collected && r.nudgesLeft > 0 && !this.spinning;
    const nudges = h('div', { class: 'nudge-row' });
    for (let col = 0; col < 3; col++) {
      nudges.append(h('button', { class: 'nudge', disabled: !canNudge, title: `微移第 ${col + 1} 直行（往下推一格）`, 'aria-label': `微移第 ${col + 1} 直行`, onclick: () => { r.nudge(col); this.update(); } }, '⇩'));
    }
    const fieldN = r.battle ? r.battle.aliveCount : r.army.size;
    const nextTs = r.nextTianshuAt;
    const machine = h(
      'section',
      { class: 'machine frame' },
      h('div', { class: 'machine-top' }, h('span', { class: 'spins' }, `💰 ${r.silver} 兩`), h('span', { class: 'note light' }, inBattle ? `緊急敲鐘剩 ${r.emergencyLeft} 次・場上 ${fieldN}/${r.fieldCap}` : `下一轉 ${r.spinCost} 兩${r.spinDiscount ? '（蓄勢）' : ''}・微移 ${r.nudgesLeft}${r.has('qiankun') ? `・乾坤 ${r.rotatesLeft}` : ''}・場上 ${fieldN}/${r.fieldCap}`)),
      h('div', { class: 'ts-count', title: `拉霸每累計轉 ${C.tianshu.every} 次，九天玄女授天書三選一` }, nextTs === null ? `📖 天書已授完（共 ${r.tianshu.length} 本）` : `📖 再轉 ${nextTs - r.totalSpins} 次得天書`),
      h('div', { class: 'machine-body stele-body' },
        h('div', { class: 'stele', style: PAW_VARS }, h('img', { class: 'stele-img', src: 'assets/ui/stele.png', alt: '', draggable: 'false' }), h('div', { class: 'stele-face' }, grid), rerolls, nudges)),
    );

    const ctrl = h('div', { class: 'machine-ctrl' });
    if (this.cascading) {
      ctrl.append(h('button', { class: 'btn primary', disabled: true }, '⛓ 連環落下中…'));
    } else if (prepping && r.tianshuOffers.length) {
      ctrl.append(h('button', { class: 'btn primary go', onclick: () => this.openTianshu() }, '📖 選一本天書'));
    } else if (prepping && r.cascadeReady && !this.spinning) {
      ctrl.append(h('button', { class: 'btn primary go', onclick: () => this.runCascade() }, '⛓ 連環落下！'));
    } else if (prepping && r.grid && !r.collected && !this.spinning) {
      ctrl.append(h('button', { class: 'btn primary', onclick: () => { r.collect(); this.afterCollect(); } }, '出兵！'));
    } else {
      const label = inBattle
        ? (r.canEmergencySpin ? `🚨 緊急敲鐘 💰${r.emergencyCost}` : r.emergencyLeft <= 0 ? '本波緊急敲鐘用完了' : r.needsMerge ? '武將超限中，不能敲鐘' : this.spinning ? '轉動中…' : `銀兩不夠緊急敲鐘（要 💰${r.emergencyCost}）`)
        : !prepping ? '答完題才能拉霸' : r.needsMerge ? (r.canOvercap ? '武將超限：先吸收，或直接開戰' : '先選一位武將被吸收') : canSpin ? `🔔 敲鐘轉碑！（💰${r.spinCost}）` : '銀兩不夠了';
      ctrl.append(h('button', { class: `btn primary${inBattle && r.canEmergencySpin ? ' emergency' : ''}`, disabled: !canSpin, onclick: () => (r.needsMerge && prepping ? this.openMerge() : this.doSpin()) }, label));
    }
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
      machine.append(h('div', { class: 'gains preview' }, h('b', null, '這一轉可得：'), ...parts.map((t) => h('span', { class: 'gain' }, t))));
    }
    // 鐘放在敲鐘大按鈕左邊（不占石碑的寬高，石碑才能放到最大；2026-12-12 老師回饋）
    ctrl.prepend(lever);
    machine.append(ctrl);
    if (showHints) machine.append(this.lineHints(near, prepping && !r.collected && r.nudgesLeft > 0, 'lh-inline'));

    if (out && r.grid) {
      // 一行摘要：誰出陣、出了哪些小兵、拿到什麼；連線細節放在滑鼠提示
      const parts: string[] = [];
      for (const s of r.lastSummons) parts.push(`🎉 ${HERO_BY_ID[s.heroId].name}${s.isNew ? '出陣' : `升${'★'.repeat(starOf(s.copies))}`}`);
      const troopCount = new Map<string, number>();
      for (const f of out.soldiers) { const name = f ? FACTIONS[f].troop : '小兵'; troopCount.set(name, (troopCount.get(name) ?? 0) + 1); }
      let overflow = r.overflowTroops;
      for (const [name, n] of troopCount) { const shown = Math.max(0, n - overflow); overflow = Math.max(0, overflow - n); if (shown) parts.push(`⚔ ${name} ×${shown}`); }
      if (r.overflowTroops) parts.push(`滿員改發 💰+${r.overflowTroops * C.slot.overflowSilver}`);
      if (out.silver) parts.push(`💰+${out.silver}${out.silverLines?.length ? '（銀兩連線加倍）' : ''}`);
      if (out.books.length) parts.push(`📜${out.books.map((b) => BOOK_BY_ID[b].name).join('、')}`);
      for (const sg of r.newSigils) parts.push(`🔖${HERO_BY_ID[sg.heroId].name}得到印記「${SIGIL_BY_ID[sg.id].name}」`);
      if (r.pityUsed) parts.unshift('🍀保底');
      const detail = out.lines.map((l) => `${lineName(l.cells)}（${l.faction ? FACTIONS[l.faction].name : '任意陣營'}${l.heroes.length ? '・' + l.heroes.map((id) => HERO_BY_ID[id].name).join('、') : '・小兵'}）`).join('、');
      machine.append(h('div', { class: 'gains', title: detail ? `連線：${detail}` : '' }, ...(parts.length ? parts : ['沒有連線，這一轉沒有出兵']).map((t) => h('span', { class: 'gain' }, t))));
    }

    return h('div', { class: 'left' }, machine, this.itemTray());
  }

  /** 戰場左上角（天空處）的連線提示；寬螢幕用這個，窄螢幕用石碣下方那個。 */
  private floatHints(): HTMLElement {
    const r = this.run;
    // 戰鬥中只在緊急敲鐘之後提示（布陣時那一轉的結果不用一直顯示）
    const fresh = r.phase === 'prep' || r.emergencyLeft < C.emergency.perWave;
    if (!r.grid || !fresh || this.spinning || this.cascading) return h('div', { class: 'lh-slot' });
    const near = nearLines(r.grid).slice(0, r.collected ? 2 : 3);
    return h('div', { class: 'lh-slot' }, this.lineHints(near, r.phase === 'prep' && !r.collected && r.nudgesLeft > 0, 'lh-float'));
  }

  /** 拉霸後的連線提示：現在會出什麼、微移建議、差一格的線。 */
  private lineHints(near: NearLine[], canNudge: boolean, cls: string): HTMLElement {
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
    return h('div', { class: `line-hints ${cls}`, title: rule },
      h('b', { class: 'lh-title' }, '💡 連線提示'),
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
    return h('div', { class: 'dock-panel' },
      h('h3', null, '🏪 兵書商店'), h('p', { class: 'note' }, `布陣時才能買，每波換貨。目前有 💰${r.silver} 兩。`), shop,
      h('h3', { class: 'drill-title' }, '⚔ 練兵'), h('p', { class: 'note' }, `每升一級，該陣營小兵攻擊與血量 +${pct}%，整卷有效，場上的小兵也立刻變強。`), drill,
      h('h3', { class: 'drill-title' }, '🏳 招安令'), h('p', { class: 'note' }, '不靠拉霸碰運氣，直接挑一位已解鎖的好漢。每波限 1 次，價格依稀有度（普通／精英／傳奇）。'), h('div', { class: 'book-row' }, recruit));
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
        close();
        toast(sm.isNew ? `🏳 ${hero.name} 受招安，加入梁山！` : `🏳 ${hero.name} 受招安，升到 ${'★'.repeat(starOf(sm.copies))}`, 2400);
        this.sigilToasts();
        this.flushUltUps();
        refresh();
        this.update();
        if (r.needsMerge) this.openMerge();
        else if (r.pendingBranch.length) this.openBranch();
      } }, heroToken(hero.id, { size: 'sm', star: copies ? starOf(copies) : undefined, face: true }),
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
    const wrap = h('div');
    let close = () => {};
    const draw = () => {
      const body = kind === 'shop' ? this.shopBody(draw) : kind === 'books' ? this.booksBody(() => close()) : kind === 'army' ? this.armyBody() : this.ruleBody();
      wrap.replaceChildren(body, h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: () => close() }, '關閉')));
    };
    draw();
    close = modal(wrap, { closable: true });
  }

  /** 石碣規則（第一次布陣自動跳出，之後按 ？ 再看）。 */
  private ruleBody(): HTMLElement {
    const r = this.run;
    return h('div', { class: 'dock-panel rule-panel' }, h('h3', null, '📜 石碣怎麼玩'),
      h('ol', null,
        h('li', null, '花銀兩敲鐘轉石碣，每轉 +', String(C.economy.spinCostStep), ' 兩，下一波回到起價。'),
        h('li', null, '同陣營三格連成一線（橫、直、斜共 8 條）才會出兵；兵符和英雄格都算該陣營，帥旗可代替任何陣營。肉球顏色就是陣營：紅＝步軍、橘＝馬軍、藍＝水軍、紫＝軍師營、金＝帥旗。'),
        h('li', null, '三格銀兩連成一線（橫、直、斜都算），這幾格的銀兩加倍。'),
        h('li', null, '線上有英雄格就召喚那位好漢（重複的吸收升星）；沒有英雄格就出 1 名小兵。'),
        h('li', null, `場上最多 ${r.fieldCap} 人（武將＋小兵），新武將會請小兵讓位；滿員時出不了場的小兵，每名改發 ${C.slot.overflowSilver} 兩。`),
        h('li', null, `轉完可按 ⇩ 免費微移一直行（每波 ${C.slot.nudgesPerWave} 次），或用重轉令 ↻ 重轉一列。`),
        h('li', null, `連續 ${C.slot.pityAfter} 轉沒召喚到英雄，下一轉保證連到英雄格。`),
        h('li', null, `敵兵不衝寨門，只找我方部隊打；我方全軍覆沒扣 ${C.wipePenalty} 點城防，城防歸零就失守。時間到還有人活著就算守住。每波守住 +${C.waveReward.flawless} 兩；每擊倒 ${C.waveReward.killsPerSilver} 名敵兵 +1 兩，精英每名 +${C.waveReward.elite} 兩。`),
        h('li', null, `商店可以「練兵」：花銀兩讓某陣營小兵攻擊與血量 +${Math.round(C.barracks.perLv * 100)}%（最多 ${C.barracks.prices.length} 級，整卷有效）。`),
        h('li', null, `石碣每累計轉 ${C.tianshu.every} 次，九天玄女授天書三選一；都不想要，可以答一題加考題，答對就換三本。越後面越容易出現較強的「天罡級」天書。`),
        h('li', null, `🚨 緊急敲鐘：戰鬥中也能敲鐘救急（每波 ${C.emergency.perWave} 次，比布陣時貴 ${C.emergency.surcharge} 兩），出的兵直接上場。記得留一點救命錢！`),
        h('li', null, '⚔ 超限出戰：武將超過上限時，可以先帶著全部武將打這一波，但不能再敲鐘；下一波布陣一定要吸收。'),
        h('li', null, `🔖 印記：同一位武將再被召喚或吸收別人時，有 ${Math.round(C.sigil.chance * 100)}% 機率得到印記（神力、神行、鐵布衫、破甲、回春），可以疊加，每位最多 ${C.sigil.maxPerHero} 個。`),
        h('li', null, `🔥 絕技：武將湊到 ${C.army.starCopies[2]} 張升到 ★★★，會學會一招原著典故的絕技，每波戰鬥中會自動發動一次。`),
        h('li', null, '🔒 鎖定：在武將清單按 🔒 鎖住主力，吸收時就不會選錯。'),
        h('li', null, '🏳 招安令：商店裡可以花銀兩直接指定一位已解鎖的好漢（每波 1 次）。'),
        h('li', null, `🗺 地形與天氣：這一卷是「${r.terrain.name}」，每波天氣（晴、陰、雨、雪）答題前決定，會讓某些軍種變強或變弱。點上方狀態列的地形天氣看細節。`),
      ));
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
        onclick: () => openHeroCard(g.heroId, { copies: g.copies, starMult: r.has('xingxiu') ? 1.8 : C.army.starMult, usingAlt: r.altSkill.has(g.heroId), branchDecided: r.branchDecided.has(g.heroId) }),
      }, heroToken(g.heroId, { size: 'sm', star: starOf(g.copies), face: true }), h('small', { class: `skill-tag${r.altSkill.has(g.heroId) ? ' alt' : ''}` }, sk.name), starOf(g.copies) >= 3 && ULTIMATES[g.heroId] ? h('small', { class: 'skill-tag ult' }, `🔥${ULTIMATES[g.heroId].name}`) : null, this.sigilBadges(g.heroId)),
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
      h('div', { class: 'army-head' }, h('h3', null, `👥 梁山武將（${generals.length}）`), h('small', { class: 'note' }, `場上最多 ${r.fieldCap} 人；武將會留下來，每波站回上次的位置`)),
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
    const fieldN = r.battle ? r.battle.aliveCount : r.army.size;
    return h('section', { class: 'dock' },
      r.isJudgmentWave ? h('p', { class: 'boss-warn judge' }, `⚖ 審判波：大軍壓境（軍團波）：敵兵 10 人以上，單兵較弱，小心被包圍。守住獎勵：💰+${C.judgment.reward.silver}、重轉令 +${C.judgment.reward.reroll}`) : null,
      r.isBossWave ? h('p', { class: 'boss-warn' }, `👹 魔王「${r.boss.name}」：${r.boss.skills.map((s) => s.name).join('、')}。` + (r.weaknessRevealed ? `弱點：${FACTIONS[r.boss.weakness].name}（傷害 +30%）` : '弱點未揭露')) : null,
      h('div', { class: 'dock-row' },
        // 寬螢幕時這四顆移到戰場右側排成直的一列（參考老師給的版面圖）
        h('div', { class: 'dock-rail' },
          icon('shop', '🏪', '商店', r.phase === 'prep' ? r.shopOffers.length : 0, r.phase !== 'prep'),
          icon('books', '📜', '兵書', r.books.length),
          icon('army', '👥', `武將 ${fieldN}/${r.fieldCap}`, 0),
          icon('rule', '❓', '玩法')),
        this.activeBooks(),
      ),
    );
  }

  /** 圖示列右邊：本波已使用的兵書，一眼看到目前有哪些加成。 */
  private activeBooks(): HTMLElement {
    const used = this.run.usedBooks;
    return h('div', { class: 'active-books' },
      h('b', { class: 'ab-title' }, '本波兵書'),
      used.length
        ? h('div', { class: 'ab-list' }, ...used.map(({ id, note }) => h('span', { class: 'ab-chip', title: BOOK_BY_ID[id].desc }, bookArt(id), h('span', null, h('b', null, BOOK_BY_ID[id].name), h('small', null, note)))))
        : h('small', { class: 'ab-empty' }, '還沒使用兵書（點「兵書」使用，效果到這一波結束）'));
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
    const id = r.pendingBranch[0];
    if (!id) return;
    const hero = HERO_BY_ID[id];
    const pick = (alt: boolean) => {
      r.chooseBranch(id, alt);
      toast(`${hero.name}${alt ? `改學「${hero.alt.name}」` : `專精「${hero.skill.name}」`}`, 2400);
      close();
      this.update();
      if (r.pendingBranch.length) this.openBranch();
    };
    const card = (alt: boolean) => {
      const sk = alt ? hero.alt : hero.skill;
      return h('button', { class: `btn big branch-card${alt ? ' alt' : ''}`, onclick: () => pick(alt) },
        h('span', { class: 'tag' }, alt ? '典故招式' : '原招式'), h('b', null, sk.name), h('small', null, sk.desc));
    };
    const close = modal(h('div', { class: 'branch' },
      h('h3', null, `${hero.name}升到 ★★！選一個招式`),
      heroToken(id, { size: 'md', star: 2, face: true }),
      h('p', { class: 'note' }, '選了就不能改，整卷有效。'),
      h('div', { class: 'branch-list' }, card(false), card(true)),
    ));
  }

  private wavePreview(): string {
    const counts = new Map<string, number>();
    const mult = this.run.isJudgmentWave ? C.judgment.countMult : 1;
    for (const g of this.volume.waves[this.run.wave]) counts.set(g.enemy, (counts.get(g.enemy) ?? 0) + Math.round(g.count * mult));
    return `第 ${this.run.wave + 1} 波：` + [...counts].map(([id, n]) => `${enemyName(id)}×${n}`).join('、');
  }

  /** 布陣：戰場畫面可拖曳我方單位。 */
  private startDeployView() {
    const canvas = this.el.querySelector('canvas') as HTMLCanvasElement | null;
    const r = this.run;
    if (!canvas || !r.battle) return;
    this.view = new BattleView(canvas, r.battle, this.volume.background, () => {});
    this.view.preview = '布陣：拖曳兵將到框內，按「繼續」開戰';
    this.view.setDeploy((uid, x, y) => r.moveUnit(uid, x, y));
    this.view.idle();
  }

  private startPreview() {
    const canvas = this.el.querySelector('canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const r = this.run;
    const preview = new Battle({ generals: r.army.list(), spawns: [], scale: 1, buffs: emptyBuffs(), gateHp: r.gate, weaknessRevealed: false, weather: r.weather }, new Rng(1));
    for (let i = 0; i < 60; i++) preview.step(); // 讓武將走到待命線
    preview.events.length = 0;
    this.view = new BattleView(canvas, preview, this.volume.background, () => {});
    this.view.preview = r.phase === 'won' || r.phase === 'lost' ? null : this.wavePreview();
    this.view.idle();
  }

  // ── 答題（全螢幕視窗） ──
  private quizOverlay(): HTMLElement {
    const r = this.run;
    const q = this.answered ? this.answered.q : r.currentQuestion;
    const box = h('div', { class: 'quiz' });
    const overlay = h('div', { class: 'quiz-overlay', role: 'dialog', 'aria-label': '整備答題' },
      h('div', { class: 'quiz-banner' }, h('b', null, `第 ${r.wave + 1} 波・整備答題`), h('span', null, '答題賺銀兩（答錯也有 3 成），再用銀兩拉霸招兵')),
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
    const timeBar = h('div', { class: 'timebar' }, h('div', { class: 'timebar-fill' }));
    const timeText = h('span', { class: 'time-text' }, `${C.answerSeconds} 秒`);
    const progress = h('div', { class: 'q-progress' }, ...r.questions.map((_, i) => h('span', { class: `qp${i < r.answers.length ? (r.answers[i] === r.questions[i].answer ? ' ok' : ' ng') : ''}${i === n - 1 ? ' now' : ''}` })));
    box.append(
      h('div', { class: 'quiz-head' }, h('span', null, `第 ${n} / ${r.questions.length} 題`), progress, h('span', { class: `diff diff-${q.difficulty}` }, `${q.difficulty}・💰${PAY(q)}`), this.moraleBadge(), q.revealsWeakness ? h('span', { class: 'lore' }, '典故題：答對揭露魔王弱點') : null, timeText),
      timeBar,
      h('div', { class: 'q-text' }, q.text),
    );
    if (q.image) {
      const src = q.image.startsWith('http') ? q.image : asset(q.image);
      const img = h('img', { class: 'q-img', src, alt: '題目圖片', onclick: () => modal(h('img', { class: 'q-img-full', src, alt: '題目圖片（放大）' }), { closable: true }) });
      img.addEventListener('error', () => img.replaceWith(h('div', { class: 'note' }, '（圖片載入失敗，請直接依文字作答）')));
      box.append(img);
    }
    const opts = h('div', { class: 'options' });
    q.options.forEach((o, i) => {
      const b = h('button', { class: 'option', onclick: () => this.answer(i) }, h('b', null, 'ABCD'[i]), h('span', null, o));
      if (this.answered) {
        b.setAttribute('disabled', '');
        if (i === q.answer) b.classList.add('correct');
        else if (i === this.answered.choice) b.classList.add('wrong');
      }
      opts.append(b);
    });
    box.append(opts);
    if (this.answered) {
      box.append(h('div', { class: `feedback ${this.answered.correct ? 'ok' : 'ng'}` },
        h('b', null, this.answered.correct ? `答對了！💰+${this.answered.silver}${this.answered.mult > 1 ? `（士氣 ×${this.answered.mult}）` : ''}` : this.answered.choice === null ? `時間到！正解是 ${'ABCD'[q.answer]}（💰+${PAY_WRONG(q)}）` : `答錯了，正解是 ${'ABCD'[q.answer]}（💰+${PAY_WRONG(q)}）`),
        !this.answered.correct && this.answered.lostStreak >= 2 ? h('p', { class: 'morale-lost' }, `連對 ${this.answered.lostStreak} 題中斷，士氣歸零。下一題重新累積！`) : null,
        !this.answered.correct && q.explanation ? h('p', { class: 'explain' }, q.explanation) : null,
        h('button', { class: 'btn primary', onclick: () => this.nextQuestion() }, r.answers.length < r.questions.length ? '下一題 →' : '看結果 →'),
      ));
    } else {
      let left = C.answerSeconds;
      const fill = timeBar.firstElementChild as HTMLElement;
      this.timer = window.setInterval(() => {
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
    this.answered = { q, choice, correct: res.correct, silver: res.silver, mult: res.mult, lostStreak: res.lostStreak };
    if (res.tokenEarned) toast(`連對 ${res.streak} 題！得到 1 張重轉令 🔄`, 2600);
    const m = moraleOf(res.streak);
    if (res.correct && m && m.streak === res.streak) toast(`🔥 ${m.name}！之後答對的銀兩 ×${m.mult}`, 2600);
    if (res.correct && q.revealsWeakness) toast(`揭露弱點：${this.run.boss.name}怕${FACTIONS[this.run.boss.weakness].name}！`, 3200);
    this.render();
    this.el.querySelector('.feedback')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
          h('div', { class: 'options' }, ...q.options.map((o, i) => h('button', { class: 'option', onclick: () => {
            fb = { q, ok: r.answerTianshuReroll(i) };
            draw();
          } }, h('b', null, 'ABCD'[i]), h('span', null, o)))),
        );
        return;
      }
      box.replaceChildren(
        h('h2', null, '📖 九天玄女授天書'),
        h('p', { class: 'note' }, `石碣累計轉了 ${r.totalSpins} 次。三本天書選一本，效果整卷有效。`),
        fb ? h('div', { class: `feedback ${fb.ok ? 'ok' : 'ng'}` },
          h('b', null, fb.ok ? '答對了！天書換成三本新的。' : `答錯了，正解是 ${'ABCD'[fb.q.answer]}，天書維持原本三本。`),
          !fb.ok && fb.q.explanation ? h('p', { class: 'explain' }, fb.q.explanation) : '') : '',
        h('div', { class: 'tianshu-list' }, ...r.tianshuOffers.map((id) => {
          const t = TIANSHU_BY_ID[id];
          return h('button', { class: `btn big tianshu-card ${t.kind}${t.tian ? ' tian' : ''}`, onclick: () => { r.chooseTianshu(id); toast(`得到天書〈${t.name}〉：${t.desc}`, 3000); onDone(); } },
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
    let from: string | null = null;
    const body = h('div', { class: 'merge' });
    const draw = () => {
      const ids = r.army.list().map((g) => g.heroId).sort((a, b) => r.generalValue(b) - r.generalValue(a));
      body.replaceChildren(
        h('h3', null, from ? `把 ${HERO_BY_ID[from].name} 交給誰吸收？` : `武將超過 ${r.fieldCap} 位！選一位被吸收`),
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
            else if (r.pendingBranch.length) this.openBranch();
          } }, heroToken(id, { size: 'sm', star: starOf(r.army.copies.get(id) ?? 1), face: true }), locked ? h('small', null, '🔒 鎖定') : null, this.sigilBadges(id));
        })),
      );
      if (from) body.append(h('button', { class: 'btn', onclick: () => { from = null; draw(); } }, '← 重選'));
      else if (r.canOvercap) body.append(h('button', { class: 'btn overcap', onclick: () => {
        close();
        toast('⚔ 超限出戰！這一波帶著全部武將上場，但不能再敲鐘；下一波布陣要吸收。', 3200);
        this.update();
        if (r.pendingBranch.length) this.openBranch();
      } }, '⚔ 先不吸收，超限出戰這一波'));
    };
    draw();
    const close = modal(body);
  }

  /** 每波守住後的結算畫面。 */
  private settlementOverlay(): HTMLElement {
    const st = this.settlement!, r = this.run;
    const go = () => { this.settlement = null; this.render(); };
    return h('div', { class: 'quiz-overlay', role: 'dialog', 'aria-label': '戰後結算' },
      h('div', { class: 'quiz-banner' }, h('b', null, `第 ${st.wave} 波・戰後結算`), h('span', null, '看看這一波的戰果，準備好再答下一波的題目')),
      h('div', { class: 'quiz wave-result' },
      h('h2', null, st.wiped ? `${st.judgment ? '⚖ 審判波' : `第 ${st.wave} 波`}全軍覆沒……城防 −${C.wipePenalty}` : st.judgment ? `⚖ 審判波守住了！` : `第 ${st.wave} 波守住了！`),
      h('div', { class: 'wr-stats' },
        h('span', null, h('b', null, '🏯 城防'), ` ${st.gate}${st.lost ? `（−${st.lost}）` : '（無損）'}`),
        h('span', null, h('b', null, '⚔ 擊倒'), ` ${st.slain + st.elite} 名${st.elite ? `（精英 ${st.elite}）` : ''}`),
        st.mvp ? h('span', null, h('b', null, '⭐ MVP'), ` ${st.mvp.name}（擊倒 ${st.mvp.kills}）`) : null),
      h('table', { class: 'wr-table' },
        h('tr', null, h('td', null, '上一波沒花完的銀兩'), h('td', null, `💰${st.leftover}`)),
        ...st.rows.map(([k, v]) => h('tr', null, h('td', null, k), h('td', { class: 'plus' }, `+${v}`))),
        st.reroll ? h('tr', null, h('td', null, '審判波獎勵：重轉令'), h('td', { class: 'plus' }, `+${st.reroll} 張`)) : null,
        h('tr', { class: 'sum' }, h('td', null, '帶進下一波'), h('td', null, `💰${st.total}`))),
      h('h3', null, `下一波：第 ${r.wave + 1} 波${r.isJudgmentWave ? '（⚖ 審判波）' : r.isBossWave ? `（👹 魔王${r.boss.name}）` : ''}`),
      h('p', { class: 'note' }, this.wavePreview()),
      this.fieldPanel(),
      h('button', { class: 'btn primary big', onclick: go }, '繼續：前往答題 →')));
  }

  private quizSummary(): HTMLElement {
    const r = this.run;
    const correct = r.answers.filter((a, i) => a === r.questions[i].answer).length;
    return h('div', { class: 'summary' },
      h('h2', null, `答對 ${correct} / ${r.questions.length} 題`),
      h('p', { class: 'big-number' }, `這一波賺了 💰${r.earnedThisWave}，共有 💰${r.silver} 兩`),
      h('p', { class: 'note' }, `（保底 ${C.economy.basePerWave} 兩＋答題收入＋上一波沒花完的）`),
      r.isBossWave ? h('p', { class: 'boss-warn' }, r.weaknessRevealed ? `魔王「${r.boss.name}」來襲！弱點：${FACTIONS[r.boss.weakness].name}（${r.boss.weaknessReason}），傷害 +30%` : `魔王「${r.boss.name}」來襲！弱點還沒揭露。`) : null,
      r.isJudgmentWave ? h('p', { class: 'boss-warn judge' }, `審判波：大軍壓境（軍團波）：敵兵 10 人以上，單兵較弱，小心被包圍。守住獎勵：💰+${C.judgment.reward.silver}、重轉令 +${C.judgment.reward.reroll}`) : null,
      this.fieldPanel(),
      h('p', null, `${this.wavePreview()}。先花銀兩拉霸招兵，再把兵將拖到想要的位置，按「繼續」開戰。`),
      h('button', { class: 'btn primary big', onclick: () => this.startPrep() }, '前往布陣 →'),
    );
  }

  // ── 戰鬥 ──
  private startPrep() {
    this.run.finishQuiz();
    this.render();
    // 規則說明只在第一次布陣自動跳出，之後按「❓ 玩法」再看
    try {
      if (!localStorage.getItem(RULE_SEEN_KEY)) {
        localStorage.setItem(RULE_SEEN_KEY, '1');
        this.openDock('rule');
      }
    } catch { /* 無痕模式等不能存就略過 */ }
  }

  private beginBattle() {
    if (this.spinning) return;
    const r = this.run;
    if (r.grid && !r.collected) {
      r.collect();
      this.afterCollect();
    }
    if (r.needsMerge && !r.canOvercap) return this.openMerge();
    if (r.pendingBranch.length) return this.openBranch();
    if (this.cascading) return;
    if (r.tianshuOffers.length) return this.openTianshu();
    r.startBattle();
    this.render();
  }

  private doSpin() {
    const r = this.run;
    const emergency = r.phase === 'battle';
    if (!(emergency ? r.canEmergencySpin : r.canSpin) || this.spinning) return;
    this.spinning = true;
    const final = emergency ? r.emergencySpin() : r.doSpin();
    const phase = r.phase;
    const tmp = new Rng();
    const start = performance.now();
    this.update();
    // 開獎感：三直行一起高速翻動，越轉越慢，由左到右依序停下；
    // 前兩行已經「聽牌」（差最後一格就連線）時，第三行多吊一下胃口
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tease = !calm && teaseLastColumn(final);
    const STOP = calm ? [120, 180, 240] : [800, 1150, tease ? 2050 : 1500];
    const next = [0, 0, 0];
    const stopped = [false, false, false];
    const cellAt = (i: number) => this.el.querySelector('.reels')?.children[i] as HTMLElement | undefined;
    if (tease) window.setTimeout(() => { for (const i of [2, 5, 8]) cellAt(i)?.classList.add('tease'); }, STOP[1]);
    const tick = () => {
      const t = performance.now() - start;
      for (let col = 0; col < 3; col++) {
        if (stopped[col]) continue;
        const idx = [col, col + 3, col + 6];
        if (t >= STOP[col]) {
          stopped[col] = true;
          for (const i of idx) {
            const el = this.cellEl(final[i], i, false);
            el.classList.add('landed');
            cellAt(i)?.replaceWith(el);
          }
          playHit('reelStop');
          continue;
        }
        if (t < next[col]) continue;
        // 間隔由 35ms 慢慢拉長到約 260ms：由快而慢
        const p = Math.min(1, t / STOP[col]);
        next[col] = t + 35 + 225 * p ** 2.2;
        for (const i of idx) {
          const el = this.cellEl(rollCell(tmp, { heroes: r.unlocked }), i, false);
          if (tease && col === 2 && stopped[1]) el.classList.add('tease');
          cellAt(i)?.replaceWith(el);
        }
        playHit('reelTick'); // 有節流，同一瞬間只響一聲
      }
      if (!stopped[2] || t < STOP[2] + 180) {
        requestAnimationFrame(tick);
        return;
      }
      this.spinning = false;
      // 轉動中這一波就打完了（緊急敲鐘）：結算時已經出過兵
      if (r.phase !== phase) return this.update();
      r.grid = final;
      this.ruleToasts(['zaiqi', 'buzhen']);
      // 緊急敲鐘直接出兵；布陣時沒有重轉令、微移、旋轉也直接出兵，否則讓學生決定要不要先調整
      if (!r.collected && (emergency || (r.tokens.reroll === 0 && r.nudgesLeft === 0 && r.rotatesLeft === 0))) {
        r.collect();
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
    if (document.querySelector('.modal-back') && waited < 60000) {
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
    for (const s of r.lastSummons) toast(s.isNew ? `🎉 ${HERO_BY_ID[s.heroId].name} 加入梁山！` : `⭐ ${HERO_BY_ID[s.heroId].name} 升到 ${'★'.repeat(starOf(s.copies))}`, 2200);
    if (r.bondUps.length || r.ultUps.length) { const ups = r.bondUps, ults = r.ultUps; r.ultUps = []; setTimeout(() => this.showBondUps(ups, ults), 60); } // 等下面的對話框先開，再決定要不要等
    this.sigilToasts();
    this.ruleToasts(['chengsheng', 'xushi']);
    this.update();
    if (r.needsMerge) this.openMerge();
    else if (r.pendingBranch.length) this.openBranch();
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

  private startBattleView() {
    const canvas = this.el.querySelector('canvas') as HTMLCanvasElement;
    const r = this.run;
    const view: BattleView = new BattleView(canvas, r.battle!, this.volume.background, () => {
      if (this.view !== view || !r.battle) return; // 已被新的戰場畫面取代
      const b = r.battle;
      const lost = b.breaches;
      const leftover = r.silver;
      const wasJudgment = r.isJudgmentWave;
      // 本波 MVP：擊倒最多的武將
      const best = b.heroes.filter((u) => u.heroId && u.kills > 0).sort((x, y) => y.kills - x.kills)[0];
      const mvp = best ? { name: HERO_BY_ID[best.heroId!].name, kills: best.kills } : null;
      r.endBattle();
      this.view = null;
      if (r.phase === 'won' || r.phase === 'lost') this.finishVolume();
      else {
        // 守住了：先看結算畫面，按繼續才進入下一波答題
        const wr = r.waveReward!;
        const rows: [string, number][] = [];
        if (wr.gate) rows.push(['守城獎金（守住這一波）', wr.gate]);
        if (wr.merit) rows.push([`戰功（擊倒 ${wr.slain}${wr.elite ? `、精英 ${wr.elite}` : ''}）`, wr.merit]);
        if (wr.interest) rows.push(['錢袋篇利息', wr.interest]);
        if (r.judgmentReward) rows.push(['⚖ 審判波守住大獎', r.judgmentReward.silver]);
        const base = r.earnedThisWave;
        const listed = rows.reduce((a, [, v]) => a + v, 0);
        const other = r.silver - leftover - base - listed;
        if (other > 0) rows.push(['武將技能、聚義來歷', other]);
        rows.push([`下一波保底收入`, base]);
        this.settlement = {
          wave: r.wave, lost, gate: r.gate, slain: wr.slain, elite: wr.elite, wiped: b.wiped, rows,
          reroll: wasJudgment && r.judgmentReward ? r.judgmentReward.reroll : 0, judgment: wasJudgment, leftover, total: r.silver, mvp,
        };
      }
      this.render();
    });
    this.view = view;
    if (r.isBossWave && r.weaknessRevealed) view.bossBanner = `弱點：${FACTIONS[r.boss.weakness].name}傷害 +30%`;
    {
      // 開戰卷軸：第幾波＋這波的看點（魔王、頭目、審判波）
      const mid = this.volume.waves[r.wave].map((g) => BOSSES[g.enemy]).find((b) => b?.mid);
      const sub = r.isBossWave ? `魔王 ${r.boss.name} 親自出陣！`
        : mid ? `${r.isJudgmentWave ? '審判波・' : ''}頭目 ${mid.name} 來襲！`
        : r.isJudgmentWave ? '審判波：敵兵更多更兇，別被打得全軍覆沒！' : '擊退來犯的官兵！';
      view.intro = { title: r.isBossWave ? '最終決戰' : `第 ${r.wave + 1} 波`, sub, tone: r.isBossWave ? 'boss' : r.isJudgmentWave || mid ? 'judge' : 'normal' };
    }
    view.onTick = () => this.tickHud();
    view.start();
  }

  // ── 開場懸賞令 ──
  /** 這一卷的懸賞令看過了（按「接下懸賞」才開始第 1 波答題，答題計時也從那時才開始）。 */
  private bountySeen = false;

  private bountyOverlay(): HTMLElement {
    const v = this.volume, boss = BOSSES[v.boss];
    const mid = v.waves.flat().map((g) => BOSSES[g.enemy]).find((b) => b?.mid);
    const face = (id: string, cls: string) => {
      const img = h('img', { class: cls, src: asset(`assets/enemies/face/${id}.png`), alt: '', draggable: 'false' }) as HTMLImageElement;
      img.addEventListener('error', () => { img.src = asset(`assets/enemies/${id}.png`); }, { once: true });
      return img;
    };
    const w = WANTED[boss.id];
    const reward = v.unlocks.length
      ? `擒獲之後：${v.unlocks.filter((id) => !this.ctx.save.unlocked.includes(id)).map((id) => HERO_BY_ID[id].name).join('、') || v.unlocks.map((id) => HERO_BY_ID[id].name).join('、')} 上梁山聚義`
      : '擒獲之後：梁山好漢大聚義';
    const go = () => { this.bountySeen = true; this.render(); };
    const paper = h('div', { class: 'bounty', style: `--paper:url("${asset('assets/ui/bounty-paper.png')}")` },
      h('div', { class: 'bounty-head' }, '懸賞'),
      h('div', { class: 'bounty-vol' }, `${v.name}〈${v.title}〉`),
      face(boss.id, 'bounty-face'),
      h('div', { class: 'bounty-name' }, h('small', null, w?.title ?? '魔王'), h('b', null, boss.name)),
      h('div', { class: 'bounty-text' },
        w ? h('p', { class: 'bounty-crime' }, h('b', null, '罪狀：'), w.crime) : null,
        h('p', { class: 'bounty-line' }, h('b', null, '絕招：'), boss.skills.map((k) => k.name).join('、')),
        h('p', { class: 'bounty-line' }, h('b', null, '弱點：'), '？？？', h('small', null, '（答對典故題可以揭露）')),
        h('p', { class: 'bounty-reward' }, reward)),
      mid ? h('div', { class: 'bounty-mid' }, face(mid.id, 'bounty-mid-face'), h('div', null, h('small', null, '從犯・第 6 波'), h('b', null, mid.name), h('small', null, WANTED[mid.id]?.title ?? '頭目'))) : null,
      h('img', { class: 'bounty-seal', src: asset('assets/ui/bounty-seal.png'), alt: '', draggable: 'false' }),
    );
    return h('div', { class: 'bounty-overlay', role: 'dialog', 'aria-label': `懸賞令：${boss.name}` },
      paper,
      h('button', { class: 'btn primary big bounty-go', onclick: go }, '📜 接下懸賞'));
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
    recordWrong(this.ctx.save, r.wrongIds);
    if (r.phase === 'won') this.newUnlocks = recordClear(this.ctx.save, this.volume.id, this.volume.unlocks);
    this.meritGain = meritPoints(r.phase === 'won', r.correct);
    this.ctx.save.merit = (this.ctx.save.merit ?? 0) + this.meritGain;
    this.ctx.persist();
  }

  private resultOverlay(): HTMLElement {
    const r = this.run;
    const won = r.phase === 'won';
    const pct = Math.round(r.accuracy * 100);
    return h('div', { class: 'quiz-overlay' }, h('div', { class: `result frame ${won ? 'won' : 'lost'}` },
      h('h2', null, won ? `${this.volume.name}〈${this.volume.title}〉過關！` : r.gate <= 0 ? '城防歸零，梁山失守……' : `沒能打倒${r.boss.name}……`),
      won && this.volume.id === 3 ? h('p', { class: 'story' }, '呼延灼兵敗，感念宋江義氣，歸順梁山！') : null,
      h('p', null, `答對率 ${pct}%（${r.correct} / ${r.asked}）・剩餘城防 ${r.gate}・收服武將 ${r.army.list().length} 位`),
      !won ? h('p', null, `撐到第 ${r.wave + 1} 波。已解鎖的好漢都還在，再挑戰一次吧！`) : null,
      this.newUnlocks.length ? h('div', { class: 'unlocks' }, h('h3', null, '新好漢上梁山！之後的卷可以轉到他們'), h('div', { class: 'pick-list' }, ...this.newUnlocks.map((id) => heroToken(id, { size: 'lg', face: true })))) : null,
      this.meritGain ? h('p', { class: 'merit-gain' }, icon('merit'), ` 得到聚義點 +${this.meritGain}（共 ${this.ctx.save.merit} 點），回大廳到「聚義廳」升級，之後每一卷都有效。`) : null,
      r.wrongIds.length ? h('p', { class: 'note' }, `這一卷答錯 ${r.wrongIds.length} 題，已收進錯題本。`) : null,
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => this.ctx.exit() }, '回大廳'), h('button', { class: 'btn primary', onclick: () => this.ctx.retry() }, won ? '再玩一次' : '重新挑戰')),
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

import { BOOKS } from '../data/books';
import { C } from '../data/constants';
import { FACTION_IDS } from '../data/factions';
import { HERO_BY_ID, HEROES } from '../data/heroes';
import type { FactionId, Rarity } from '../data/types';
import type { Rng } from './rng';

export type Cell =
  | { kind: 'troop'; faction: FactionId }
  | { kind: 'hero'; heroId: string; faction: FactionId } // 英雄格：連線裡有它就召喚這位好漢
  | { kind: 'wild' }
  | { kind: 'silver' }
  | { kind: 'book'; bookId: string }
  | { kind: 'empty' }; // 只用在還沒轉之前的空白盤面

export type Grid = Cell[]; // 9 格，索引 = row*3 + col

/** 8 條連線：3 橫、3 直、2 斜 */
export const LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export interface RollOpts {
  wildMult?: number; // 天罡天書：帥旗機率倍率
  heroes?: readonly string[]; // 英雄格可以出現的好漢（已解鎖）；預設全部
}

const ALL_HERO_IDS = HEROES.map((h) => h.id);

export function rollCell(rng: Rng, opts: RollOpts = {}): Cell {
  const w = { ...C.slot.weights, wild: C.slot.weights.wild * (opts.wildMult ?? 1) };
  const kind = rng.weighted(w);
  if (kind === 'troop') return { kind: 'troop', faction: rng.pick(FACTION_IDS) };
  if (kind === 'hero') return heroCell(rng, opts.heroes ?? ALL_HERO_IDS, rng.pick(FACTION_IDS));
  if (kind === 'book') return { kind: 'book', bookId: rng.pick(BOOKS).id };
  return { kind } as Cell;
}

/** 英雄格：該陣營已解鎖的好漢依稀有度抽 1 位。 */
export function heroCell(rng: Rng, pool: readonly string[], faction: FactionId): Cell {
  const heroId = rollGeneral(rng, pool, faction);
  return { kind: 'hero', heroId, faction: HERO_BY_ID[heroId].faction };
}

/** 轉一次。 */
export function spin(rng: Rng, opts: RollOpts = {}): Grid {
  return Array.from({ length: 9 }, () => rollCell(rng, opts));
}

/** 微移：把第 col 直行往下推一格，最上面補一格新的。 */
export function nudgeColumn(rng: Rng, grid: Grid, col: number, opts: RollOpts = {}): Grid {
  const g = [...grid];
  g[6 + col] = grid[3 + col];
  g[3 + col] = grid[col];
  g[col] = rollCell(rng, opts);
  return g;
}

/** 重轉一整個橫列（row 0～2）。 */
export function rerollRow(rng: Rng, grid: Grid, row: number, opts: RollOpts = {}): Grid {
  return grid.map((c, i) => (Math.floor(i / 3) === row ? rollCell(rng, opts) : c));
}

export interface LineHit {
  cells: number[];
  faction: FactionId | null; // null＝三個帥旗，任何陣營
  heroes: string[]; // 這條線上的英雄格
}

export interface SpinOutcome {
  lines: LineHit[];
  heroes: string[]; // 連線裡的英雄格（同一格被兩條線共用只算一次）
  soldiers: (FactionId | null)[]; // 沒有英雄格的連線，每條出 1 名小兵（null＝三帥旗，隨機陣營）
  silver: number;
  books: string[];
  /** 三格銀兩連成一線（這幾格的銀兩加倍） */
  silverLines: number[][];
}

const lineable = (c: Cell) => c.kind === 'troop' || c.kind === 'hero' || c.kind === 'wild';
const factionOf = (c: Cell): FactionId[] => (c.kind === 'troop' || c.kind === 'hero' ? [c.faction] : []);

export function evaluate(grid: Grid): SpinOutcome {
  const lines: LineHit[] = [];
  for (const cells of LINES) {
    const cs = cells.map((i) => grid[i]);
    if (!cs.every(lineable)) continue;
    const fs = [...new Set(cs.flatMap(factionOf))];
    if (fs.length <= 1) lines.push({ cells, faction: fs[0] ?? null, heroes: cs.flatMap((c) => (c.kind === 'hero' ? [c.heroId] : [])) });
  }
  const heroCells = new Set<number>();
  const soldiers: (FactionId | null)[] = [];
  for (const l of lines) {
    const hs = l.cells.filter((i) => grid[i].kind === 'hero');
    if (hs.length) hs.forEach((i) => heroCells.add(i));
    else soldiers.push(l.faction);
  }
  const heroes = [...heroCells].sort((a, b) => a - b).map((i) => (grid[i] as { heroId: string }).heroId);
  let silver = 0;
  const books: string[] = [];
  for (const c of grid) {
    if (c.kind === 'silver') silver += C.slot.silverPerCell;
    else if (c.kind === 'book') books.push(c.bookId);
  }
  silver += lines.length * C.slot.lineSilver;
  // 銀兩連線：三格銀兩連成一線，這幾格的銀兩加倍（同一格在兩條線上只加一次）
  const silverLines = LINES.filter((cells) => cells.every((i) => grid[i].kind === 'silver'));
  const silverCells = new Set(silverLines.flat());
  silver += silverCells.size * C.slot.silverPerCell;
  return { lines, heroes, soldiers, silver, books, silverLines };
}

/** 保底：把隨機一條線改成同陣營，中間放一格英雄格（保證召喚 1 位好漢）。 */
export function forceLine(rng: Rng, grid: Grid, pool: readonly string[] = ALL_HERO_IDS): Grid {
  const line = rng.pick(LINES);
  const hero = heroCell(rng, pool, rng.pick(FACTION_IDS)) as { kind: 'hero'; heroId: string; faction: FactionId };
  return grid.map((c, i) => (!line.includes(i) ? c : i === line[1] ? hero : { kind: 'troop', faction: hero.faction }));
}

/** 連線召喚的武將：從已解鎖、該陣營的好漢中依稀有度抽 1 位。 */
export function rollGeneral(rng: Rng, unlocked: readonly string[], faction: FactionId | null): string {
  const pool = unlocked.filter((id) => faction === null || HERO_BY_ID[id].faction === faction);
  const list = pool.length ? pool : [...unlocked];
  const byRarity: Record<Rarity, string[]> = { common: [], elite: [], legend: [] };
  for (const id of list) byRarity[HERO_BY_ID[id].rarity].push(id);
  const weights = Object.fromEntries(
    (Object.keys(byRarity) as Rarity[]).map((r) => [r, byRarity[r].length ? C.slot.rarity[r] : 0]),
  ) as Record<Rarity, number>;
  return rng.pick(byRarity[rng.weighted(weights)]);
}

// ── 規則型天書用到的盤面操作 ──

/** 連環篇：把 cells 這幾格清掉，同一直行上面的格子往下掉，最上面補新的。 */
export function dropRefill(rng: Rng, grid: Grid, cells: readonly number[], opts: RollOpts = {}): { grid: Grid; fresh: number[] } {
  const g = [...grid];
  const fresh: number[] = [];
  const gone = new Set(cells);
  for (let col = 0; col < 3; col++) {
    const keep = [0, 1, 2].map((row) => row * 3 + col).filter((i) => !gone.has(i)).map((i) => grid[i]);
    const n = 3 - keep.length;
    const column = [...Array.from({ length: n }, () => rollCell(rng, opts)), ...keep];
    column.forEach((c, row) => { g[row * 3 + col] = c; if (row < n) fresh.push(row * 3 + col); });
  }
  return { grid: g, fresh: fresh.sort((a, b) => a - b) };
}

/** 補陣篇：某一直行上下兩格同陣營（或都是帥旗），中間那格補成一樣。回傳補了哪幾格。 */
export function mendColumns(grid: Grid): { grid: Grid; mended: number[] } {
  const g = [...grid];
  const mended: number[] = [];
  for (let col = 0; col < 3; col++) {
    const a = grid[col], b = grid[6 + col];
    let mid: Cell | null = null;
    if (a.kind === 'wild' && b.kind === 'wild') mid = { kind: 'wild' };
    else if ((a.kind === 'troop' || a.kind === 'hero') && (b.kind === 'troop' || b.kind === 'hero') && a.faction === b.faction) mid = { kind: 'troop', faction: a.faction };
    if (!mid) continue;
    const m = grid[3 + col];
    if (m.kind === 'hero' && mid.kind === 'troop' && m.faction === mid.faction) continue; // 本來就連上了
    g[3 + col] = mid;
    mended.push(3 + col);
  }
  return { grid: g, mended };
}

/** 再起篇：中間一列自動連成一線（左格是兵符／英雄就跟它同陣營，否則隨機陣營）。 */
export function fillMiddleRow(rng: Rng, grid: Grid): Grid {
  const g = [...grid];
  const left = grid[3];
  if (left.kind === 'troop' || left.kind === 'hero') {
    g[4] = { kind: 'troop', faction: left.faction };
    g[5] = { kind: 'troop', faction: left.faction };
  } else {
    const faction = rng.pick(FACTION_IDS);
    if (left.kind !== 'wild') g[3] = { kind: 'troop', faction };
    g[4] = { kind: 'troop', faction };
    g[5] = { kind: 'troop', faction };
  }
  return g;
}

/** 乾坤篇：左上角為 tl（0、1、3、4）的 2×2 區塊順時針轉 90 度。 */
export const ROTATE_CORNERS = [0, 1, 3, 4] as const;
export function rotateBlock(grid: Grid, tl: number): Grid {
  if (!(ROTATE_CORNERS as readonly number[]).includes(tl)) throw new Error('只能轉 2×2 區塊');
  const g = [...grid];
  const [a, b, c, d] = [tl, tl + 1, tl + 3, tl + 4];
  g[a] = grid[c];
  g[b] = grid[a];
  g[d] = grid[b];
  g[c] = grid[d];
  return g;
}

/** 差一格就能連線的線：missing＝缺的那一格（空的、銀兩、兵書，或擋路的別陣營）。 */
export interface NearLine {
  cells: number[];
  faction: FactionId | null; // null＝兩格都是帥旗，什麼陣營都行
  missing: number;
}

/** 找出還沒連上、但只差一格的線（教學提示用）。 */
export function nearLines(grid: Grid): NearLine[] {
  const done = new Set(evaluate(grid).lines.map((l) => l.cells.join()));
  const out: NearLine[] = [];
  for (const cells of LINES) {
    if (done.has(cells.join())) continue;
    const ok = cells.filter((i) => lineable(grid[i]));
    if (ok.length === 2) {
      const fs = [...new Set(ok.flatMap((i) => factionOf(grid[i])))];
      if (fs.length <= 1) out.push({ cells, faction: fs[0] ?? null, missing: cells.find((i) => !ok.includes(i))! });
    } else if (ok.length === 3) {
      // 三格都能連，但有一格是別的陣營擋住
      const count = new Map<FactionId, number>();
      for (const i of cells) for (const f of factionOf(grid[i])) count.set(f, (count.get(f) ?? 0) + 1);
      if (count.size === 2) {
        const [main] = [...count].sort((a, b) => b[1] - a[1])[0];
        const odd = cells.find((i) => factionOf(grid[i]).some((f) => f !== main));
        if (odd !== undefined && count.get(main)! >= 1) out.push({ cells, faction: main, missing: odd });
      }
    }
  }
  return out;
}

/** 微移建議：往下推哪一直行能多出連線（最上面新落下的格子未知，不算）。 */
export function nudgeHints(grid: Grid): { col: number; factions: (FactionId | null)[] }[] {
  const before = new Set(evaluate(grid).lines.map((l) => `${l.cells.join()}|${l.faction}`));
  const out: { col: number; factions: (FactionId | null)[] }[] = [];
  for (let col = 0; col < 3; col++) {
    const g = [...grid];
    g[6 + col] = grid[3 + col];
    g[3 + col] = grid[col];
    g[col] = { kind: 'empty' };
    const fresh = evaluate(g).lines.filter((l) => !before.has(`${l.cells.join()}|${l.faction}`));
    if (fresh.length) out.push({ col, factions: fresh.map((l) => l.faction) });
  }
  return out;
}

import { BOOK_BY_ID } from '../data/books';
import { C } from '../data/constants';
import { FACTION_IDS } from '../data/factions';
import { HERO_BY_ID } from '../data/heroes';
import { SIGILS, type SigilId } from '../data/sigils';
import { SOLDIER_JOBS } from '../data/soldierJobs';
import { WEATHER_IDS, type WeatherId } from '../data/terrain';
import { TIANSHU_BY_ID } from '../data/tianshu';
import type { FactionId } from '../data/types';
import type { SaveData } from '../save/save';
import { paths, type Path } from './awakening';
import type { SoldierPosition } from './battle';
import type { WaveLog } from './run';

/** 答題階段的一局狀態。每波結算後與每答一題存一次，中途離開可以接著打。 */
export interface RunState {
  wave: number; gate: number; silver: number; streak: number; reroll: number; earned: number;
  army: [string, number][];
  books: string[];
  barracks: Record<FactionId, number>;
  tianshu: string[]; offers: string[]; retried: boolean; given: number;
  spins: number; discount: number; nudges: number; rotates: number; dry: number;
  factions: string[];
  positions: [string, number, number][];
  troops: SoldierPosition[];
  trained: FactionId[];
  alt: string[]; decided: string[]; locked: string[];
  paths: Record<string, Path>;
  sigils: [string, SigilId[]][];
  weather: WeatherId; shop: string[];
  weakness: boolean; rescued: boolean; firstAid: string | null;
  asked: number; correct: number; duels: number; victories: number;
  wrong: string[]; seen: string[]; log: WaveLog[];
  /** 這一波已作答的題目：題號、選擇（null＝超時）、正解。 */
  answered: [string, number | null, number][];
}
export interface SavedRun extends RunState {
  /** 招賢令入帳用的波次編號與本卷累計枚數。 */
  credit: string; tickets: number;
  /** 每週軍情的週次，主線沒有這一欄。 */
  week?: number;
}

const num = (n: unknown, max = 100000, min = 0) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const int = (n: unknown, max = 100000) => num(n, max) && Number.isInteger(n);
const has = (o: object, k: unknown) => typeof k === 'string' && Object.hasOwn(o, k);
const hero = (id: unknown) => has(HERO_BY_ID, id);
const text = (s: unknown) => typeof s === 'string' && s.length <= 100;
const flag = (b: unknown) => typeof b === 'boolean';
const all = (a: unknown, ok: (v: any) => boolean, max = 100) => Array.isArray(a) && a.length <= max && a.every(ok);
const heroes = (a: unknown) => all(a, hero);
const faction = (f: unknown) => FACTION_IDS.includes(f as FactionId);

/** 存檔可能來自舊版或被改過，格式不對就當作沒有續玩進度。 */
export function validRun(x: unknown): x is SavedRun {
  try {
    const s = x as SavedRun;
    return int(s.wave, C.wavesPerVolume - 1) && s.wave > 0 && int(s.gate, 1000) && s.gate > 0
      && [s.silver, s.streak, s.reroll, s.earned, s.given, s.spins, s.discount, s.nudges, s.rotates, s.dry, s.asked, s.correct, s.duels, s.victories, s.tickets].every((n) => int(n))
      && [s.retried, s.weakness, s.rescued].every(flag) && text(s.credit) && (s.week === undefined || int(s.week))
      && all(s.army, ([id, n]) => hero(id) && int(n) && n > 0)
      && all(s.books, (b) => has(BOOK_BY_ID, b), 1000) && all(s.shop, (b) => has(BOOK_BY_ID, b))
      && FACTION_IDS.every((f) => int(s.barracks[f], C.barracks.prices.length))
      && all([...s.tianshu, ...s.offers], (t) => has(TIANSHU_BY_ID, t))
      && all(s.factions, faction) && all(s.trained, faction)
      && all(s.positions, ([id, a, b]) => hero(id) && num(a, 1000, -1000) && num(b, 1000, -1000))
      && all(s.troops, (t) => faction(t.faction) && num(t.x, 1000, -1000) && num(t.y, 1000, -1000) && (t.job === undefined || has(SOLDIER_JOBS, t.job)))
      && heroes(s.alt) && heroes(s.decided) && heroes(s.locked) && (s.firstAid === null || hero(s.firstAid))
      && Object.entries(s.paths).every(([id, p]) => hero(id) && has(paths, p))
      && all(s.sigils, ([id, l]) => hero(id) && all(l, (v) => SIGILS.some((g) => g.id === v)))
      && WEATHER_IDS.includes(s.weather)
      && all(s.wrong, text, 500) && all(s.seen, text, 500)
      && s.log.length === s.wave && all(s.log, (w) => [w.wave, w.correct, w.asked, w.gateLost].every((n) => int(n)) && num(w.gateRepaired, 1000, -1000) && flag(w.wiped))
      && all(s.answered, ([id, c, a]) => text(id) && (c === null || int(c, 3)) && int(a, 3), C.questionsPerWave);
  } catch {
    return false;
  }
}

/** 這個帳號在這一卷的續玩進度。 */
export function savedRun(save: SaveData, key: string, volume: number): SavedRun | undefined {
  const s = save.runs?.[key]?.[volume];
  return validRun(s) ? s : undefined;
}

import { BOSSES } from '../data/enemies';
import { HEROES } from '../data/heroes';
import type { FieldMods, WeatherId } from '../data/terrain';
import type { Volume } from '../data/types';
import { VOLUMES } from '../data/volumes';
import type { SaveData } from '../save/save';
import { savedRun } from './resume';

/** 每週軍情在存檔中的卷號，主線是 1～8。 */
export const WEEKLY_ID = 9;
export const WEEKLY_TICKETS = 3;
const DAY = 86400000;
/** 1970-01-05（週一）台北時間零點。 */
const MONDAY = 4 * DAY - 8 * 3600000;
export const weekOf = (now: number) => Math.floor((now - MONDAY) / (7 * DAY));
export const weekEnd = (week: number) => MONDAY + (week + 1) * 7 * DAY;

/** 戰局會讀取的特殊規則，省略的項目維持原本數值。 */
export interface Twist {
  /** 城防上限倍率 */
  gate?: number;
  /** 武將名額增減 */
  generals?: number;
  /** 我方攻擊加成 */
  ally?: number;
  /** 答對、答錯的銀兩倍率 */
  right?: number;
  wrong?: number;
  mods?: FieldMods;
}
interface Rule {
  id: string; title: string; story: string;
  /** 給玩家看的規則，一行一條。 */
  lines: string[];
  /** 沿用哪一卷的敵軍、地形與背景。 */
  army: number;
  twist: Twist;
  weather?: WeatherId;
  /** 小兵數量倍率 */
  crowd?: number;
  /** 依 scripts/sim-weekly.ts 調整的敵軍與頭目強度倍率 */
  scale: number; boss: number;
}

export const RULES: Rule[] = [
  { id: 'duo', title: '雙雄並立', army: 1, scale: 0.9, boss: 0.95, twist: { generals: -1, ally: 0.4 },
    story: '岡上路窄，容不下大隊人馬。這一仗只挑兩位最信得過的好漢。', lines: ['武將最多上陣 2 位', '全軍攻擊 +40%'] },
  { id: 'snow', title: '風雪山神廟', army: 5, scale: 0.95, boss: 1, weather: 'snow', twist: { mods: { atk: { bu: 0.25 } } },
    story: '大雪封山，馬蹄難行。披甲的步軍反而越戰越勇。', lines: ['每一波都下雪', '步軍攻擊 +25%'] },
  { id: 'crowd', title: '官兵傾巢', army: 2, scale: 0.76, boss: 0.92, crowd: 1.5, twist: {},
    story: '官府調來各路兵馬，人數多得數不清，卻多半是新募的兵。', lines: ['敵兵數量增為 1.5 倍', '每名敵兵較弱'] },
  { id: 'wisdom', title: '智取生辰綱', army: 8, scale: 0.9, boss: 0.95, twist: { right: 1.5, wrong: 0 },
    story: '黃泥岡上，吳用不靠蠻力。這一仗的銀兩，全看你答得準不準。', lines: ['答對的銀兩 ×1.5', '答錯沒有銀兩'] },
  { id: 'rain', title: '水泊驟雨', army: 4, scale: 1, boss: 1, weather: 'rain', twist: { mods: { atk: { shui: 0.2 } } },
    story: '暴雨打在八百里水泊上，官船進退不得，正是水軍出擊的時候。', lines: ['每一波都下雨', '水軍攻擊 +20%'] },
  { id: 'gate', title: '背水一戰', army: 7, scale: 1.22, boss: 1.15, twist: { gate: 0.5, ally: 0.25 },
    story: '寨門已破了一半，身後就是水泊。弟兄們退無可退。', lines: ['城防上限減半', '全軍攻擊 +25%'] },
  { id: 'chain', title: '鐵騎爭鋒', army: 3, scale: 0.86, boss: 0.92, twist: { mods: { atk: { ma: 0.25 }, enemySpeed: 0.2 } },
    story: '平原上塵土飛揚，兩軍都在搶快。誰的騎兵先到，誰就占上風。', lines: ['騎兵攻擊 +25%', '敵兵移動 +20%'] },
  { id: 'fog', title: '大霧迷陣', army: 6, scale: 1, boss: 1, weather: 'cloudy', twist: { mods: { range: -0.35, enemySpeed: -0.15 } },
    story: '濃霧鎖住山林，弓手看不見遠處，敵軍也走得小心翼翼。', lines: ['遠程射程 −35%', '敵兵移動 −15%'] },
];
export const ruleOf = (week: number) => RULES[((week % RULES.length) + RULES.length) % RULES.length];

/** 組出這一週的關卡。沿用該卷敵軍，好漢不限劇情名單。 */
export function weeklyVolume(week: number): Volume {
  const rule = ruleOf(week), base = VOLUMES[rule.army - 1];
  return {
    ...base, id: WEEKLY_ID, week, base: base.id, twist: rule.twist,
    name: '每週軍情', title: rule.title, aliases: [], unlocks: [], leads: [], roster: HEROES.map((h) => h.id),
    scale: base.scale * rule.scale, bossScale: (base.bossScale ?? 1) * rule.boss,
    weather: rule.weather ? { sunny: 0, cloudy: 0, rain: 0, snow: 0, [rule.weather]: 1 } : base.weather,
    waves: base.waves.map((wave) => wave.map((g) => rule.crowd && !BOSSES[g.enemy]
      ? { ...g, count: Math.ceil(g.count * rule.crowd), gap: g.gap / rule.crowd } : g)),
  };
}
/** 上週沒打完的進度不能接到本週。 */
export function weeklyRun(save: SaveData, key: string, week: number) {
  const s = savedRun(save, key, WEEKLY_ID);
  return s?.week === week ? s : undefined;
}

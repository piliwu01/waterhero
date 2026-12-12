/**
 * 梁山聚義廳：局外永久升級。每打完一卷（過關或失守）依答對題數得到聚義點，
 * 在大廳花點數升級，之後每一卷都有效。存在本機存檔（之後可搬到雲端帳號）。
 */
export type HallId = 'liangcang' | 'zhaiqiang' | 'qiaojiang' | 'jiaotou' | 'juyi';

export interface HallUpgrade {
  id: HallId;
  name: string;
  desc: string;
  /** 每一級的價格（長度＝最高等級）。 */
  costs: number[];
}

export const HALL: HallUpgrade[] = [
  { id: 'liangcang', name: '糧倉', desc: '每卷起始銀兩 +6', costs: [3, 5, 8] },
  { id: 'zhaiqiang', name: '寨牆', desc: '寨門城防上限 +2', costs: [3, 5, 8] },
  { id: 'jiaotou', name: '教頭', desc: '小兵攻擊與血量 +10%', costs: [4, 7] },
  { id: 'qiaojiang', name: '巧匠', desc: '每波微移次數 +1', costs: [6] },
  { id: 'juyi', name: '聚義堂', desc: '場上單位上限 +1', costs: [12] },
];

export const HALL_BY_ID = Object.fromEntries(HALL.map((u) => [u.id, u])) as Record<HallId, HallUpgrade>;

export type HallLevels = Partial<Record<HallId, number>>;

/** 局外升級套用到一卷時的數值。 */
export function hallEffects(lv: HallLevels) {
  const g = (id: HallId) => lv[id] ?? 0;
  return {
    startSilver: g('liangcang') * 6,
    gateBonus: g('zhaiqiang') * 2,
    soldierBase: 1 + g('jiaotou') * 0.1,
    nudges: g('qiaojiang'),
    fieldCap: g('juyi'),
  };
}

/** 一卷結束得到的聚義點：過關 3 點、失守 1 點，另外每答對 5 題 +1。 */
export function meritPoints(won: boolean, correct: number) {
  return (won ? 3 : 1) + Math.floor(correct / 5);
}

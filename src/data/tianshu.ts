import type { FactionId } from './types';

/** 天書：宋江得九天玄女所授天書。拉霸累計轉到指定次數時三選一，整卷有效。 */
export interface Tianshu {
  id: string;
  name: string;
  desc: string;
  kind: 'economy' | 'power' | 'rule'; // rule＝改寫拉霸規則
  /** 天罡級＝較強，越後面越容易出現（第一次三選一不會出現）；其餘為地煞級。 */
  tian?: boolean;
}

export const TIANSHU: Tianshu[] = [
  { id: 'jieyong', name: '節用篇', desc: '拉霸每轉便宜 2 兩', kind: 'economy' },
  { id: 'naliang', name: '納糧篇', desc: '每波保底收入 +10 兩', kind: 'economy' },
  { id: 'jubao', name: '聚寶篇', desc: '轉到銀兩格多得 2 兩', kind: 'economy' },
  { id: 'tiangang', name: '天罡篇', desc: '帥旗出現機率加倍', kind: 'economy', tian: true },
  { id: 'qiandai', name: '錢袋篇', desc: '每波結束，身上剩下的銀兩每 10 兩生 2 兩利息（最多 8 兩）', kind: 'economy' },
  { id: 'nuoyi', name: '挪移篇', desc: '每波微移次數 +1', kind: 'economy' },
  { id: 'juyi', name: '聚義篇', desc: '場上單位上限 +1', kind: 'power', tian: true },
  { id: 'xingxiu', name: '星宿篇', desc: '武將每升一星，攻擊與血量倍率 1.6→1.8', kind: 'power', tian: true },
  { id: 'jintang', name: '金湯篇', desc: '寨門城防立刻回滿', kind: 'power' },
  { id: 'atk_bu', name: '虎賁篇', desc: '步軍攻擊 +25%', kind: 'power' },
  { id: 'atk_ma', name: '驍騎篇', desc: '馬軍攻擊 +25%', kind: 'power' },
  { id: 'atk_shui', name: '蛟龍篇', desc: '水軍攻擊 +25%', kind: 'power' },
  { id: 'atk_jun', name: '神機篇', desc: '軍師營攻擊 +25%', kind: 'power' },
  // ── 規則篇：改寫拉霸怎麼連線（2026-12-10）──
  { id: 'lianhuan', name: '連環篇', desc: '每轉第一次連線後，連線格消失、上方落下新格，再結算一次', kind: 'rule', tian: true },
  { id: 'chengsheng', name: '乘勝篇', desc: '同一陣營連續兩轉都連線，多召喚 1 名該陣營小兵', kind: 'rule' },
  { id: 'buzhen', name: '補陣篇', desc: '沒連線時，直行上下兩格同陣營，中間那格自動補成一樣', kind: 'rule' },
  { id: 'zaiqi', name: '再起篇', desc: '每波第一轉沒連線，中間一列自動連成一線', kind: 'rule' },
  { id: 'xushi', name: '蓄勢篇', desc: '沒連線時，下一轉便宜 3 兩', kind: 'rule' },
  { id: 'qiankun', name: '乾坤篇', desc: '每波一次，把盤面一個 2×2 區塊順時針轉 90 度', kind: 'rule', tian: true },
];

export const TIANSHU_BY_ID: Record<string, Tianshu> = Object.fromEntries(TIANSHU.map((t) => [t.id, t]));

/** 已選天書給的陣營攻擊加成。 */
export function tianshuFactionAtk(owned: readonly string[]): Partial<Record<FactionId, number>> {
  const out: Partial<Record<FactionId, number>> = {};
  for (const id of owned) if (id.startsWith('atk_')) {
    const f = id.slice(4) as FactionId;
    out[f] = (out[f] ?? 0) + 0.25;
  }
  return out;
}

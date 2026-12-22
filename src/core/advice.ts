import { HERO_BY_ID } from '../data/heroes';
import { FACTION_IDS, FACTIONS } from '../data/factions';
import { C } from '../data/constants';
import { nextStarCopies, starOf } from './roster';
import type { Run } from './run';

/** 開戰前還能轉這麼多次以上，就提醒學生先補強。 */
export const SPARE_SPINS = 3;

/** 依漲價後的價格，剩下的銀兩還能敲鐘幾次。 */
export function spinsLeft(r: Run): number {
  let silver = r.silver, price = r.spinCost, n = 0;
  while (silver >= price) {
    silver -= price;
    price += C.economy.spinCostStep;
    n++;
  }
  return n;
}

/** 銀兩花在哪裡最有用；剩不多或已無處可花時回傳 null。 */
export function spareSilver(r: Run): string | null {
  const n = spinsLeft(r);
  if (n < SPARE_SPINS) return null;
  const b = r.battle;
  const full = r.army.size >= r.generalCap && (b?.soldierCount ?? r.troops.length) >= r.soldierCap;
  if (!full) return `還能敲鐘約 ${n} 次，先補滿隊伍`;
  if (r.army.list().some((g) => nextStarCopies(g.copies) !== null)) return `還能敲鐘約 ${n} 次，重複招到同一武將可以升星`;
  if (FACTION_IDS.some((f) => { const p = r.drillPrice(f); return p !== null && p <= r.silver; })) return '武將已滿星，可到商店練兵';
  return null;
}

export interface Defeat {
  facts: [string, string][];
  /** 最多兩句，最有幫助的排前面。 */
  tips: string[];
}

/** 戰鬥剛結束、還沒呼叫 endBattle 時讀取戰況，整理敗因與建議。 */
export function defeatReport(r: Run): Defeat {
  const b = r.battle!;
  const team = r.army.list();
  const boss = b.enemies.find((e) => e.boss && !e.boss.mid);
  const facts: Defeat['facts'] = [
    ['剩餘銀兩', `${r.silver} 兩`],
    ['武將星數', team.map((g) => HERO_BY_ID[g.heroId].name + '★'.repeat(starOf(g.copies))).join('、') || '沒有武將'],
    ['本波答對', `${r.waveCorrect} / ${r.questions.length} 題（攻擊 ×${r.waveAttackMultiplier}）`],
  ];
  const tips: string[] = [];
  const spare = spareSilver(r);
  if (spare) tips.push(`銀兩還剩 ${r.silver} 兩沒用，開戰前${spare}。`);
  if (r.waveCorrect < 3) tips.push(`本波答對 ${r.waveCorrect} 題，全軍攻擊力只有 ${Math.round(r.waveAttackMultiplier * 100)}%。答對 3 題就能恢復 100%。`);
  if (r.isBossWave) {
    const weak = FACTIONS[r.boss.weakness].name;
    facts.push(
      ['魔王體力', !boss ? '尚未登場' : boss.alive ? `剩 ${Math.max(1, Math.ceil(boss.hp / boss.maxHp * 100))}%` : '已擊倒'],
      ['魔王弱點', r.weaknessRevealed ? `${weak}（傷害 +30%）` : '未揭露'],
    );
    if (!r.weaknessRevealed) tips.push('魔王弱點還沒揭露。魔王波第 1 題是典故題，答對後弱點陣營的傷害 +30%。');
    else if (!b.heroes.some((h) => h.faction === r.boss.weakness)) tips.push(`魔王怕${weak}，但這次沒有${weak}上場。下次可用招安令指定一位。`);
  }
  if (!spare && (team.length < r.generalCap || b.soldierCount < r.soldierCap)) tips.push(`隊伍沒有滿編（武將 ${team.length}/${r.generalCap}、小兵 ${b.soldierCount}/${r.soldierCap}），前幾波先把人補齊。`);
  if (b.orders >= 40) tips.push(`軍令還剩 ${b.orders} 點沒用，每 40 點可以下令一次。`);
  if (r.books.length) tips.push(`還有 ${r.books.length} 本兵書沒用，魔王波記得用上。`);
  if (!tips.length) tips.push('先到聚義廳用聚義點永久升級，再回來挑戰。');
  return { facts, tips: tips.slice(0, 2) };
}

// 平衡模擬用的自動策略：模擬一位「會玩但不刻意鑽研」的學生。
import { C } from '../data/constants';
import { BOOK_BY_ID } from '../data/books';
import { FACTION_IDS } from '../data/factions';
import { HEROES } from '../data/heroes';
import { TIANSHU_BY_ID } from '../data/tianshu';
import { evaluate, type Grid } from './slot';
import type { Rng } from './rng';
import type { Run } from './run';

const useful = (g: Grid) => [0, 1, 2].map((r) => g.slice(r * 3, r * 3 + 3).filter((c) => c.kind === 'troop' || c.kind === 'hero' || c.kind === 'wild').length);
/** 盤面價值：英雄比小兵重要。 */
const score = (g: Grid) => { const o = evaluate(g); return o.heroes.length * 3 + o.soldiers.length; };

/** 試三個直行各微移一次，選第一個能多出連線的（看得到上兩格移下來的結果，最上面是新格子，不算）。 */
function tryNudge(run: Run) {
  if (run.nudgesLeft <= 0) return;
  const g = run.grid!;
  const base = score(g);
  for (let col = 0; col < 3; col++) {
    const shifted = [...g];
    shifted[6 + col] = g[3 + col];
    shifted[3 + col] = g[col];
    shifted[col] = { kind: 'empty' };
    if (score(shifted) > base) {
      run.nudge(col);
      return;
    }
  }
}

function spinOnce(run: Run) {
  run.doSpin();
  tryNudge(run);
  if (run.tokens.reroll > 0 && evaluate(run.grid!).heroes.length === 0) {
    const u = useful(run.grid!);
    const worst = u.indexOf(Math.min(...u));
    if (u[worst] <= 1) run.reroll(worst);
  }
  run.collect();
  if (run.cascadeReady) { run.cascade(); run.collect(); }
  pickTianshu(run);
  // 超過上限：最弱的被最強的吸收
  while (run.needsMerge) {
    const ids = run.army.list().map((g) => g.heroId).sort((a, b) => run.generalValue(a) - run.generalValue(b));
    run.mergeGeneral(ids[0], ids[ids.length - 1]);
  }
  // ★★ 二選一：模擬學生各半選原招式／典故招式
  for (const id of run.pendingBranch) run.chooseBranch(id, id.length % 2 === 0);
}

/** 天書三選一：模擬學生偏好經濟與規則篇。 */
function pickTianshu(run: Run) {
  if (!run.tianshuOffers.length) return;
  const pick = run.tianshuOffers.find((id) => TIANSHU_BY_ID[id].kind !== 'power') ?? run.tianshuOffers[0];
  run.chooseTianshu(pick);
}

export type Strategy = 'spin' | 'reserve' | 'recruit';

export function playVolume(run: Run, accuracy: number, rng: Rng, strategy: Strategy = 'spin',
  stats = { rescues: 0, repairCost: 0, minGate: run.gate }): 'won' | 'lost' {
  let guard = 0;
  while (run.phase !== 'won' && run.phase !== 'lost') {
    if (++guard > 100) throw new Error('模擬卡住');
    pickTianshu(run);
    while (run.currentQuestion) {
      const q = run.currentQuestion;
      run.answer(rng.chance(accuracy) ? q.answer : (q.answer + 1) % 4);
    }
    run.finishQuiz();
    const reserve = strategy === 'reserve' && run.emergencyLeft > 0;
    const budget = () => run.silver - (reserve ? run.emergencyCost : 0);
    function recruit() {
      // 場上還有空位：用招安令挑一位買得起、最稀有的新好漢
      if (!run.recruitUsed && run.army.size < run.generalCap) {
        const RANK = { legend: 3, elite: 2, common: 1 } as const;
        const pick = HEROES.filter((x) => run.unlocked.includes(x.id) && !run.army.has(x.id) && run.recruitPrice(x.id) <= budget())
          .sort((a, b) => RANK[b.rarity] - RANK[a.rarity])[0];
        if (pick) {
          run.recruit(pick.id);
          for (const id of run.pendingBranch) run.chooseBranch(id, id.length % 2 === 0);
        }
      }
    }
    if (strategy === 'recruit') recruit();
    while (run.canSpin) {
      // 第一轉先建立隊伍，後續保留下一次漲價與折扣消失的差額。
      if (reserve && run.battle!.aliveCount > 0 &&
          budget() < run.spinCost + run.spinDiscount + C.economy.spinCostStep) break;
      spinOnce(run);
    }
    for (const id of [...run.shopOffers]) {
      if (budget() < BOOK_BY_ID[id].price || id === 'rally') continue;
      run.buyBook(id);
      if (id === 'repair') stats.repairCost += BOOK_BY_ID[id].price;
    }
    if (strategy !== 'recruit') recruit();
    // 剩下的錢拿去練兵（挑最便宜的陣營）
    for (;;) {
      const f = FACTION_IDS.map((x) => [x, run.drillPrice(x)] as const).filter(([, p]) => p !== null && p <= budget()).sort((x, y) => x[1]! - y[1]!)[0];
      if (!f) break;
      run.upgradeBarracks(f[0]);
    }
    for (const soldier of run.eligibleSoldiers) {
      // 每個兵種只選一次，下一名同兵種會從可轉職清單消失。
      if (!run.eligibleSoldiers.includes(soldier)) continue;
      if (soldier.faction === 'bu') run.promoteSoldier(soldier.uid, run.terrain.id === 'plain' ? 'spear' : 'shield');
      if (soldier.faction === 'ma') run.promoteSoldier(soldier.uid, run.terrain.id === 'plain' ? 'lancer' : 'horseArcher');
      if (soldier.faction === 'shui') run.promoteSoldier(soldier.uid, 'warship');
      if (soldier.faction === 'jun') run.promoteSoldier(soldier.uid, 'crossbow');
    }
    for (const b of [...run.books]) {
      if (b === 'repair' && run.battle!.gateHp >= 19) continue;
      if (b === 'focus' && !run.strongestGeneral) continue;
      if (b === 'rally') continue;
      run.useBook(b);
    }
    const battle = run.startBattle();
    while (!battle.done) {
      if (battle.challenge) { battle.answerChallenge(rng.chance(accuracy)); continue; }
      if (battle.duel) {
        battle.duelAnswer(rng.chance(accuracy));
        continue;
      }
      if (battle.incident === 'cart') battle.strikeCart();
      if (battle.heroes.some(h => h.alive && h.hp < h.maxHp * .65)) battle.command('heal');
      else if (battle.heroes.some(h => h.lastAttack >= 0)) battle.command('assault');
      battle.step();
      battle.events.length = 0;
      if (reserve && battle.aliveCount === 1 && run.canEmergencySpin) {
        stats.rescues++;
        run.emergencySpin();
        run.collect();
        while (run.needsMerge) {
          const ids = run.army.list().map((g) => g.heroId).sort((a, b) => run.generalValue(a) - run.generalValue(b));
          run.mergeGeneral(ids[0], ids[ids.length - 1]);
        }
        for (const id of run.pendingBranch) run.chooseBranch(id, id.length % 2 === 0);
      }
    }
    run.endBattle();
    stats.minGate = Math.min(stats.minGate, run.gate);
  }
  return run.phase;
}

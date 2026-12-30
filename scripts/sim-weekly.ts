// 每週軍情的難度模擬：npx tsx scripts/sim-weekly.ts [每組局數=60] [規則 id]
import { playVolume } from '../src/core/bot';
import type { Question } from '../src/core/quiz';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
import { RULES, weeklyVolume } from '../src/core/weekly';
import { INITIAL_HEROES } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';

const N = Number(process.argv[2] ?? 60), only = process.argv[3];
const questions: Question[] = Array.from({ length: 300 }, (_, i) => ({
  id: `q${i}`, text: '', options: ['a', 'b', 'c', 'd'], answer: i % 4, difficulty: i % 10 < 2 ? '易' : i % 10 < 8 ? '中' : '難',
}));
// 新手＝剛通過卷一，老手＝八卷全通。兩者都不計聚義廳升級。
const pools = { 新手: [...INITIAL_HEROES, ...VOLUMES[0].unlocks], 老手: [...INITIAL_HEROES, ...VOLUMES.flatMap((v) => v.unlocks)] };
console.log('答對率 50% / 80% / 90% 的過關率');
RULES.forEach((rule, week) => {
  if (only && rule.id !== only) return;
  for (const [name, unlocked] of Object.entries(pools)) {
    const rates = [0.5, 0.8, 0.9].map((acc) => {
      let won = 0;
      for (let i = 0; i < N; i++) {
        const rng = new Rng(week * 100000 + acc * 1000 + i);
        if (playVolume(new Run(weeklyVolume(week), questions, unlocked, rng), acc, rng, 'reserve') === 'won') won++;
      }
      return Math.round(100 * won / N) + '%';
    });
    console.log(rule.title, name, rates.join(' / '));
  }
});

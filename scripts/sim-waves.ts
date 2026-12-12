// 診斷：每波平均扣城防、平均陣地強度。npm exec tsx scripts/sim-waves.ts [局數]
import { INITIAL_HEROES } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';
import { playVolume } from '../src/core/bot';
import type { Question } from '../src/core/quiz';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
const N = Number(process.argv[2] ?? 50);
const qs: Question[] = Array.from({ length: 300 }, (_, i) => ({ id: `q${i}`, text: '', options: ['a','b','c','d'], answer: i % 4, difficulty: i % 10 < 2 ? '易' : i % 10 < 8 ? '中' : '難' }));
for (const vol of VOLUMES) {
  const unlocked = [...INITIAL_HEROES, ...VOLUMES.filter((v) => v.id < vol.id).flatMap((v) => v.unlocks)];
  for (const acc of [0.5, 0.8]) {
    const loss = Array(8).fill(0), cnt = Array(8).fill(0); let units = 0, stars = 0;
    for (let i = 0; i < N; i++) {
      const rng = new Rng(i * 7 + vol.id);
      const run = new Run(vol, qs, unlocked, rng);
      playVolume(run, acc, rng);
      for (const l of run.log) { loss[l.wave] += l.gateLost; cnt[l.wave]++; }
      units += run.army.list().length; stars += run.army.list().reduce((a, u) => a + u.copies, 0);
    }
    console.log(vol.name, acc, loss.map((l, w) => (cnt[w] ? (l / cnt[w]).toFixed(1) : '-')).join(' '), '| 武將', (units / N).toFixed(1), '張數', (stars / N).toFixed(1));
  }
}

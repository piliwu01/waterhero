// 平衡模擬：npm run sim [每組局數=200]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { INITIAL_HEROES } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';
import { playVolume } from '../src/core/bot';
import type { Question } from '../src/core/quiz';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';

const N = Number(process.argv[2] ?? 200);
const onlyVol = process.argv[3] ? Number(process.argv[3]) : null;
// 調數值用：SIM_K＝敵兵倍率再乘幾倍（只在模擬裡試，不改資料）
const K = Number(process.env.SIM_K ?? 1);
const questions: Question[] = Array.from({ length: 300 }, (_, i) => ({
  id: `q${i}`, text: '', options: ['a', 'b', 'c', 'd'], answer: i % 4,
  difficulty: i % 10 < 2 ? '易' : i % 10 < 8 ? '中' : '難',
}));

const lines = ['| 卷 | 答對率 | 打法 | 過關率 | 過關剩餘城防 | 失敗波次 | 最低城防 | 全滅次數 | 修寨支出 | 緊急敲鐘 | 城防歸零局 | 魔王失守局（尚有城防） |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|'];
const strategies = { spin: '先拉霸', reserve: '預留救援金', recruit: '先招募' };
for (const vol of VOLUMES) {
  if (onlyVol && vol.id !== onlyVol) continue;
  const unlocked = [...INITIAL_HEROES, ...VOLUMES.filter((v) => v.id < vol.id).flatMap((v) => v.unlocks)];
  for (const acc of [0.5, 0.8, 0.9]) for (const strategy of ['spin', 'reserve', 'recruit'] as const) {
    let minGate = 0, wipes = 0, repairs = 0, rescues = 0, depleted = 0;
    let won = 0, gateSum = 0, failWaveSum = 0;
    for (let i = 0; i < N; i++) {
      const rng = new Rng(vol.id * 100000 + acc * 1000 + i);
      const run = new Run(K === 1 ? vol : { ...vol, scale: vol.scale * K }, questions, unlocked, rng);
      const stats = { rescues: 0, repairCost: 0, minGate: run.gate };
      const r = playVolume(run, acc, rng, strategy, stats);
      minGate += stats.minGate;
      repairs += stats.repairCost;
      rescues += stats.rescues;
      wipes += run.log.filter(w => w.wiped).length;
      if (run.gate <= 0) depleted++;
      if (r === 'won') { won++; gateSum += run.gate; } else failWaveSum += run.wave + 1;
    }
    const rate = won / N;
    const mean = (n: number) => (n / N).toFixed(2);
    const line = `| ${vol.name} ${vol.title} | ${acc * 100}% | ${strategies[strategy]} | ${(rate * 100).toFixed(0)}% | ${won ? (gateSum / won).toFixed(1) : '-'} | ${N - won ? (failWaveSum / (N - won)).toFixed(1) : '-'} | ${mean(minGate)} | ${mean(wipes)} | ${mean(repairs)} | ${mean(rescues)} | ${depleted} | ${N - won - depleted} |`;
    lines.push(line);
    console.log(line);
  }
}
if (!onlyVol && K === 1) {
  const report = `# 平衡模擬報告\n\n- 每組 ${N} 局，題庫難度分布：易 20%、中 60%、難 20%\n- 最低城防、全滅次數、修寨支出及緊急敲鐘為全部場次的每局平均。三種打法使用相同起始種子。\n- 台北時間：${new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' })}\n\n${lines.join('\n')}\n\n目標（2026-12-12 老師訂）：每一波都有挑戰（答對 50% 時每波全滅率約一到三成）、答對越多越穩；答對 50% 約七成過關、答對 80～90% 約八成五以上。\n`;
  // 保留報告後面的「調整紀錄」，只更新上面的模擬表格
  const path = 'docs/balance-report.md';
  const old = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const i = old.indexOf('\n## 調整紀錄');
  writeFileSync(path, report + (i >= 0 ? old.slice(i) : ''));
}

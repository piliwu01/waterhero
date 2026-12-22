import { expect, it } from 'vitest';
import { defeatReport, spareSilver, spinsLeft } from '../src/core/advice';
import type { Question } from '../src/core/quiz';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
import { INITIAL_HEROES } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';

const bank: Question[] = Array.from({ length: 130 }, (_, i) => ({ id: 'q' + i, text: '題目' + i, options: ['一', '二', '三', '四'], answer: 0, difficulty: '中' }));
function prep(wave = 0, right = 5) {
  const r = new Run(VOLUMES[0], bank, INITIAL_HEROES, new Rng(7));
  if (wave) { r.wave = wave - 1; for (let i = 0; i < 5; i++) r.answer(0); r.finishQuiz(); const b = r.startBattle(); b['queue'] = []; b.step(); r.endBattle(); }
  for (let i = 0; i < 5; i++) r.answer(i < right ? 0 : 1);
  r.finishQuiz();
  return r;
}

it('剩餘次數照每轉漲 3 兩計算，和實際能敲的次數一致', () => {
  const r = prep();
  for (const [silver, n] of [[7, 0], [8, 1], [18, 1], [19, 2], [32, 2], [33, 3]]) {
    r.silver = silver;
    expect(spinsLeft(r)).toBe(n);
  }
});

it('剩不到 3 轉不提醒，未滿編先補人，滿編提醒升星，滿星改提醒練兵', () => {
  const r = prep();
  r.silver = 32;
  expect(spareSilver(r)).toBeNull();
  r.silver = 300;
  expect(spareSilver(r)).toContain('補滿隊伍');
  const ids = INITIAL_HEROES.slice(0, r.generalCap);
  ids.forEach((id) => r.army.absorb(id));
  Object.defineProperty(r.battle!, 'soldierCount', { value: r.soldierCap });
  expect(spareSilver(r)).toContain('升星');
  ids.forEach((id) => r.army.copies.set(id, 4));
  expect(spareSilver(r)).toContain('練兵');
});

it('魔王戰敗北先指出銀兩沒用，再指出弱點，最多兩句', () => {
  const r = prep(5, 5);
  expect(r.isBossWave).toBe(true);
  r.silver = 494;
  r.weaknessRevealed = false;
  r.startBattle();
  const d = defeatReport(r);
  expect(d.tips).toHaveLength(2);
  expect(d.tips[0]).toContain('494 兩沒用');
  expect(d.tips[1]).toContain('典故題');
  expect(Object.fromEntries(d.facts)).toMatchObject({ 剩餘銀兩: '494 兩', 魔王體力: '尚未登場', 魔王弱點: '未揭露' });
});

it('答對太少時說明攻擊力下降，沒有銀兩就不怪銀兩', () => {
  const r = prep(0, 1);
  r.silver = 0;
  r.startBattle();
  const d = defeatReport(r);
  expect(d.tips[0]).toContain('60%');
  expect(d.tips.join()).not.toContain('銀兩');
  expect(d.facts.map(([k]) => k)).not.toContain('魔王體力');
});

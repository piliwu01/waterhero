import { afterEach, expect, it, vi } from 'vitest';
import { school, key } from './cloudFixture';
import data from '../public/questions.json';
import { album } from '../src/core/recruit';
import { dueTime, markQuest, newWork, questPool, questStats, unitsOf, LORE, NO_UNIT } from '../src/core/quest';
import type { Question } from '../src/core/quiz';
import { chapterQuestions } from '../src/data/chapters';
import { freshSave } from '../src/save/save';

afterEach(() => { vi.useRealTimers(); });
const DAY = 86400000;
const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(Date.now() + n * DAY);
const qs = data.questions.slice(0, 5);
const make = (extra = {}) => ({ op: 'questMake', title: '複習', classes: ['測試班'], ids: qs.map((q) => q.id), due: day(3), batch: crypto.randomUUID(), ...extra });

it('截止日以台北時間當天結束計算，格式錯誤不接受', () => {
  expect(new Date(dueTime('2026-12-31')).toISOString()).toBe('2026-12-31T15:59:59.999Z');
  expect(dueTime('2026/12/31')).toBeNaN();
});
it('單元分類、難易度篩選', () => {
  const bank = [...data.questions, ...chapterQuestions()] as Question[];
  expect(unitsOf(bank)).toEqual([[NO_UNIT, 300], [LORE, 8]]);
  expect(questPool(bank, [LORE], ['中'])).toHaveLength(8);
  expect(questPool(bank, [NO_UNIT], ['易'])).toHaveLength(41);
});
it('保留首次與最佳，補交不給獎勵，獎勵不重複', () => {
  const run = (w: ReturnType<typeof newWork>, picks: number[], now: number) => { w.picks = []; return picks.map((p) => markQuest(w, [0, 1], p, 100, now)); };
  const w = newWork();
  expect(run(w, [0, 0], 50)).toEqual([0, 2]);
  expect(run(w, [0, 1], 60)).toEqual([0, 1]);
  expect(run(w, [0, 1], 70)).toEqual([0, 0]);
  expect(run(w, [1, 0], 80)).toEqual([0, 0]);
  expect(w).toMatchObject({ first: 1, best: 2, firstPicks: [0, 0], done: 50, late: false, paid: 3 });
  const late = newWork();
  expect(run(late, [0, 1], 101)).toEqual([0, 0]);
  expect(late).toMatchObject({ first: 2, late: true, paid: 0 });
});

it('權限、班級隔離與輸入檢查', async ({ onTestFinished }) => {
  const { call, close } = school(); onTestFinished(close);
  await call('a', make(), 403);
  await call('a', { op: 'questList' }, 403);
  for (const bad of [{ classes: ['不存在'] }, { classes: [] }, { due: day(-1) }, { title: ' ' }, { ids: [] }, { ids: [qs[0].id, qs[0].id] }]) await call('t', make(bad), 400);
  await call('t', make({ ids: ['nope'] }), 409);
  const cmd = make();
  const quest = await call('t', cmd);
  expect((await call('t', cmd)).id).toBe(quest.id);
  expect(await call('t', { op: 'questList' })).toHaveLength(1);
  expect(await call('a', { op: 'quests' })).toMatchObject([{ id: quest.id, size: 5, work: { picks: [] } }]);
  expect(await call('c', { op: 'quests' })).toEqual([]);
  await call('c', { op: 'questOpen', quest: quest.id }, 403);
  await call('a', { op: 'questReport', quest: quest.id }, 403);
  await call('t', { op: 'questClose', quest: quest.id, closed: true });
  expect(await call('a', { op: 'quests' })).toEqual([]);
  await call('a', { op: 'questOpen', quest: quest.id }, 409);
});

it('逐題作答不洩漏答案，重送不重複計分，獎勵入帳且不造成存檔衝突', async ({ onTestFinished }) => {
  const { call, close } = school(); onTestFinished(close);
  const { id } = await call('t', make());
  const sheet = await call('a', { op: 'questOpen', quest: id });
  expect(sheet.items.map((q: Question) => q.id)).toEqual(qs.map((q) => q.id));
  expect(JSON.stringify(sheet.items)).not.toMatch(/"answer"|"explanation"/);
  const answer = (pos: number, choice: number, round = 1, status = 200) => call('a', { op: 'questAnswer', quest: id, pos, choice, round }, status);
  await answer(1, 0, 1, 409);
  await answer(0, 9, 1, 400);
  const wrong = (qs[0].answer + 1) % 4;
  expect((await answer(0, wrong)).mark).toMatchObject({ ok: false, answer: qs[0].answer });
  // 重送改選正解也不能更改紀錄
  expect((await answer(0, qs[0].answer)).mark).toMatchObject({ ok: false, pick: wrong });
  // 半途不能重來
  expect((await call('a', { op: 'questOpen', quest: id, again: true })).work.picks).toEqual([wrong]);
  for (let i = 1; i < 4; i++) await answer(i, qs[i].answer);
  expect((await answer(4, qs[4].answer)).reward).toBe(2);
  expect((await answer(4, qs[4].answer)).reward).toBe(0);
  let state = await call('a', { op: 'load' });
  expect(state.revision).toBe(0);
  expect(album(state.save, key('a')).tickets).toBe(12);
  expect((await call('a', { op: 'save', save: freshSave(), credits: [], revision: 0 })).conflict).toBeUndefined();
  await call('a', { op: 'questOpen', quest: id, again: true });
  await answer(0, 0, 1, 409);
  for (let i = 0; i < 5; i++) await answer(i, qs[i].answer, 2);
  state = await call('a', { op: 'load' });
  expect(album(state.save, key('a')).tickets).toBe(13);
  const report = await call('t', { op: 'questReport', quest: id });
  expect(report.rows).toMatchObject([{ key: key('a'), work: { first: 4, best: 5, round: 2 } }]);
  const stats = questStats(report);
  expect(stats.map((s) => s.wrong)).toEqual([1, 0, 0, 0, 0]);
  expect(stats[0].picks[wrong]).toBe(1);
});

it('過期仍可補交，不發招賢令', async ({ onTestFinished }) => {
  const { call, close } = school(); onTestFinished(close);
  const { id } = await call('t', make({ ids: [qs[0].id] }));
  vi.useFakeTimers({ now: Date.now() + 5 * DAY, toFake: ['Date'] });
  const reply = await call('a', { op: 'questAnswer', quest: id, pos: 0, choice: qs[0].answer, round: 1 });
  expect(reply).toMatchObject({ reward: 0, work: { first: 1, late: true } });
});

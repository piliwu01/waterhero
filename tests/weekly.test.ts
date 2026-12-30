import { expect, it } from 'vitest';
import { school, key } from './cloudFixture';
import data from '../public/questions.json';
import { playVolume } from '../src/core/bot';
import type { Question } from '../src/core/quiz';
import { album } from '../src/core/recruit';
import { validRun } from '../src/core/resume';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
import { ruleOf, RULES, weekEnd, WEEKLY_ID, weeklyRun, weeklyVolume, weekOf } from '../src/core/weekly';
import { chapterQuestions } from '../src/data/chapters';
import { BOSSES } from '../src/data/enemies';
import { HEROES, INITIAL_HEROES } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';
import { freshSave } from '../src/save/save';

const bank = [...data.questions, ...chapterQuestions()] as Question[];
const of = (id: string) => weeklyVolume(RULES.findIndex((r) => r.id === id));
const start = (id: string) => new Run(of(id), bank, INITIAL_HEROES, new Rng(5));
const skipQuiz = (run: Run, right = true) => { while (run.currentQuestion) run.answer((run.currentQuestion.answer + (right ? 0 : 1)) % 4); };

it('台北時間週一零點換規則，8 週輪完一輪', () => {
  const sunday = Date.parse('2027-01-03T23:59:59+08:00'), monday = Date.parse('2027-01-04T00:00:00+08:00');
  expect(weekOf(monday)).toBe(weekOf(sunday) + 1);
  expect(weekEnd(weekOf(sunday))).toBe(monday);
  expect(new Set(Array.from({ length: 8 }, (_, i) => ruleOf(100 + i).id)).size).toBe(8);
  expect(new Set(RULES.map((r) => r.army)).size).toBe(8);
});
it('各條規則確實套用', () => {
  expect(start('duo').generalCap).toBe(2);
  expect(start('gate').gate).toBe(10);
  expect(start('snow').weather).toBe('snow');
  expect(start('rain').weather).toBe('rain');
  const battle = (id: string) => { const r = start(id); skipQuiz(r); return r.finishQuiz().setup; };
  expect(battle('fog').field!.range).toBeCloseTo(-0.5);
  expect(battle('chain').field!.enemySpeed).toBeGreaterThanOrEqual(0);
  expect(battle('duo').allyAttackMultiplier).toBeCloseTo(1.5 * 1.4);
  const count = (v: { waves: { enemy: string; count: number }[][] }) => v.waves.flat().filter((g) => !BOSSES[g.enemy]).reduce((n, g) => n + g.count, 0);
  expect(count(of('crowd'))).toBeGreaterThanOrEqual(1.5 * count(VOLUMES[1]));
  const wise = start('wisdom'), before = wise.silver, q = wise.currentQuestion!;
  expect(wise.answer((q.answer + 1) % 4).silver).toBe(0);
  expect(wise.silver).toBe(before);
  expect(wise.answer(wise.currentQuestion!.answer).silver).toBeGreaterThanOrEqual(12);
});
it('題目不限單元，魔王波出該魔王的典故題，主線不受影響', () => {
  const run = start('crowd');
  run.wave = 5;
  // 直接看題庫抽題，避免跑完整局
  const deck = (run as unknown as { deck: { drawWave(w: number, b: boolean, boss: string): { unit?: string; revealsWeakness: boolean }[] } }).deck;
  expect(deck.drawWave(5, true, run.volume.boss)[0]).toMatchObject({ unit: BOSSES[run.volume.boss].name, revealsWeakness: true });
  const main = new Run(VOLUMES[0], bank, INITIAL_HEROES, new Rng(1));
  expect([main.weekly, main.generalCap, main.gate]).toEqual([false, 3, 20]);
});
it('每種規則都能從頭打到結算', () => {
  RULES.forEach((_, week) => {
    const rng = new Rng(week + 1);
    expect(['won', 'lost']).toContain(playVolume(new Run(weeklyVolume(week), bank, HEROES.map((h) => h.id), rng), 0.9, rng));
  });
}, 60000);

it('續玩進度只接同一週，雲端保留並限領一次獎勵', async ({ onTestFinished }) => {
  const { call, close } = school(); onTestFinished(close);
  const k = key('a'), week = weekOf(Date.now()), run = new Run(weeklyVolume(week), bank, INITIAL_HEROES, new Rng(3));
  skipQuiz(run); const b = run.finishQuiz(); run.startBattle();
  (b as unknown as { queue: unknown[] }).queue = []; b.enemies.forEach((e) => { e.alive = false; }); while (!b.done) b.step();
  run.endBattle();
  const saved = { ...run.snapshot(), credit: 'demo', tickets: 0, week };
  expect(validRun(saved)).toBe(true);
  const save = { ...freshSave(), cleared: [1], runs: { [k]: { [WEEKLY_ID]: saved } } };
  const cmd = (w: number, revision: number) => ({ op: 'save', save, credits: [{ kind: 'weekly', week: w }], revision });
  const tickets = async () => album((await call('a', { op: 'load' })).save, k).tickets;
  await call('a', cmd(week + 1, 0));
  expect(await tickets()).toBe(10);
  await call('a', cmd(week, 1)); await call('a', cmd(week, 2));
  expect(await tickets()).toBe(13);
  const back = (await call('a', { op: 'load' })).save;
  expect(weeklyRun(back, k, week)?.wave).toBe(1);
  expect(weeklyRun(back, k, week + 1)).toBeUndefined();
  const again = new Run(weeklyVolume(week), bank, INITIAL_HEROES, new Rng(4));
  again.resume(weeklyRun(back, k, week)!);
  expect(again.wave).toBe(1);
});

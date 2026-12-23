import { describe, expect, it } from 'vitest';
import { playVolume } from '../src/core/bot';
import type { Question } from '../src/core/quiz';
import { savedRun, validRun, type SavedRun } from '../src/core/resume';
import { Rng } from '../src/core/rng';
import { Run } from '../src/core/run';
import { BOSSES } from '../src/data/enemies';
import { INITIAL_HEROES } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';
import { legacyPart } from '../src/save/cloud';
import { freshSave } from '../src/save/save';
import { key, school } from './cloudFixture';

const bank: Question[] = Array.from({ length: 200 }, (_, i) => ({
  id: 'q' + i, text: '題目 ' + i, options: ['甲', '乙', '丙', '丁'], answer: i % 4, difficulty: (['易', '中', '難'] as const)[i % 3],
}));
const lore: Question = { id: 'lore', text: '典故', options: ['甲', '乙', '丙', '丁'], answer: 1, difficulty: '中', type: '典故', unit: BOSSES[VOLUMES[0].boss].name };
const roster = [...INITIAL_HEROES, ...VOLUMES.flatMap((v) => v.unlocks)];
const make = (v = VOLUMES[0], seed = 5, questions = bank) => new Run(v, questions, roster, new Rng(seed));
const pack = (r: Run): SavedRun => JSON.parse(JSON.stringify({ ...r.snapshot(), credit: 'w', tickets: 2 }));

/** 用自動對戰打一卷，在每波結算後收集續玩進度。 */
function collect(v = VOLUMES[0], seed = 5) {
  const run = make(v, seed), saves: SavedRun[] = [];
  const end = run.endBattle.bind(run);
  run.endBattle = () => { end(); if (run.phase === 'quiz') saves.push(pack(run)); };
  playVolume(run, 0.85, new Rng(seed + 1));
  return saves;
}

describe('關卡中途續玩', () => {
  it('8 卷每一波的進度存檔再讀回，內容完全相同', () => {
    let n = 0;
    for (const v of VOLUMES) for (const s of collect(v, v.id * 7)) {
      expect(validRun(s), `${v.name} 第 ${s.wave + 1} 波`).toBe(true);
      const back = make(v, 99);
      back.resume(s);
      const { seen, ...rest } = pack(back), { seen: before, ...old } = s;
      expect(rest).toEqual(old);
      expect(before.filter((id) => !seen.includes(id))).toEqual([]);
      n++;
    }
    expect(n).toBeGreaterThan(25);
  });

  it('接續後能打完整卷，結算波數完整', () => {
    const s = collect().at(-1)!;
    const run = make(VOLUMES[0], 8);
    run.resume(s);
    playVolume(run, 1, new Rng(3));
    expect(run.phase).toMatch(/won|lost/);
    if (run.phase === 'won') expect(run.log.map((w) => w.wave)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('答到一半離開，已答的保留、沒答的換題，不能重答', () => {
    const run = make();
    run.resume(collect()[0]);
    if (run.tianshuOffers.length) run.chooseTianshu(run.tianshuOffers[0]);
    const shown = run.questions.map((q) => q.id);
    run.answer((run.currentQuestion!.answer + 1) % 4);
    run.answer(run.currentQuestion!.answer);
    const back = make(VOLUMES[0], 77);
    back.resume(pack(run));
    expect(back.answers).toHaveLength(2);
    expect(back.waveCorrect).toBe(1);
    expect(back.questions.slice(0, 2).map((q) => q.id)).toEqual(shown.slice(0, 2));
    expect(back.questions.slice(2).some((q) => shown.includes(q.id))).toBe(false);
    expect(back.silver).toBe(run.silver);
    expect(back.wrongIds).toEqual(run.wrongIds);
  });

  it('題庫換過後仍能接續，已答題數與對錯不變', () => {
    const run = make();
    run.resume(collect()[0]);
    if (run.tianshuOffers.length) run.chooseTianshu(run.tianshuOffers[0]);
    run.answer(run.currentQuestion!.answer);
    const back = make(VOLUMES[0], 4, bank.map((q) => ({ ...q, id: 'new' + q.id })));
    back.resume(pack(run));
    expect(back.waveCorrect).toBe(1);
    expect(back.currentQuestion!.id).toMatch(/^new/);
  });

  it('魔王波還沒答的典故題，接續後照樣出', () => {
    const s = collect().at(-1)!;
    expect(s.wave).toBe(5);
    const run = make(VOLUMES[0], 6, [...bank, lore]);
    run.resume(s);
    const first = run.questions[0];
    expect(first.id).toBe('lore');
    const back = make(VOLUMES[0], 7, [...bank, lore]);
    back.resume(pack(run));
    expect(back.questions[0]).toMatchObject({ id: 'lore', revealsWeakness: true });
  });

  it('格式不對的進度當作沒有', () => {
    const s = collect()[0];
    for (const bad of [null, {}, { ...s, wave: 0 }, { ...s, wave: 9 }, { ...s, silver: NaN }, { ...s, army: [['nobody', 1]] }, { ...s, books: ['x'] }, { ...s, paths: null }, { ...s, log: [] }])
      expect(validRun(bad)).toBe(false);
    const save = { ...freshSave(), runs: { a: { 1: s } } };
    expect(savedRun(save, 'a', 1)).toEqual(s);
    expect(savedRun(save, 'b', 1)).toBeUndefined();
    expect(legacyPart(save, 'a', true).runs).toBeUndefined();
  });

  it('雲端只保存本人的有效進度，壞資料不擋存檔', async () => {
    const db = school(), k = key('a'), s = collect()[0];
    try {
      const save = { ...freshSave(), merit: 3, runs: { [k]: { 1: s, 2: { wave: 3 }, 99: s }, other: { 1: s } } };
      const done = await db.call('a', { op: 'save', save, credits: [] });
      expect(done.save.runs).toEqual({ [k]: { 1: s } });
      const loaded = await db.call('a', { op: 'load' });
      expect(savedRun(loaded.save, k, 1)).toEqual(s);
      expect(loaded.save.merit).toBe(3);
    } finally { db.close(); }
  });
});

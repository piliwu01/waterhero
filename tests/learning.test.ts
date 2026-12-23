import { expect, it } from 'vitest';
import { studyClass } from '../src/core/learning';
import type { Question } from '../src/core/quiz';
import { freshSave } from '../src/save/save';
import { key, school } from './cloudFixture';

const q = (id: string): Question => ({ id, text: id, options: ['甲', '乙', '丙', '丁'], answer: 0, difficulty: '中' });
const row = (k: string, wrong: Record<string, number>) => ({ key: k, wrong, reviewed: 0, cleared: 0, updated: 1 });

it('先比錯的人數再比次數，換掉的題目不列入', () => {
  const r = studyClass([row('a', { x: 5, y: 1, old: 2 }), row('b', { y: 1, z: 6 }), row('c', {})], ['x', 'y', 'z'].map(q));
  expect(r.missed.map((m) => [m.question.id, m.students.length, m.times])).toEqual([['y', 2, 2], ['z', 1, 6], ['x', 1, 5]]);
  expect(r.pupils.get('a')).toEqual({ ids: ['x', 'y'], times: 6 });
  expect(r.pupils.get('c')).toEqual({ ids: [], times: 0 });
  expect(r.retired).toBe(1);
});

it('只有老師能查學習報告，且限名單內的學生', async () => {
  const db = school(), a = key('a'), b = key('b');
  try {
    await db.call('a', { op: 'save', save: { ...freshSave(), cleared: [1], wrongBook: { q1: 2 }, reviewClaimed: { q9: true } }, credits: [] });
    const rows = await db.call('t', { op: 'study', targets: [a, b] });
    expect(rows).toMatchObject([{ key: a, wrong: { q1: 2 }, reviewed: 1, cleared: 1 }, { key: b, wrong: {}, reviewed: 0, cleared: 0, updated: 0 }]);
    expect(rows[0].updated).toBeGreaterThan(0);
    expect(Object.keys(rows[0]).sort()).toEqual(['cleared', 'key', 'reviewed', 'updated', 'wrong']);
    await db.call('a', { op: 'study', targets: [b] }, 403);
    await db.call('t', { op: 'study', targets: [key('stranger')] }, 403);
    await db.call('t', { op: 'study', targets: [] }, 400);
    await db.call('t', { op: 'study', targets: [a, a] }, 400);
  } finally { db.close(); }
});

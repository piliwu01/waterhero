import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { heldOptions, keepsOrder, layOptions } from '../src/core/options';
import type { Question } from '../src/core/quiz';

const q: Question = { id: 'q', text: '下列何者正確？', options: ['甲詞', '乙詞', '丙詞', '丁詞'], answer: 1, difficulty: '中',
  explanation: '（Ａ）說甲　(C)說丙，故選（Ｂ）' };

test('換位後代號、選項與解析一致，原編號不變', () => {
  const firsts = [0, 0, 0, 0];
  for (let n = 0; n < 2000; n++) {
    const l = layOptions(q, 'seed' + n);
    expect(l.slots.map((s) => s.letter).join('')).toBe('ABCD');
    for (const s of l.slots) expect(s.text).toBe(q.options[s.i]);
    const wide = (i: number) => String.fromCharCode(l.letter(i).charCodeAt(0) + 0xfee0);
    expect(l.why).toBe(`（${wide(0)}）說甲　(${l.letter(2)})說丙，故選（${wide(1)}）`);
    firsts['ABCD'.indexOf(l.letter(q.answer))]++;
  }
  for (const n of firsts) expect(Math.abs(n - 500)).toBeLessThan(100);
});

test('同一次出題與相同 seed 的順序固定', () => {
  expect(layOptions(q, 'room/3').slots).toEqual(layOptions(q, 'room/3').slots);
  expect(heldOptions(q)).toBe(heldOptions(q));
  const seen = new Set(Array.from({ length: 50 }, () => layOptions(q).slots.map((s) => s.i).join('')));
  expect(seen.size).toBeGreaterThan(5);
});

test('附圖與無法換代號的題目維持原順序', () => {
  for (const change of [{ image: 'a.png' }, { fixed: true }, { explanation: '故選B' }, { explanation: '第二項有誤' },
    { options: ['甲', '乙', '丙', '以上皆非'] }, { options: ['（Ａ）', '（Ｂ）', '（Ｃ）', '（Ｄ）'] }])
    expect(layOptions({ ...q, ...change } as Question).slots.map((s) => s.i)).toEqual([0, 1, 2, 3]);
  expect(keepsOrder({ ...q, explanation: 'ABCDE 與 DNA' })).toBe(false);
});

test('內建題庫只有少數題目需要固定順序', () => {
  const raw = JSON.parse(readFileSync('public/questions.json', 'utf8'));
  const bank: Question[] = Array.isArray(raw) ? raw : raw.questions;
  const kept = bank.filter(keepsOrder);
  console.log('固定', kept.length, kept.filter((x) => !x.image).map((x) => x.id));
  expect(kept.length).toBeLessThan(bank.length * 0.1);
  for (const x of bank) if (x.image) expect(kept).toContain(x);
});

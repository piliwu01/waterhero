import { describe, expect, it } from 'vitest';
import { parseAnswer, parseRows, type RawRow } from '../scripts/lib/parse-bank';
import { FALLBACK_QUESTIONS } from '../src/core/fallback-questions';

const row = (rowNumber: number, values: Record<string, string>, image?: string): RawRow => ({
  sheet: '測試.xlsx／題目',
  rowNumber,
  values: { 選項A: '甲', 選項B: '乙', 選項C: '丙', 選項D: '丁', 答案: 'A', ...values },
  image,
});

describe('題庫匯入', () => {
  it('答案可填 A～D、1～4、全形', () => {
    expect(['A', 'b', '3', 'Ｄ', '４', '(C)'].map(parseAnswer)).toEqual([0, 1, 2, 3, 3, 2]);
    expect(parseAnswer('E')).toBeNull();
  });

  it('必填檢查、待審與範例略過、選項重複回報列號', () => {
    const r = parseRows([
      row(2, { 題目: '正常題' }),
      row(3, { 題目: '範例題', 狀態: '範例' }),
      row(4, { 題目: '待審題', 狀態: '待審' }),
      row(5, { 題目: '選項重複', 選項B: '甲' }),
      row(6, { 題目: '少選項', 選項D: '' }),
      row(7, { 題目: '答案錯', 答案: 'Z' }),
      row(8, { 題目: '' }),
      row(9, { 題目: '', 選項A: '', 選項B: '', 選項C: '', 選項D: '', 答案: '' }), // 空白列
    ]);
    expect(r.questions.map((q) => q.text)).toEqual(['正常題']);
    expect(r.skipped.map((s) => s.rowNumber)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(r.skipped.find((s) => s.rowNumber === 5)!.reason).toContain('重複');
  });

  it('難易度預設中、看不懂時提醒；圖片網址與嵌入圖片', () => {
    const r = parseRows([
      row(2, { 題目: '一', 難易度: '難' }),
      row(3, { 題目: '二' }),
      row(4, { 題目: '三', 難易度: '超難' }),
      row(5, { 題目: '四', 圖片: 'https://example.com/a.png' }),
      row(6, { 題目: '五' }, 'qimg/abc.png'),
    ]);
    expect(r.questions.map((q) => q.difficulty)).toEqual(['難', '中', '中', '中', '中']);
    expect(r.warnings).toHaveLength(1);
    expect(r.questions[3].image).toBe('https://example.com/a.png');
    expect(r.questions[4].image).toBe('qimg/abc.png');
  });

  it('典故題保留題型與單元；重複題略過', () => {
    const r = parseRows([
      row(2, { 題目: '打虎英雄是誰？', 題型: '典故', 單元: '吊睛白額虎' }),
      row(3, { 題目: '打虎英雄是誰？', 題型: '典故', 單元: '吊睛白額虎' }),
    ]);
    expect(r.questions[0]).toMatchObject({ type: '典故', unit: '吊睛白額虎' });
    expect(r.skipped[0].reason).toContain('重複');
  });

  it('內建 10 題範例題格式正確', () => {
    expect(FALLBACK_QUESTIONS).toHaveLength(10);
    for (const q of FALLBACK_QUESTIONS) {
      expect(new Set(q.options).size).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
    }
  });
});

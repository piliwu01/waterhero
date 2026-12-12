// 題庫解析與驗證（取經題庫格式）。不依賴 Excel 套件，方便測試。
import { createHash } from 'node:crypto';
import type { Question } from '../../src/core/quiz';
import type { Difficulty } from '../../src/data/types';

export interface RawRow {
  sheet: string;
  rowNumber: number; // Excel 列號
  values: Record<string, string>; // 表頭 → 文字
  image?: string; // 嵌入圖片輸出後的相對路徑
}

export interface Problem {
  sheet: string;
  rowNumber: number;
  reason: string;
}

export interface ParseResult {
  questions: Question[];
  skipped: Problem[];
  warnings: Problem[];
}

const FULL = 'ＡＢＣＤ１２３４';
const HALF = 'ABCD1234';
const toHalf = (s: string) => s.replace(/[Ａ-Ｄ１-４]/g, (c) => HALF[FULL.indexOf(c)]);

export function parseAnswer(raw: string): number | null {
  const s = toHalf(raw.trim()).toUpperCase().replace(/[()（）\s]/g, '');
  if (/^[ABCD]$/.test(s)) return s.charCodeAt(0) - 65;
  if (/^[1-4]$/.test(s)) return Number(s) - 1;
  return null;
}

export const isBankHeader = (headers: string[]) => headers.includes('題目') && headers.includes('答案');

export function parseRows(rows: RawRow[]): ParseResult {
  const questions: Question[] = [];
  const skipped: Problem[] = [];
  const warnings: Problem[] = [];
  const seen = new Set<string>();

  for (const r of rows) {
    const v = (k: string) => (r.values[k] ?? '').trim();
    const where = { sheet: r.sheet, rowNumber: r.rowNumber };
    const text = v('題目');
    const opts = ['選項A', '選項B', '選項C', '選項D'].map(v);
    const status = v('狀態');
    if (!text && opts.every((o) => !o) && !v('答案')) continue; // 空白列
    if (status === '待審' || status === '範例') {
      skipped.push({ ...where, reason: `狀態為「${status}」` });
      continue;
    }
    if (!text) {
      skipped.push({ ...where, reason: '題目空白' });
      continue;
    }
    const blank = opts.findIndex((o) => !o);
    if (blank >= 0) {
      skipped.push({ ...where, reason: `選項${'ABCD'[blank]}空白` });
      continue;
    }
    if (new Set(opts).size < 4) {
      skipped.push({ ...where, reason: '選項有重複' });
      continue;
    }
    const answer = parseAnswer(v('答案'));
    if (answer === null) {
      skipped.push({ ...where, reason: `答案「${v('答案')}」看不懂（請填 A～D 或 1～4）` });
      continue;
    }
    let difficulty: Difficulty = '中';
    const d = v('難易度');
    if (d === '易' || d === '中' || d === '難') difficulty = d;
    else if (d) warnings.push({ ...where, reason: `難易度「${d}」看不懂，改用「中」` });

    let image = r.image;
    const imgCell = v('圖片');
    if (!image && /^https:\/\//i.test(imgCell)) image = imgCell;
    else if (!image && imgCell) warnings.push({ ...where, reason: '圖片欄不是 https 網址，略過圖片' });

    const id = createHash('sha1').update([text, ...opts].join('\u0001')).digest('hex').slice(0, 12);
    if (seen.has(id)) {
      skipped.push({ ...where, reason: '和前面的題目重複' });
      continue;
    }
    seen.add(id);
    questions.push({
      id,
      text,
      options: opts as [string, string, string, string],
      answer,
      difficulty,
      ...(v('解析') && { explanation: v('解析') }),
      ...(v('單元') && { unit: v('單元') }),
      ...(v('題型') && { type: v('題型') }),
      ...(v('出處') && { source: v('出處') }),
      ...(image && { image }),
    });
  }
  return { questions, skipped, warnings };
}

import type { Question } from './quiz';
import { Rng } from './rng';

/** 選項只在畫面上換位置。判分、存檔與伺服器一律使用題庫原本的編號 i。 */
type Asked = Pick<Question, 'text' | 'options'> & { image?: string; explanation?: string; fixed?: boolean };

const CODE = /([（(]\s*)([A-DＡ-Ｄ])(?=\s*[）)])/g;
const BARE = /(^|[^A-Za-zＡ-Ｚａ-ｚ])[A-DＡ-Ｄ]([^A-Za-zＡ-Ｚａ-ｚ]|$)/;
const ORDINAL = /以上皆|以上都|上述皆|皆是$|皆非$|第[一二三四1-4]個?(選)?項|前[二兩三]項|選項[一二三四1-4]/;

/** 附圖可能畫了代號，或文字用了無法跟著換的說法，這些題目維持原順序。 */
export function keepsOrder(q: Asked): boolean {
  const why = q.explanation ?? '';
  return !!q.fixed || !!q.image || [q.text, ...q.options].some((t) => BARE.test(t) || ORDINAL.test(t))
    || BARE.test(why.replace(CODE, '$1')) || ORDINAL.test(why);
}

const hash = (s: string) => {
  let n = 2166136261;
  for (let i = 0; i < s.length; i++) n = Math.imul(n ^ s.charCodeAt(i), 16777619);
  return n >>> 0;
};

/** 相同 seed 得到相同順序，重新整理後不會變。沒給 seed 就每次重排。 */
export function optionOrder(fixed: boolean, seed?: string, size = 4): number[] {
  const order = Array.from({ length: size }, (_, i) => i);
  return fixed ? order : new Rng(seed === undefined ? Math.random() * 2 ** 32 : hash(seed)).shuffle(order);
}

/** 原編號換成畫面上的代號。 */
export const letterAt = (order: readonly number[], i: number) => 'ABCD'[order.indexOf(i)];

/** 解析裡的（Ａ）換成畫面上的代號，全形或半形照原文。 */
export const recode = (order: readonly number[], text = '') => text.replace(CODE, (_, open: string, c: string) => {
  const wide = c > 'Z', at = order.indexOf(c.charCodeAt(0) - (wide ? 0xff21 : 65));
  return open + String.fromCharCode((wide ? 0xff21 : 65) + at);
});

export interface Layout {
  slots: { i: number; letter: string; text: string }[];
  letter(i: number): string;
  why: string;
}

export function layOptions(q: Asked, seed?: string): Layout {
  const order = optionOrder(keepsOrder(q), seed);
  return {
    slots: order.map((i, k) => ({ i, letter: 'ABCD'[k], text: q.options[i] })),
    letter: (i) => letterAt(order, i),
    why: recode(order, q.explanation),
  };
}

const laid = new WeakMap<object, Layout>();
/** 同一次出題重畫畫面時沿用順序。 */
export function heldOptions(q: Asked): Layout {
  let l = laid.get(q);
  if (!l) laid.set(q, l = layOptions(q));
  return l;
}

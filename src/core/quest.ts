import type { Question } from './quiz';

/** 軍師密令：老師指派、全班同一份題目。 */
export const QUEST_SIZES = [5, 10, 15, 20] as const;
export const QUEST_MAX = 20;
/** 期限內完成得 2 枚招賢令，期限內全對再得 1 枚。 */
export const QUEST_REWARD = { done: 2, perfect: 1 } as const;

export interface QuestInfo {
  id: string; title: string; classes: string[]; size: number;
  /** 截止時間（毫秒）。 */
  due: number; created: number; closed: boolean;
}
/** 一位學生在一道密令的紀錄。picks 是這一輪已作答的選項。 */
export interface QuestWork {
  round: number; picks: number[];
  first?: number; firstPicks?: number[]; best: number;
  done?: number; late?: boolean; paid: number;
}
/** fixed：選項須照題庫順序。學生作答前拿不到解析，由伺服器判斷。 */
export type QuestItem = Omit<Question, 'answer' | 'explanation'> & { fixed?: boolean };
export interface MyQuest extends QuestInfo { work: QuestWork }
/** 已作答的題目才附上正解與解析。 */
export interface QuestMark { pick: number; ok: boolean; answer: number; explanation?: string }
export interface QuestSheet { info: QuestInfo; work: QuestWork; items: QuestItem[]; marks: QuestMark[] }
export interface QuestReply { mark: QuestMark; work: QuestWork; reward: number }
export interface QuestReport { info: QuestInfo; questions: Question[]; rows: { key: string; work: QuestWork }[] }

export const newWork = (): QuestWork => ({ round: 1, picks: [], best: 0, paid: 0 });
export const LORE = '水滸典故';
export const NO_UNIT = '未填單元';
export const unitOf = (q: Question) => q.type?.trim() === '典故' ? LORE : q.unit?.trim() || NO_UNIT;

/** 題庫中的單元與題數，題數多的在前。 */
export function unitsOf(questions: Question[]): [string, number][] {
  const n = new Map<string, number>();
  for (const q of questions) n.set(unitOf(q), (n.get(unitOf(q)) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
}
export function questPool(questions: Question[], units: string[], levels: string[]) {
  return questions.filter((q) => units.includes(unitOf(q)) && levels.includes(q.difficulty));
}

/** 台北時間當天 23:59:59 截止；日期格式不對回傳 NaN。 */
export function dueTime(day: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + 'T23:59:59.999+08:00') : NaN;
}

/** 記下一題。答完整份時結算首次、最佳成績與這次該發的招賢令。 */
export function markQuest(work: QuestWork, answers: number[], choice: number, due: number, now: number): number {
  work.picks.push(choice);
  if (work.picks.length < answers.length) return 0;
  const score = work.picks.filter((p, i) => p === answers[i]).length;
  if (work.first === undefined) {
    work.first = score;
    work.firstPicks = [...work.picks];
    work.done = now;
    work.late = now > due;
  }
  work.best = Math.max(work.best, score);
  if (now > due) return 0;
  const owed = QUEST_REWARD.done + (work.best === answers.length ? QUEST_REWARD.perfect : 0);
  const reward = Math.max(0, owed - work.paid);
  work.paid += reward;
  return reward;
}

/** 每題首次作答的答錯人數與各選項人數。 */
export function questStats(report: QuestReport) {
  const works = report.rows.map((r) => r.work).filter((w) => w.firstPicks);
  return report.questions.map((q, i) => {
    const picks = q.options.map((_, k) => works.filter((w) => w.firstPicks![i] === k).length);
    return { question: q, picks, wrong: works.length - picks[q.answer], total: works.length };
  });
}

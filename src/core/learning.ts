import type { StudyRow } from '../save/protocol';
import type { Question } from './quiz';

export interface MissedQuestion {
  question: Question;
  /** 錯過這題、還沒訂正完成的學生。 */
  students: string[];
  times: number;
}
export interface ClassStudy {
  missed: MissedQuestion[];
  /** 每位學生：目前題庫中待訂正的題目與累計錯誤次數。 */
  pupils: Map<string, { ids: string[]; times: number }>;
  /** 題庫更換後已對不到的錯題數。 */
  retired: number;
}

/** 彙整全班錯題：先比錯的人數，再比次數。 */
export function studyClass(rows: StudyRow[], questions: Question[]): ClassStudy {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const missed = new Map<string, MissedQuestion>();
  const pupils: ClassStudy['pupils'] = new Map();
  const retired = new Set<string>();
  for (const row of rows) {
    const own = Object.entries(row.wrong).filter(([id, n]) => {
      if (n > 0 && !byId.has(id)) retired.add(id);
      return n > 0 && byId.has(id);
    }).sort((a, b) => b[1] - a[1]);
    pupils.set(row.key, { ids: own.map(([id]) => id), times: own.reduce((sum, [, n]) => sum + n, 0) });
    for (const [id, n] of own) {
      const m = missed.get(id) ?? { question: byId.get(id)!, students: [], times: 0 };
      m.students.push(row.key);
      m.times += n;
      missed.set(id, m);
    }
  }
  return {
    missed: [...missed.values()].sort((a, b) => b.students.length - a.students.length || b.times - a.times),
    pupils, retired: retired.size,
  };
}

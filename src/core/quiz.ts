import { C } from '../data/constants';
import { BOSSES } from '../data/enemies';
import type { Difficulty, Volume } from '../data/types';
import { VOLUMES } from '../data/volumes';
import type { Rng } from './rng';

export interface Question {
  id: string;
  text: string;
  options: [string, string, string, string];
  answer: number; // 0～3
  explanation?: string;
  unit?: string;
  type?: string;
  difficulty: Difficulty;
  image?: string;
  source?: string;
}

export interface DrawnQuestion extends Question {
  revealsWeakness: boolean;
}

const norm = (s?: string) => (s ?? '').trim();
const isLore = (q: Question) => norm(q.type) === '典故';

/** 題目屬於哪一卷：回傳卷 id，0＝不限卷，-1＝不出（例如其他魔王的典故題）。 */
export function questionVolume(q: Question): number {
  const unit = norm(q.unit);
  if (!unit) return 0;
  if (isLore(q)) {
    const v = VOLUMES.find((vol) => BOSSES[vol.boss].name === unit);
    return v ? v.id : 0;
  }
  const v = VOLUMES.find((vol) => vol.aliases.includes(unit));
  return v ? v.id : 0; // 不認得的單元名稱視為不限卷
}

function preferredDifficulties(wave: number): Record<Difficulty, number> {
  if (wave <= 2) return { 易: 5, 中: 5, 難: 0 };
  return { 易: 0, 中: 5, 難: 5 };
}

export class QuizDeck {
  private used = new Set<string>();
  private priority: Question[];
  private general: Question[];
  private lore: Question[];

  constructor(questions: Question[], volume: Volume, private rng: Rng) {
    this.priority = [];
    this.general = [];
    this.lore = [];
    for (const q of questions) {
      if(volume.endless||volume.week!==undefined){(isLore(q)?this.lore:this.general).push(q);continue}
      const vid = questionVolume(q);
      if (isLore(q)) {
        if (vid === volume.id) this.lore.push(q);
        else if (vid === 0) this.general.push(q);
        continue;
      }
      if (vid === volume.id) this.priority.push(q);
      else if (vid === 0) this.general.push(q);
    }
    if (this.priority.length + this.general.length + this.lore.length === 0) {
      throw new Error('這一卷沒有可用的題目');
    }
  }

  /** 本局出過的題目，續玩時避開。 */
  get seen(): string[] {
    return [...this.used];
  }
  set seen(ids: readonly string[]) {
    this.used = new Set(ids);
  }

  find(id: string): Question | undefined {
    return [this.priority, this.general, this.lore].flat().find((q) => q.id === id);
  }

  get loreCount() {
    return this.lore.length;
  }

  private takeFrom(pool: Question[], diff?: Difficulty): Question | undefined {
    const cand = pool.filter((q) => !this.used.has(q.id) && (!diff || q.difficulty === diff));
    if (!cand.length) return undefined;
    const q = this.rng.pick(cand);
    this.used.add(q.id);
    return q;
  }

  private takeAny(diff: Difficulty, exclude: Set<string>): Question {
    for (let attempt = 0; attempt < 2; attempt++) {
      const q =
        this.takeFrom(this.priority, diff) ??
        this.takeFrom(this.general, diff) ??
        this.takeFrom(this.priority) ??
        this.takeFrom(this.general) ??
        (this.priority.length + this.general.length === 0 ? this.takeFrom(this.lore) : undefined);
      if (q) return q;
      // 題庫用完：重新洗牌，但避開本波已出的題目
      this.used = new Set(exclude);
    }
    // 題庫比一波題數還少時，允許重複
    const all = [...this.priority, ...this.general, ...this.lore];
    return this.rng.pick(all);
  }

  /** 抽出第 wave 波（0 起算）的題目。 */
  drawWave(wave: number, isBossWave=wave===C.wavesPerVolume-1, boss?:string): DrawnQuestion[] {
    const out: DrawnQuestion[] = [];
    const thisWave = new Set<string>();
    if (isBossWave) {
      const lore = this.takeFrom(boss?this.lore.filter(q=>norm(q.unit)===BOSSES[boss].name):this.lore);
      const q = lore ?? this.takeAny('中', thisWave);
      thisWave.add(q.id);
      out.push({ ...q, revealsWeakness: true });
    }
    const pref = preferredDifficulties(wave);
    while (out.length < C.questionsPerWave) {
      const diff = this.rng.weighted(pref);
      const q = this.takeAny(diff, thisWave);
      thisWave.add(q.id);
      out.push({ ...q, revealsWeakness: false });
    }
    return out;
  }

  /** 加考一題（天書重抽用），避開本波已出的題目。 */
  drawExtra(avoid: readonly string[] = []): DrawnQuestion {
    const q = this.takeAny('中', new Set(avoid));
    return { ...q, revealsWeakness: false };
  }
}

export interface AnswerResult {
  correct: boolean;
  silver: number;
  streak: number;
  tokenEarned: boolean;
  /** 這題套用的士氣倍率（1＝沒有加成） */
  mult: number;
  /** 答錯前的連對數（介面顯示「士氣歸零」用） */
  lostStreak: number;
}

/** 連對 n 題時的士氣（倍率與名稱）；未達門檻回傳 null。 */
export function moraleOf(streak: number): { streak: number; mult: number; name: string } | null {
  let cur: (typeof C.morale)[number] | null = null;
  for (const m of C.morale) if (streak >= m.streak) cur = m;
  return cur;
}

/** 計分：答對依難度給銀兩，乘上連對士氣；答錯給 30%。每連對 3 題給令牌；答錯或超時（choice=null）連對歸零。 */
export function scoreAnswer(q: Question, choice: number | null, streak: number): AnswerResult {
  const correct = choice !== null && choice === q.answer;
  const full = C.economy.correct[q.difficulty] ?? C.economy.correct['中'];
  if (!correct) return { correct, silver: Math.round(full * C.economy.wrongRatio), streak: 0, tokenEarned: false, mult: 1, lostStreak: streak };
  const next = streak + 1;
  const mult = moraleOf(next)?.mult ?? 1;
  return { correct, silver: Math.round(full * mult), streak: next, tokenEarned: next % C.streakForToken === 0, mult, lostStreak: 0 };
}

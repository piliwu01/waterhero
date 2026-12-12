import { C } from '../data/constants';

/** 武將張數 → 星級 */
export function starOf(copies: number): number {
  const t = C.army.starCopies;
  return copies >= t[2] ? 3 : copies >= t[1] ? 2 : 1;
}

/** 下一星需要的張數（已是 ★★★ 回傳 null）。 */
export function nextStarCopies(copies: number): number | null {
  const s = starOf(copies);
  return s >= 3 ? null : C.army.starCopies[s];
}

/** 一卷內收服的武將：heroId → 張數。武將每波開戰都會自動出陣。 */
export class Army {
  copies = new Map<string, number>();

  /** 召喚武將：新武將加入；已有的吸收 1 張升星。回傳加入後的張數。 */
  absorb(heroId: string): number {
    const n = (this.copies.get(heroId) ?? 0) + 1;
    this.copies.set(heroId, n);
    return n;
  }

  /** from 被 into 吸收：張數全部加到 into，from 離開。回傳 into 的新張數。 */
  merge(from: string, into: string): number {
    const n = (this.copies.get(into) ?? 0) + (this.copies.get(from) ?? 0);
    this.copies.delete(from);
    this.copies.set(into, n);
    return n;
  }

  get size() {
    return this.copies.size;
  }

  has(heroId: string) {
    return this.copies.has(heroId);
  }

  list(): { heroId: string; copies: number }[] {
    return [...this.copies].map(([heroId, copies]) => ({ heroId, copies }));
  }
}

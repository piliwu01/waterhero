import { HALL_BY_ID, type HallId, type HallLevels } from '../data/hall';
import { INITIAL_HEROES } from '../data/heroes';

export const SAVE_KEY = 'waterhero.save.v1';
const VERSION = 1;

export interface SaveData {
  guides?:Record<string,import('../core/onboarding').GuideState>;
  albums?:Record<string,import('../core/recruit').Album>;
  captains?:Record<string,import('../core/captain').Captain>;
  siegeRecords?:Record<string,import('../core/endless').SiegeRecord>;
  /** 主線中途續玩：帳號 → 卷 → 進度。 */
  runs?:Record<string,Record<number,import('../core/resume').SavedRun>>;
  records?:Record<number,import('../core/progress').RecordCard>;
  reviewStreaks?:Record<string,boolean>;
  reviewClaimed?:Record<string,boolean>;
  raidAwards?: string[];
  collection?: import('../core/collection').Collection;
  version: number;
  unlocked: string[];
  cleared: number[]; // 已過的卷 id
  wrongBook: Record<string, number>; // 題目 id → 答錯次數
  merit: number; // 聚義點（局外升級用）
  hall: HallLevels; // 聚義廳各項升級等級
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const freshSave = (): SaveData => ({ version: VERSION, unlocked: [...INITIAL_HEROES], cleared: [], wrongBook: {}, merit: 0, hall: {} });

/** 記憶體存檔（瀏覽器不能存檔時使用）。 */
export class MemoryStorage implements StorageLike {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

/** 取得可用的儲存空間；localStorage 不能用時回傳記憶體版本並標記 persistent=false。 */
export function getStorage(): { storage: StorageLike; persistent: boolean } {
  try {
    const ls = globalThis.localStorage;
    const probe = '__waterhero_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return { storage: ls, persistent: true };
  } catch {
    return { storage: new MemoryStorage(), persistent: false };
  }
}

export interface LoadResult {
  data: SaveData;
  reset: boolean; // 存檔損壞或版本不符而重置
}

export function loadSave(storage: StorageLike): LoadResult {
  const raw = storage.getItem(SAVE_KEY);
  if (!raw) return { data: freshSave(), reset: false };
  try {
    const d = JSON.parse(raw) as SaveData;
    if (d.version !== VERSION || !Array.isArray(d.unlocked) || !Array.isArray(d.cleared) || typeof d.wrongBook !== 'object') {
      throw new Error('bad save');
    }
    // 補上初始好漢（避免舊存檔缺漏）
    d.unlocked = [...new Set([...INITIAL_HEROES, ...d.unlocked])];
    if (d.cleared.includes(1) && !d.unlocked.includes('daizong')) d.unlocked.push('daizong');
    // 舊存檔沒有聚義廳欄位
    if (typeof d.merit !== 'number') d.merit = 0;
    if (!d.hall || typeof d.hall !== 'object') d.hall = {};
    return { data: d, reset: false };
  } catch {
    return { data: freshSave(), reset: true };
  }
}

export function writeSave(storage: StorageLike, data: SaveData): boolean {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/** 過卷：記錄並解鎖。回傳新解鎖的好漢。 */
export function recordClear(data: SaveData, volumeId: number, unlocks: string[]): string[] {
  if (!data.cleared.includes(volumeId)) data.cleared.push(volumeId);
  const fresh = unlocks.filter((id) => !data.unlocked.includes(id));
  data.unlocked.push(...fresh);
  return fresh;
}

export function recordWrong(data: SaveData, ids: string[]) {
  for (const id of ids) {
    data.wrongBook[id] = (data.wrongBook[id] ?? 0) + 1;
    if(data.reviewStreaks) delete data.reviewStreaks[id];
  }
}

/** 卷是否可以挑戰：第一卷永遠開放，其他卷要過前一卷。 */
export const volumeOpen = (data: SaveData, volumeId: number) => volumeId === 1 || data.cleared.includes(volumeId - 1);

/** 聚義廳下一級的價格（滿級為 null）。 */
export function hallPrice(data: SaveData, id: HallId): number | null {
  return HALL_BY_ID[id].costs[data.hall[id] ?? 0] ?? null;
}

/** 花聚義點升級聚義廳；成功回傳 true。 */
export function buyHall(data: SaveData, id: HallId): boolean {
  const p = hallPrice(data, id);
  if (p === null || data.merit < p) return false;
  data.merit -= p;
  data.hall[id] = (data.hall[id] ?? 0) + 1;
  return true;
}

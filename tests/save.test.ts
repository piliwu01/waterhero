import { describe, expect, it } from 'vitest';
import { INITIAL_HEROES } from '../src/data/heroes';
import { freshSave, loadSave, MemoryStorage, recordClear, recordWrong, SAVE_KEY, volumeOpen, writeSave } from '../src/save/save';

describe('存檔', () => {
  it('沒有存檔時給初始資料', () => {
    const r = loadSave(new MemoryStorage());
    expect(r.reset).toBe(false);
    expect(r.data.unlocked).toEqual(INITIAL_HEROES);
  });

  it('寫入後讀回相同內容', () => {
    const s = new MemoryStorage();
    const d = freshSave();
    recordClear(d, 1, ['wusong', 'likui', 'zhangshun']);
    recordWrong(d, ['q1', 'q1', 'q2']);
    writeSave(s, d);
    const r = loadSave(s);
    expect(r.data.cleared).toEqual([1]);
    expect(r.data.unlocked).toContain('wusong');
    expect(r.data.wrongBook).toEqual({ q1: 2, q2: 1 });
  });

  it('損壞或版本不符時重置並標記', () => {
    const s = new MemoryStorage();
    s.setItem(SAVE_KEY, '{壞掉');
    expect(loadSave(s).reset).toBe(true);
    s.setItem(SAVE_KEY, JSON.stringify({ version: 99 }));
    expect(loadSave(s).reset).toBe(true);
  });

  it('過卷解鎖不重複，卷要依序開放', () => {
    const d = freshSave();
    expect(volumeOpen(d, 1)).toBe(true);
    expect(volumeOpen(d, 2)).toBe(false);
    expect(recordClear(d, 1, ['wusong'])).toEqual(['wusong']);
    expect(recordClear(d, 1, ['wusong'])).toEqual([]);
    expect(volumeOpen(d, 2)).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { HEROES, INITIAL_HEROES, HERO_BY_ID } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';
import { ENEMIES, BOSSES } from '../src/data/enemies';
import { FACTION_IDS } from '../src/data/factions';

describe('遊戲資料', () => {
  it('26 位好漢不重複，每陣營 6 位，軍師營含戴宗與安道全共 8 位', () => {
    expect(HEROES).toHaveLength(26);
    expect(new Set(HEROES.map((h) => h.id)).size).toBe(26);
    for (const f of FACTION_IDS) expect(HEROES.filter((h) => h.faction === f)).toHaveLength(f === 'jun' ? 8 : 6);
  });

  it('稀有度：傳奇 6、精英 10、普通 10', () => {
    expect(HEROES.filter((h) => h.rarity === 'legend')).toHaveLength(6);
    expect(HEROES.filter((h) => h.rarity === 'elite')).toHaveLength(10);
    expect(HEROES.filter((h) => h.rarity === 'common')).toHaveLength(10);
  });

  it('初始好漢＋4 卷解鎖剛好涵蓋全部好漢，不重複', () => {
    const all = [...INITIAL_HEROES, ...VOLUMES.flatMap((v) => v.unlocks)];
    expect(all).toHaveLength(26);
    expect(new Set(all).size).toBe(26);
    for (const id of all) expect(HERO_BY_ID[id]).toBeDefined();
    expect(INITIAL_HEROES).not.toContain('wusong');
    expect(VOLUMES[0].unlocks).toContain('wusong');
  });

  it('每卷劇情名單最多 12 人、主角在名單裡；第一次玩時名單上的人都轉得到（只有少數要回頭重玩）', async () => {
    const { rosterPool } = await import('../src/data/volumes');
    const seen = new Set<string>();
    VOLUMES.forEach((v, i) => {
      expect(v.roster.length, v.title).toBeLessThanOrEqual(12);
      expect(new Set(v.roster).size).toBe(v.roster.length);
      for (const id of v.leads) expect(v.roster).toContain(id);
      v.roster.forEach((id) => seen.add(id));
      // 照順序打過前面幾卷時的解鎖狀態
      const unlocked = [...INITIAL_HEROES, ...VOLUMES.slice(0, i).flatMap((x) => x.unlocks)];
      const pool = rosterPool(v, unlocked);
      expect(pool.length, v.title).toBeGreaterThanOrEqual(10);
      for (const f of FACTION_IDS) expect(pool.some((id) => HERO_BY_ID[id].faction === f), `${v.title} ${f}`).toBe(true);
    });
    expect(seen.size).toBe(26); // 每位好漢至少在一卷登場
  });

  it('每卷 6 波，第 3 波是中頭目、最後一波是魔王，敵兵都存在', () => {
    for (const v of VOLUMES) {
      expect(v.waves).toHaveLength(6);
      v.waves.forEach((wave, i) => {
        const hasBoss = wave.some((s) => s.enemy === v.boss);
        expect(hasBoss).toBe(i === 5);
        expect(wave.some(s => BOSSES[s.enemy]?.mid)).toBe(i === 2);
        for (const s of wave) expect(ENEMIES[s.enemy] ?? BOSSES[s.enemy]).toBeDefined();
      });
    }
  });

  it('四位魔王弱點各不相同', () => {
    expect(new Set(Object.values(BOSSES).map((b) => b.weakness)).size).toBe(4);
  });
});

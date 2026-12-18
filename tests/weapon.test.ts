import { describe, expect, it } from 'vitest';
import { HERO_BY_ID } from '../src/data/heroes';
import { ENEMIES } from '../src/data/enemies';
import { C } from '../src/data/constants';
import { enemyWeapon, heroWeapon } from '../src/render/weapon';

const hero = (heroId: string) => { const h = HERO_BY_ID[heroId]; return { heroId, faction: h.faction, range: h.range }; };

describe('命中音依兵器分聲', () => {
  it('武將依原著兵器分類', () => {
    expect(heroWeapon(hero('wusong'))).toBe('blunt');
    expect(heroWeapon(hero('linchong'))).toBe('spear');
    expect(heroWeapon(hero('guansheng'))).toBe('blade');
    expect(heroWeapon(hero('gongsunsheng'))).toBe('magic');
    expect(heroWeapon(hero('huarong'))).toBe('arrow');
  });

  it('每位武將都有打擊聲，遠程武將不會被當成近戰兵器', () => {
    for (const id of Object.keys(HERO_BY_ID)) {
      const w = heroWeapon(hero(id));
      expect(['blade', 'spear', 'blunt', 'arrow', 'magic']).toContain(w);
      if (HERO_BY_ID[id].range >= 10) expect(['arrow', 'magic']).toContain(w);
    }
  });

  it('小兵看兵種轉職與陣營', () => {
    const soldier = (faction: 'bu' | 'ma' | 'shui' | 'jun', soldierJob?: 'spear' | 'lancer' | 'horseArcher') =>
      heroWeapon({ heroId: null, faction, range: soldierJob === 'horseArcher' ? 17 : C.soldiers[faction].range, soldierJob });
    expect(soldier('bu')).toBe('blade');
    expect(soldier('bu', 'spear')).toBe('spear');
    expect(soldier('ma')).toBe('spear');
    expect(soldier('ma', 'horseArcher')).toBe('arrow');
    expect(soldier('jun')).toBe('arrow');
  });

  it('敵兵：野獸用爪牙，遠程用箭', () => {
    expect(enemyWeapon({ def: ENEMIES.wolf })).toBe('claw');
    expect(enemyWeapon({ def: ENEMIES.archer })).toBe('arrow');
    expect(enemyWeapon({ def: ENEMIES.boar })).toBe('claw');
  });
});

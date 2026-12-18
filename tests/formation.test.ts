import { describe, expect, it, vi } from 'vitest';
import { Battle, emptyBuffs } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { C } from '../src/data/constants';
import { BattleView } from '../src/render/battleView';
import { DOGS, hpFood } from '../src/render/hpFood';
import { HERO_BY_ID } from '../src/data/heroes';
import { ENEMIES } from '../src/data/enemies';

function makeView(width: number, battle: Battle) {
  const canvas = {
    getBoundingClientRect: () => ({ width, height: width === 390 ? 320 : 600 }),
    getContext() {}, addEventListener() {}, style: {},
  } as unknown as HTMLCanvasElement;
  const resize = vi.spyOn(BattleView.prototype, 'resize').mockImplementation(() => {});
  try {
    return new BattleView(canvas, battle, 'jingyang', () => {});
  } finally {
    resize.mockRestore();
  }
}

function scenario(width: number, allies: number, foes: number, enemy = 'shield') {
  const battle = new Battle({
    generals: ['wusong', 'linchong', 'likui'].slice(0, allies).map((heroId, i) =>
      ({ heroId, copies: 1, x: 35 - 10 * (i % 2), y: i === 2 ? 80 : 20 })),
    spawns: [{ enemy, count: foes, delay: 0, gap: 0.6 }],
    scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false,
  }, new Rng(5));
  return { battle, view: makeView(width, battle) };
}

describe('最後一擊特寫', () => {
  it.each([['shield', 800, 450], ['leopard', 1200, 900], ['tiger', 1200, 900]] as const)(
    '%s 等命中後慢放 %i 毫秒再結算', (enemy, duration, life) => {
      const { battle, view } = scenario(390, 1, 1, enemy);
      while (!battle.enemies.length) battle.step();
      const target = battle.enemies[0];
      target.x = battle.heroes[0].x + C.battle.meleeGap;
      target.y = battle.heroes[0].y;
      target.hp = 1;
      battle.heroes[0].cd = 0;
      battle.step();
      expect(battle.endReason).toBe('cleared');
      view['consume'](battle.drainEvents(), 100);
      const finish = view['finish']!;
      expect(finish.target).toBe(target);
      expect(finish.impact).toBeNull();
      expect(view['enemyVisible'](target, 110)).toBe(true);
      finish.impact = 250;
      expect(view['finishing'](250 + duration - 1)).toBe(true);
      expect(view['finishing'](250 + duration)).toBe(false);
      expect(view['sceneTime'](250 + duration / 2)).toBeLessThan(250 + life / 2);
      expect(view['sceneTime'](250 + duration)).toBe(250 + life);
    });

  it('場上暫時清空但還有援軍時不觸發', () => {
    const { battle, view } = scenario(390, 1, 2);
    while (!battle.enemies.length) battle.step();
    battle.enemies[0].hp = 1;
    battle.enemies[0].x = battle.heroes[0].x + C.battle.meleeGap;
    battle.enemies[0].y = battle.heroes[0].y;
    battle.heroes[0].cd = 0;
    battle.step();
    expect(battle.enemies[0].alive).toBe(false);
    expect(battle.enemiesLeft).toBe(1);
    view['consume'](battle.drainEvents(), 100);
    expect(view['finish']).toBeNull();
  });
});

describe.each([1366, 390])('戰場寬度 %i 的逐幀站位', width => {
  it.each([[1, 3], [3, 3], [1, 10], [3, 10]])('%i 對 %i 接敵、換排和補位不跳格', (a, b) => {
    const { battle, view } = scenario(width, a, b);
    const prev = new Map<number, [number, number]>();
    let max = 0;
    while (!battle.done) {
      battle.step();
      view['updateSpread']();
      for (const unit of [...battle.heroes, ...battle.enemies].filter(u => u.alive)) {
        const x = view['sxOf'](unit), y = view['syOf'](unit);
        const last = prev.get(unit.uid);
        if (last) max = Math.max(max, Math.hypot(x - last[0], y - last[1]));
        prev.set(unit.uid, [x, y]);
      }
    }
    expect(max).toBeLessThan(width * 0.015);
  });

  it('開戰沿用布陣位置，兩倍速與掉幀時補位仍有上限', () => {
    const { battle, view: prep } = scenario(width, 3, 10);
    prep.setDeploy(() => {});
    prep['updateSpread']();
    const view = makeView(width, battle);
    view.inheritFormation(prep);
    view['updateSpread']();
    expect(view['displayed']).toEqual(prep['displayed']);
    let max = 0;
    while (!battle.done) {
      const last = new Map(view['displayed']);
      const ticks = battle.time < 5 ? 2 : 6;
      for (let i = 0; i < ticks && !battle.done; i++) battle.step();
      view['updateSpread']();
      for (const [uid, p] of view['displayed']) {
        const old = last.get(uid);
        if (old) max = Math.max(max, Math.abs(old.x - p.x));
      }
    }
    expect(max).toBeGreaterThan(0);
    expect(max).toBeLessThanOrEqual(0.025001);
  });

  it.each([[1, 3], [3, 1]])('%i 對 %i 三名近戰上下散開合圍、皆有命中', (a, b) => {
    const { battle, view } = scenario(width, a, b);
    const hits = new Set<number>();
    for (let i = 0; i < (a === 3 ? 210 : 255); i++) {
      battle.step();
      view['updateSpread']();
      for (const event of battle.drainEvents()) {
        if (event.t === 'hit' && event.from === (a === 3 ? 'hero' : 'enemy')) hits.add(event.fromUid);
      }
    }
    expect(hits.size).toBe(3);
    const units = a === 3 ? battle.heroes : battle.enemies;
    const ys = units.map(u => view['syOf'](u)).sort((a,b) => a-b);
    // 上下散開但允許略為重疊（混戰感），不能疊在同一點
    expect(Math.min(ys[1]-ys[0],ys[2]-ys[1])).toBeGreaterThan(width * .012);
  });

  it('前排倒下後，後方敵兵補上來', () => {
    const {battle,view} = scenario(width,1,4);
    battle.heroes[0].hp = 99999;
    for (let i=0;i<320;i++) {
      battle.step();
      view['updateSpread']();
    }
    const alive = battle.enemies.filter(e => e.alive).sort((a,b) => view['sxOf'](a)-view['sxOf'](b));
    expect(alive.length).toBeGreaterThan(1);
    const front = alive[0], reserve = alive[alive.length - 1];
    const hero = battle.heroes[0];
    const initialGap = Math.hypot(view['sxOf'](reserve) - view['sxOf'](hero), view['syOf'](reserve) - view['syOf'](hero));
    const x = view['sxOf'](front);
    for (const e of alive.slice(0, -1)) e.alive = false;
    for (let i = 0; i < 30; i++) {
      battle.step();
      view['updateSpread']();
    }
    const gap = Math.hypot(view['sxOf'](reserve) - view['sxOf'](hero), view['syOf'](reserve) - view['syOf'](hero));
    expect(gap).toBeLessThan(initialGap);
    expect(view['sxOf'](front)).toBe(x);
  });
});

describe('陣亡與血條圖案', () => {
  it('我方倒下的殘影約 0.9 秒淡出，之後不再畫', () => {
    const { battle, view } = scenario(390, 1, 1);
    const hero = battle.heroes[0];
    expect(view['ghostOf'](hero, 1000)).toBeUndefined();
    hero.alive = false;
    expect(view['ghostOf'](hero, 1000)).toBeGreaterThan(0);
    expect(view['ghostOf'](hero, 1450)).toBeGreaterThan(0);
    expect(view['ghostOf'](hero, 1900)).toBe(0);
  });

  it('貓用魚乾、狗用雞腿，不分敵我', () => {
    expect(['luzhishen', 'likui', 'shield', 'wolf'].map(hpFood)).toEqual(['leg', 'leg', 'leg', 'leg']);
    expect(['wusong', 'wuyong', 'raider', 'archer'].map(hpFood)).toEqual(['fish', 'fish', 'fish', 'fish']);
    for (const id of DOGS) expect(id in HERO_BY_ID || id in ENEMIES).toBe(true);
  });
});

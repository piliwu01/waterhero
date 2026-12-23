import { collectEmergency } from '../src/core/emergency';
import { describe, expect, it } from 'vitest';
import { C } from '../src/data/constants';
import { HEROES, INITIAL_HEROES } from '../src/data/heroes';
import { BONDS, bondValue } from '../src/data/bonds';
import { VOLUMES } from '../src/data/volumes';
import { Battle, emptyBuffs, type BattleSetup, type BattleEvent } from '../src/core/battle';
import { ULTIMATES, ULT_KIND_NAME } from '../src/data/ultimates';
import { QuizDeck, scoreAnswer, questionVolume, type Question } from '../src/core/quiz';
import { Rng } from '../src/core/rng';
import { Army, nextStarCopies, starOf } from '../src/core/roster';
import { nearLines, nudgeHints, dropRefill, evaluate, fillMiddleRow, forceLine, LINES, mendColumns, nudgeColumn, rerollRow, rollGeneral, rotateBlock, spin, type Cell, type Grid } from '../src/core/slot';
import { HERO_BY_ID } from '../src/data/heroes';
import type { FactionId } from '../src/data/types';
import { Run } from '../src/core/run';
import { heroStats } from '../src/ui/heroCard';
import { TIANSHU_BY_ID } from '../src/data/tianshu';
import { combineMods, TERRAIN, WEATHER, WEATHER_IDS, type FieldMods } from '../src/data/terrain';
import { HALL_BY_ID, meritPoints } from '../src/data/hall';
import { buyHall, freshSave } from '../src/save/save';
import { SOLDIER_JOBS, type SoldierJob } from '../src/data/soldierJobs';

const T = (faction: FactionId): Cell => ({ kind: 'troop', faction });
const H = (heroId: string): Cell => ({ kind: 'hero', heroId, faction: HERO_BY_ID[heroId].faction });
const W: Cell = { kind: 'wild' };
const E: Cell = { kind: 'empty' };

function makeQuestions(n: number, extra: Partial<Question> = {}): Question[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `q${i}`,
    text: `題目 ${i}`,
    options: ['甲', '乙', '丙', '丁'],
    answer: i % 4,
    difficulty: (['易', '中', '難'] as const)[i % 3],
    ...extra,
  }));
}

describe('rng', () => {
  it('同種子可重現', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
  });
});

describe('出題與計分', () => {
  it('答對依難度給銀兩（易 8、中 10、難 15），答錯給 30%', () => {
    const q = makeQuestions(3);
    expect(scoreAnswer(q[0], 0, 0).silver).toBe(8);
    expect(scoreAnswer(q[1], 1, 0).silver).toBe(10);
    expect(scoreAnswer(q[2], 2, 0).silver).toBe(15);
    expect(scoreAnswer(q[0], 3, 0).silver).toBe(2);
    expect(scoreAnswer(q[2], 0, 0).silver).toBe(5);
    expect(scoreAnswer(q[0], null, 2)).toMatchObject({ correct: false, streak: 0 });
  });

  it('每連對 3 題給令牌，連對數繼續累積', () => {
    const q = makeQuestions(1)[0];
    let s = 0;
    const tokens: boolean[] = [];
    for (let i = 0; i < 6; i++) { const r = scoreAnswer(q, 0, s); s = r.streak; tokens.push(r.tokenEarned); }
    expect(tokens).toEqual([false, false, true, false, false, true]);
    expect(s).toBe(6);
  });

  it('連對士氣：第 3 題起 ×1.2、第 5 題起 ×1.5，答錯歸零', () => {
    const q = makeQuestions(1)[0]; // 易：8 兩
    const pays: number[] = [];
    let s = 0;
    for (let i = 0; i < 5; i++) { const r = scoreAnswer(q, 0, s); s = r.streak; pays.push(r.silver); }
    expect(pays).toEqual([8, 8, 10, 10, 12]);
    const miss = scoreAnswer(q, 3, s);
    expect(miss).toMatchObject({ correct: false, streak: 0, lostStreak: 5, silver: 2 });
  });

  it('同一卷不重複出題，直到題庫用完', () => {
    const deck = new QuizDeck(makeQuestions(60), VOLUMES[0], new Rng(1));
    const seen = new Set<string>();
    for (let w = 0; w < C.wavesPerVolume; w++) for (const q of deck.drawWave(w)) {
      expect(seen.has(q.id)).toBe(false);
      seen.add(q.id);
    }
    expect(seen.size).toBe(C.wavesPerVolume * C.questionsPerWave);
  });

  it('題庫比一卷少也能一直出題，且同一波不重複', () => {
    const deck = new QuizDeck(makeQuestions(6), VOLUMES[0], new Rng(2));
    for (let w = 0; w < C.wavesPerVolume; w++) {
      const ids = deck.drawWave(w).map((q) => q.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('前 3 波不出難題（有易中題時）', () => {
    const deck = new QuizDeck(makeQuestions(90), VOLUMES[0], new Rng(3));
    for (let w = 0; w < 3; w++) for (const q of deck.drawWave(w)) expect(q.difficulty).not.toBe('難');
  });

  it('單元對應：本卷優先、其他卷不出、典故題對應魔王', () => {
    expect(questionVolume({ ...makeQuestions(1)[0], unit: '第二卷' })).toBe(2);
    expect(questionVolume({ ...makeQuestions(1)[0], unit: '景陽岡打虎' })).toBe(1);
    expect(questionVolume({ ...makeQuestions(1)[0], type: '典故', unit: '高俅' })).toBe(4);
    const qs = [
      ...makeQuestions(10, { unit: '卷二' }).map((q) => ({ ...q, id: 'v2' + q.id })),
      ...makeQuestions(10, { unit: '卷一' }).map((q) => ({ ...q, id: 'v1' + q.id })),
      { ...makeQuestions(1)[0], id: 'lore', type: '典故', unit: '吊睛白額虎' },
    ];
    const deck = new QuizDeck(qs, VOLUMES[0], new Rng(4));
    for (let w = 0; w < C.wavesPerVolume - 1; w++) for (const q of deck.drawWave(w)) expect(q.id.startsWith('v1')).toBe(true);
    const boss = deck.drawWave(C.wavesPerVolume - 1);
    expect(boss[0].id).toBe('lore');
    expect(boss[0].revealsWeakness).toBe(true);
  });

  it('沒有典故題時魔王波第 1 題仍會揭露弱點', () => {
    const deck = new QuizDeck(makeQuestions(40), VOLUMES[0], new Rng(5));
    expect(deck.drawWave(C.wavesPerVolume - 1)[0].revealsWeakness).toBe(true);
  });
});

describe('轉輪', () => {
  it('重轉只改一列；微移把一直行往下推一格', () => {
    const rng = new Rng(8);
    const g2 = spin(rng);
    const g3 = rerollRow(rng, g2, 0);
    for (let i = 3; i < 9; i++) expect(g3[i]).toBe(g2[i]);
    const g4 = nudgeColumn(rng, g2, 1);
    expect(g4[4]).toBe(g2[1]);
    expect(g4[7]).toBe(g2[4]);
    for (const i of [0, 2, 3, 5, 6, 8]) expect(g4[i]).toBe(g2[i]);
  });

  it('8 條連線', () => expect(LINES).toHaveLength(8));

  it('只有連線才出兵：沒有英雄格的連線每條出 1 名小兵，並給銀兩', () => {
    const grid: Grid = Array(9).fill(T('bu'));
    const out = evaluate(grid);
    expect(out.lines).toHaveLength(8);
    expect(out.soldiers).toHaveLength(8);
    expect(out.heroes).toHaveLength(0);
    expect(out.silver).toBe(8 * C.slot.lineSilver);
    // 散落的兵符不出兵
    expect(evaluate([T('bu'), T('ma'), T('bu'), E, E, E, E, E, E]).soldiers).toHaveLength(0);
  });

  it('連線上有英雄格就只召喚英雄；英雄格不在連線上不召喚；兩條線共用一格只算一次', () => {
    const a = evaluate([H('wusong'), T('bu'), W, E, E, E, E, E, E]);
    expect(a.heroes).toEqual(['wusong']);
    expect(a.soldiers).toHaveLength(0);
    expect(evaluate([H('wusong'), T('ma'), T('bu'), E, E, E, E, E, E]).heroes).toHaveLength(0);
    // 武松在左上角，同時在第 1 橫列與第 1 直行
    const c = evaluate([H('wusong'), T('bu'), T('bu'), T('bu'), E, E, T('bu'), E, E]);
    expect(c.lines).toHaveLength(2);
    expect(c.heroes).toEqual(['wusong']);
    // 英雄格算陣營：馬軍英雄配步軍兵符不成線
    expect(evaluate([H('linchong'), T('bu'), T('bu'), E, E, E, E, E, E]).lines).toHaveLength(0);
  });

  it('帥旗可代替任何陣營；三個帥旗是任意陣營', () => {
    expect(evaluate([T('ma'), W, T('ma'), E, E, E, E, E, E]).lines).toEqual([{ cells: [0, 1, 2], faction: 'ma', heroes: [] }]);
    expect(evaluate([W, W, W, E, E, E, E, E, E]).lines[0].faction).toBeNull();
    expect(evaluate([W, W, W, E, E, E, E, E, E]).soldiers).toEqual([null]);
  });

  it('不同陣營不算連線；銀兩格與兵書格計入', () => {
    const grid: Grid = [T('ma'), T('bu'), T('jun'), { kind: 'silver' }, { kind: 'book', bookId: 'haste' }, E, E, E, E];
    const out = evaluate(grid);
    expect(out.lines).toHaveLength(0);
    expect(out.silver).toBe(1);
    expect(out.books).toEqual(['haste']);
  });

  it('保底 forceLine 一定連到已解鎖的英雄格', () => {
    const grid: Grid = Array(9).fill(E);
    for (let seed = 1; seed < 30; seed++) {
      const out = evaluate(forceLine(new Rng(seed), grid, INITIAL_HEROES));
      expect(out.heroes.length).toBeGreaterThan(0);
      for (const id of out.heroes) expect(INITIAL_HEROES).toContain(id);
    }
  });

  it('轉輪不會出現落空格', () => {
    const rng = new Rng(77);
    for (let k = 0; k < 200; k++) expect(spin(rng).some((c) => c.kind === 'empty')).toBe(false);
  });

  it('連線武將只從已解鎖、同陣營的好漢抽', () => {
    const rng = new Rng(3);
    for (let i = 0; i < 100; i++) {
      const id = rollGeneral(rng, INITIAL_HEROES, 'shui');
      expect(INITIAL_HEROES).toContain(id);
      expect(HERO_BY_ID[id].faction).toBe('shui');
    }
  });
});

describe('武將與升星', () => {
  it('1／2／4 張對應 ★／★★／★★★', () => {
    expect([1, 2, 3, 4].map(starOf)).toEqual([1, 2, 2, 3]);
    expect(nextStarCopies(1)).toBe(2);
    expect(nextStarCopies(3)).toBe(4);
    expect(nextStarCopies(4)).toBeNull();
  });

  it('重複召喚吸收張數', () => {
    const a = new Army();
    expect(a.absorb('linchong')).toBe(1);
    expect(a.absorb('linchong')).toBe(2);
    expect(a.list()).toEqual([{ heroId: 'linchong', copies: 2 }]);
  });
});

describe('戰鬥', () => {
  const setup = (generals: BattleSetup['generals'], extra = {}) => ({
    generals,
    spawns: [{ enemy: 'wolf', count: 3, delay: 0, gap: 1 }],
    scale: 1,
    buffs: emptyBuffs(),
    gateHp: 20,
    weaknessRevealed: false,
    ...extra,
  });
  const dmg = (b: Battle, e: unknown) => (b as unknown as { heroDamage: (h: unknown, e: unknown) => { dmg: number } }).heroDamage(b.heroes[0], e).dmg;

  it('沒有兵將＝全軍覆沒：扣 wipePenalty 點城防（敵兵不衝寨門）', () => {
    const b = new Battle(setup([]), new Rng(1));
    b.runToEnd();
    expect(b.wiped).toBe(true);
    expect(b.gateHp).toBe(20 - C.wipePenalty);
  });

  it.each(['huarong', 'luzhishen'])('%s 與敵兵分列，前排陣亡後仍會交手', heroId => {
    const b = new Battle(setup([{ heroId, copies: 1 }], {
      scale: 20, spawns: [{ enemy: 'wolf', count: 2, delay: 0, gap: 0 }],
    }), new Rng(2));
    while (b.enemies.length < 2 && b.time < 5) b.step();
    const hero = b.heroes[0];
    hero.y = hero.homeY = 5;
    const [front, back] = b.enemies;
    front.y = 95;
    back.y = 80;
    front.x = back.x - 12;
    front.alive = false;
    while (!b.done && b.time < 35 && (hero.lastAttack < 0 || back.lastAttack < 0)) b.step();
    expect(hero.lastAttack).toBeGreaterThan(0);
    expect(back.lastAttack).toBeGreaterThan(0);
  });

  it('夜襲命中另一橫列的後排，武將站位維持在前線內', () => {
    const b = new Battle(setup([{ heroId: 'zhangheng', copies: 4 }], { manualUlt: true }), new Rng(4));
    while (!b.enemies.length && b.time < 5) b.step();
    const hero = b.heroes[0], target = b.enemies[0];
    target.y = hero.y > 50 ? 5 : 95;
    const { x, y } = hero;
    const hp = target.hp;
    expect(b.castUltManual('zhangheng')).toBe(true);
    expect(target.hp).toBeLessThan(hp);
    expect(hero).toMatchObject({ x, y });
    expect(b.drainEvents()).toContainEqual(expect.objectContaining({
      t: 'ult', raidPoint: { x: target.x - 2, y: target.y },
    }));
  });

  it.each(['wolf', 'tiger'])('超時會保留尚未出場的魔王狀態 %s', enemy => {
    const b = new Battle(setup([{ heroId: 'huarong', copies: 1 }], {
      spawns: [{ enemy, count: 1, delay: 200, gap: 1 }],
    }), new Rng(2));
    b.runToEnd();
    expect(b.timedOut).toBe(true);
    expect(b.bossRemaining).toBe(enemy === 'tiger');
  });

  it('自由混戰：近戰斜衝向最近的敵人，靠近就出手', () => {
    const b = new Battle(setup([{ heroId: 'wusong', copies: 1, x: 20, y: 85 }], {
      spawns: [{ enemy: 'wolf', count: 1, delay: 0, gap: 1 }],
    }), new Rng(7));
    while (!b.enemies.length && b.time < 5) b.step();
    const h = b.heroes[0], e = b.enemies[0];
    e.y = 20; e.x = 60; e.stunUntil = 999;
    const start = { x: h.x, y: h.y };
    while (h.lastAttack < 0 && b.time < 8) b.step();
    expect(h.lastAttack).toBeGreaterThan(0);
    // 同時往前、往上移動（斜線），而不是先換路再前進
    expect(h.x).toBeGreaterThan(start.x + 10);
    expect(h.y).toBeLessThan(start.y - 30);
  });

  it('滿編預設近戰在前、遠程在後，上下散開；手動可集中', () => {
    const b = new Battle(setup([], {generalCap:3, soldierCap:3}), new Rng(7));
    b.summonSoldier('ma');
    b.summonGeneral('wusong',1);
    b.summonSoldier('bu');
    b.summonGeneral('huarong',1);
    b.summonGeneral('likui',1);
    b.summonSoldier('shui');
    const wusong = b.heroes.find(h => h.heroId === 'wusong')!, huarong = b.heroes.find(h => h.heroId === 'huarong')!;
    expect(wusong.homeX).toBeGreaterThan(huarong.homeX);
    expect(new Set(b.heroes.map(h => Math.round(h.homeY))).size).toBeGreaterThan(2);
    for (const h of b.heroes) b.moveUnit(h.uid, 24, 50);
    expect(b.heroes.every(h => h.homeY === 50)).toBe(true);
  });

  it('上中下來敵都會衝向唯一的我軍並一起接戰', () => {
    const b = new Battle(setup([{heroId:'wusong', copies:1, x:35, y:50}], {
      spawns:[{enemy:'shield',count:3,delay:0,gap:0}],
    }), new Rng(5));
    while (b.enemies.length < 3 && b.time < 5) b.step();
    b.enemies.forEach((e, i) => { e.x = 50; e.y = [15, 50, 85][i]; });
    b.heroes[0].hp = 99999;
    const until = b.time + 4;
    while (b.time < until && !b.done) b.step();
    expect(b.enemies.every(e => e.lastAttack > 0)).toBe(true);
    // 圍上來的敵兵互相讓開，不會疊在同一點
    const ys = b.enemies.map(e => e.y).sort((a, c) => a - c);
    expect(Math.min(ys[1] - ys[0], ys[2] - ys[1])).toBeGreaterThan(5);
  });

  it('頭目身形大，上中下的我軍都能原地接戰', () => {
    const b = new Battle(setup(['wusong','likui','linchong'].map((heroId,i) =>
      ({heroId, copies:1,x:35,y:20+30*i})), {scale:10,spawns:[{enemy:'tiger',count:1,delay:0,gap:1}]}),new Rng(8));
    while (!b.enemies.length && b.time < 5) b.step();
    b.enemies[0].x = 35 + C.battle.meleeGap;
    for (const h of b.heroes) h.cd = 0;
    b.step();
    expect(b.heroes.every(h => h.lastAttack > 0)).toBe(true);
  });

  it('敵兵成群湧入：時間相近的小兵從同一個高度一起出場', () => {
    const b = new Battle(setup([{ heroId: 'huarong', copies: 1 }], {
      spawns: [{ enemy: 'wolf', count: 6, delay: 0, gap: 0.8 }],
    }), new Rng(3));
    const q = b['queue'] as { at: number; y?: number }[];
    expect(q).toHaveLength(6);
    const first = q.slice(0, 3), second = q.slice(3);
    expect(first[2].at - first[0].at).toBeLessThan(1);
    const spread = (g: { y?: number }[]) => Math.max(...g.map(x => x.y!)) - Math.min(...g.map(x => x.y!));
    expect(spread(first)).toBeLessThan(35);
    expect(second[0].at).toBeGreaterThan(first[0].at);
  });

  it('清場模式下，晚到的小兵不被魔王擋在佇列後方', () => {
    const b = new Battle(setup([{ heroId: 'wusong', copies: 1 }], {
      bossAfterClearSeconds: 0.65,
      spawns: [{ enemy: 'tiger', count: 1, delay: 0, gap: 1 }, { enemy: 'wolf', count: 1, delay: 0.2, gap: 1 }],
    }), new Rng(3));
    while (b.time < 2) b.step();
    expect(b.enemies.map(e => e.def.id)).toEqual(['wolf']);
  });

  it('分階段出兵：小兵存活時頭目等待，清場後保留轉場時間', () => {
    const b = new Battle(setup([{ heroId: 'wusong', copies: 1 }], {
      bossAfterClearSeconds: 0.65,
      spawns: [{ enemy: 'wolf', count: 1, delay: 0, gap: 1 }, { enemy: 'tiger', count: 1, delay: 0, gap: 1 }],
    }), new Rng(3));
    while (b.time < 2) b.step();
    expect(b.enemies).toHaveLength(1);
    b.enemies[0].alive = false;
    const cleared = b.time;
    while (b.time < cleared + 0.6) b.step();
    expect(b.done).toBe(false);
    expect(b.enemies).toHaveLength(1);
    while (b.time < cleared + 0.8) b.step();
    expect(b.enemies[1]?.def.id).toBe('tiger');
  });

  it('武松和三名步兵圍攻猛虎，四人都能持續出手', () => {
    const b = new Battle(setup([{ heroId: 'wusong', copies: 1, x: 35, y: 80 }], {
      soldiers: [28, 21, 14].map(x => ({ faction: 'bu', x, y: 80 })),
      spawns: [{ enemy: 'tiger', count: 1, delay: 0, gap: 1 }],
      bossScale: 1,
      buffs: { ...emptyBuffs(), armor: true },
    }), new Rng(8));
    while (!b.done && b.time < 14 && b.heroes.some(h => h.hits < 2)) b.step();
    expect(b.heroes).toHaveLength(4);
    expect(b.heroes.every(h => h.hits >= 2)).toBe(true);
    expect(b.heroes[0].alive).toBe(true);
    expect(b.enemies[0].alive).toBe(true);
  });

  it('隱形前線：同一橫帶內維持敵我間距', () => {
    for (const seed of [1, 2, 3]) {
      const b = new Battle(setup([{ heroId: 'luzhishen', copies: 1 }, { heroId: 'huarong', copies: 1 }, { heroId: 'wusong', copies: 1 }]), new Rng(seed));
      while (!b.done) {
        b.step();
        const hs = b.heroes.filter((h) => h.alive), es = b.enemies.filter((e) => e.alive);
        if (!hs.length || !es.length) continue;
        for (const h of hs) for (const e of es) {
          if (Math.abs(h.y - e.y) <= C.battle.band || e.boss) expect(e.x - h.x).toBeGreaterThanOrEqual(C.battle.frontGap - 1e-8);
        }
      }
    }
  });

  it('敵兵不衝寨門：只追我方部隊打，不會走到寨門', () => {
    const b = new Battle(setup([{ heroId: 'luzhishen', copies: 4 }]), new Rng(1));
    let minX = Infinity;
    while (!b.done) { b.step(); for (const e of b.enemies) if (e.alive) minX = Math.min(minX, e.x); }
    expect(b.wiped).toBe(false);
    expect(b.gateHp).toBe(20);
    expect(minX).toBeGreaterThan(C.battle.gateX + 1);
  });

  it('好漢詳細卡的數值和戰場上實際一樣', () => {
    for (const copies of [1, 2, 4]) {
      const b = new Battle(setup([{ heroId: 'linchong', copies }]), new Rng(1));
      const u = b.heroes[0];
      const s = heroStats('linchong', starOf(copies));
      expect(s.atk).toBeCloseTo(u.atk);
      expect(s.hp).toBeCloseTo(u.maxHp);
      expect(s.range).toBe(u.range);
    }
  });

  it('武將可以守住少量山狼', () => {
    const b = new Battle(setup([{ heroId: 'luzhishen', copies: 1 }]), new Rng(1));
    b.runToEnd();
    expect(b.gateHp).toBe(20);
    expect(b.done).toBe(true);
  });

  it('戰鬥中召喚的小兵也能守住', () => {
    const b = new Battle(setup([]), new Rng(1));
    for (let i = 0; i < 4; i++) b.summonSoldier('bu');
    b.runToEnd();
    expect(b.gateHp).toBe(20);
  });

  it('同一武將再召喚就在場上升星補血', () => {
    const b = new Battle(setup([{ heroId: 'linchong', copies: 1 }]), new Rng(1));
    const u = b.heroes[0];
    u.hp = 1;
    b.summonGeneral('linchong', 2);
    expect(b.heroes.filter((h) => h.heroId === 'linchong')).toHaveLength(1);
    expect(u.star).toBe(2);
    expect(u.hp).toBe(u.maxHp);
  });

  it('場上單位（武將＋小兵）有上限', () => {
    const b = new Battle(setup([{ heroId: 'wusong', copies: 1 }]), new Rng(1));
    for (let i = 0; i < 40; i++) b.summonSoldier('jun');
    expect(b.aliveCount).toBe(C.army.fieldCap);
  });

  it('安道全會治療血量最低的單位', () => {
    const b = new Battle(setup([{ heroId: 'andaoquan', copies: 1 }, { heroId: 'wusong', copies: 1 }], { spawns: [{ enemy: 'wolf', count: 1, delay: 60, gap: 1 }] }), new Rng(1));
    const ws = b.heroes.find((h) => h.heroId === 'wusong')!;
    ws.hp = ws.maxHp * 0.2;
    for (let i = 0; i < 30 * 5; i++) b.step();
    expect(ws.hp).toBeGreaterThan(ws.maxHp * 0.45);
  });

  it('陣營羈絆：同陣營不同武將 2／3／4 位啟動', () => {
    const one = new Battle(setup([{ heroId: 'linchong', copies: 1 }]), new Rng(1));
    const two = new Battle(setup([{ heroId: 'linchong', copies: 1 }, { heroId: 'qinming', copies: 1 }]), new Rng(1));
    expect(one.synergyCount('ma')).toBe(1);
    expect(one.synergy('ma')).toBe(0);
    expect(two.synergyCount('ma')).toBe(2);
    expect(two.synergy('ma')).toBeCloseTo(C.synergy.values.ma[0]);
    const wolf = { def: { tags: [], armor: 0 }, boss: null };
    expect(dmg(two, wolf) / dmg(one, wolf)).toBeCloseTo(1 + C.synergy.values.ma[0]);
  });

  it('敵人溜到身後：好漢會回頭追打（最多追到崗位後方 chaseBack 格）', () => {
    const b = new Battle(setup([{ heroId: 'wusong', copies: 1 }], { spawns: [{ enemy: 'boar', count: 1, delay: 0, gap: 1 }] }), new Rng(1));
    const h = b.heroes[0];
    h.x = h.homeX = 40;
    while (!b.enemies.length) b.step();
    const e = b.enemies[0];
    e.x = 34.5; e.y = h.y; // 已經走過武松身後（超過正面的 3 格容許）
    for (let i = 0; i < 30 * 3 && e.alive; i++) b.step();
    expect(e.hp < e.maxHp || !e.alive).toBe(true);
    expect(h.x).toBeGreaterThanOrEqual(40 - C.battle.chaseBack - 0.01);
  });

  it('審判波＝軍團波：單兵數值照 scaleMult 調弱', () => {
    const atkOf = (judgment: boolean) => {
      const b = new Battle(setup([], { judgment }), new Rng(1));
      while (!b.enemies.length) b.step();
      return b.enemies[0].maxHp;
    };
    expect(atkOf(true)).toBeCloseTo(atkOf(false) * C.judgment.scaleMult);
  });

  it('魔王弱點揭露後，弱點陣營傷害 +30%', () => {
    const boss = { def: { tags: ['boss'], armor: 0 }, boss: { weakness: 'bu' } } as never;
    const mk = (rev: boolean) => new Battle(setup([{ heroId: 'luzhishen', copies: 1 }], { weaknessRevealed: rev }), new Rng(1));
    expect(dmg(mk(true), boss)).toBeCloseTo(dmg(mk(false), boss) * 1.3);
  });
});

describe('一卷流程', () => {
  const answerAll = (run: Run) => {
    if (run.tianshuOffers.length) run.chooseTianshu(run.tianshuOffers[0]);
    while (run.currentQuestion) run.answer(run.currentQuestion.answer);
  };

  it('石碣前五轉按標價扣款，換波後回到 8 兩',()=>{
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(11));
    answerAll(run);
    const battle=run.finishQuiz();
    run.silver=100;
    for(const cost of [8,11,14,17,20]){
      const before=run.silver;
      expect(run.spinCost).toBe(cost);
      run.doSpin();
      expect(before-run.silver).toBe(cost);
      run.collect();
      if(run.tianshuOffers.length)run.chooseTianshu(run.tianshuOffers.find(id=>!['jieyong','xushi','lianhuan'].includes(id))!);
      for(const id of run.pendingBranch)run.chooseBranch(id,false);
    }
    expect(run.emergencyCost).toBe(23+C.emergency.surcharge);
    run.startBattle();
    battle.runToEnd();
    run.endBattle();
    expect(run.wave).toBe(1);
    expect(run.spinCost).toBe(8);
  });

  it('答題賺錢 → 布陣花錢拉霸 → 按繼續開戰 → 下一波', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(11));
    expect(run.phase).toBe('quiz');
    answerAll(run);
    expect(run.silver).toBeGreaterThanOrEqual(C.economy.basePerWave + 5 * 8);
    const b = run.finishQuiz();
    expect(run.phase).toBe('prep');
    const costs: number[] = [];
    while (run.canSpin) { costs.push(run.spinCost); run.doSpin(); run.collect(); if (run.tianshuOffers.length) run.chooseTianshu(run.tianshuOffers.find((id) => id !== 'jieyong' && id !== 'xushi') ?? run.tianshuOffers[0]); }
    expect(costs[1] - costs[0]).toBe(C.economy.spinCostStep);
    expect(run.silver).toBeLessThan(run.spinCost);
    expect(b.heroes.length).toBeGreaterThan(0);
    expect(b.time).toBe(0); // 布陣時戰鬥不會開始
    for (const id of run.pendingBranch) run.chooseBranch(id, false);
    run.startBattle();
    expect(run.phase).toBe('battle');
    expect(run.canSpin).toBe(false);
    b.runToEnd();
    run.endBattle();
    expect(['quiz', 'lost']).toContain(run.phase);
    if (run.phase === 'quiz') expect(run.wave).toBe(1);
  });

  it('練兵：花銀兩讓該陣營小兵變強，場上的也跟著強，滿級就不能再升', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(21));
    answerAll(run);
    expect(() => run.upgradeBarracks('bu')).toThrow(); // 答題時不能練兵
    const b = run.finishQuiz();
    const old = b.summonSoldier('bu')!;
    run.silver = 100;
    run.upgradeBarracks('bu');
    expect(run.silver).toBe(100 - C.barracks.prices[0]);
    expect(old.atk).toBeCloseTo(C.soldiers.bu.atk * (1 + C.barracks.perLv));
    expect(old.maxHp).toBeCloseTo(C.soldiers.bu.hp * (1 + C.barracks.perLv));
    run.upgradeBarracks('bu');
    const fresh = b.summonSoldier('bu')!;
    expect(fresh.atk).toBeCloseTo(C.soldiers.bu.atk * (1 + 2 * C.barracks.perLv));
    expect(old.atk).toBeCloseTo(fresh.atk);
    const ma = b.summonSoldier('ma')!;
    expect(ma.atk).toBe(C.soldiers.ma.atk); // 別的陣營不受影響
    run.upgradeBarracks('bu');
    expect(run.drillPrice('bu')).toBeNull();
    expect(() => run.upgradeBarracks('bu')).toThrow();
    run.silver = 0;
    expect(() => run.upgradeBarracks('ma')).toThrow();
  });

  it('修復量超過全滅損失，仍不發守城獎金', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(31));
    run.gate = 10;
    answerAll(run);
    const b = run.finishQuiz();
    b.repairGate(10);
    for (const h of b.heroes) h.alive = false;
    b.runToEnd();
    run.endBattle();
    expect(run.log[0]).toMatchObject({ gateLost: 7, gateRepaired: 10, wiped: true });
    expect(run.waveReward?.gate).toBe(0);
  });

  it('每波結算：寨門無損給守城獎金，擊倒敵兵給戰功', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(31));
    answerAll(run);
    const b = run.finishQuiz();
    for (const id of run.pendingBranch) run.chooseBranch(id, false);
    run.startBattle();
    // 直接把敵兵全部清掉：模擬一場寨門無損、擊倒 5 名的戰鬥
    b.done = true;
    b.slain = 9;
    b.slainElite = 1;
    const silver = run.silver;
    run.endBattle();
    const R = C.waveReward;
    expect(run.waveReward).toEqual({ gate: R.flawless, merit: Math.floor(9 / R.killsPerSilver) + R.elite, slain: 9, elite: 1, interest: 0 });
    expect(run.silver).toBe(silver + R.flawless + Math.floor(9 / R.killsPerSilver) + R.elite + C.economy.basePerWave);
  });

  it('戰鬥中擊倒的一般敵兵與精英會分開計數', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(32));
    answerAll(run);
    const b = run.finishQuiz();
    while (run.canSpin) { run.doSpin(); run.collect(); if (run.tianshuOffers.length) run.chooseTianshu(run.tianshuOffers[0]); }
    // 保證場上有一位武將（不靠拉霸運氣）
    run.grid = [T('bu'), H('luzhishen'), T('bu'), E, E, E, E, E, E];
    run.collected = false;
    run.collect();
    while (run.needsMerge) { const ids = run.army.list().map((g) => g.heroId).filter((id) => id !== 'luzhishen'); run.mergeGeneral(ids[0], 'luzhishen'); }
    for (const id of run.pendingBranch) run.chooseBranch(id, false);
    run.startBattle();
    b.runToEnd();
    expect(b.slain + b.slainElite).toBeGreaterThan(0);
  });

  it('用過的兵書記在本波清單，下一波清空', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(41));
    answerAll(run);
    const b = run.finishQuiz();
    run.books.push('haste', 'slow');
    run.useBook('haste');
    run.useBook('slow');
    expect(run.usedBooks.map((u) => u.id)).toEqual(['haste', 'slow']);
    expect(run.usedBooks[0].note).toContain('20%');
    for (const id of run.pendingBranch) run.chooseBranch(id, false);
    run.startBattle();
    b.runToEnd();
    run.endBattle();
    if (run.phase === 'quiz') expect(run.usedBooks).toEqual([]);
  });

  it('連線召喚的武將會留到下一波並自動出陣', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(14));
    answerAll(run);
    run.finishQuiz();
    run.doSpin();
    run.grid = [T('ma'), H('linchong'), T('ma'), E, E, E, E, E, E];
    run.collect();
    expect(run.lastSummons).toHaveLength(1);
    const id = run.lastSummons[0].heroId;
    expect(HERO_BY_ID[id].faction).toBe('ma');
    expect(run.army.has(id)).toBe(true);
    run.battle!.runToEnd();
    run.endBattle();
    if (run.phase !== 'quiz') return;
    answerAll(run);
    const b2 = run.finishQuiz();
    expect(b2.heroes.some((h) => h.heroId === id)).toBe(true);
  });

  it('保底：連續沒出武將後下一轉必定連線', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(5));
    answerAll(run);
    run.finishQuiz();
    run.silver = 2000;
    let maxDry = 0;
    while (run.canSpin) {
      run.doSpin();
      const out = run.collect();
      if (run.pityUsed) expect(out.heroes.length).toBeGreaterThan(0);
      maxDry = Math.max(maxDry, run.dryStreak);
    }
    expect(maxDry).toBeLessThanOrEqual(C.slot.pityAfter);
  });

  it('審判波：敵兵加量，守住給獎勵', () => {
    // 只驗獎勵邏輯：敵兵強度調低（正式強度由平衡模擬把關），確定守得住
    const run = new Run({ ...VOLUMES[0], scale: 2 }, makeQuestions(60), [...INITIAL_HEROES], new Rng(7));
    run.wave = C.judgment.wave;
    run.gate = 999;
    for (const id of ['luzhishen', 'wusong', 'linchong', 'huarong']) for (let i = 0; i < 4; i++) run.army.absorb(id);
    answerAll(run);
    const b = run.finishQuiz();
    expect(b.enemiesLeft).toBeGreaterThanOrEqual(10); // 審判波＝軍團波
    const before = { ...run.tokens, silver: run.silver };
    b.runToEnd();
    expect(b.wiped).toBe(false);
    run.endBattle();
    expect(run.judgmentReward).not.toBeNull();
    expect(run.tokens.reroll).toBe(before.reroll + C.judgment.reward.reroll);
    expect(run.silver).toBeGreaterThanOrEqual(before.silver + C.judgment.reward.silver);
  });

  it('魔王波全軍覆沒＝失守（城防還有也一樣），要打倒魔王才過關', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(3));
    run.wave = VOLUMES[0].waves.length - 1;
    run.gate = 999;
    answerAll(run);
    const b = run.finishQuiz();
    for (const h of b.heroes) h.alive = false; // 直接讓我方全滅
    b.runToEnd();
    expect(b.wiped).toBe(true);
    run.endBattle();
    expect(run.gate).toBeGreaterThan(0);
    expect(run.phase).toBe('lost');
  });

  it('沒花完的銀兩留到下一波，下一波拉霸價格重置', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(16));
    answerAll(run);
    const b = run.finishQuiz();
    run.doSpin();
    run.collect();
    const left = run.silver;
    for (let i = 0; i < 4; i++) b.summonSoldier('bu');
    run.startBattle();
    b.runToEnd();
    run.endBattle();
    if (run.phase !== 'quiz') return;
    const wr = run.waveReward!;
    expect(run.silver).toBe(left + C.economy.basePerWave + wr.gate + wr.merit + wr.interest);
    expect(run.spinCost).toBe(C.economy.spinCost);
  });

  it('布陣：可拖曳單位，位置限制在範圍內，武將下一波站回原位', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(21));
    answerAll(run);
    const b = run.finishQuiz();
    run.doSpin();
    run.grid = [T('bu'), H('luzhishen'), T('bu'), E, E, E, E, E, E];
    run.collect();
    const g = b.heroes.find((h) => h.heroId)!;
    run.moveUnit(g.uid, 999, -50);
    expect(g.x).toBe(C.battle.placeMaxX);
    expect(g.y).toBe(0);
    run.moveUnit(g.uid, 20, 60);
    expect([g.homeX, g.homeY]).toEqual([20, 60]);
    run.startBattle();
    expect(() => run.moveUnit(g.uid, 30, 30)).toThrow();
    b.runToEnd();
    run.endBattle();
    if (run.phase !== 'quiz') return;
    answerAll(run);
    const b2 = run.finishQuiz();
    const g2 = b2.heroes.find((h) => h.heroId === g.heroId)!;
    expect([g2.x, g2.y]).toEqual([20, 60]);
  });

  it('敵人進入交戰線後，後排武將會主動上前攻擊', () => {
    const b = new Battle({ generals: [{ heroId: 'wusong', copies: 1, x: 8, y: 50 }], spawns: [{ enemy: 'boar', count: 1, delay: 0, gap: 1 }], scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false }, new Rng(1));
    const ws = b.heroes[0];
    for (let i = 0; i < 30 * 12 && !b.done; i++) b.step();
    expect(ws.x).toBeGreaterThan(30);
    expect(ws.hits).toBeGreaterThan(0);
  });

  it('遠程敵人停在射程外放箭時，兵將也會主動出擊', () => {
    const b = new Battle({ generals: [{ heroId: 'wusong', copies: 1, x: 20, y: 50 }], spawns: [{ enemy: 'archer', count: 1, delay: 0, gap: 1 }], scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false }, new Rng(1));
    const ws = b.heroes[0];
    for (let i = 0; i < 30 * 15 && !b.done; i++) b.step();
    expect(b.enemies.every((e) => !e.alive)).toBe(true);
    expect(ws.hits).toBeGreaterThan(0);
  });

  it('沒有敵人時單位守在崗位不亂跑', () => {
    const b = new Battle({ generals: [{ heroId: 'wusong', copies: 1, x: 15, y: 50 }], spawns: [{ enemy: 'wolf', count: 1, delay: 30, gap: 1 }], scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false }, new Rng(1));
    for (let i = 0; i < 60; i++) b.step();
    expect(b.heroes[0].x).toBe(15);
  });

  it('連對 3 題直接得到重轉令；超時算錯', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(12));
    run.answer(null);
    expect(run.wrongIds).toHaveLength(1);
    for (const q of run.questions.slice(1)) run.answer(q.answer);
    expect(run.tokens.reroll).toBe(1);
    run.finishQuiz();
  });

  it('微移：每波 1 次，轉完出兵前才能用，下一波重置', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(31));
    answerAll(run);
    run.finishQuiz();
    expect(() => run.nudge(0)).toThrow();
    run.doSpin();
    run.nudge(0);
    expect(() => run.nudge(1)).toThrow();
    run.collect();
    run.startBattle();
    run.battle!.runToEnd();
    run.endBattle();
    if (run.phase === 'quiz') expect(run.nudgesLeft).toBe(C.slot.nudgesPerWave);
  });

  it('武將與小兵各佔自己的名額，小兵滿員仍可召喚武將', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(32));
    answerAll(run);
    const b = run.finishQuiz();
    run.doSpin();
    run.grid = Array(9).fill(T('bu'));
    const before = run.silver;
    run.collect();
    expect(b.soldierCount).toBe(C.army.soldierCap);
    expect(run.overflowTroops).toBe(8 - C.army.soldierCap);
    expect(run.silver - before).toBe(8 * C.slot.lineSilver + (8 - C.army.soldierCap) * C.slot.overflowSilver);
    const soldiers = b.heroes.map(h => h.uid);
    run.silver += 100;
    run.doSpin();
    run.grid = [H('wusong'), T('bu'), T('bu'), E, E, E, E, E, E];
    run.collect();
    expect(b.generalCount).toBe(1);
    expect(b.soldierCount).toBe(C.army.soldierCap);
    expect(b.heroes.filter(h => !h.heroId).map(h => h.uid)).toEqual(soldiers);
  });

  it('武將超過上限要選一位被吸收，張數轉給另一位', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(33));
    answerAll(run);
    const b = run.finishQuiz();
    const ids = ['luzhishen', 'shixiu', 'linchong', 'suochao'];
    for (const id of ids) { run.army.absorb(id); b.summonGeneral(id, 1); }
    expect(run.needsMerge).toBe(true);
    expect(run.canSpin).toBe(false);
    expect(() => run.startBattle()).toThrow();
    run.mergeGeneral('shixiu', 'luzhishen');
    expect(run.needsMerge).toBe(false);
    expect(run.army.copies.get('luzhishen')).toBe(2);
    expect(b.heroes.some((h) => h.heroId === 'shixiu')).toBe(false);
    expect(b.heroes.find((h) => h.heroId === 'luzhishen')!.star).toBe(2);
    // 升到 ★★ 要先選招式才能開戰
    expect(run.pendingBranch).toEqual(['luzhishen']);
    expect(() => run.startBattle()).toThrow();
    run.chooseBranch('luzhishen', true);
    expect(run.skillOf('luzhishen').name).toBe('拳打鎮關西');
    expect(b.skillOf('luzhishen').mech).toBe('threePunches');
    run.startBattle();
  });

  it('典故招式：吳用改學智取生辰綱，每波多 6 兩', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(35));
    run.gate = 999;
    run.army.absorb('wuyong'); run.army.absorb('wuyong');
    run.chooseBranch('wuyong', true);
    answerAll(run);
    run.finishQuiz();
    run.startBattle();
    run.battle!.runToEnd();
    const before = run.silver;
    run.endBattle();
    // 基本收入另計；這裡只確認至少多了 6 兩
    expect(run.silver - before).toBeGreaterThanOrEqual(6);
  });

  it('聚義來歷：二龍山 2 位讓全隊受傷減少；七星聚義加銀兩', () => {
    const mk = (generals: { heroId: string; copies: number }[]) => new Battle({ generals, spawns: [], scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false }, new Rng(1));
    const one = mk([{ heroId: 'wusong', copies: 1 }]);
    const two = mk([{ heroId: 'wusong', copies: 1 }, { heroId: 'yangzhi', copies: 1 }]);
    const erlong = BONDS.find((b) => b.id === 'erlong')!;
    expect(one.bondCount(erlong)).toBe(1);
    expect(two.bondCount(erlong)).toBe(2);
    expect(bondValue(erlong, 2)).toBeCloseTo(0.08);
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(36));
    expect(run.bondSilver).toBe(0);
    run.army.absorb('ruanxiaoer'); run.army.absorb('ruanxiaowu');
    expect(run.bondSilver).toBe(4);
    run.army.absorb('ruanxiaoqi');
    expect(run.bondSilver).toBe(10);
  });

  it('聚義來歷：阮氏三雄、及時雨・智多星，結算時記錄啟動的組別', () => {
    const ruanshi = BONDS.find((b) => b.id === 'ruanshi')!, jishiyu = BONDS.find((b) => b.id === 'jishiyu')!;
    expect(bondValue(ruanshi, 3)).toBeCloseTo(0.3);
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(36));
    expect(run.bondReroll).toBe(0);
    run.army.absorb('songjiang');
    run.army.absorb('wuyong');
    expect(run.bondReroll).toBe(1);
    expect(bondValue(jishiyu, 2)).toBe(1);
    // 拉霸結算湊成野豬林：bondUps 記下這一組
    while (run.currentQuestion) run.answer(run.currentQuestion.answer);
    run.finishQuiz();
    run.silver += 50;
    run.army.absorb('linchong');
    run.doSpin();
    run.grid = [{ kind: 'hero', heroId: 'luzhishen', faction: 'bu' }, { kind: 'hero', heroId: 'luzhishen', faction: 'bu' }, { kind: 'hero', heroId: 'luzhishen', faction: 'bu' }, { kind: 'silver' }, { kind: 'silver' }, { kind: 'troop', faction: 'jun' }, { kind: 'troop', faction: 'ma' }, { kind: 'silver' }, { kind: 'troop', faction: 'shui' }];
    run.collect();
    expect(run.bondUps.map((u) => u.bond.id)).toContain('yezhulin');
  });

  it('每位好漢都有典故招式，且效果都是戰鬥程式認得的', () => {
    const known = new Set(HEROES.map((x) => x.skill.mech).concat(['tigerSlayer', 'threePunches', 'auraMa']));
    for (const hero of HEROES) {
      expect(hero.alt.name).not.toBe(hero.skill.name);
      expect(known.has(hero.alt.mech)).toBe(true);
    }
  });

  it('天書：累計轉到第 4 轉跳出三選一，選完才能再轉；節用篇讓拉霸變便宜', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(34));
    answerAll(run);
    run.finishQuiz();
    run.silver = 999;
    expect(run.nextTianshuAt).toBe(C.tianshu.every);
    for (let k = 0; k < C.tianshu.every; k++) {
      expect(run.tianshuOffers).toHaveLength(0);
      run.doSpin();
      run.collect();
      if (run.cascadeReady) { run.cascade(); run.collect(); }
    }
    expect(run.tianshuOffers).toHaveLength(C.tianshu.offers);
    expect(run.canSpin).toBe(false);
    expect(() => run.startBattle()).toThrow();
    expect(run.nextTianshuAt).toBe(C.tianshu.every * 2);
    run.tianshuOffers = ['jieyong', 'juyi', 'jintang'];
    const before = run.spinCost;
    run.chooseTianshu('jieyong');
    expect(run.canSpin).toBe(true);
    expect(run.spinCost).toBe(before - 2);
  });

  it('天書重抽：答對加考題換三本新的，答錯不換；每次三選一限 1 次', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(35));
    run.tianshuOffers = ['jieyong', 'juyi', 'jintang'];
    const q = run.startTianshuReroll();
    expect(run.answerTianshuReroll(q.answer)).toBe(true);
    expect(run.tianshuOffers).toHaveLength(C.tianshu.offers);
    expect(run.tianshuOffers.some((id) => ['jieyong', 'juyi', 'jintang'].includes(id))).toBe(false);
    expect(() => run.startTianshuReroll()).toThrow();
    const run2 = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(36));
    run2.tianshuOffers = ['jieyong', 'juyi', 'jintang'];
    const q2 = run2.startTianshuReroll();
    expect(run2.answerTianshuReroll((q2.answer + 1) % 4)).toBe(false);
    expect(run2.tianshuOffers).toEqual(['jieyong', 'juyi', 'jintang']);
  });

  it('答題時不能拉霸', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(15));
    expect(run.canSpin).toBe(false);
    expect(() => run.doSpin()).toThrow();
  });

  it('兵書：修寨令回城防、聚義令讓拉霸回到起價；布陣與戰鬥中修寨令直接補城防', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(13));
    run.gate = 10;
    run.books.push('repair', 'rally', 'repair', 'repair');
    run.useBook('repair');
    expect(run.gate).toBe(13);
    answerAll(run);
    const b = run.finishQuiz();
    run.doSpin();
    run.collect();
    expect(run.spinCost).toBeGreaterThan(C.economy.spinCost);
    run.useBook('rally');
    expect(run.spinCost).toBe(C.economy.spinCost);
    run.useBook('repair');
    expect(b.gateHp).toBe(16);
    run.startBattle();
    run.useBook('repair');
    expect(b.gateHp).toBe(19);
  });
});

describe('規則篇天書', () => {
  const T = (faction: FactionId): Cell => ({ kind: 'troop', faction });
  const S: Cell = { kind: 'silver' };

  it('連環篇：連線格消失，上方的格子往下掉、最上面補新格', () => {
    const g: Grid = [S, S, S, T('bu'), T('bu'), T('bu'), S, S, S];
    const r = dropRefill(new Rng(1), g, [3, 4, 5]);
    expect(r.fresh).toEqual([0, 1, 2]);
    expect(r.grid.slice(3, 6)).toEqual([S, S, S]);
    expect(r.grid.slice(6)).toEqual([S, S, S]);
  });

  it('補陣篇：直行上下同陣營，中間補成一樣', () => {
    const g: Grid = [T('ma'), S, S, S, S, S, T('ma'), S, S];
    const m = mendColumns(g);
    expect(m.mended).toEqual([3]);
    expect(evaluate(m.grid).lines.length).toBe(1);
  });

  it('再起篇：中間一列一定連成一線', () => {
    const g: Grid = Array.from({ length: 9 }, () => S);
    expect(evaluate(fillMiddleRow(new Rng(2), g)).lines.map((l) => l.cells)).toContainEqual([3, 4, 5]);
  });

  it('乾坤篇：2×2 順時針轉 90 度', () => {
    const g = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ kind: 'book', bookId: String(n) }) as Cell);
    const r = rotateBlock(g, 0).map((c) => (c as { bookId: string }).bookId);
    expect(r.slice(0, 2)).toEqual(['3', '0']);
    expect(r.slice(3, 5)).toEqual(['4', '1']);
  });

  it('蓄勢篇：沒連線，下一轉便宜 3 兩；乘勝篇：同陣營連兩轉多 1 名小兵', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(40));
    while (run.currentQuestion) run.answer(run.currentQuestion.answer);
    run.finishQuiz();
    run.silver = 999;
    run.tianshu.push('xushi', 'chengsheng');
    const base = run.spinCost;
    run.doSpin();
    run.grid = Array.from({ length: 9 }, () => S);
    run.collect();
    expect(run.spinCost).toBe(base + C.economy.spinCostStep - C.tianshu.xushiDiscount);
    const line: Grid = [T('bu'), T('bu'), T('bu'), S, S, S, S, S, S];
    run.doSpin();
    expect(run.spinDiscount).toBe(0);
    run.grid = line;
    expect(run.collect().soldiers).toHaveLength(1);
    run.doSpin();
    run.grid = line;
    expect(run.collect().soldiers).toHaveLength(2);
    expect(run.ruleHits).toContain('chengsheng');
  });
});

describe('本波軍心', () => {
  it.each([[0, 0.3], [1, 0.6], [2, 0.8], [3, 1], [4, 1.2], [5, 1.5]])('答對 %i 題時依題數設定攻擊倍率', (correct, mult) => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(17));
    const answerRound = (count: number) => {
      while (run.currentQuestion) run.answer(run.answers.length < count ? run.currentQuestion.answer : null);
    };
    answerRound(correct);
    expect(run.waveCorrect).toBe(correct);
    expect(run.waveAttackMultiplier).toBeCloseTo(mult);
    const battle = run.finishQuiz();
    expect(battle.setup.allyAttackMultiplier).toBeCloseTo(mult);
    run.startBattle();
    battle.done = true;
    run.endBattle();
    answerRound(3);
    expect(run.finishQuiz().setup.allyAttackMultiplier).toBe(1);
  });

  it('武將、開戰後補進的小兵和持續傷害都只套用一次軍心倍率', () => {
    const attacks = (allyAttackMultiplier: number) => {
      const battle = new Battle({
        generals: [{ heroId: 'qinming', copies: 4, x: 35, y: 20 }],
        spawns: [{ enemy: 'wolf', count: 1, delay: 0, gap: 0 }],
        scale: 100, gateHp: 20, weaknessRevealed: false, buffs: emptyBuffs(), manualUlt: true, allyAttackMultiplier,
      }, new Rng(18));
      while (!battle.enemies.length && !battle.done) battle.step();
      const [hero] = battle.heroes, [enemy] = battle.enemies;
      const soldier = battle.summonSoldier('bu', { x: 35, y: 20 })!;
      enemy.x = 35 + C.battle.meleeGap;
      enemy.y = 20;
      enemy.stunUntil = 999;
      hero.cd = soldier.cd = 0;
      battle.step();
      const hit = (fromUid: number) => battle.events.find((ev): ev is Extract<BattleEvent, { t: 'hit' }> => ev.t === 'hit' && ev.fromUid === fromUid)!.dmg;
      const normal = [hit(hero.uid), hit(soldier.uid)];
      battle.drainEvents();
      expect(battle.castUltManual('qinming')).toBe(true);
      hero.cd = soldier.cd = 99;
      while (battle.time < enemy.burn!.next && !battle.events.some(ev => ev.t === 'hit')) battle.step();
      return { hits: [...normal, hit(hero.uid)], hp: [hero.maxHp, soldier.maxHp] };
    };
    const base = attacks(1);
    for (const mult of C.battleReadiness) {
      const result = attacks(mult);
      for (const [i, hit] of base.hits.entries()) expect(result.hits[i]).toBeCloseTo(hit * mult);
      expect(result.hp).toEqual(base.hp);
    }
  });
});

describe('宋代兵種轉職', () => {
  it('滿級後可免費轉職，每卷同兵種一名，陣亡後下一波仍保留職業及練兵加成', () => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(42));
    const answerRemaining = () => {
      while (run.currentQuestion) run.answer(run.currentQuestion.answer);
    };
    answerRemaining();
    const b = run.finishQuiz();
    const soldier = b.summonSoldier('bu', { x: 29, y: 80 })!;
    const other = b.summonSoldier('bu')!;
    expect(() => run.promoteSoldier(soldier.uid, 'shield')).toThrow();
    run.silver = 100;
    for (const _ of C.barracks.prices) run.upgradeBarracks('bu');
    const silver = run.silver, atk = soldier.atk, hp = soldier.maxHp;
    expect(() => run.promoteSoldier(soldier.uid, 'lancer')).toThrow();
    run.promoteSoldier(soldier.uid, 'shield');
    expect(run.silver).toBe(silver);
    expect(() => run.promoteSoldier(other.uid, 'spear')).toThrow();
    run.startBattle();
    soldier.guardHits = 0;
    soldier.alive = false;
    b.done = true;
    run.endBattle();
    answerRemaining();
    const next = run.finishQuiz();
    expect(next.heroes.find(h => h.soldierJob === 'shield')).toMatchObject({ alive: true, homeX: 29, homeY: 80, guardHits: 3, atk, hp });
    expect(run.eligibleSoldiers).toHaveLength(0);
  });

  const duel = (job: SoldierJob, enemy: string, terrain?: BattleSetup['terrain'], distance: number = C.battle.meleeGap) => {
    const b = new Battle({
      generals: [], soldiers: [{ faction: SOLDIER_JOBS[job].faction, x: 32, y: 20, job }],
      spawns: [{ enemy, count: 1, delay: 0, gap: 0 }],
      gateHp: 20, scale: 10, weaknessRevealed: false, buffs: emptyBuffs(), terrain,
    }, new Rng(42));
    while (!b.enemies.length && !b.done) b.step();
    const [h] = b.heroes, [e] = b.enemies;
    h.x = 32; e.x = 32 + distance; e.y = h.y;
    return { b, h, e };
  };

  it('牌手前三次減傷，槍手能隔著前排刺中騎兵', () => {
    const { b, h, e } = duel('shield', 'villager');
    const loss = [];
    h.hp = 1000;
    for (let i = 0; i < 4; i++) {
      const hp = h.hp;
      h.cd = 99; e.cd = 0;
      b.step();
      loss.push(hp - h.hp);
    }
    expect(loss[0]).toBeCloseTo(loss[3] * 0.65);
    expect(loss[2]).toBeCloseTo(loss[0]);
    const spear = duel('spear', 'cavalry', 'plain', 12);
    const front = spear.b.summonSoldier('bu', { x: 36, y: 20 })!;
    front.cd = 99;
    spear.h.cd = 0;
    spear.e.stunUntil = 999;
    const hp = spear.e.hp;
    spear.b.step();
    expect(spear.h.hits).toBe(1);
    expect(hp - spear.e.hp).toBeCloseTo(spear.h.atk * 1.35 * (1 - spear.e.def.armor));
  });

  it('槍騎手的平原首擊更強，弓箭手出手快、神臂弩手打重甲更有力', () => {
    const charge = duel('lancer', 'villager', 'plain');
    const damage = ({ b, h, e }: ReturnType<typeof duel>) => {
      const hp = e.hp;
      h.cd = 0; e.stunUntil = 999;
      b.step();
      return hp - e.hp;
    };
    const first = damage(charge), second = damage(charge);
    expect(first).toBeCloseTo(second * 1.8);
    const bow = duel('archer', 'shield'), crossbow = duel('crossbow', 'shield');
    expect(bow.h.interval).toBeLessThan(crossbow.h.interval);
    expect(damage(crossbow)).toBeCloseTo(crossbow.h.atk * (1 - crossbow.e.def.armor / 2));
    expect(damage(bow)).toBeCloseTo(bow.h.atk * (1 - bow.e.def.armor));
  });

  it('騎射手射得更遠且移動更快，走舸與鬥艦在水泊發揮專長', () => {
    const horse = duel('horseArcher', 'villager');
    const archer = duel('archer', 'villager');
    const cutter = duel('cutter', 'villager', 'marsh');
    const cutterOnLand = duel('cutter', 'villager', 'plain');
    expect(horse.h.range).toBeGreaterThan(C.soldiers.ma.range);
    const move = ({ b, h, e }: ReturnType<typeof duel>) => {
      e.x = h.x + 70; e.stunUntil = 999;
      const x = h.x;
      b.step();
      return h.x - x;
    };
    expect(move(horse)).toBeGreaterThan(move(archer));
    expect(move(cutter)).toBeGreaterThan(move(cutterOnLand));
    for (const terrain of ['marsh', 'plain'] as const) {
      const { b, h, e } = duel('warship', 'villager', terrain);
      h.cd = 0; e.stunUntil = 999;
      b.step();
      expect(h.hits).toBe(1);
      expect(e.slowUntil > b.time).toBe(terrain === 'marsh');
    }
  });
});

describe('緊急敲鐘、武將名額、印記、鎖定、招安令、錢袋、天書稀有度、聚義廳', () => {
  const prep = (seed: number, hall = {}) => {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(seed), hall);
    if (run.tianshuOffers.length) run.chooseTianshu(run.tianshuOffers[0]);
    while (run.currentQuestion) run.answer(run.currentQuestion.answer);
    const b = run.finishQuiz();
    return { run, b };
  };

  it('緊急敲鐘依實際到場的小兵與滿員補償顯示結果',()=>{
    const {run,b}=prep(105);
    run.startBattle();run.silver=100;
    for(let i=0;i<2;i++)b.summonSoldier('bu');
    run.emergencySpin();
    run.grid=[T('ma'),T('ma'),T('ma'),T('bu'),T('bu'),T('bu'),E,E,E];
    const before=run.silver;
    const result=collectEmergency(run);
    expect(result.arrivals).toEqual([b.heroes.at(-1)!.uid]);
    expect(result.title).toBe('援軍趕到！');
    expect(result.detail).toContain('銀兩 +'+(run.silver-before)+'（含滿員補償）');
    expect(()=>collectEmergency(run)).toThrow();
  });

  it('緊急敲鐘分辨升星與補血，不把重複武將當成援軍',()=>{
    const {run,b}=prep(106);
    run.silver=100;
    run.grid=[T('bu'),H('wusong'),T('bu'),E,E,E,E,E,E];run.collected=false;run.collect();
    run.startBattle();
    const uid=b.heroes[0].uid;
    for(const promoted of [true,false]){
      run.emergencySpin();
      run.grid=[T('bu'),H('wusong'),T('bu'),E,E,E,E,E,E];
      const result=collectEmergency(run);
      expect(result.arrivals).toEqual([]);
      expect(result.promotions).toEqual(promoted?[uid]:[]);
      expect(result.restored).toEqual(promoted?[]:[uid]);
      expect(result.detail).toContain(promoted?'武松升至 2 星':'武松補滿體力');
      if(promoted)run.chooseBranch('wusong',false);
    }
  });

  it('陣亡武將歸隊時也能同時升到 3 星',()=>{
    const {run,b}=prep(108);
    run.silver=100;
    run.grid=[H('wusong'),H('wusong'),H('wusong'),E,E,E,E,E,E];
    run.collected=false;run.collect();run.chooseBranch('wusong',false);run.startBattle();
    b.heroes[0].alive=false;
    run.emergencySpin();
    run.grid=[T('bu'),H('wusong'),T('bu'),E,E,E,E,E,E];
    const result=collectEmergency(run);
    expect(result.detail).toContain('武松歸隊升至 3 星');
    expect(result.arrivals).toEqual([b.heroes[0].uid]);
    expect(result.promotions).toEqual(result.arrivals);
  });

  it('波末才轉完的小兵折銀只入帳一次',()=>{
    const {run,b}=prep(109);
    run.silver=100;run.startBattle();run.emergencySpin();
    run.grid=[T('bu'),T('bu'),T('bu'),E,E,E,E,E,E];
    while(!b.done)b.step();
    const before=run.silver;
    const result=collectEmergency(run);
    expect(result.arrivals).toEqual([]);
    expect(result.detail).toContain('波末折銀');
    expect(run.silver-before).toBe(C.slot.overflowSilver+1);
    expect(run.collected).toBe(true);
    run.endBattle();
  });

  it('未出兵會列出實收銀兩和兵書，沒有收穫也會提示',()=>{
    const {run}=prep(107);
    run.silver=100;run.tianshu.push('jubao');run.startBattle();
    run.emergencySpin();
    run.grid=[{kind:'silver'},{kind:'book',bookId:'armor'},E,E,E,E,E,E,E];
    expect(collectEmergency(run).detail).toBe('銀兩 +'+(C.slot.silverPerCell+2)+'、鐵甲陣');
    run.emergencySpin();run.grid=Array(9).fill(E);
    expect(collectEmergency(run).title).toBe('本次未連線');
  });

  it('緊急敲鐘：只在戰鬥中、比較貴、每波限次，出的兵直接上場', () => {
    const { run, b } = prep(101);
    expect(run.canEmergencySpin).toBe(false); // 布陣時不能
    run.startBattle();
    run.silver = 500;
    expect(run.emergencyCost).toBe(run.spinCost + C.emergency.surcharge);
    for (let i = 0; i < C.emergency.perWave; i++) {
      const before = run.silver, cost = run.emergencyCost;
      run.emergencySpin();
      run.grid = [T('bu'), T('bu'), T('bu'), E, E, E, E, E, E];
      const n = b.aliveCount;
      run.collect();
      expect(run.silver).toBeGreaterThanOrEqual(before - cost);
      expect(b.aliveCount).toBe(n + 1);
    }
    expect(run.canEmergencySpin).toBe(false);
    expect(() => run.emergencySpin()).toThrow();
  });

  it('武將滿員時新武將在名冊等待，吸收後填補武將空位，小兵照常上陣', () => {
    const { run, b } = prep(102);
    run.silver = 0;
    const ids = HEROES.map((x) => x.id).slice(0, run.generalCap + 1);
    run.unlocked = ids;
    [0, 1, 2].forEach(() => b.summonSoldier('bu'));
    for (const id of ids) { run.grid = [T(HERO_BY_ID[id].faction), H(id), T(HERO_BY_ID[id].faction), E, E, E, E, E, E]; run.collected = false; run.collect(); }
    expect(run.needsMerge).toBe(true);
    expect(b.generalCount).toBe(run.generalCap);
    expect(b.soldierCount).toBe(run.soldierCap);
    expect(b.heroes.some(h => h.heroId === ids.at(-1))).toBe(false);
    expect(run.canSpin).toBe(false);
    expect(() => run.startBattle()).toThrow();
    const [a, c] = run.army.list().map((g) => g.heroId);
    run.mergeGeneral(a, c);
    expect(run.needsMerge).toBe(false);
    expect(b.generalCount).toBe(run.generalCap);
    expect(b.heroes.some(h => h.heroId === ids.at(-1))).toBe(true);
    expect(b.soldierCount).toBe(run.soldierCap);
    for (const id of run.pendingBranch) run.chooseBranch(id, false);
    run.startBattle();
  });

  it('鎖定：鎖定的武將不能被吸收', () => {
    const { run } = prep(103);
    run.grid = [T('bu'), H('luzhishen'), T('bu'), T('shui'), H('ruanxiaoer'), T('shui'), E, E, E];
    run.collected = false;
    run.collect();
    run.toggleLock('luzhishen');
    expect(() => run.mergeGeneral('luzhishen', 'ruanxiaoer')).toThrow();
    run.toggleLock('luzhishen');
    run.mergeGeneral('luzhishen', 'ruanxiaoer');
    expect(run.army.has('luzhishen')).toBe(false);
  });

  it('印記：重複召喚有機率得到印記、最多疊到上限，合併時轉給吸收者，戰鬥中生效', () => {
    const { run, b } = prep(104);
    for (let i = 0; i < 40; i++) { run.grid = [T('bu'), H('luzhishen'), T('bu'), E, E, E, E, E, E]; run.collected = false; run.collect(); }
    const list = run.sigils.get('luzhishen') ?? [];
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(C.sigil.maxPerHero);
    run.sigils.set('luzhishen', ['iron', 'iron']);
    const u = b.heroes.find((h) => h.heroId === 'luzhishen')!;
    expect(b.sigil(u, 'iron')).toBe(2);
    run.grid = [T('shui'), H('ruanxiaoer'), T('shui'), E, E, E, E, E, E];
    run.collected = false;
    run.collect();
    run.sigils.set('ruanxiaoer', ['might']);
    run.mergeGeneral('ruanxiaoer', 'luzhishen');
    expect(run.sigils.get('luzhishen')!.filter((x) => x === 'iron').length).toBe(2);
    expect(run.sigils.get('luzhishen')).toContain('might');
    expect(run.sigils.has('ruanxiaoer')).toBe(false);
  });

  it('招安令：布陣時指定招募、依稀有度收費、每波限 1 次', () => {
    const { run, b } = prep(105);
    run.silver = 100;
    const id = INITIAL_HEROES[0];
    const price = run.recruitPrice(id);
    run.recruit(id);
    expect(run.silver).toBe(100 - price);
    expect(run.army.has(id)).toBe(true);
    expect(b.heroes.some((h) => h.heroId === id && h.alive)).toBe(true);
    expect(() => run.recruit(id)).toThrow();
    expect(() => run.recruit('nobody')).toThrow();
  });

  it('錢袋篇：每波結束剩下的銀兩生利息（有上限）', () => {
    const { run, b } = prep(106);
    run.tianshu.push('qiandai');
    for (const id of run.pendingBranch) run.chooseBranch(id, false);
    run.army.copies.clear();
    run.silver = 27;
    run.startBattle();
    b.done = true;
    run.endBattle();
    expect(run.waveReward!.interest).toBe(Math.min(C.purse.max, 2 * C.purse.gain));
  });

  it('天書稀有度：第一次三選一不會出現天罡級', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(seed));
      run.totalSpins = C.tianshu.every;
      (run as unknown as { checkTianshu(): void }).checkTianshu();
      for (const id of run.tianshuOffers) expect(TIANSHU_BY_ID[id].tian ?? false).toBe(false);
    }
  });

  it('聚義廳：起始銀兩、寨門上限、微移、小兵倍率、場上上限都會套用', () => {
    const base = prep(107);
    const up = prep(107, { liangcang: 2, zhaiqiang: 3, qiaojiang: 1, jiaotou: 2, juyi: 1 });
    expect(up.run.gateMax).toBe(C.gateHp + 6);
    expect(up.run.gate).toBe(C.gateHp + 6);
    expect(up.run.nudgesLeft).toBe(base.run.nudgesLeft + 1);
    expect(up.run.fieldCap).toBe(base.run.fieldCap + 1);
    expect(up.b.drillMult('bu')).toBeCloseTo(1.2);
    const s = freshSave();
    s.merit = 10;
    expect(buyHall(s, 'liangcang')).toBe(true);
    expect(s.merit).toBe(10 - HALL_BY_ID.liangcang.costs[0]);
    expect(buyHall(s, 'juyi')).toBe(false);
    expect(meritPoints(true, 32)).toBe(3 + 6);
  });
});

describe('地形與天氣', () => {
  it('每卷都有地形，每個軍種至少在一種地形有優勢', () => {
    const adv = new Set<string>();
    for (const v of VOLUMES) {
      const t = TERRAIN[v.terrain];
      expect(t).toBeTruthy();
      for (const [f, x] of Object.entries(t.mods.atk ?? {})) if (x > 0) adv.add(f);
    }
    expect([...adv].sort()).toEqual(['bu', 'jun', 'ma', 'shui']);
  });

  it('每波都會抽一種天氣，答題時就知道', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) seen.add(new Run(VOLUMES[3], makeQuestions(60), [...INITIAL_HEROES], new Rng(seed)).weather);
    expect(seen.size).toBeGreaterThanOrEqual(3);
    for (const w of seen) expect(WEATHER_IDS).toContain(w);
  });

  it('平原騎兵攻擊高、雨天遠程射程短、雪天移速慢、水泊騎兵慢', () => {
    const mk = (field: FieldMods) => new Battle({ generals: [{ heroId: 'linchong', copies: 1 }, { heroId: 'ruanxiaoer', copies: 1 }], spawns: [], scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false, field }, new Rng(1));
    const base = mk({}), plain = mk(TERRAIN.plain.mods), rain = mk(WEATHER.rain.mods), snow = mk(WEATHER.snow.mods), marsh = mk(TERRAIN.marsh.mods);
    const u = (b: Battle, id: string) => b.heroes.find((h) => h.heroId === id)!;
    expect(plain.field.atk.ma).toBeGreaterThan(0);
    expect(u(rain, 'ruanxiaoer').range).toBeLessThan(u(base, 'ruanxiaoer').range);
    expect(u(rain, 'linchong').range).toBe(u(base, 'linchong').range); // 近戰不受影響
    expect(u(snow, 'linchong').speed).toBeLessThan(u(base, 'linchong').speed);
    expect(u(marsh, 'linchong').speed).toBeLessThan(u(base, 'linchong').speed);
    expect(u(marsh, 'ruanxiaoer').speed).toBeGreaterThan(u(base, 'ruanxiaoer').speed);
  });

  it('合併地形與天氣：同一軍種的加成會相加', () => {
    const m = combineMods(TERRAIN.marsh.mods, WEATHER.rain.mods);
    expect(m.atk.shui).toBeCloseTo(0.4);
    expect(m.range).toBeCloseTo(-0.2);
  });
});

describe('連線提示', () => {
  const S: Cell = { kind: 'silver' };
  it('差一格：兩格同陣營、第三格不是兵符或被別陣營擋住', () => {
    const g: Grid = [T('bu'), T('bu'), S, T('ma'), T('shui'), T('ma'), S, S, S];
    const n = nearLines(g);
    expect(n).toContainEqual({ cells: [0, 1, 2], faction: 'bu', missing: 2 });
    expect(n).toContainEqual({ cells: [3, 4, 5], faction: 'ma', missing: 4 });
    // 已經連上的線不算差一格
    const done: Grid = [T('bu'), T('bu'), T('bu'), S, S, S, S, S, S];
    expect(nearLines(done).some((x) => x.cells.join() === '0,1,2')).toBe(false);
  });

  it('微移建議：往下推那一直行會多出連線才提示', () => {
    // 第 1 直行推下來後，中間橫列變成步軍三連
    const g: Grid = [T('bu'), S, S, S, T('bu'), T('bu'), S, S, S];
    const hints = nudgeHints(g);
    expect(hints.find((x) => x.col === 0)?.factions).toContain('bu');
    expect(hints.some((x) => x.col === 1)).toBe(false);
  });
});

describe('招式特效事件', () => {
  it('魯智深發動倒拔垂楊柳、開戰光環會送出 proc 事件', async () => {
    const b = new Battle({
      generals: [{ heroId: 'luzhishen', copies: 1 }, { heroId: 'wuyong', copies: 1 }],
      spawns: [{ enemy: 'wolf', count: 12, delay: 0, gap: 0.5 }],
      scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false,
    }, new Rng(1));
    const procs: { skillId: string; active?: boolean }[] = [];
    while (!b.done) {
      b.step();
      for (const ev of b.events) if (ev.t === 'proc') procs.push(ev);
      b.events.length = 0;
    }
    expect(procs.some((p) => p.skillId === 'uproot' && p.active)).toBe(true);
    expect(procs.filter((p) => p.skillId === 'wiseStar')).toHaveLength(1);
  });

  it('每一個招式（原招式與典故招式）都有特效', async () => {
    const { SKILL_FX } = await import('../src/render/skillFx');
    const { HEROES } = await import('../src/data/heroes');
    for (const h of HEROES) {
      expect(SKILL_FX[h.skill.id], h.skill.id).toBeTruthy();
      expect(SKILL_FX[h.alt.id], h.alt.id).toBeTruthy();
    }
  });
});

describe('銀兩連線', () => {
  it('三格銀兩連成一線，這幾格的銀兩加倍；沒連線照舊', async () => {
    const { evaluate } = await import('../src/core/slot');
    const S = { kind: 'silver' } as const;
    const T = (f: 'bu' | 'ma' | 'shui' | 'jun') => ({ kind: 'troop', faction: f }) as const;
    const book = { kind: 'book', bookId: 'slow' } as const;
    // 只有下排三格銀兩連線，另外一格銀兩散落
    const g = [T('ma'), T('bu'), T('jun'), S, T('jun'), book, S, S, S];
    const out = evaluate(g as never);
    expect(out.silverLines).toEqual([[6, 7, 8]]);
    expect(out.silver).toBe(4 * C.slot.silverPerCell + 3 * C.slot.silverPerCell);
    expect(out.lines).toHaveLength(0);
    expect(out.books).toEqual(['slow']);
    // 老師截圖那一盤：左直行＋下橫列共用左下角，5 格各加倍一次
    const g2 = [S, T('bu'), T('jun'), S, T('ma'), T('shui'), S, S, S];
    const o2 = evaluate(g2 as never);
    expect(o2.silverLines).toHaveLength(2);
    expect(o2.silver).toBe(10 * C.slot.silverPerCell);
    const g3 = [S, T('bu'), T('jun'), S, T('ma'), T('shui'), T('bu'), S, S];
    expect(evaluate(g3 as never).silverLines).toHaveLength(0);
  });
});

describe('中頭目', () => {
  it('六波出兵由少量敵人起步，審判波人數最多，魔王波帶六名部下', async () => {
    const { VOLUMES } = await import('../src/data/volumes');
    const { BOSSES } = await import('../src/data/enemies');
    const n = (w: { enemy: string; count: number }[], boss: boolean) => w.filter((g) => !!BOSSES[g.enemy] === boss).reduce((a, g) => a + g.count, 0);
    for (const v of VOLUMES) {
      expect(v.waves.slice(0, 3).map((w) => n(w, false)), `${v.title} 前 3 波`).toEqual([2, 3, 3]);
      expect(v.waves[0], `${v.title} 第 1 波分批出場`).toMatchObject([{ count: 2, gap: 3.5 }]);
      expect(n(v.waves[3], false)).toBeGreaterThanOrEqual(10);
      expect(n(v.waves[3], false)).toBeLessThanOrEqual(11);
      expect(n(v.waves[3], true)).toBe(0);
      expect(n(v.waves[4], false)).toBeGreaterThanOrEqual(5);
      expect(n(v.waves[4], false)).toBeLessThanOrEqual(6);
      expect(n(v.waves[5], true)).toBe(1);
      expect(n(v.waves[5], false)).toBe(6);
    }
  });

  it('每一卷第 3 波都有一位中頭目，最後一波才是魔王', async () => {
    const { VOLUMES } = await import('../src/data/volumes');
    const { BOSSES } = await import('../src/data/enemies');
    for (const v of VOLUMES) {
      const mids = v.waves[C.midBossWave].filter((g) => BOSSES[g.enemy]?.mid);
      expect(mids, v.title).toHaveLength(1);
      expect(mids[0].count).toBe(1);
      expect(BOSSES[v.boss].mid).toBeFalsy();
      expect(v.waves.at(-1)?.some((g) => g.enemy === v.boss)).toBe(true);
    }
  });

  it('中頭目都會放招，且出現在戰場上', () => {
    for (const id of ['leopard', 'husanniang', 'hantao', 'liumenglong']) {
      const b = new Battle({
        generals: [{ heroId: 'luzhishen', copies: 1 }], // 有好漢可以打（不要太強），頭目纏鬥中一定會放招
        spawns: [{ enemy: id, count: 1, delay: 0, gap: 1 }],
        scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: false,
      }, new Rng(1));
      const skills: string[] = [];
      while (!b.done) {
        b.step();
        for (const ev of b.events) if (ev.t === 'skill' && ev.side === 'enemy') skills.push(ev.name);
        b.events.length = 0;
      }
      expect(skills.length, id).toBeGreaterThan(0);
    }
  });

  it('扈三娘的紅綿套索讓好漢暫停攻擊；弱點加成不算在中頭目身上', () => {
    const b = new Battle({
      generals: [{ heroId: 'linchong', copies: 1 }],
      spawns: [{ enemy: 'husanniang', count: 1, delay: 0, gap: 1 }],
      scale: 1, buffs: emptyBuffs(), gateHp: 20, weaknessRevealed: true,
    }, new Rng(1));
    while (!b.enemies.length) b.step();
    const bs = b as unknown as { bossSkill: (e: unknown, id: string, name: string) => void; heroDamage: (h: unknown, e: unknown) => { dmg: number } };
    bs.bossSkill(b.enemies[0], 'lasso', '紅綿套索');
    expect(b.heroes[0].lassoUntil).toBeGreaterThan(b.time);
    const hits = b.heroes[0].hits;
    for (let i = 0; i < 20; i++) b.step(); // 套住的期間（3 秒內的前一小段）不會出手
    expect(b.heroes[0].hits).toBe(hits);
    // 中頭目的弱點（軍師營）即使已揭露也不加成
    const e = b.enemies[0];
    const before = bs.heroDamage({ ...b.heroes[0], faction: 'jun' }, e).dmg;
    const after = bs.heroDamage({ ...b.heroes[0], faction: 'jun' }, { ...e, boss: { ...e.boss!, mid: false } }).dmg;
    expect(after).toBeGreaterThan(before);
  });
});

describe('★★★ 絕技', () => {
  const setup = (generals: BattleSetup['generals'], extra = {}) => ({
    generals,
    spawns: [{ enemy: 'wolf', count: 5, delay: 0, gap: 0.3 }],
    scale: 3,
    buffs: emptyBuffs(),
    gateHp: 20,
    weaknessRevealed: false,
    ...extra,
  });
  /** 跑 secs 秒，收集所有絕技事件。 */
  const ults = (b: Battle, secs: number) => {
    const out: Extract<BattleEvent, { t: 'ult' }>[] = [];
    for (let i = 0; i < secs * 30 && !b.done; i++) {
      b.step();
      for (const ev of b.drainEvents()) if (ev.t === 'ult') out.push(ev);
    }
    return out;
  };

  it('26 位好漢都有絕技，類型與典故齊全', () => {
    for (const hero of HEROES) {
      const u = ULTIMATES[hero.id];
      expect(u, hero.id).toBeTruthy();
      expect(ULT_KIND_NAME[u.kind]).toBeTruthy();
      expect(u.story.length).toBeGreaterThan(10);
    }
    expect(Object.keys(ULTIMATES)).toHaveLength(HEROES.length);
    expect(new Set(Object.values(ULTIMATES).map((u) => u.name)).size).toBe(HEROES.length);
  });

  it('手動模式：不按不發動，按了才發動，每波只能按一次', () => {
    const idle = new Battle(setup([{ heroId: 'linchong', copies: 4 }], { manualUlt: true }), new Rng(2));
    expect(ults(idle, 20)).toHaveLength(0);
    const b = new Battle(setup([{ heroId: 'linchong', copies: 4 }], { manualUlt: true }), new Rng(2));
    expect(b.ultState('linchong')).toBe('wait'); // 還沒有敵人
    expect(b.castUltManual('linchong')).toBe(false);
    ults(b, 3);
    expect(b.ultState('linchong')).toBe('ready');
    expect(b.castUltManual('linchong')).toBe(true);
    expect(b.drainEvents().filter((e) => e.t === 'ult')).toHaveLength(1);
    expect(b.ultState('linchong')).toBe('used');
    expect(b.castUltManual('linchong')).toBe(false);
    expect(b.ultState('wusong')).toBe('none');
  });

  it('手動模式：索超按了以後，下一擊才是 500%', () => {
    const b = new Battle(setup([{ heroId: 'suochao', copies: 4 }], { manualUlt: true }), new Rng(2));
    expect(ults(b, 4)).toHaveLength(0);
    expect(b.castUltManual('suochao')).toBe(true);
    expect(b.ultState('suochao')).toBe('used');
    expect(ults(b, 4)).toHaveLength(1);
  });

  it('★★★ 每波只發動一次，★★ 不會發動', () => {
    for (const id of HEROES.map((x) => x.id)) {
      const three = new Battle(setup([{ heroId: id, copies: 4 }]), new Rng(2));
      three.heroes[0].hp = three.heroes[0].maxHp * 0.3; // 讓回春類也有理由發動
      expect(ults(three, 30).length, id).toBe(1);
      const two = new Battle(setup([{ heroId: id, copies: 2 }]), new Rng(2));
      expect(ults(two, 30)).toHaveLength(0);
    }
  });

  it('魯智深「大鬧五台山」讓敵人暈眩', () => {
    const b = new Battle(setup([{ heroId: 'luzhishen', copies: 4 }]), new Rng(1));
    const ev = ults(b, 10);
    expect(ev[0].name).toBe('大鬧五台山');
    expect(b.enemies.some((e) => e.stunUntil > 0)).toBe(true);
  });

  it('時遷「祝家店偷雞」本波多 15 兩', () => {
    const b = new Battle(setup([{ heroId: 'shiqian', copies: 4 }]), new Rng(1));
    ults(b, 5);
    expect(b.ultSilver).toBe(15);
  });

  it('吳用「智賺玉麒麟」讓 2 名敵人倒戈', () => {
    const b = new Battle(setup([{ heroId: 'wuyong', copies: 4 }]), new Rng(1));
    const ev = ults(b, 10);
    expect(ev[0].targets).toHaveLength(2);
    expect(b.enemies.filter((e) => (e.charmUntil ?? 0) > 0)).toHaveLength(2);
  });

  it('升到 ★★★ 會記下學會絕技的武將', () => {
    const r = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(3));
    for (let i = 0; i < 3; i++) r.army.absorb('linchong');
    (r as unknown as { summonHero: (id: string) => void }).summonHero('linchong');
    expect(r.ultUps).toEqual(['linchong']);
  });
});

describe('開場懸賞令', () => {
  it('每卷的魔王與中頭目都有懸賞文字', async () => {
    const { WANTED } = await import('../src/data/bounties');
    const { BOSSES } = await import('../src/data/enemies');
    for (const v of VOLUMES) {
      expect(WANTED[v.boss]?.crime, v.boss).toBeTruthy();
      const mid = v.waves.flat().map((g) => BOSSES[g.enemy]).find((b) => b?.mid);
      expect(mid, v.name).toBeTruthy();
      expect(WANTED[mid!.id]?.title, mid!.id).toBeTruthy();
    }
  });
});

describe('第一波保底', () => {
  /** 答完題進入布陣，把每一轉都換成沒有連線的盤面。 */
  function prep(silver: number) {
    const run = new Run(VOLUMES[0], makeQuestions(60), [...INITIAL_HEROES], new Rng(3));
    while (run.currentQuestion) run.answer(run.currentQuestion.answer);
    run.finishQuiz();
    run.silver = silver;
    return run;
  }
  function dud(run: Run) {
    run.doSpin();
    run.grid = [T('bu'), T('ma'), T('shui'), T('ma'), T('shui'), T('bu'), T('jun'), T('bu'), T('ma')];
    expect(evaluate(run.grid).lines).toHaveLength(0);
    run.collect();
  }

  it('銀兩用完仍沒有兵將時派 1 位已解鎖的武將，還能再轉時不派', () => {
    const run = prep(8 + 11);
    dud(run);
    expect(run.battle!.aliveCount).toBe(0);
    dud(run);
    expect(INITIAL_HEROES).toContain(run.firstAid);
    expect(run.battle!.heroes.map((h) => h.heroId)).toEqual([run.firstAid]);
    expect(run.army.list().map((g) => g.heroId)).toEqual([run.firstAid]);
    expect(run.lastSummons).toEqual([{ heroId: run.firstAid, copies: 1, isNew: true }]);
    run.startBattle();
    expect(run.battle!.aliveCount).toBe(1);
  });

  it('沒敲鐘就開戰也有保底，已有兵將時不加', () => {
    const empty = prep(50);
    empty.startBattle();
    expect(empty.battle!.aliveCount).toBe(1);
    const ready = prep(50);
    ready.battle!.summonSoldier('ma');
    ready.startBattle();
    expect(ready.firstAid).toBeNull();
    expect(ready.battle!.aliveCount).toBe(1);
  });

  it('第二波起沒有保底', () => {
    const run = prep(0);
    run.wave = 1;
    run.startBattle();
    expect(run.battle!.aliveCount).toBe(0);
  });
});

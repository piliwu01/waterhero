import { expect, it } from 'vitest';
import { Battle, emptyBuffs, type Incident } from '../src/core/battle';
import { Rng } from '../src/core/rng';

function fight(incidents?: Incident, correct = 5) {
  const b = new Battle({
    correct, incidents, generals:[{heroId:'linchong',copies:1}], generalCap:1, soldierCap:3,
    spawns:[{enemy:incidents === 'duel' ? 'huyan' : 'archer', count:1, gap:1, delay:0}],
    scale:10, buffs:emptyBuffs(), gateHp:20, weaknessRevealed:false,
  },new Rng(3));
  for (let i=0;i<100 && !b.incident;i++) b.step();
  return b;
}

function leaderWave(enemy: string, roll: number, delay = 0) {
  const rng = new Rng(3);
  rng.chance = p => roll < p;
  const b = new Battle({
    incidents:true, generals:[{heroId:'linchong',copies:1}],
    spawns:[{enemy:'archer',count:1,gap:1,delay:0},{enemy,count:1,gap:1,delay}],
    scale:1, buffs:emptyBuffs(), gateHp:20, weaknessRevealed:false,
  },rng);
  for (let i=0;i<90 && !b.enemies.length;i++) b.step();
  return b;
}

it('中頭目以 50% 為界，魔王必定叫陣',()=>{
  expect(leaderWave('leopard',.4999).duel).toBeDefined();
  expect(leaderWave('leopard',.5).duel).toBeUndefined();
  expect(leaderWave('huyan',.9999).duel).toBeDefined();
});

it('魔王等到登場才選將，臨時招來的武將也能迎戰',()=>{
  for (const recruit of [true,false]) {
    const b = leaderWave('huyan',.9999,2);
    b.summonSoldier('bu');
    b.heroes[0].alive=false;
    for (let i=0;i<54;i++) b.step();
    expect(b.incident).toBeUndefined();
    if (recruit) b.summonGeneral('luzhishen',1);
    for (let i=0;i<18;i++) b.step();
    expect(b.incident).toBe(recruit ? 'duel' : 'guest');
    expect(b.duel?.hero.heroId).toBe(recruit ? 'luzhishen' : undefined);
  }
});

it('軍令取自當波，重複施放與滿血治療不扣點',()=>{
  const b=fight();
  expect(b.orders).toBe(100);
  const h=b.heroes[0];
  h.hp=h.maxHp;
  expect(b.command('heal')).toBe(false);
  const speed=b['heroSpeedMult'](h);
  expect(b.command('assault')).toBe(true);
  expect(b.command('assault')).toBe(false);
  expect(b['heroSpeedMult'](h)).toBeCloseTo(speed*1.4);
  expect(b.command('guard')).toBe(true);
  b['damageHero'](h,20,b.enemies[0]);
  expect(h.hp).toBeCloseTo(h.maxHp-10);
  expect(b.orders).toBe(20);
  expect(b.command('heal')).toBe(false);
  b.time+=5;
  expect(b['heroSpeedMult'](h)).toBeCloseTo(speed);
  expect(fight(undefined,0).orders).toBe(0);
});

it('擂鼓補最大體力兩成並以滿血為限',()=>{
  const b=fight(),h=b.heroes[0];
  h.hp=h.maxHp*.7;
  b.command('heal');
  expect(h.hp).toBeCloseTo(h.maxHp*.9);
  b.command('heal');
  expect(h.hp).toBe(h.maxHp);
});

it('糧草車限時三擊，只獎勵一次',()=>{
  const b=fight('cart');
  for(let i=0;i<6;i++) b.strikeCart();
  expect([b.cartHits,b.cartSilver]).toEqual([3,20]);
  const late=fight('cart');
  late.time+=8;
  for(let i=0;i<3;i++) late.strikeCart();
  expect(late.cartSilver).toBe(0);
});

it('喊話結束前保留抽選結果，不提前生成伏兵或友軍',()=>{
  for (const kind of ['raid','guest','cart','fog','fire'] as const) {
    const b = new Battle({
      incidents:kind, generals:[{heroId:'linchong',copies:1}],
      spawns:[{enemy:'villager',count:1,gap:1,delay:0}],
      scale:10,buffs:emptyBuffs(),gateHp:20,weaknessRevealed:false,
    },new Rng(3));
    b.openingCallPending=true;
    while (b.time < 5 && !b.done) b.step();
    expect(b.incident).toBeUndefined();
    expect(b.enemies.map(e=>e.def.id)).toEqual(['villager']);
    expect(b.guest).toBeUndefined();
    b.openingCallPending=false;
    b.step();
    expect(b.incident).toBe(kind);
    if(kind==='raid'){
      const cat=b.enemies.find(e=>e.uid===b.raiderUid)!;
      expect(cat.def.id).toBe('raider');
      expect(cat.def.atk).toBe(b.enemies[0].def.atk);
      expect(cat.maxHp).toBeCloseTo(b.enemies[0].maxHp*.6);
      b.time+=4;
      expect(b.incidentLeft).toBe(0);
      expect(cat.uid).toBe(b.raiderUid);
    }
  }
});

it('側翼奇襲只增援一次，天降神兵不占兵將名額',()=>{
  const b=fight('raid');
  expect(b.enemies[1].y).not.toBe(b.enemies[0].y);
  b.runToEnd();
  expect(b.enemies).toHaveLength(2);
  const g=fight('guest');
  expect(g.heroes).toHaveLength(2);
  expect([g.generalCount,g.soldierCount]).toEqual([1,0]);
});

it('霧中雙方遠程射程縮短，離開霧氣恢復原值',()=>{
  const b=fight('fog');
  expect(b['reach'](24)).toBeCloseTo(14.4);
  expect(b['enemyReach'](b.enemies[0])).toBeCloseTo(14.4);
  b.time+=9;
  expect(b['reach'](24)).toBe(24);
  expect(b['enemyReach'](b.enemies[0])).toBe(24);
});

it('火場只燒區域內的敵我雙方',()=>{
  const b=fight('fire'),h=b.heroes[0],e=b.enemies[0];
  h.x=b.fireX-5;
  e.x=b.fireX+5;
  const before=[h.hp,e.hp];
  b.time+=1.1;
  b['burnZone']();
  expect(h.hp).toBeCloseTo(before[0]-h.maxHp*.04);
  expect(e.hp).toBeCloseTo(before[1]-e.maxHp*.04);
  h.x=b.fireX-20;
  b.time+=1.1;
  b['burnZone']();
  expect(h.hp).toBeCloseTo(before[0]-h.maxHp*.04);
});

it('單挑暫停戰局，連答三題扣 35%，獲勝暈眩後可以繼續',()=>{
  const b=fight('duel'),t=b.time,e=b.enemies[0];
  b.step();
  expect(b.time).toBe(t);
  expect(b.command('guard')).toBe(false);
  for(let i=0;i<3;i++) b.duelAnswer(true);
  expect(b.duel).toBeUndefined();
  expect(e.hp).toBeCloseTo(e.maxHp*.65);
  expect(e.stunUntil).toBe(t+3);
  b.step();
  expect(b.time).toBeGreaterThan(t);
});

it('單挑失利保留剩餘體力，敵將不暈眩',()=>{
  const b=fight('duel'),h=b.heroes[0];
  b.duelAnswer(false);
  b.duelAnswer(true);
  b.duelAnswer(false);
  expect(h.hp).toBeCloseTo(h.maxHp*.7);
  expect(b.enemies[0].stunUntil).toBe(0);
  expect(b.duel).toBeUndefined();
  b.runToEnd();
  expect(b.done).toBe(true);
});

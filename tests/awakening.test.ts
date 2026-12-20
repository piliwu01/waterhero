import {expect,it} from 'vitest';
import { Battle,emptyBuffs,type Incident } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { createCaptain } from '../src/core/captain';
import { awakened,train,spirits,hiddenReady,styleOf,type Path } from '../src/core/awakening';
import { HEROES } from '../src/data/heroes';

function battle(incidents?:Incident,id='linchong'){
  const b=new Battle({incidents,generals:[{heroId:id,copies:4}],
    spawns:[{enemy:'shield',count:3,gap:.1,delay:0}],scale:10,buffs:emptyBuffs(),gateHp:20,weaknessRevealed:false},new Rng(4));
  for(let i=0;i<200&&!b.done&&(incidents?!b.incident:b.time<2);i++)b.step();
  return b;
}
it('全員試煉須先結義，進度隨角色保存且有上限',()=>{
  expect(Object.keys(spirits)).toHaveLength(HEROES.length);
  for(const {id} of HEROES){
    const c=createCaptain('寨主',0),b=battle(undefined,id);
    expect(train(c,b,5)).toBe('');
    c.sworn.push(id);
    for(let i=0;i<5;i++)train(c,b,5);
    expect(c.trials?.[id]).toBe(spirits[id].goal);
    expect(awakened(JSON.parse(JSON.stringify(c)),id)).toBe(true);
    expect(awakened(createCaptain('新秀',1),id)).toBe(false);
  }
});
it('逆轉暫停時間、恢復兵力且只發動一次',()=>{
  const b=battle(),h=b.heroes[0];
  b.allowRescue=true;
  h.alive=false;b.step();
  const t=b.time;
  expect(b.rescue).toBe(true);
  b.step();expect(b.time).toBe(t);
  b.answerRescue(true);
  expect(h.hp).toBeCloseTo(h.maxHp*.45);
  expect(b.immuneUntil).toBe(t+3);
  expect(b.gateHp).toBe(20);
  h.alive=false;b.step();
  expect(b.wiped).toBe(true);expect(b.gateHp).toBe(13);
});
it('逆轉失敗只扣一次城防，無兵不觸發',()=>{
  const b=battle();b.allowRescue=true;b.heroes[0].alive=false;
  b.step();b.answerRescue(false);b.answerRescue(false);
  expect(b.wiped).toBe(true);expect(b.breaches).toBe(7);
  const c=battle();c.allowRescue=true;c.heroes=[];c.step();
  expect(c.wiped).toBe(true);
});
it('隱藏挑戰以整備正確率計算，不四捨五入',()=>{
  expect(hiddenReady(true,27,30)).toBe(true);
  expect(hiddenReady(true,26,30)).toBe(false);
  expect(hiddenReady(false,30,30)).toBe(false);
  expect(hiddenReady(true,0,0)).toBe(false);
});
function possession(ids:string[],copies=1){
  const b=new Battle({incidents:'possession',manualUlt:true,generals:ids.map(heroId=>({heroId,copies})),
    spawns:[{enemy:'shield',count:3,gap:.1,delay:0}],scale:20,buffs:emptyBuffs(),gateHp:20,weaknessRevealed:false},new Rng(5));
  b.time=3;
  return b;
}
it.each(HEROES.map(h=>h.id))('天罡附體讓一星 %s 立即施放一次覺醒絕技',id=>{
  const b=possession([id]);
  b.step();
  const h=b.heroes[0];
  expect(b.possessed).toBe(h);
  expect(h.awakened).toBe(true);
  expect(h.star).toBe(1);
  expect(b.incidentLeft).toBeCloseTo(10);
  expect(b.masters.size).toBe(0);
  const events=b.drainEvents().filter(e=>e.t==='ult');
  expect(events).toMatchObject([{heroId:id,evolved:true}]);
  if(!events[0].ally)expect(events[0].targets.length).toBeGreaterThan(0);
  b.step();
  expect(b.drainEvents().some(e=>e.t==='ult')).toBe(false);
});
it('附體只選一位存活武將，10 秒後還原，保留三星與永久覺醒',()=>{
  for(const permanent of [false,true]){
    const b=possession(['linchong','wusong'],20);
    b.heroes[1].alive=false;
    b.summonSoldier('bu');
    if(permanent)b.masters.add('linchong');
    b.empower();b.step();
    expect(b.heroes.filter(h=>h.awakened)).toEqual([b.heroes[0]]);
    expect(b.ultState('linchong')).toBe('ready');
    b.time=b.incidentAt+9.9;b.step();
    expect(b.heroes[0].awakened).toBe(true);
    b.time=b.incidentAt+10;b.step();
    expect(b.possessed).toBeUndefined();
    expect(b.heroes[0].awakened).toBe(permanent);
    expect(b.incidentLeft).toBe(0);
    expect(b.castUltManual('linchong')).toBe(true);
  }
});
it('天罡附體不重置已使用的絕技，提前結束也還原',()=>{
  const b=possession(['linchong'],20);
  b.heroes[0].ultDone=true;
  b.step();
  expect(b.ultState('linchong')).toBe('used');
  expect(b.drainEvents().filter(e=>e.t==='ult')).toHaveLength(1);
  b.heroes[0].alive=false;b.step();
  expect(b.done).toBe(true);
  expect(b.heroes[0].awakened).toBe(false);
});
it('僅剩小兵時改出寶箱',()=>{
  const b=possession([]);b.summonSoldier('bu');b.step();
  expect(b.incident).toBe('chest');
  b.takeChance();expect(b.treasure).toBeTruthy();
});
it('寶箱只能取一次、洪水讓敵軍減速',()=>{
  const chest=battle('chest');
  chest.takeChance();const reward=chest.orders+chest.cartSilver;
  expect([25,40]).toContain(reward);
  chest.takeChance();expect(chest.orders+chest.cartSilver).toBe(reward);
  const flood=battle('flood');
  expect(flood.enemies[0].slowUntil).toBeGreaterThan(flood.time);
});
it.each(['frost','blaze','storm'] as Path[])('三星流派 %s 確實改變命中效果',key=>{
  const b=battle();
  b.paths.linchong=key;b.empower();
  const h=b.heroes[0];h.ultDone=true;
  expect(styleOf(h)).toBe(key);
  h.star=2;expect(styleOf(h)).toBeUndefined();h.star=3;
  for(const e of b.enemies){e.x=h.x+4;e.y=h.y}
  h.hits=2;h.cd=0;b.drainEvents();b.step();
  if(key==='storm'){
    const hits=b.events.filter(e=>e.t==='hit'&&e.from==='hero');
    expect(hits.length).toBeGreaterThan(1);
    const links=hits.filter(e=>e.t==='hit'&&e.chainFrom!==undefined);
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toMatchObject({chainFrom:b.enemies[0].uid});
  }
  if(key==='frost'){
    const frozen=b.enemies.find(e=>e.slowUntil>b.time)!;
    expect(frozen.frozenUntil).toBeGreaterThan(b.time);
    expect(frozen.frozenUntil).toBe(frozen.stunUntil);
  }
  if(key==='blaze'){
    expect(b.enemies.some(e=>e.ember)).toBe(true);
    for(let i=0;i<50;i++)b.step();
    expect(b.events.some(e=>e.t==='hit'&&e.burnTick)).toBe(true);
  }
});

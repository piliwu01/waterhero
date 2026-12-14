import { expect,it } from 'vitest';
import { acquire,collection,gear,rollLook } from '../src/core/collection';
import { Battle,emptyBuffs } from '../src/core/battle';
import { Run } from '../src/core/run';
import { Rng } from '../src/core/rng';
import { HEROES,INITIAL_HEROES } from '../src/data/heroes';
import { VOLUMES } from '../src/data/volumes';
import { MemoryStorage,freshSave,loadSave,writeSave } from '../src/save/save';

it('全體好漢都有唯一專屬裝備，升星只解鎖一次',()=>{
  expect(Object.keys(gear).sort()).toEqual(HEROES.map(h=>h.id).sort());
  expect(new Set(Object.values(gear).map(g=>g[0])).size).toBe(HEROES.length);
  const c=collection(freshSave());
  for(const {id} of HEROES) {
    expect(acquire(c,id,1,.4)).toHaveLength(0);
    expect(acquire(c,id,2)).toHaveLength(1);
    expect(acquire(c,id,4)).toHaveLength(0);
  }
});

it('造型的三段機率及重複收藏',()=>{
  expect([0,.94999,.95,.99499,.995,.99999].map(rollLook)).toEqual(['plain','plain','rare','rare','heaven','heaven']);
  const c=collection(freshSave());
  acquire(c,'linchong',1,.95);
  acquire(c,'linchong',1,.995);
  c.wearing.linchong='plain';
  acquire(c,'linchong',1,.95);
  expect(c.owned.linchong).toEqual(['rare','heaven']);
  expect(c.wearing.linchong).toBe('plain');
});

it('舊存檔保留過關進度，新收藏可再次載入',()=>{
  const storage=new MemoryStorage(), save=freshSave();
  save.cleared.push(1,2);
  writeSave(storage,save);
  const data=loadSave(storage).data;
  acquire(collection(data),'wusong',2,.96);
  writeSave(storage,data);
  const restored=loadSave(storage);
  expect(restored.reset).toBe(false);
  expect(restored.data.cleared).toEqual([1,2]);
  expect(restored.data.collection).toEqual({owned:{wusong:['rare']},wearing:{wusong:'rare'},gear:['wusong'],banner:false});
});

function play() {
  const r=new Run(VOLUMES[0],[{id:'1',text:'測試',answer:1,options:['a','b','c','d'],difficulty:'中'}],INITIAL_HEROES,new Rng(5));
  r.collection=collection(freshSave());
  r.log=Array.from({length:6},(_,wave)=>({wave,correct:5,asked:5,gateLost:0,gateRepaired:0,wiped:false}));
  return r;
}

it('卷一整備全對且無損才同時取得兩樣收藏',()=>{
  const r=play();
  expect(r.awardClear()).toEqual([]);
  r.phase='won';
  r.log[3].gateLost=7;
  r.log[3].gateRepaired=7;
  r.log[4].correct=4;
  expect(r.awardClear()).toEqual([]);
  r.log[3].gateLost=0;
  r.log[4].correct=5;
  expect(r.awardClear()).toEqual(['醉武松','金城不破軍旗']);
  expect(r.awardClear()).toEqual([]);
  r.recordDuelVictory('linchong');
  expect(r.collection?.owned.luzhishen).toBeUndefined();
  r.recordDuelVictory('luzhishen');
  expect(r.collection?.wearing.luzhishen).toBe('monk');
});

it('酒館只能招募本卷一位，合併升星可取得裝備',()=>{
  const r=play();
  const [a,b]=r.unlocked;
  r.recruitAtInn(a);
  r.recruitAtInn(b);
  expect(r.army.size).toBe(1);
  r.army.absorb(b);
  r.mergeGeneral(b,a);
  expect(r.collection?.gear).toContain(a);
});

function battle(id:string) {
  const c=collection(freshSave());
  const b=new Battle({generals:[{heroId:id,copies:1}],spawns:[{enemy:'guard',count:2,gap:0,delay:0}],collection:c,
    gateHp:20,scale:10,weaknessRevealed:false,buffs:emptyBuffs()},new Rng(7));
  for(let n=0;n<90&&!b.enemies.length;n++) b.step();
  for(let n=0;n<45 && b['crossing'].size;n++) b.step();
  expect(b['crossing'].size).toBe(0);
  const h=b.heroes[0];
  b.enemies.forEach((e,i)=>{e.x=h.x+7+i*3;e.y=h.y});
  return {b,c,h};
}

it('林沖的造型不改傷害，裝備才會貫穿後排',()=>{
  const {b,c,h}=battle('linchong');
  const rear=b.enemies[1];
  c.wearing.linchong='heaven';
  expect(b['heroAttack'](h)).toBe(true);
  expect(b.enemies[0].hp).toBeLessThan(b.enemies[0].maxHp);
  expect(rear.hp).toBe(rear.maxHp);
  c.gear.push('linchong');
  b['heroAttack'](h);
  expect(rear.hp).toBeLessThan(rear.maxHp);
});

it('李逵的裝備帶來攻速加成，擊倒 4 人後封頂',()=>{
  const {b,c,h}=battle('likui');
  const base=b['heroSpeedMult'](h);
  c.gear.push('likui');
  h.kills=10;
  expect(b['heroSpeedMult'](h)).toBeCloseTo(base*1.32);
});

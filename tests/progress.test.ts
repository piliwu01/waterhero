import { it,expect } from 'vitest';
import { Battle,emptyBuffs } from '../src/core/battle';
import { Rng } from '../src/core/rng';
import { COMBOS,ROARS } from '../src/data/combos';
import { VOLUMES } from '../src/data/volumes';
import { grade,recordGrade,reviewAnswer } from '../src/core/progress';
import type {Run} from '../src/core/run';
import { freshSave,loadSave,MemoryStorage,recordWrong,writeSave } from '../src/save/save';

function fight(ids:readonly string[],enemy='shield') {
  const b=new Battle({
    incidents:'fog',generals:ids.map(heroId=>({heroId,copies:1})),
    spawns:[{enemy,count:1,gap:1,delay:0}],scale:80,bossScale:40,finalChallenge:true,
    buffs:emptyBuffs(),gateHp:20,weaknessRevealed:false,
  },new Rng(6));
  for(let i=0;!b.enemies.length && i<90;i++)b.step();
  return b;
}
for (const c of COMBOS) it(c.name+' 需要兩人存活，同波不重複',()=>{
  const b=fight(c.pair);
  b.step();
  const e=b.enemies[0];
  e.x=b.heroes[0].x+12;
  b.time=2;
  b.heroes[1].alive=false;
  b.step();
  expect(b.combo).toBeUndefined();
  b.heroes[1].alive=true;
  b.step();
  expect(b.combo?.id).toBe(c.id);
  if(c.id==='plan')expect(b.orders).toBe(40);
  else if(c.id==='wind')expect(b['windUntil']).toBeGreaterThan(b.time);
  else expect(e.hp).toBeLessThan(e.maxHp);
  b.combo=undefined;
  b.time+=4;
  b.step();
  expect(b.combo).toBeUndefined();
});
it('八卷各有台詞，半血只出一次題，答對暈眩，答錯全軍受傷',()=>{
  for(const v of VOLUMES){
    expect(ROARS[v.boss]).toBeTruthy();
    for(const ok of [true,false]){
      const b=fight(['linchong','likui'],v.boss);
      b.step();
      const boss=b.enemies[0];
      boss.hp=boss.maxHp*.5;
      b.step();
      expect(b.challenge).toBe(boss);
      const time=b.time;
      b.step();
      expect(b.time).toBe(time);
      b.answerChallenge(ok);
      if(ok)expect(boss.stunUntil).toBe(time+3);
      else expect(b.heroes.every(h=>h.hp<h.maxHp)).toBe(true);
      b.step();
      expect(b.challenge).toBeUndefined();
    }
  }
});
it('中頭目不狂暴',()=>{
  const b=fight(['linchong'],'leopard');
  b.step();b.enemies[0].hp=10;b.step();
  expect(b.challenge).toBeUndefined();
});
it('只記最高評價，零場單挑不算全勝，城防補回仍記錄損失',()=>{
  const s=freshSave();
  const r={phase:'won',volume:VOLUMES[0],log:Array.from({length:6},()=>({correct:5,asked:5,gateLost:0})),duels:0,victories:0} as Run;
  expect(grade(r).earned).not.toContain('duelist');
  r.duels=r.victories=1;
  expect(recordGrade(s,r)).toContain('單挑全勝');
  expect(recordGrade(s,r)).toEqual([]);
  r.log[0].gateLost=7;
  expect(grade(r).earned).not.toContain('intact');
  recordGrade(s,r);
  expect(s.records?.[1].best).toBe(5);
  r.phase='lost';
  expect(grade(r).earned).toEqual([]);
});
it('連續訂正跨重開保存，答錯重算，重複收錄不再給點，舊存檔補發戴宗',()=>{
  const s=freshSave(), store=new MemoryStorage();
  s.cleared.push(1);
  recordWrong(s,['x']);
  expect(reviewAnswer(s,'x',true).bonus).toBe(1);
  recordWrong(s,['x']);
  expect(reviewAnswer(s,'x',true).removed).toBe(false);
  writeSave(store,s);
  const d=loadSave(store).data;
  expect(d.unlocked).toContain('daizong');
  expect(reviewAnswer(d,'x',true).removed).toBe(true);
  expect(d.wrongBook.x).toBeUndefined();
  recordWrong(d,['x']);
  reviewAnswer(d,'x',true);
  reviewAnswer(d,'x',false);
  expect(reviewAnswer(d,'x',true).removed).toBe(false);
  expect(d.merit).toBe(1);
});

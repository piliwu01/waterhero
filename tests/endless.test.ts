import {expect,it} from 'vitest';
import { ENDLESS, siegeWave, siegeScore, beatsBest } from '../src/core/endless';
import { Run } from '../src/core/run';
import { Rng } from '../src/core/rng';
import { INITIAL_HEROES } from '../src/data/heroes';
import { BOSSES } from '../src/data/enemies';
import { VOLUMES } from '../src/data/volumes';
import { TIANSHU } from '../src/data/tianshu';
import { C } from '../src/data/constants';
import { freshSave,MemoryStorage,loadSave,writeSave } from '../src/save/save';
import type { Question } from '../src/core/quiz';

const bank:Question[]=Array.from({length:130},(_,i)=>({
  id:'q'+i,text:'題目'+i,options:['一','二','三','四'],answer:0,difficulty:'中',
  unit:VOLUMES[i%8].title
}));
const make=()=>new Run(ENDLESS,bank,INITIAL_HEROES,new Rng(7));
function fight(r:Run){
  for(let i=0;i<5;i++)r.answer(0);
  r.finishQuiz();
  return r.startBattle();
}
function clear(r:Run){
  const b=fight(r);
  // 排程測試只快轉勝利，另外以實際戰鬥驗證全滅和超時。
  b['queue']=[];
  b.step();
  r.endBattle();
}
function atBoss(){
  const r=make();
  for(let i=0;i<9;i++)clear(r);
  return r;
}

it('八卷循環至第 200 波，只有尾數 5 和 0 出現頭目與魔王',()=>{
  const r=make();
  for(let i=0;i<200;i++){
    expect(r.wave).toBe(i);
    expect(r.questions).toHaveLength(5);
    expect(r.isJudgmentWave).toBe(false);
    expect(r.questions.some(q=>q.revealsWeakness)).toBe(i%10===9);
    const leaders=r.spawns.map(g=>BOSSES[g.enemy]).filter(Boolean);
    expect(leaders.length).toBe(i%5===4?1:0);
    if(i%10===4)expect(leaders[0].mid).toBe(true);
    if(i%10===9)expect(leaders[0].id).toBe(VOLUMES[Math.floor(i/10)%8].boss);
    clear(r);
    expect(r.boonPending).toBe(i%10===9);
    if(r.boonPending)r.chooseBoon('attack');
  }
  expect(r.phase).toBe('quiz');
  expect(r.boons.attack).toBe(20);
  expect(siegeWave(80).scale).toBeGreaterThan(siegeWave(0).scale);
});

it('魔王全滅只扣一次，重答 5 題，弱點重設，城防歸零才結束',()=>{
  const r=atBoss();
  for(const hp of [13,6,0]){
    const ids=r.questions.map(q=>q.id);
    const b=fight(r);
    expect(r.weaknessRevealed).toBe(true);
    b.runToEnd();
    expect(b.wiped).toBe(true);
    r.endBattle();
    expect(r.gate).toBe(hp);
    expect(r.wave).toBe(9);
    expect(r.boonPending).toBe(false);
    if(hp>0){
      expect(r.answers).toHaveLength(0);
      expect(r.weaknessRevealed).toBe(false);
      expect(r.questions.every(q=>!ids.includes(q.id))).toBe(true);
      expect(()=>r.finishQuiz()).toThrow();
    }
  }
  expect(r.phase).toBe('lost');
  expect(siegeScore(r.log)).toEqual({wave:10,asked:60,correct:60});
});

it('魔王超時同樣扣 7 點且不給守城獎金，打贏後才可選擇一次強化',()=>{
  const r=atBoss(),b=fight(r);
  b.summonSoldier('bu');
  b.time=C.battle.maxSeconds;
  b.step();
  expect(b.timedOut).toBe(true);
  r.endBattle();
  expect(r.gate).toBe(13);
  expect(r.waveReward?.gate).toBe(0);
  expect(()=>r.chooseBoon('wall')).toThrow();
  clear(r);
  expect(r.wave).toBe(10);
  expect(r.currentQuestion).toBeNull();
  expect(()=>r.finishQuiz()).toThrow();
  r.chooseBoon('wall');
  expect([r.gate,r.gateMax]).toEqual([18,25]);
  expect(()=>r.chooseBoon('income')).toThrow();
  expect(r.currentQuestion).toBeTruthy();
});

it('強化立即生效並延續，新局不繼承',()=>{
  const r=atBoss();
  clear(r);
  const before=r.silver;
  r.chooseBoon('income');
  expect(r.silver).toBe(before+8);
  for(let i=0;i<10;i++)clear(r);
  r.chooseBoon('attack');
  expect(r.earnedThisWave).toBe(C.economy.basePerWave+8);
  expect(fight(r).setup.allyAttackMultiplier).toBeCloseTo(1.5*1.15);
  expect(make().boons).toEqual({income:0,attack:0,wall:0});
});
it('無盡集齊天書後不再每 4 轉強制補滿城防',()=>{
  const r=make();
  r.tianshu=TIANSHU.filter(t=>t.id!=='jintang').map(t=>t.id);
  r.tianshuOffers=['jintang'];
  r.gate=3;
  r.chooseTianshu('jintang');
  expect(r.gate).toBe(r.gateMax);
  expect(r.nextTianshuAt).toBeNull();
});
it('本機最高波次優先，同波比整備正確率，重開後依帳號分開',()=>{
  const s=freshSave(),store=new MemoryStorage();
  const best={wave:10,correct:40,asked:50};
  s.siegeRecords={one:best};
  writeSave(store,s);
  const d=loadSave(store).data;
  expect(d.siegeRecords?.one).toEqual(best);
  expect(d.siegeRecords?.two).toBeUndefined();
  expect(beatsBest({wave:9,correct:45,asked:45},best)).toBe(false);
  expect(beatsBest({wave:10,correct:45,asked:55},best)).toBe(true);
  expect(beatsBest({wave:11,correct:31,asked:55},best)).toBe(true);
});

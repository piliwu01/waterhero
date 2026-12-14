import { VOLUMES } from '../data/volumes';
import { HEROES } from '../data/heroes';
import type { Volume } from '../data/types';
import type { WaveLog } from './run';

export const ENDLESS:Volume={
  id:0,endless:true,name:'無盡守城',title:'死守梁山',background:'liangshan',terrain:'marsh',
  roster:HEROES.map(h=>h.id),leads:[],unlocks:[],aliases:[],waves:[],boss:VOLUMES[0].boss,scale:1,
};

// wave 從 0 起算。每十波更換敵軍，循環八卷，強度繼續提升。
export function siegeWave(wave:number){
  const cycle=Math.floor(wave/10), index=wave%10;
  const army=VOLUMES[cycle%VOLUMES.length];
  const template=[0,1,1,4,2,4,4,3,4,5][index];
  const strength=1+cycle*.7+cycle*cycle*.65;
  const scale=army.scale*(.25+index*.19+cycle*.5)*strength;
  const bossScale=(army.bossScale??1)*(index===4?.88:1.1)*strength;
  return {army,spawns:army.waves[template],scale,bossScale,mid:index===4,boss:index===9};
}

export const BOONS=[
  {id:'attack',name:'振奮軍心',desc:'全軍基礎攻擊 +15%'},
  {id:'wall',name:'加固寨牆',desc:'城防上限 +5，立即修復 5 點'},
  {id:'income',name:'開倉濟軍',desc:'往後每波多領 8 兩'},
] as const;
export type Boon=typeof BOONS[number]['id'];
export interface SiegeRecord {wave:number;correct:number;asked:number}
export function siegeScore(log:WaveLog[]):SiegeRecord{
  return log.reduce((s,w)=>({wave:w.wave+1,correct:s.correct+w.correct,asked:s.asked+w.asked}),
    {wave:0,correct:0,asked:0});
}
export function beatsBest(score:SiegeRecord,old?:SiegeRecord){
  return score.asked>0 && (!old || score.wave>old.wave ||
    (score.wave===old.wave && score.correct*old.asked>old.correct*score.asked));
}
export function recordText(s?:SiegeRecord){
  return s?.asked?'第 '+s.wave+' 波 ・ 正確率 '+Math.round(100*s.correct/s.asked)+'%':'尚無紀錄';
}

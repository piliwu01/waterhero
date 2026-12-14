import type { Run } from './run';
import type { SaveData } from '../save/save';
import { collection, discover } from './collection';

export const grades = [
  ['C','險中求勝'],['B','初入江湖'],['A','梁山好漢'],
  ['S','一夫當關'],['SS','威震天下'],['SSS','梁山傳奇'],
] as const;
export const feats = {perfect:'整備全對', intact:'城防無損', duelist:'單挑全勝'} as const;
export type Feat=keyof typeof feats;
export interface RecordCard { best:number; earned:Feat[] }

export function grade(run:Run) {
  const earned:Feat[]=[];
  const won=run.phase==='won' && run.log.length===run.volume.waves.length;
  const questions=run.log.reduce((n,w)=>n+w.asked,0);
  const correct=run.log.reduce((n,w)=>n+w.correct,0);
  const loss=run.log.reduce((n,w)=>n+w.gateLost,0);
  if(won && questions && correct===questions) earned.push('perfect');
  if(won && !loss) earned.push('intact');
  if(won && run.duels>0 && run.victories===run.duels) earned.push('duelist');
  const score=Math.round(70*correct/Math.max(1,questions)+Math.max(0,20-loss*2)+
    (run.duels?10*run.victories/run.duels:0));
  const rank=!won?0:earned.length===3?5:score>=90?4:score>=80?3:score>=65?2:score>=50?1:0;
  return {rank,earned,correct,questions,loss};
}

export function recordGrade(save:SaveData,run:Run) {
  const {rank,earned}=grade(run);
  if(run.phase!=='won')return [];
  const records=save.records??={};
  const card=records[run.volume.id]??={best:rank,earned:[]};
  card.best=Math.max(rank,card.best);
  const news:string[]=[];
  for(const f of earned) if(!card.earned.includes(f)){
    card.earned.push(f);
    news.push(feats[f]);
  }
  const c=collection(save);
  if(earned.includes('duelist') && discover(c,'linchong','champion')) news.push('林沖・擂臺霸主');
  if(earned.includes('perfect') && discover(c,'wuyong','scholar')) news.push('吳用・文曲星');
  return news;
}

/** 每題首次訂正給一次獎勵。錯題移除後仍保留領取紀錄。 */
export function reviewAnswer(save:SaveData,id:string,ok:boolean) {
  if(!save.wrongBook[id])return {removed:false,bonus:0};
  const streaks=save.reviewStreaks??={};
  const claimed=save.reviewClaimed??={};
  if(!ok){
    save.wrongBook[id]++;
    delete streaks[id];
    return {removed:false,bonus:0};
  }
  const bonus=claimed[id]?0:1;
  claimed[id]=true;
  save.merit+=bonus;
  const removed=!!streaks[id];
  if(removed){
    delete save.wrongBook[id];
    delete streaks[id];
  }else streaks[id]=true;
  return {removed,bonus};
}

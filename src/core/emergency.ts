import type { Run } from './run';
import { HERO_BY_ID } from '../data/heroes';
import { BOOK_BY_ID } from '../data/books';
import { FACTIONS } from '../data/factions';
import { starOf } from './roster';

export interface BellResult {
  title:string;
  detail:string;
  arrivals:number[];
  promotions:number[];
  restored:number[];
}

function group(items:string[]){
  const counts=new Map<string,number>();
  for(const item of items)counts.set(item,(counts.get(item)??0)+1);
  return Array.from(counts,([name,n])=>n>1?name+' ×'+n:name);
}

/** 以本次結算的實際差額為準，包含聚寶篇、銀兩連線和滿員補償。 */
export function collectEmergency(run:Run):BellResult {
  const battle=run.battle;
  if(!battle||run.phase!=='battle')throw Error('緊急敲鐘只限戰鬥中使用。');
  const before=new Map(battle.heroes.map(h=>[h.uid,h.star]));
  const silver=run.silver;
  const outcome=run.collect();
  const newcomers=battle.heroes.filter(h=>h.alive&&!before.has(h.uid));
  const names=group(newcomers.filter(h=>!h.heroId).map(h=>FACTIONS[h.faction].troop));
  const promotions:number[]=[];
  const restored:number[]=[];
  const rewards:string[]=[];
  for(const id of new Set(outcome.heroes)){
    const unit=battle.done?undefined:battle.heroes.find(h=>h.alive&&h.heroId===id);
    const name=HERO_BY_ID[id].name;
    const copies=run.army.copies.get(id)??0;
    const previous=copies-outcome.heroes.filter(x=>x===id).length;
    if(!unit){names.push(name+'入冊');continue}
    const joined=!before.has(unit.uid);
    const promoted=unit.star>(before.get(unit.uid)??starOf(previous));
    if(promoted)promotions.push(unit.uid);
    else if(!joined)restored.push(unit.uid);
    names.push(name+(joined&&previous>0?'歸隊':'')+(promoted?'升至 '+unit.star+' 星':joined?'':'補滿體力'));
  }
  const gain=run.silver-silver;
  if(gain>0)rewards.push('銀兩 +'+gain+(run.overflowTroops?(battle.done?'（含波末折銀）':'（含滿員補償）'):''));
  rewards.push(...group(outcome.books.map(id=>BOOK_BY_ID[id].name)));
  const title=newcomers.length?'援軍趕到！':promotions.length?'武將升星！':
    restored.length?'武將回復！':names.length?'好漢入冊':rewards.length?'補給送達！':'本次未連線';
  return {title,detail:[...names,...rewards].join('、')||'未獲得援軍或物資',
    arrivals:newcomers.map(h=>h.uid),promotions,restored};
}

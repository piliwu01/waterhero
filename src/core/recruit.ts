import { HERO_BY_ID, HEROES } from '../data/heroes';
import { tales } from '../data/tales';
import type { SaveData } from '../save/save';
import type { Captain } from './captain';
import type { Look } from './collection';

export const tiers=['R','SR','SSR','UR','SP'] as const;
export type Tier=typeof tiers[number];
export const rates=[50,30,15,4,1];
export interface Card { id:string; tier:Tier }
export interface Pull extends Card { repeat:boolean; tokens:number; wild:boolean; story?:string; extraWild?:boolean; guarantee?:Tier }
export interface Album {
  tickets:number; total:number; sinceSSR:number; sinceUR:number; choices:number;
  correct:number; corrections:number; claims:string[];
  cards:Record<string,Tier[]>; tokens:Record<string,number>; wild:number;
  tales:string[]; solved:string[]; skins:Record<string,Look[]>; equipped:Record<string,Look>;
  last:Pull[];
}
export function newAlbum():Album {
  return {tickets:10,total:0,sinceSSR:0,sinceUR:0,choices:0,correct:0,corrections:0,claims:[],
    cards:{},tokens:{},wild:0,tales:[],solved:[],skins:{},equipped:{},last:[]};
}
export function album(save:SaveData,key:string):Album {
  const records=save.albums??={};
  return records['player:'+key]??=newAlbum();
}
export function earnAnswer(a:Album,perfect:boolean){
  a.correct=(a.correct+1)%10;
  const n=Number(!a.correct)+Number(perfect);
  a.tickets+=n;
  return n;
}
export function earnReview(a:Album,id:string){
  if(a.claims.includes('review:'+id))return 0;
  a.claims.push('review:'+id);
  a.corrections=(a.corrections+1)%5;
  if(!a.corrections){a.tickets++;return 1}
  return 0;
}
export function milestone(a:Album,kind:'clear'|'sss'|'raid'|'weekly',id:string|number){
  const claim=kind+':'+id;
  if(a.claims.includes(claim))return 0;
  a.claims.push(claim);
  const n={clear:3,sss:5,raid:2,weekly:3}[kind];
  a.tickets+=n;
  return n;
}

function collect(a:Album,id:string,tier:Tier):Pull{
  const owned=a.cards[id]??=[];
  const repeat=owned.includes(tier);
  const wild=repeat&&owned.length===tiers.length;
  const tokens=repeat?[1,2,3,5,10][tiers.indexOf(tier)]:0;
  if(!repeat)owned.push(tier);
  else if(wild)a.wild+=tokens;
  else a.tokens[id]=(a.tokens[id]??0)+tokens;
  return {id,tier,repeat,wild,tokens};
}
export function drawCards(a:Album,n:1|10,random=Math.random){
  if((n!==1&&n!==10)||a.tickets<n)return [];
  a.tickets-=n;
  const results:Pull[]=[];
  for(let j=0;j<n;j++){
    const roll=random()*100;
    let sum=0;
    let rank=rates.findIndex(p=>(sum+=p)>roll);
    const floor=a.sinceUR>=29?3:a.sinceSSR>=9?2:0;
    const guarantee=rank<floor?tiers[floor]:undefined;
    rank=Math.max(rank,floor);
    a.sinceSSR=rank>=2?0:a.sinceSSR+1;
    a.sinceUR=rank>=3?0:a.sinceUR+1;
    const hero=HEROES[Math.floor(random()*HEROES.length)];
    const card=collect(a,hero.id,tiers[rank]);
    if(guarantee)card.guarantee=guarantee;
    a.total++;
    if(a.total%60===0)a.choices++;
    if(a.total%5===0){
      const missing=tales.filter(t=>!a.tales.includes(t.id));
      if(missing.length){
        card.story=missing[Math.floor(random()*missing.length)].id;
        a.tales.push(card.story);
      }else {a.wild++;card.extraWild=true}
    }
    results.push(card);
  }
  a.last=results;
  return results;
}
export function chooseSP(a:Album,id:string){
  if(!a.choices||!Object.hasOwn(HERO_BY_ID,id)||a.cards[id]?.includes('SP'))return false;
  a.choices--;
  a.last=[collect(a,id,'SP')];
  return true;
}
export function solveTale(a:Album,id:string,choice:number){
  const t=tales.find(x=>x.id===id);
  if(!t||!a.tales.includes(id)||a.solved.includes(id)||choice!==t.answer)return false;
  a.solved.push(id);a.tickets++;
  return true;
}
export function exchange(a:Album,c:Captain|undefined,id:string,reward:'tie'|'rare'|'heaven'){
  if(!a.cards[id]?.length)return false;
  const cost=reward==='tie'?5:10;
  const own=a.tokens[id]??0;
  if(own+a.wild<cost)return false;
  if(reward==='tie'){
    if(!c||(c.ties[id]??0)>=12||c.sworn.includes(id))return false;
    c.ties[id]=(c.ties[id]??0)+1;
  }else{
    const list=a.skins[id]??=[];
    if(list.includes(reward))return false;
    list.push(reward);
    a.equipped[id]=reward;
  }
  a.tokens[id]=Math.max(0,own-cost);
  a.wild-=Math.max(0,cost-own);
  return true;
}

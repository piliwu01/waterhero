import type { Progress } from './awakening';
import type { Battle } from './battle';
import { HERO_BY_ID } from '../data/heroes';

export const coats=['橘貓','白貓','黑貓','柴犬','黑犬','柯基'];
// 造型只影響外觀，不加數值。id 會寫進存檔，只增不改。
export const dyes=[
  {id:'red',name:'赤紅',color:'#c8503f'},
  {id:'blue',name:'靛青',color:'#3f7fc4'},
  {id:'green',name:'松綠',color:'#4c9c72'},
  {id:'purple',name:'絳紫',color:'#9a62b8'},
  {id:'gold',name:'杏黃',color:'#e0a840'},
  {id:'ink',name:'墨灰',color:'#6d7082'},
];
export const hats=[
  {id:'hat',name:'斗笠'},
  {id:'scarf',name:'頭巾'},
  {id:'flower',name:'簪花'},
  {id:'scholar',name:'書生帽'},
];
export interface Captain extends Progress {
  name:string;
  coat:number;
  dye?:string; // 衣色編號，沒有就是原色
  hat?:string; // 頭飾編號，沒有就是原樣
  merit:number;
  ties:Record<string,number>;
  sworn:string[];
  memories:Record<number,number>;
}
export function createCaptain(name:string,coat:number):Captain {
  return {name:Array.from(name.trim()).slice(0,6).join('')||'小山風',coat:coats[coat]?coat:0,merit:0,ties:{},sworn:[],memories:{}};
}
export const ranks=['無名小卒','巡山隊正','守寨統領','梁山頭領'];
export const steps=[0,15,50,120];
export const rankOf=(c:Captain)=>steps.filter(x=>x<=c.merit).length-1;
export const titles=['初上梁山','聽風辨路','一呼百應','義薄雲天'];
export const levels=['初識','相知','並肩','生死之交','結義'];
export function bond(c:Captain,id:string){
  const n=c.ties[id]||0;
  return c.sworn.includes(id)?4:n>=12?3:n>=6?2:n>=3?1:0;
}
export function swear(c:Captain,id:string){
  if(!HERO_BY_ID[id]||bond(c,id)!==3)return false;
  c.sworn.push(id);
  return true;
}
export const charges=(correct:number)=>correct>=5?2:correct>=3?1:0;

// 布陣完畢後才發動，避免拖曳、重繪與戰中敲鐘重複套用。
export function rally(c:Captain,b:Battle,correct:number){
  const count=charges(correct);
  const partners:string[]=[];
  if(count)for(const u of b.heroes){
    const ally=u.heroId && bond(c,u.heroId)>=2;
    u.guardHits=(u.guardHits||0)+count+(ally?1:0);
    if(correct===5 && u.heroId && c.sworn.includes(u.heroId))partners.push(u.heroId);
  }
  if(partners.length)for(const u of b.heroes)u.guardHits=(u.guardHits||0)+1;
  return partners;
}

export function settleCaptain(c:Captain,correct:number,participants:string[],speaker?:string){
  const before=rankOf(c);
  c.merit+=correct;
  const news=[c.name+'・功勳 +'+correct];
  if(rankOf(c)>before)news.push('晉升 '+ranks[rankOf(c)]);
  const friends=[];
  for(const id of new Set([...participants,speaker])){
    if(!id||!HERO_BY_ID[id]||!correct)continue;
    const old=bond(c,id);
    const n=correct===5?2:1;
    c.ties[id]=Math.min(12,(c.ties[id]||0)+n);
    if(bond(c,id)>old)news.push(HERO_BY_ID[id].name+'・'+levels[bond(c,id)]+(bond(c,id)===3?'（回江山圖結義）':''));
    if(old<3)friends.push(HERO_BY_ID[id].name);
  }
  if(friends.length)news.push(friends.join('、')+' 情義 +'+(correct===5?2:1)+'（上限 12）');
  return news.join('　');
}

import {keepsOrder} from './options';
import { HERO_BY_ID } from '../data/heroes';
import { VOLUMES } from '../data/volumes';
import type { Question } from './quiz';

export type Identity = {id:string;role:'teacher'|'student';mustChange:boolean};
export type Phase = 'waiting'|'active'|'paused'|'won'|'ended';
export const RAID_REWARD = 3;
export const roster = ['wusong','linchong','luzhishen','likui','huarong','songjiang','wuyong','zhangshun','ruanxiaoqi','yanqing'];
export type Action = 'create'|'join'|'view'|'start'|'pause'|'resume'|'end'|'answer'|'leave';
export interface Input {
  since?:number; action:Action; code:string; volume?:number; /** 錯題魔王：出題班級。 */ mistakes?:string; minutes?:number; team?:string[]; seq?:number; choice?:number; support?:boolean;
}
interface Player {
  name:string; team:string[]; total:number; correct:number; streak:number; best:number;
  damage:number; support:number; progress:number; block:number; prev:number;
  offset:number; nextAt:number; feedback?:{ok:boolean;solution:string;why:string;damage:number;boost:number;choice:number;id:string;fixed?:boolean};
}
export interface RaidStrike {
  seq:number; team:string; hero:string; damage:number; left:number;
  critical:boolean; assist:boolean; boost:number;
}
export interface Room {
  strikes?:RaidStrike[];
  /** 錯題魔王的班級與收錄的錯題數。 */
  focus?:{name:string;count:number};
  key:string; owner:string; volume:number; minutes:number; phase:Phase; deadline:number; remaining:number;
  hp:number; max:number; players:Record<string,Player>; serial:number; deck:number[];
  boosts:{id:string;power:number}[]; log:string[]; hits:number;
}
export class RaidError extends Error {
  constructor(message:string,public status=400) {super(message)}
}
function check(ok:unknown,msg:string,status=400): asserts ok {
  if(!ok) throw new RaidError(msg,status);
}
/** 錯題魔王最多取全班最常錯的 30 題，不足 10 題就用其他題目補滿。 */
export const FOCUS={max:30,min:10};
export function createRoom(user:Identity,input:Input,bank:Question[],mistakes?:{name:string;ids:string[]}):Room {
  check(user.role==='teacher','只有老師可以開房。',403);
  const {volume,minutes}=input;
  check(volume && VOLUMES.some(v=>v.id===volume) && minutes && [5,10,15].includes(minutes),'請選擇卷別與時間。');
  let deck=bank.map((_,i)=>i);
  let focus:Room['focus'];
  if(mistakes){
    const at=new Map(bank.map((q,i)=>[q.id,i]));
    const picked=mistakes.ids.flatMap(id=>at.get(id)??[]).slice(0,FOCUS.max);
    check(picked.length,'這個班目前沒有待訂正的錯題，請改用一般題庫。');
    focus={name:mistakes.name,count:picked.length};
    const rest=deck.filter(i=>!picked.includes(i));
    while(picked.length<FOCUS.min&&rest.length)picked.push(rest.splice(Math.floor(Math.random()*rest.length),1)[0]);
    deck=picked;
  }
  check(deck.length,'題庫尚未就緒。');
  for(let i=deck.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  return {focus,key:crypto.randomUUID(),owner:user.id,volume,minutes,phase:'waiting',deadline:0,remaining:minutes*60000,
    hp:0,max:0,players:{},serial:0,deck,boosts:[],log:[],hits:0};
}
function current(r:Room,p:Player,bank:Question[]) {
  return bank[r.deck[(p.offset+p.total)%r.deck.length]];
}
export function tick(r:Room,now:number) {
  if(r.phase==='active' && now>=r.deadline) {r.phase='ended';r.remaining=0;return true}
  return false;
}
export function act(r:Room,user:Identity,i:Input,bank:Question[],now:number) {
  const host=user.id===r.owner && user.role==='teacher';
  const id='u'+user.id;
  let p=r.players[id];
  if(i.action==='join' && !p) {
    check(user.role==='student','請使用學生帳號加入。',403);
    check(r.phase==='waiting','這場已開始或結束，請等下一場。');
    check(Object.keys(r.players).length<60,'房間已滿。');
    const t=i.team;
    check(Array.isArray(t)&&t.length===3&&new Set(t).size===3&&t.every(x=>roster.includes(x)),'請挑選 3 位不同的好漢。');
    const name=HERO_BY_ID[t[0]].name+'隊 '+String(++r.serial).padStart(2,'0');
    p=r.players[id]={name,team:t,total:0,correct:0,damage:0,support:0,progress:0,streak:0,best:0,
      block:0,prev:-1,offset:(r.serial-1)%r.deck.length,nextAt:0};
  }
  check(host || (p && user.role==='student'),'尚未加入這個房間。',403);
  if(i.action==='leave') {
    check(p && r.phase==='waiting','開戰後不能移除隊伍。');
    delete r.players[id];return null;
  }
  if(i.action==='answer') {
    check(p && r.phase==='active','尚未開戰、暫停中或已結束。');
    check(i.seq===p.total,'此題已結算，請看下一題。',409);
    check(typeof i.choice==='number' && Number.isInteger(i.choice) && i.choice>=0 && i.choice<4,'請選擇答案。');
    check(now>=p.nextAt,'請先閱讀題目。');
    const q=current(r,p,bank), ok=q.answer===i.choice;
    const hero=HERO_BY_ID[p.team[p.total%3]];
    const aid=!!i.support;
    let damage=0,boost=0;
    p.total++;p.nextAt=now+1200;
    if(ok) {
      p.correct++;p.block++;p.streak++;p.best=Math.max(p.best,p.streak);
      const ally=r.boosts.findIndex(x=>x.id!==id);
      const bonus=ally<0?0:r.boosts[ally].power;
      if(ally>=0) r.boosts.splice(ally,1);
      if(aid && Object.keys(r.players).length>1 && !r.boosts.some(x=>x.id===id)) {
        boost=['jun','shui'].includes(hero.faction)?8:6;
        r.boosts.push({id,power:boost});p.support++;
      }
      damage=Math.min(r.hp,(boost?8:12)+Math.min(p.streak-1,3)+bonus+(['ma','bu'].includes(hero.faction)?2:0));
      r.hp-=damage;p.damage+=damage;r.hits++;
      // 保留足以涵蓋整班連續兩輪的命中紀錄，投影只取尚未播放的部分。
      const strikes=r.strikes??=[];
      strikes.push({seq:r.hits,team:p.name,hero:hero.id,damage,left:r.hp,critical:p.streak%3===0,assist:bonus>0,boost});
      if(strikes.length>128)strikes.shift();
      r.log.unshift(p.name+' · '+hero.name+'  −'+damage+(bonus?'　合擊！':'')+(boost?'　助威 +'+boost:''));
      r.log.length=Math.min(r.log.length,5);
      if(!r.hp) {r.remaining=r.deadline-now;r.phase='won'}
    } else p.streak=0;
    if(p.total%5===0) {
      if(p.prev>=0)p.progress=Math.max(p.progress,p.block-p.prev);
      p.prev=p.block;p.block=0;
    }
    p.feedback={ok,solution:'ABCD'[q.answer]+'　'+q.options[q.answer],why:q.explanation??'',damage,boost,choice:i.choice,id:q.id,fixed:keepsOrder(q)};
  } else if(i.action!=='view' && i.action!=='join' && i.action!=='create') {
    check(host,'只有開房老師可以控制戰局。',403);
    const count=Object.keys(r.players).length;
    if(i.action==='start' && r.phase==='waiting' && count) {
      r.hp=r.max=count*120;r.phase='active';r.deadline=now+r.remaining;
    } else if(i.action==='pause' && r.phase==='active') {
      r.remaining=r.deadline-now;r.phase='paused';
    } else if(i.action==='resume' && r.phase==='paused') {
      r.phase='active';r.deadline=now+r.remaining;
    } else if(i.action==='end' && ['waiting','active','paused'].includes(r.phase)) {
      if(r.phase==='active')r.remaining=r.deadline-now;
      r.phase='ended';
    }
    else throw new RaidError('目前無法進行這項操作。');
  }
  const members=Object.values(r.players);
  const awards=([['最佳輸出','damage'],['最佳支援','support'],['最佳進步','progress'],['連續答對','best']] as const).map(([label,k])=>{
    const value=Math.max(0,...members.map(m=>m[k]));
    const winners=members.filter(m=>value && m[k]===value);
    return {label,value,name:winners[0]?.name??'尚無',ties:winners.length};
  });
  const q=p && r.phase==='active'?current(r,p,bank):null;
  return {key:r.key,code:i.code,focus:r.focus,host,phase:r.phase,volume:r.volume,minutes:r.minutes,hp:r.hp,max:r.max,
    seconds:Math.max(0,Math.ceil((r.phase==='active'?r.deadline-now:r.remaining)/1000)),log:r.log,hits:r.hits,awards,
    strikes:host ? (r.strikes??[]).filter(hit=>hit.seq>(i.since??0)) : [],
    lineup:host ? [...new Set(members.flatMap(m=>m.team))].slice(0,3) : [],
    count:members.length,boosts:r.boosts.length,names:host&&r.phase==='waiting'?members.map(m=>m.name):[],
    me:p?{name:p.name,team:p.team,total:p.total,correct:p.correct,streak:p.streak,damage:p.damage,support:p.support,
      feedback:p.feedback,pending:r.boosts.some(x=>x.id===id)}:null,
    question:q?{text:q.text,options:q.options,image:q.image,fixed:keepsOrder(q)}:null};
}
export type Snapshot=NonNullable<ReturnType<typeof act>>;

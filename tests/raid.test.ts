import { it,expect } from 'vitest';
import { act,createRoom,tick,type Input,type Identity } from '../src/core/raid';
import type { Question } from '../src/core/quiz';
import data from '../public/questions.json';
import { freshSave } from '../src/save/save';
import { school } from './cloudFixture';

const teacher:Identity={id:'host',role:'teacher',mustChange:false};
const student=(id:string):Identity=>({id,role:'student',mustChange:false});
const bank:Question[]=[{id:'sample',text:'測試題',options:['一','二','三','四'],difficulty:'中',answer:0}];
const input:Input={code:'123456',action:'create',volume:2,minutes:5};
const team=['wuyong','linchong','wusong'];
function setup(n:number) {
  const room=createRoom(teacher,input,bank);
  const call=(u:Identity,action:Input['action'],fields:Partial<Input>={},now=0)=>act(room,u,{...input,action,...fields},bank,now);
  const players=Array.from({length:n},(_,i)=>student('s'+i));
  for(const p of players)call(p,'join',{team});
  return {room,players,call};
}
it('只有開房老師可以控場，拒絕冒用身分和無效隊伍',()=>{
  const {call,players}=setup(1);
  expect(()=>createRoom(players[0],input,bank)).toThrow();
  expect(()=>call({...teacher,id:'other'},'start')).toThrow();
  expect(()=>call(players[0],'start')).toThrow();
  expect(()=>call(student('other'),'join',{team:['wusong','wusong','wusong']})).toThrow();
  expect(()=>call(student('other'),'view')).toThrow();
  expect(call(players[0],'join',{team})?.count).toBe(1);
});
it('30 隊共享血量，重送、錯答都不會多扣血',()=>{
  const {call,players,room}=setup(30);
  expect(call(teacher,'start')?.max).toBe(3600);
  players.forEach((p,k)=>call(p,'answer',{seq:0,choice:k%2}));
  expect(room.hp).toBe(3600-15*12);
  expect(room.hits).toBe(15);
  expect(()=>call(players[0],'answer',{seq:0,choice:0},2000)).toThrow();
  expect(call(players[0],'view')?.me?.total).toBe(1);
  expect(call(teacher,'view')?.question).toBeNull();
  expect(call(players[0],'view')?.question).not.toHaveProperty('answer');
});
it('助威僅供隊友接力一次，答錯不消耗',()=>{
  const {call,players:[a,b],room}=setup(2);
  call(teacher,'start');
  call(a,'answer',{seq:0,choice:0,support:true});
  call(a,'answer',{seq:1,choice:0},2000);
  call(b,'answer',{seq:0,choice:2});
  expect(room.boosts).toHaveLength(1);
  expect(call(b,'answer',{seq:1,choice:0},2000)?.me?.feedback?.damage).toBe(22);
  expect(room.boosts).toHaveLength(0);
});
it('暫停保留時間，時間到後拒絕作答',()=>{
  const {call,players:[a],room}=setup(1);
  call(teacher,'start');
  expect(call(teacher,'pause',{},10000)?.seconds).toBe(290);
  expect(()=>call(a,'answer',{seq:0,choice:0})).toThrow();
  call(teacher,'resume',{},20000);
  expect(tick(room,309999)).toBe(false);
  expect(tick(room,310000)).toBe(true);
  expect(()=>call(a,'answer',{seq:0,choice:0})).toThrow();
});
it('進步獎比較相鄰兩組 5 題，結算後不可追加傷害',()=>{
  const {call,players:[a,b],room}=setup(2);
  call(teacher,'start');
  for(let i=0;i<10;i++)call(a,'answer',{seq:i,choice:i<4?1:0},i*2000);
  const awards=call(teacher,'view',{},20000)!.awards;
  expect(awards[2].value).toBe(4);
  expect(awards[3].value).toBe(6);
  for(let i=0;i<20 && room.hp>0;i++)call(b,'answer',{seq:i,choice:0},21000+i*2000);
  expect(room.phase).toBe('won');
  expect(room.hp).toBe(0);
  expect(()=>call(a,'answer',{seq:10,choice:0},61000)).toThrow();
  expect(call(a,'view')?.phase).toBe('won');
});

it('投影逐筆補收 30 隊同時命中，不靠 5 筆快報，也不傳給學生',()=>{
  const {call,players,room}=setup(30);
  call(teacher,'start');
  players.forEach(p=>call(p,'answer',{seq:0,choice:0}));
  expect(room.log.length).toBe(5);
  const wave=call(teacher,'view',{since:0})!.strikes;
  expect(wave).toHaveLength(30);
  expect(wave.at(-1)?.left).toBe(room.hp);
  expect(call(teacher,'view',{since:21})!.strikes).toEqual(wave.slice(21));
  expect(call(teacher,'view',{since:30})!.strikes).toHaveLength(0);
  expect(call(players[0],'view')!.strikes).toHaveLength(0);
});

it('連對每 3 題顯示暴擊，錯答中斷連對，最後一擊只有 1 筆',()=>{
  const {call,players:[p]}=setup(1);
  call(teacher,'start');
  const answers=[0,0,0,1,0,0,0,0,0,0];
  for(let i=0;i<answers.length;i++){
    const state=call(p,'answer',{seq:i,choice:answers[i]},2000*i)!;
    if(state.phase==='won')break;
  }
  const strikes=call(teacher,'view')!.strikes;
  expect(strikes.filter(a=>a.critical).map(a=>a.seq)).toEqual([3,6]);
  expect(strikes[2].hero).toBe(team[2]);
  expect(strikes.filter(a=>a.left===0)).toHaveLength(1);
  expect(strikes.reduce((n,a)=>n+a.damage,0)).toBe(120);
});

const many:Question[]=Array.from({length:50},(_,i)=>({...bank[0],id:'q'+i}));
it('錯題魔王只取最常錯的 30 題，不足 10 題補滿，沒有錯題時拒絕',()=>{
  const ids=(n:number)=>Array.from({length:n},(_,i)=>'q'+i);
  const deck=(list:string[])=>createRoom(teacher,input,many,{name:'測試班',ids:list});
  const full=deck(ids(40));
  expect([...full.deck].sort((a,b)=>a-b)).toEqual(Array.from({length:30},(_,i)=>i));
  expect(full.focus).toEqual({name:'測試班',count:30});
  const few=deck([...ids(3),'已下架']);
  expect(few.deck).toHaveLength(10);
  expect(new Set(few.deck).size).toBe(10);
  expect([0,1,2].every(i=>few.deck.includes(i))).toBe(true);
  expect(few.focus?.count).toBe(3);
  expect(()=>deck(['已下架'])).toThrow('沒有待訂正');
  expect(createRoom(teacher,input,many).focus).toBeUndefined();
});
it('開房時由伺服器讀取該班錯題，學生不能冒用',async({onTestFinished})=>{
  const {call,sql,room,close}=school();onTestFinished(close);
  void sql;
  const wrong=data.questions.slice(0,12).map(q=>q.id);
  await call('a',{op:'save',save:{...freshSave(),wrongBook:Object.fromEntries(wrong.map(id=>[id,1]))},credits:[]});
  const create={code:'123456',action:'create',volume:1,minutes:5,mistakes:'測試班'};
  expect((await room('a',create)).status).toBe(403);
  expect((await room('t',{...create,mistakes:'不存在'})).status).toBe(400);
  const res=await room('t',create);
  expect(res.status).toBe(200);
  expect((await res.json()).focus).toEqual({name:'測試班',count:12});
  expect((await room('a',{code:'123456',action:'join',team})).status).toBe(200);
  await room('t',{code:'123456',action:'start'});
  const view=await (await room('a',{code:'123456',action:'view'})).json();
  expect(data.questions.slice(0,12).map(q=>q.text)).toContain(view.question.text);
});

import {expect,it} from 'vitest';
import {school,key} from './cloudFixture';
import {freshSave} from '../src/save/save';
import {album,drawCards} from '../src/core/recruit';
import {createCaptain} from '../src/core/captain';
import data from '../public/questions.json';

const k=key('a'),grant={op:'grant',targets:[k,key('b')],batch:crypto.randomUUID(),amount:5,reason:'測試補發'};
const draw={op:'order',order:{kind:'draw',count:10},nonce:crypto.randomUUID()};
it('帳號隔離、教師權限、發放名單與重送',async({onTestFinished})=>{
  const {call,close}=school();onTestFinished(close);
  await call('',{op:'load'},401);
  await call('a',{op:'load',key:key('b')},403);
  for(const cmd of [grant,{op:'students'},{op:'report',target:k}])await call('a',cmd,403);
  expect(await call('t',{op:'students'})).toHaveLength(2);
  await call('t',{...grant,targets:[k,key('unknown')]},403);
  await call('t',{...grant,amount:101},400);
  await call('t',{...grant,targets:[k,k]},400);
  expect((await call('t',grant)).repeated).toBe(false);
  expect((await call('t',grant)).repeated).toBe(true);
  for(const target of grant.targets){
    const r=await call('t',{op:'report',target});
    expect(r.book.tickets).toBe(15);
    expect(r.history).toMatchObject([{reason:grant.reason,change:5}]);
  }
});
it('雙裝置競爭十連抽、回應遺失重送、餘額不足及紀錄分頁',async({onTestFinished})=>{
  const {call,close}=school();onTestFinished(close);
  const commands=[draw,{...draw,nonce:crypto.randomUUID()}];
  const results=await Promise.all(commands.map(c=>call('a',c)));
  expect(results.filter(r=>r.conflict)).toHaveLength(1);
  expect((await call('a',commands[results.findIndex(r=>!r.conflict)])).repeated).toBe(true);
  await call('a',{...draw,nonce:crypto.randomUUID(),serial:1},400);
  const a=album((await call('a',{op:'load'})).save,k);
  expect(a.tickets).toBe(0);
  expect(a.total).toBe(10);
  expect(await call('a',{op:'history'})).toMatchObject([{pulls:a.last,change:-10}]);
  for(let i=0;i<20;i++)await call('t',{...grant,batch:crypto.randomUUID()});
  const rows=await call('a',{op:'history'});
  expect(rows).toHaveLength(20);
  expect(await call('a',{op:'history',before:rows[19].seq})).toMatchObject([{pulls:a.last}]);
});
it('移轉保留先發的獎勵、跨機補齊收藏、舊版存檔不得覆寫',async({onTestFinished})=>{
  const {call,close}=school();onTestFinished(close);
  await call('t',grant);
  const legacy={...freshSave(),merit:42,captains:{[k]:createCaptain('試玩',1)},siegeRecords:{[k]:{wave:7,asked:10,correct:9}}};
  const a=album(legacy,k);drawCards(a,1,()=>0);
  const cmd={op:'import',device:crypto.randomUUID(),legacy};
  const one=await call('a',cmd);
  expect(album(one.save,k)).toEqual({...a,tickets:14});
  expect((await call('a',cmd)).repeated).toBe(true);
  a.tickets=100;
  const two=await call('a',{...cmd,device:crypto.randomUUID(),revision:1});
  expect(album(two.save,k).tickets).toBe(14);
  const save={op:'save',save:{...legacy,cleared:[1]},credits:[{kind:'finish',volume:1}]};
  expect((await call('a',save)).conflict).toBe(true);
  await call('a',{...save,revision:2});
  await call('a',{...save,revision:3});
  const state=await call('a',{op:'load'});
  expect(state.save).toMatchObject({merit:42,cleared:[1],siegeRecords:legacy.siegeRecords,captains:legacy.captains});
  expect(album(state.save,k).tickets).toBe(17);
});
it('核對題庫答案、全對與重送',async({onTestFinished})=>{
  const {call,close}=school();onTestFinished(close);
  const q=data.questions[0];
  const credits=Array.from({length:5},(_,i)=>({kind:'answer',wave:'demo',position:i+1,question:q.id,choice:q.answer}));
  const cmd={op:'save',save:freshSave(),credits};
  await call('a',{...cmd,credits:[{...credits[0],choice:-1}]});
  await call('a',{...cmd,revision:1});
  const result=await call('a',{...cmd,revision:2});
  expect(album(result.save,k)).toMatchObject({tickets:11,correct:5});
});

it('同帳號可接續覺醒、裝備、錯題、名場面與信物，不能用一般存檔灌入招賢令',async({onTestFinished})=>{
  const {call,close}=school();onTestFinished(close);
  const legacy=freshSave(),q=data.questions[0];
  const c=createCaptain('試玩',0);
  c.trials={linchong:3};c.seals=[1];c.banner=1;
  legacy.captains={[k]:c};
  legacy.wrongBook[q.id]=1;
  legacy.collection={gear:['linchong'],banner:true,owned:{linchong:['rare']},wearing:{linchong:'rare'}};
  const a=album(legacy,k);
  drawCards(a,10,()=>0);
  const id=a.last[0].id;
  a.tokens[id]=15;a.corrections=4;
  await call('a',{op:'import',device:crypto.randomUUID(),legacy});
  a.tickets=999;
  const review={op:'save',save:legacy,credits:[{kind:'review',question:q.id,choice:q.answer}]};
  await call('a',{...review,revision:1});
  await call('a',{...review,revision:2});
  await call('a',{op:'order',order:{kind:'exchange',item:'rare',id},revision:3,serial:3});
  await call('a',{op:'order',order:{kind:'exchange',item:'tie',id},revision:3,serial:4});
  const result=await call('a',{op:'load'});
  expect(result.save).toMatchObject({collection:legacy.collection,wrongBook:legacy.wrongBook,captains:{[k]:{...c,ties:{[id]:1}}}});
  expect(album(result.save,k)).toMatchObject({tickets:1,equipped:{[id]:'rare'},tokens:{[id]:0},tales:a.tales});
  expect((await call('a',{...review,revision:3})).conflict).toBe(true);
});

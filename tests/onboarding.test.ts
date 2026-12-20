import {expect,it} from 'vitest';
import {school,key} from './cloudFixture';
import {freshSave,MemoryStorage,loadSave,writeSave} from '../src/save/save';
import {album} from '../src/core/recruit';
import {createCaptain} from '../src/core/captain';
import {missions,guideState,mergeGuide,awardGuide} from '../src/core/onboarding';
import {lessons} from '../src/ui/lessons';

it('每個導覽都有實際目標、標題與引導文字，重看不刪除已完成項目',()=>{
  const seen=Object.keys(lessons);
  for(const id of seen){
    expect(lessons[id].length).toBeGreaterThan(0);
    for(const [selector,title,tip] of lessons[id])expect(selector&&title&&tip).toBeTruthy();
  }
  const old={seen,done:['answer' as const],skip:true};
  expect(mergeGuide(old,{seen:['map','bad!'],done:[],skip:false})).toEqual({...old,skip:false});
});

it('同一台裝置上教學進度與獎勵依帳號分開，沒有寨主或抽卡紀錄不會發放對應獎勵',()=>{
  const s=freshSave(),a=album(s,'one'),storage=new MemoryStorage();
  const g=guideState(s,'one');
  g.skip=true;g.done=['captain','draw','spin'];
  awardGuide(s,'one',a,()=>{});
  awardGuide(s,'one',a,()=>{});
  expect(a.tickets).toBe(11);
  writeSave(storage,s);
  const copy=loadSave(storage).data;
  expect(guideState(copy,'one')).toEqual(g);
  expect(guideState(copy,'two')).toEqual({skip:false,seen:[],done:[]});
  expect(album(copy,'two').tickets).toBe(10);
});

it('伺服器發 7 個任務與完成禮共 10 枚，重送、換機、重看、舊資料匯入都不會重發',async({onTestFinished})=>{
  const {call,close}=school();onTestFinished(close);
  const k=key('a'),save=freshSave();
  save.captains={[k]:createCaptain('新寨主',0)};
  const g=guideState(save,k);
  g.seen=['map','setup'];g.skip=true;
  g.done=missions.map(([id])=>id).filter(id=>id!=='draw');
  guideState(save,key('b')).skip=true;
  const cmd={op:'save',save,credits:[],nonce:crypto.randomUUID()};
  const first=await call('a',cmd);
  expect(first.save.guides[key('b')]).toBeUndefined();
  expect(album(first.save,k).tickets).toBe(17);
  expect((await call('a',cmd)).repeated).toBe(true);
  const draw=await call('a',{op:'order',order:{kind:'draw',count:1},revision:1,serial:1});
  expect(album(draw.save,k).tickets).toBe(16);
  g.done.push('draw');
  await call('a',{op:'save',save,credits:[],revision:1});
  const restored=await call('a',{op:'load'});
  expect(restored.save.guides[k]).toEqual(g);
  expect(album(restored.save,k).tickets).toBe(19);
  expect((await call('a',{op:'save',save,credits:[],revision:1})).conflict).toBe(true);
  g.done=[];g.seen=[];g.skip=false;
  await call('a',{op:'save',save,credits:[],revision:2});
  const legacy=freshSave();album(legacy,k);
  const again=await call('a',{op:'import',legacy,device:crypto.randomUUID(),revision:3});
  expect(again.save.guides[k].done).toHaveLength(7);
  expect(again.save.guides[k].seen).toEqual(['map','setup']);
  expect(again.save.guides[k].skip).toBe(false);
  expect(album(again.save,k).tickets).toBe(19);
  const log=await call('a',{op:'history'});
  const rewards=log.filter((e:{label:string})=>e.label.startsWith('新手任務'));
  expect(rewards).toHaveLength(8);
  expect(rewards.reduce((n:number,e:{change:number})=>n+e.change,0)).toBe(10);
  expect(await call('b',{op:'history'})).toEqual([]);
});

import { describe, expect, it } from 'vitest';
import worker from '../server/worker';

function request(user?:object,path='/api/play'){
  const origin='https://waterhero.test';
  const req=new Request(origin+path,path.startsWith('/api/')?{
    method:'POST',headers:{origin,'X-WaterHero':'1','Content-Type':'application/json'},body:'{}'
  }:{});
  return worker.fetch(req,{
    ACCOUNTS:{fetch:async()=>Response.json({user})},
    ASSETS:{fetch:async()=>new Response('unexpected')},
    ROOMS:{idFromName:name=>name,get:()=>{throw Error('unexpected')}}
  });
}
describe('首頁登入限制',()=>{
  it('未登入或身分不符時拒絕開始遊戲',async()=>{
    for(const user of [undefined,{role:'student'},{id:'test',role:'other'}])
      expect((await request(user)).status).toBe(401);
  });
  it('須先變更初始密碼',async()=>{
    expect((await request({id:'test',role:'student',mustChange:true})).status).toBe(403);
  });
  it.each(['teacher','student'])('%s 驗證後只取得題庫',async role=>{
    const res=await request({id:'test',role,mustChange:false});
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const data=await res.json() as {questions:unknown[]};
    expect(Object.keys(data)).toEqual(['questions']);
    expect(data.questions.length).toBeGreaterThan(0);
  });
  it('阻擋直接讀取靜態題庫',async()=>{
    expect((await request(undefined,'/waterhero/questions.json')).status).toBe(403);
  });
});

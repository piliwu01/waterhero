import { describe, expect, it } from 'vitest';
import worker from '../server/worker';

function request(user?:object,path='/api/play',body='{}'){
  const origin='https://waterhero.test';
  const req=new Request(origin+path,path.startsWith('/api/')?{
    method:'POST',headers:{origin,'X-WaterHero':'1','Content-Type':'application/json'},body
  }:{});
  return worker.fetch(req,{
    ACCOUNTS:{fetch:async()=>Response.json({user})},
    ASSETS:{fetch:async()=>new Response('unexpected')},
    ROOMS:{idFromName:name=>name,get:()=>({fetch:async()=>Response.json({version:'builtin'})})}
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
  it.each(['teacher','student'])('%s 驗證後取得題庫與介面權限',async role=>{
    const res=await request({id:'test',role,mustChange:false});
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const data=await res.json() as {questions:unknown[];recordKey:string};
    expect(Object.keys(data)).toEqual(['questions','version','teacher','recordKey']);
    expect(data.recordKey).toMatch(/^[a-f0-9]{64}$/);
    expect(data.questions.length).toBeGreaterThan(0);
  });
  it('無盡紀錄依帳號區分，重新驗證題庫時維持相同代號',async()=>{
    async function key(id:string,version?:string){
      const response=await request({id,role:'student'},'/api/play',JSON.stringify({version}));
      const data=await response.json() as {recordKey:string};
      return data.recordKey;
    }
    const first=await key('sample-one');
    expect(await key('sample-one','builtin')).toBe(first);
    expect(await key('sample-two')).not.toBe(first);
  });
  it('學生和未完成改密碼的老師不能操作全校題庫',async()=>{
    for(const user of [undefined,{id:'test',role:'student'},{id:'test',role:'teacher',mustChange:true}]){
      expect((await request(user,'/api/bank')).status).toBe(403);
    }
  });
  it('阻擋直接讀取靜態題庫',async()=>{
    expect((await request(undefined,'/waterhero/questions.json')).status).toBe(403);
  });
});

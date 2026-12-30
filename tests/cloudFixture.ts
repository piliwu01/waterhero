import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import worker,{ClassRoom,PlayerVault} from '../server/worker';
import type {VaultStorage} from '../server/vault';

export const key=(id:string)=>createHash('sha256').update('waterhero:siege:'+id).digest('hex');
export function school(){
  const db=new DatabaseSync(':memory:');
  const sql={exec:(q:string,...args:(string|number)[])=>db.prepare(q).all(...args)} as unknown as VaultStorage['sql'];
  const vault=new PlayerVault({storage:{sql,transactionSync(fn){
    db.exec('BEGIN');
    try{fn();db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  }}});
  const users=['a','b'].map((id,i)=>({id,username:'demo'+i,class_name:'測試班',display_name:'試玩'+(i+1)}));
  const env=(id:string)=>({
    PLAYERS:{idFromName:(n:string)=>n,get:()=>vault},
    ACCOUNTS:{fetch:async (r:Request)=>Response.json(r.url.endsWith('/admin/users')?{users}:{user:id?{id,role:id==='t'?'teacher':'student',className:id==='c'?'另一班':id==='u'?'':'測試班'}:null})},
    ASSETS:{fetch:async()=>new Response(null,{status:404})},
    ROOMS:{idFromName:(n:string)=>n,get:()=>({fetch:async(r:Request)=>r.url==='https://school.internal/bank'?Response.json({version:'builtin'}):classroom().fetch(r)})}
  });
  const serve=(id:string,req:Request)=>worker.fetch(req,env(id));
  // 討伐房：以 cookie 內容當作登入帳號，題庫沿用內建。
  let hall:ClassRoom|undefined;
  const classroom=()=>hall??=new ClassRoom({
    storage:{sql:{exec:()=>[]},transactionSync:(fn:()=>void)=>fn(),get:async()=>undefined,put:async()=>{},setAlarm:async()=>{},deleteAll:async()=>{}},
    blockConcurrencyWhile:<T>(fn:()=>Promise<T>)=>fn(),
  } as never,{...env(''),ACCOUNTS:{fetch:(r:Request)=>env(/session=(\w+)/.exec(r.headers.get('cookie')??'')?.[1]??'').ACCOUNTS.fetch(r)}} as never);
  const room=(id:string,data:object)=>classroom().fetch(new Request('https://room.internal/',{method:'POST',headers:{cookie:'quizspirit_raid_session='+id},body:JSON.stringify(data)}));
  async function call(id:string,data:object,status=200){
    const res=await serve(id,new Request('https://game.test/api/cloud',{method:'POST',
      headers:{origin:'https://game.test','x-waterhero':'1','content-type':'application/json'},
      body:JSON.stringify({key:key(id),nonce:crypto.randomUUID(),revision:0,serial:0,...data})}));
    const body=await res.json();
    if(res.status!==status)throw Error(res.status+' '+JSON.stringify(body).slice(0,200));
    return body;
  }
  return {serve,call,sql,room,close:()=>db.close()};
}

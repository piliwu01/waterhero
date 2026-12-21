import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import worker,{PlayerVault} from '../server/worker';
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
  const serve=(id:string,req:Request)=>worker.fetch(req,{
    PLAYERS:{idFromName:n=>n,get:()=>vault},
    ACCOUNTS:{fetch:async r=>Response.json(r.url.endsWith('/admin/users')?{users}:{user:id?{id,role:id==='t'?'teacher':'student',className:id==='c'?'另一班':id==='u'?'':'測試班'}:null})},
    ASSETS:{fetch:async()=>new Response(null,{status:404})},
    ROOMS:{idFromName:n=>n,get:()=>({fetch:async()=>Response.json({version:'builtin'})})}
  });
  async function call(id:string,data:object,status=200){
    const res=await serve(id,new Request('https://game.test/api/cloud',{method:'POST',
      headers:{origin:'https://game.test','x-waterhero':'1','content-type':'application/json'},
      body:JSON.stringify({key:key(id),nonce:crypto.randomUUID(),revision:0,serial:0,...data})}));
    const body=await res.json();
    if(res.status!==status)throw Error(res.status+' '+JSON.stringify(body).slice(0,200));
    return body;
  }
  return {serve,call,sql,close:()=>db.close()};
}

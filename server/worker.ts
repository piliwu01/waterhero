import { MAX_BYTES, readBank, saveBank, validateBank, type Bank, type BankStorage } from './bank';
import { act,createRoom,tick,RaidError,type Identity,type Input,type Room } from '../src/core/raid';
import type { Question } from '../src/core/quiz';
import { chapterQuestions } from '../src/data/chapters';
import data from '../public/questions.json';

const questions:Question[]=[...data.questions as Question[],...chapterQuestions().filter(q=>!data.questions.some(x=>x.id===q.id))];
interface Service { fetch(req:Request):Promise<Response> }
interface Env {
  ACCOUNTS:Service; ASSETS:Service;
  ROOMS:{idFromName(name:string):unknown;get(id:unknown):Service};
}
interface State {
  storage:BankStorage & {get<T>(key:string):Promise<T|undefined>;put(key:string,value:unknown):Promise<void>;setAlarm(date:number):Promise<void>;deleteAll():Promise<void>};
  blockConcurrencyWhile<T>(fn:()=>Promise<T>):Promise<T>;
}
function json(body:unknown,status=200,cookie?:string|null) {
  const headers=new Headers({'Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'});
  if(cookie) headers.set('Set-Cookie',cookie);
  return new Response(JSON.stringify(body),{status,headers});
}
function error(e:unknown) {
  return e instanceof RaidError ? json({error:e.message},e.status) : json({error:'連線暫時中斷，請重試。'},503);
}
async function account(env:Env,req:Request,op:string,payload?:unknown) {
  const headers=new Headers({'Content-Type':'application/json','X-QuizSpirit':'1'});
  const session=req.headers.get('cookie')?.split(';').map(c=>c.trim()).find(c=>c.startsWith('quizspirit_raid_session='));
  if (session) headers.set('Cookie',session);
  const res=await env.ACCOUNTS.fetch(new Request('https://chinese-raid.internal/api/'+op,{
    method:op==='me'?'GET':'POST',headers,body:op==='me'?undefined:JSON.stringify(payload??{})
  }));
  const body=await res.json() as {user?:Identity;error?:string};
  if(!res.ok) throw new RaidError(body.error||'帳號服務暫時無法使用。',res.status);
  return {user:body.user,cookie:res.headers.get('set-cookie')};
}
function shared(env:Env){
  return env.ROOMS.get(env.ROOMS.idFromName('school-bank'));
}
async function loadBank(env:Env,version?:string):Promise<Bank>{
  const response=await shared(env).fetch(new Request('https://school.internal/bank',{headers:{'x-version':version||''}}));
  if(!response.ok)throw new RaidError('暫時無法讀取共用題庫。',503);
  const bank=await response.json() as Bank;
  if(bank.version==='builtin' && version!=='builtin')return {version:'builtin',questions};
  return bank;
}
async function route(req:Request,env:Env) {
  const url=new URL(req.url);
  if(url.pathname==='/')return Response.redirect(url.origin+'/waterhero/',302);
  if(url.pathname==='/waterhero/questions.json')throw new RaidError('請先登入遊戲。',403);
  if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
  if(req.method!=='POST'||req.headers.get('origin')!==url.origin||req.headers.get('x-waterhero')!=='1')throw new RaidError('請從遊戲內操作。',403);
  if(url.pathname==='/api/bank'){
    const {user}=await account(env,req,'me');
    if(!user?.id||user.mustChange||user.role!=='teacher')throw new RaidError('只有老師可以管理題庫。',403);
    if(!req.headers.get('content-type')?.startsWith('application/json'))throw new RaidError('資料格式錯誤。');
    return shared(env).fetch(new Request('https://school.internal/bank',{method:'POST',body:req.body}));
  }
  if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>4096)throw new RaidError('資料格式錯誤。');
  const reader=req.body?.getReader();
  if(!reader)throw new RaidError('缺少操作資料。');
  const buf=new Uint8Array(4096);
  let n=0;
  for(;;) {
    const chunk=await reader.read();
    if(chunk.done)break;
    if(n+chunk.value.length>buf.length){await reader.cancel();throw new RaidError('資料過長。')}
    buf.set(chunk.value,n);
    n+=chunk.value.length;
  }
  const raw=new TextDecoder().decode(buf.subarray(0,n));
  let body;
  try {body=JSON.parse(raw)}catch{throw new RaidError('資料格式錯誤。')}
  if(!body||typeof body!=='object')throw new RaidError('資料格式錯誤。');
  const op=url.pathname.slice(5);
  if(['me','login','logout','password'].includes(op)) {
    const {user,cookie}=await account(env,req,op,body);
    return json({role:user?.role,mustChange:user?.mustChange},200,cookie);
  }
  if(op==='play'){
    const {user}=await account(env,req,'me');
    if(!user?.id || !['teacher','student'].includes(user.role))throw new RaidError('請先登入。',401);
    if(user.mustChange)throw new RaidError('請先更換初始密碼。',403);
    const bank=await loadBank(env,body.version);
    // 讓共用平板以帳號區分無盡紀錄，前端不需取得原始帳號或姓名。
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('waterhero:siege:'+user.id));
    const recordKey=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
    if(bank.version===body.version)return json({version:bank.version,recordKey});
    const list=bank.version==='builtin'?questions:[...bank.questions,...chapterQuestions()];
    return json({questions:list,version:bank.version,teacher:user.role==='teacher',recordKey});
  }
  if(op!=='room') throw new RaidError('找不到房間功能。',404);
  if(!req.headers.get('cookie')?.includes('quizspirit_raid_session='))throw new RaidError('請先登入。',401);
  if(body.action==='create')body.code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
  if(typeof body.code!=='string'||!/^\d{6}$/.test(body.code))throw new RaidError('請輸入 6 位房號。');
  const room=env.ROOMS.get(env.ROOMS.idFromName(body.code));
  return room.fetch(new Request('https://room.internal/',{method:'POST',headers:{cookie:req.headers.get('cookie')!},body:JSON.stringify(body)}));
}
export default {async fetch(req:Request,env:Env) {
  try{return await route(req,env)}catch(e){return error(e)}
}};

export class ClassRoom {
  private room?:Room;
  private snapshot?:Bank;
  private async bankRequest(req:Request){
    if(req.method==='GET'){
      const bank=this.snapshot??=readBank(this.state.storage)??{version:'builtin',questions:[]};
      return json(req.headers.get('x-version')===bank.version||bank.version==='builtin'?{version:bank.version}:bank);
    }
    const reader=req.body?.getReader();
    if(!reader)throw new RaidError('未收到題庫。');
    const decoder=new TextDecoder();
    let text='',size=0;
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.length;
      if(size>MAX_BYTES){await reader.cancel();throw new RaidError('含圖題庫請控制在 8 MB 以內。',413)}
      text+=decoder.decode(value,{stream:true});
    }
    let input;
    try{input=JSON.parse(text+decoder.decode())}catch{throw new RaidError('無法讀取題庫。')}
    const current=this.snapshot??=readBank(this.state.storage)??{version:'builtin',questions:[]};
    if(input?.action==='status')return json({version:current.version,count:current.version==='builtin'?data.questions.length:current.questions.length});
    if(!['restore','replace'].includes(input?.action))throw new RaidError('不支援的題庫操作。');
    if(input.version!==current.version)throw new RaidError('題庫已由其他老師更新，請重新開啟題庫管理。',409);
    const bank=input.action==='restore'?{version:'builtin',questions:[]}:
      {version:crypto.randomUUID(),questions:validateBank(input.questions)};
    saveBank(this.state.storage,bank);
    this.snapshot=bank;
    return json({version:bank.version,count:bank.version==='builtin'?data.questions.length:bank.questions.length});
  }
  // 只有唯讀輪詢短暫快取身分，送出作答和老師指令一律重新核實。
  private recent=new Map<string,{user:Identity;until:number}>();
  constructor(private state:State,private env:Env) {
    state.blockConcurrencyWhile(async()=>{this.room=await state.storage.get<Room>('room')});
  }
  async fetch(req:Request) {
    try {
      if(new URL(req.url).pathname==='/bank')return await this.bankRequest(req);
      const i=await req.json() as Input;
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(req.headers.get('cookie')??''));
      const key=Array.from(new Uint8Array(digest)).join('.');
      const cached=this.recent.get(key);
      const user=i.action==='view' && cached && cached.until>Date.now()?cached.user:(await account(this.env,req,'me')).user;
      if(!user?.id || user.mustChange)throw new RaidError('請先登入並完成初始密碼變更。',403);
      if(!cached || i.action!=='view' || cached.until<=Date.now()) {
        if(this.recent.size>128)this.recent.clear();
        this.recent.set(key,{user,until:Date.now()+12000});
      }
      // 身分查驗完成後才進入房間的循序結算區。
      return await this.state.blockConcurrencyWhile(async()=>{
        try {
          const now=Date.now();
          if(i.action==='create' && this.room)throw new RaidError('房號重複，請再開一次。',409);
          if(i.action==='create'&&user.role!=='teacher')throw new RaidError('只有老師可以開房。',403);
          const bank=i.action==='create'?await loadBank(this.env):(this.snapshot??=readBank(this.state.storage));
          const deck=bank?.questions??questions;
          const room=i.action==='create'?createRoom(user,i,deck):this.room;
          if(!room)throw new RaidError('查無房間或房間已關閉。',404);
          if(tick(room,now))await this.state.storage.put('room',room);
          const result=act(room,user,i,deck,now);
          if(i.action!=='view') {
            if(i.action==='create'&&bank){
              await this.state.storage.setAlarm(now+3*3600000);
              saveBank(this.state.storage,bank);
              this.snapshot=bank;
            }
            await this.state.storage.put('room',room);
            this.room=room;
          }
          return json(result);
        } catch(e) {
          if(e instanceof RaidError)return error(e);
          throw e;
        }
      });
    } catch(e){return error(e)}
  }
  async alarm(){this.room=undefined;this.snapshot=undefined;this.recent.clear();await this.state.storage.deleteAll()}
}

import {Vault,ensure,type VaultStorage} from './vault';
import {Arena,type ArenaInput} from './arena';
import type {Command,Student} from '../src/save/protocol';
import { MAX_BYTES, readBank, saveBank, validateBank, type Bank, type BankStorage } from './bank';
import { act,createRoom,tick,RaidError,type Identity,type Input,type Room } from '../src/core/raid';
import type { Question } from '../src/core/quiz';
import { studyClass } from '../src/core/learning';
import type { StudyRow } from '../src/save/protocol';
import { chapterQuestions } from '../src/data/chapters';
import data from '../public/questions.json';

const questions:Question[]=[...data.questions as Question[],...chapterQuestions().filter(q=>!data.questions.some(x=>x.id===q.id))];
interface Service { fetch(req:Request):Promise<Response> }
interface Env {
  ACCOUNTS:Service; ASSETS:Service;
  PLAYERS?:{idFromName(name:string):unknown;get(id:unknown):Service};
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
    method:op==='me'||op==='admin/users'?'GET':'POST',headers,body:op==='me'||op==='admin/users'?undefined:JSON.stringify(payload??{})
  }));
  const body=await res.json() as {user?:Identity & {className?:string};error?:string;users?:{id:string;class_name:string;display_name:string;username:string}[]};
  if(!res.ok) throw new RaidError(body.error||'帳號服務暫時無法使用。',res.status);
  return {user:body.user,users:body.users,cookie:res.headers.get('set-cookie')};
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
  const max=url.pathname==='/api/cloud'?1500000:4096;
  if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>max)throw new RaidError('資料格式錯誤。');
  const reader=req.body?.getReader();
  if(!reader)throw new RaidError('缺少操作資料。');
  const chunks:Uint8Array[]=[];
  let n=0;
  for(;;) {
    const chunk=await reader.read();
    if(chunk.done)break;
    if(n+chunk.value.length>max){await reader.cancel();throw new RaidError('資料過長。')}
    chunks.push(chunk.value);
    n+=chunk.value.length;
  }
  const buf=new Uint8Array(n);
  let offset=0;
  for(const part of chunks){buf.set(part,offset);offset+=part.length}
  const raw=new TextDecoder().decode(buf);
  let body;
  try {body=JSON.parse(raw)}catch{throw new RaidError('資料格式錯誤。')}
  if(!body||typeof body!=='object')throw new RaidError('資料格式錯誤。');
  const op=url.pathname.slice(5);
  if(['me','login','logout','password'].includes(op)) {
    const {user,cookie}=await account(env,req,op,body);
    return json({role:user?.role,mustChange:user?.mustChange},200,cookie);
  }
  if(op==='cloud')return cloud(req,env,body);
  if(op==='arena')return arena(req,env,body);
  if(op==='play'){
    const {user}=await account(env,req,'me');
    if(!user?.id || !['teacher','student'].includes(user.role))throw new RaidError('請先登入。',401);
    if(user.mustChange)throw new RaidError('請先更換初始密碼。',403);
    const bank=await loadBank(env,body.version);
    // 讓共用平板以帳號區分無盡紀錄，前端不需取得原始帳號或姓名。
    const recordKey=await playerKey(user.id);
    if(bank.version===body.version)return json({version:bank.version,recordKey});
    const list=bank.version==='builtin'?questions:[...bank.questions,...chapterQuestions()];
    return json({questions:list,version:bank.version,teacher:user.role==='teacher',recordKey,cloud:env.PLAYERS?true:undefined});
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
      if(req.headers.get('x-arena-quiz')==='1'&&bank.version!=='builtin'){
        return json({version:bank.version,questions:sampleQuiz(bank.questions)})
      }
      // 整備與訂正只查答案，避免每一題都傳輸完整含圖題庫。
      if(req.headers.get('x-answers-only')==='1'&&bank.version!=='builtin'){
        return json({version:bank.version,questions:bank.questions.map(({id,answer})=>({id,answer}))});
      }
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
      const mistakes=i.action==='create'&&typeof i.mistakes==='string'&&i.mistakes?await classMistakes(this.env,req,user,i.mistakes):undefined;
      // 身分查驗完成後才進入房間的循序結算區。
      return await this.state.blockConcurrencyWhile(async()=>{
        try {
          const now=Date.now();
          if(i.action==='create' && this.room)throw new RaidError('房號重複，請再開一次。',409);
          if(i.action==='create'&&user.role!=='teacher')throw new RaidError('只有老師可以開房。',403);
          const bank=i.action==='create'?await loadBank(this.env):(this.snapshot??=readBank(this.state.storage));
          const deck=bank?.questions??questions;
          const room=i.action==='create'?createRoom(user,i,deck,mistakes&&{name:i.mistakes!,ids:studyClass(mistakes,deck).missed.map(m=>m.question.id)}):this.room;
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

async function playerKey(id:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('waterhero:siege:'+id));
  return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}

function sampleQuiz(source:Question[]){
  const pool=source.length<5?[...source,...chapterQuestions()]:[...source]
  return Array.from({length:5},()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0])
}
async function arena(req:Request,env:Env,cmd:ArenaInput['cmd']){
  const {user}=await account(env,req,'me')
  ensure(user?.id&&!user.mustChange&&['student','teacher'].includes(user.role),'請重新登入。',401)
  const actor=await playerKey(user.id)
  ensure(actor===cmd.key,'已換帳號，請返回江山圖。',403)
  const cls=user.className?.trim()
  const group=user.role==='student'&&cls&&cls!=='未分班'?await playerKey('arena-class:'+cls):''
  let quiz:Question[]|undefined
  if(cmd.op==='start'||(cmd.op==='realm'&&cmd.action==='quiz')){
    const res=await shared(env).fetch(new Request('https://school.internal/bank',{headers:{'x-arena-quiz':'1'}}))
    ensure(res.ok,'無法讀取題庫，請稍後再試。',503)
    const bank=await res.json() as Bank
    quiz=bank.version==='builtin'?sampleQuiz(questions):bank.questions
    ensure(quiz?.length===5,'題庫暫時無法使用。',503)
    if(cmd.op==='realm')quiz=quiz.slice(0,3)
    else if(cmd.target===0&&cmd.ring===undefined)return json({quiz})
  }
  ensure(env.PLAYERS,'擂臺暫時無法使用。',503)
  const db=env.PLAYERS.get(env.PLAYERS.idFromName('waterhero-arena-v1'))
  const response=await db.fetch(new Request('https://vault.internal/arena',{method:'POST',
    body:JSON.stringify({actor,group,cmd,answers:quiz?.map(q=>q.answer)})}))
  if(!response.ok||!quiz)return response
  return json({...await response.json() as object,quiz})
}

async function cloud(req:Request,env:Env,cmd:Command){
  const {user}=await account(env,req,'me');
  ensure(user?.id&&!user.mustChange&&['student','teacher'].includes(user.role),'請重新登入。',401);
  const actor=await playerKey(user.id);
  ensure(actor===cmd.key,'登入帳號已變更，請重新開啟遊戲。',403);
  ensure(env.PLAYERS,'雲端存檔暫時無法使用。',503);
  const cls=user.role==='student'&&user.className?.trim()!=='未分班'?user.className?.trim()??'':'';
  let picked:Question[]|undefined;
  if(cmd.op==='questMake'||cmd.op==='questList'||cmd.op==='questReport'||cmd.op==='questClose'){
    ensure(user.role==='teacher','只有老師能指派密令。',403);
    if(cmd.op==='questMake'){
      const names=new Set((await classList(env,req)).map(s=>s.className));
      ensure(Array.isArray(cmd.classes)&&cmd.classes.length>0&&new Set(cmd.classes).size===cmd.classes.length&&cmd.classes.every(c=>c!=='未分班'&&names.has(c)),'請選擇名單中的班級。');
      ensure(Array.isArray(cmd.ids)&&new Set(cmd.ids).size===cmd.ids.length);
      const bank=await loadBank(env);
      const byId=new Map((bank.version==='builtin'?questions:[...bank.questions,...chapterQuestions()]).map(q=>[q.id,q]));
      picked=cmd.ids.map(id=>byId.get(id)!);
      ensure(picked.every(Boolean),'題庫已更新，請重新載入遊戲再抽題。',409);
    }
  }
  if(cmd.op==='students'||cmd.op==='grant'||cmd.op==='report'||cmd.op==='study'){
    ensure(user.role==='teacher','只有老師能查詢學生與管理獎勵。',403);
    const students=await classList(env,req);
    if(cmd.op==='students')return json(students);
    const valid=new Set(students.map(s=>s.key));
    const selected=cmd.op==='report'?[cmd.target]:cmd.targets;
    ensure(Array.isArray(selected)&&selected.every(k=>valid.has(k)),'學生不在目前名單中。',403);
  }
  if(cmd.op==='save'){
    ensure(Array.isArray(cmd.credits)&&cmd.credits.length<=100);
    if(cmd.credits.some(e=>e.kind==='answer'||e.kind==='review')){
      const response=await shared(env).fetch(new Request('https://school.internal/bank',{headers:{'x-answers-only':'1'}}));
      ensure(response.ok,'暫時無法核對答案。',503);
      const bank=await response.json() as Pick<Bank,'version'> & {questions:Pick<Question,'id'|'answer'>[]};
      const source=bank.version==='builtin'?questions:[...bank.questions,...chapterQuestions()];
      const answers=new Map(source.map(q=>[q.id,q.answer]));
      cmd.credits=cmd.credits.filter(e=>e.kind!=='answer'&&e.kind!=='review'||(typeof e.question==='string'&&answers.has(e.question)&&answers.get(e.question)===e.choice));
    }
    const raids=cmd.credits.filter(e=>e.kind==='raid');
    ensure(raids.length<=1);
    if(raids.length){
      const raid=raids[0];
      ensure(typeof raid.code==='string'&&/^\d{6}$/.test(raid.code));
      const room=env.ROOMS.get(env.ROOMS.idFromName(raid.code));
      const status=await room.fetch(new Request('https://room.internal/',{method:'POST',headers:{cookie:req.headers.get('cookie')??''},body:JSON.stringify({code:raid.code,action:'view'})}));
      if(status.status>=500)throw new RaidError('暫時無法核對討伐成績。',503);
      const result=status.ok?await status.json() as {key:string;phase:string;me:unknown}:null;
      if(!result?.me||result.phase!=='won'||result.key!==raid.room)cmd.credits=cmd.credits.filter(e=>e.kind!=='raid');
    }
  }
  const db=env.PLAYERS.get(env.PLAYERS.idFromName('waterhero-school-v1'));
  return db.fetch(new Request('https://vault.internal/',{method:'POST',body:JSON.stringify({actor,cmd,cls,questions:picked})}));
}

async function classList(env:Env,req:Request):Promise<Student[]>{
  const {users}=await account(env,req,'admin/users');
  ensure(Array.isArray(users),'暫時無法讀取學生名單。',503);
  return Promise.all(users.map(async u=>({
    key:await playerKey(u.id),name:u.display_name||u.username,className:u.class_name?.trim()||'未分班',username:u.username
  })));
}

/** 錯題魔王：讀取一個班還沒訂正完成的錯題。 */
async function classMistakes(env:Env,req:Request,user:Identity,name:string){
  if(user.role!=='teacher')throw new RaidError('只有老師可以開房。',403);
  ensure(env.PLAYERS,'雲端存檔暫時無法使用。',503);
  const targets=(await classList(env,req)).filter(s=>s.className===name).map(s=>s.key);
  ensure(targets.length,'找不到這個班級。');
  const db=env.PLAYERS.get(env.PLAYERS.idFromName('waterhero-school-v1')),actor=await playerKey(user.id);
  const rows:StudyRow[]=[];
  for(let i=0;i<targets.length;i+=100){
    const res=await db.fetch(new Request('https://vault.internal/',{method:'POST',body:JSON.stringify({actor,cmd:{op:'study',key:actor,targets:targets.slice(i,i+100)}})}));
    ensure(res.ok,'暫時無法讀取錯題。',503);
    rows.push(...await res.json() as StudyRow[]);
  }
  return rows;
}

export class PlayerVault {
  private vault:Vault;
  private arena?:Arena;
  constructor(private state:{storage:VaultStorage}){this.vault=new Vault(state.storage)}
  async fetch(req:Request){
    try{
      if(new URL(req.url).pathname==='/arena'){
        this.arena??=new Arena(this.state.storage)
        return json(this.arena.run(await req.json() as ArenaInput))
      }
      const {actor,cmd,cls,questions}=await req.json() as {actor:string;cmd:Command;cls?:string;questions?:Question[]};
      return json(this.vault.run(cmd,actor,cls,questions));
    }catch(e){return error(e)}
  }
}

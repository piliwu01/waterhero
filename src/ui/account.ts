import type { Question } from '../core/quiz';
import { h, toast } from './dom';

type Role = 'teacher'|'student';
interface Account {role:Role;mustChange:boolean}
export const official='https://waterhero.piliwu.workers.dev/waterhero/';
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('waterhero.session'):null;
if(channel)channel.onmessage=()=>location.reload();

export async function api<T>(op:string,body:unknown={}):Promise<T> {
  const res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-WaterHero':'1'},
    body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(op==="bank"||op==="play"||op==="cloud"?60000:12000)});
  if(!res.headers.get('content-type')?.includes('application/json'))throw Error('無法連上帳號服務，請使用正式站。');
  const obj=await res.json();
  if(!res.ok){
    if(res.status===401 && op==='me')return null as T;
    if(res.status===401 && op==='logout')return null as T;
    if(res.status===401 && op==='play'){reset();throw Error('請重新登入。')}
    throw Object.assign(Error(obj.error||'登入失敗，請稍後重試。'),{status:res.status});
  }
  return obj;
}
export function reset() {
  try{sessionStorage.removeItem('waterhero.currentRoom')}catch{/* 不支援儲存 */}
  location.reload();
}
export async function logoutGame(cloud?:import('../save/cloud').CloudSync){
  try{await cloud?.flush()}catch{
    if(!confirm('進度尚未同步，登出後請在同一分頁登入重試。仍要登出嗎？'))return;
  }
  await logout();
}
export async function logout(){
  try {
    await api('logout');
    channel?.postMessage('logout');
  }catch{toast('尚未登出，請檢查連線後再試。');return}
  reset();
}
export interface PlayData {cloud?:boolean;recordKey:string;questions:Question[];version:string;teacher:boolean}
export function loginPanel(enter:(data:PlayData)=>void){
  const box=h('div',{class:'title-login'});
  const status=h('div',{class:'entry-note',role:'status'},'確認登入狀態…');
  const link=h('a',{class:'btn primary title-start',href:official},'前往正式站登入');
  if(location.hostname.endsWith('.github.io')){
    box.append(link);
    return box;
  }
  let busy=false;
  async function attempt(fn:()=>Promise<void>){
    if(busy)return;
    busy=true;
    const button=box.querySelector('button[type=submit]');
    button?.setAttribute('disabled','');
    try{await fn()}catch(e){
      status.textContent=e instanceof Error&&e.name==='Error'?e.message:'連線中斷，請稍後再試。';
      if(!box.querySelector('form,button'))box.append(h('button',{class:'btn',onclick:check},'重新連線'),link);
    }finally{button?.removeAttribute('disabled');busy=false}
  }
  async function start(){
    status.textContent='載入江山圖…';
    const data=await api<PlayData>('play');
    if(!data.questions?.length)throw Error('題庫暫時無法載入，請稍後再試。');
    enter(data);
  }
  function ready(user:Account){
    status.textContent=(user.role==='teacher'?'老師':'學生')+'已登入';
    box.replaceChildren(h('div',{class:'entry-row'},h('button',{class:'btn primary title-start',type:'submit',onclick:()=>attempt(start)},'⚔ 開始遊戲'),
      h('button',{class:'btn',onclick:logout},'登出')),status);
  }
  function form(change=false){
    const name=h('input',{name:'username',placeholder:'帳號',autocomplete:'username',required:true,maxlength:40,'aria-label':'帳號'});
    const pass=h('input',{name:'password',placeholder:change?'目前密碼':'密碼',type:'password',autocomplete:'current-password',required:true,maxlength:128,'aria-label':'密碼'});
    const next=h('input',{name:'new-password',placeholder:'新密碼',type:'password',autocomplete:'new-password',required:true,maxlength:128,'aria-label':'新密碼'});
    status.textContent=change?'首次登入請更換密碼，題靈與 81 難也會同步更新。':'使用題靈、取經 81 難的共用帳號';
    const row=h('form',{class:'entry-row',onsubmit:e=>{
      e.preventDefault();
      void attempt(async()=>{
        const payload=change?{currentPassword:pass.value,password:next.value}:{username:name.value.trim(),password:pass.value};
        pass.value='';next.value='';
        status.textContent='驗證中…';
        if(change)await api('password',payload);
        const user=change?await api<Account|null>('me'):await api<Account>('login',payload);
        if(!user?.role)throw Error('帳號驗證未完成。');
        channel?.postMessage('login');
        if(user.mustChange){form(true);return}
        ready(user);
        await start();
      });
    }}, change?pass:name,change?next:pass,h('button',{type:'submit',class:'btn primary title-start'},change?'更新密碼':'登入遊戲'));
    box.replaceChildren(row,status);
    if(change)box.append(h('button',{class:'entry-exit',onclick:logout},'登出並切換帳號'));
  }
  function check(){
    box.replaceChildren(status);
    status.textContent='確認登入狀態…';
    void attempt(async()=>{
      const user=await api<Account|null>('me');
      if(user?.role&&!user.mustChange)ready(user);
      else form(!!user?.mustChange);
    });
  }
  check();
  return box;
}

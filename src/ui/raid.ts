import { raidProjection } from './raidProjection';
import { preloadRaid } from '../render/raidStage';
import { RAID_REWARD,roster,type Action,type Input,type Snapshot } from '../core/raid';
import { HERO_BY_ID } from '../data/heroes';
import { BOSSES } from '../data/enemies';
import { VOLUMES } from '../data/volumes';
import { asset,h } from './dom';
import { heroFace,enemyArt } from './portrait';
import type { LobbyCtx } from './lobby';
import '../raid.css';

type Account={role?:'teacher'|'student';mustChange?:boolean};
const remember='waterhero.currentRoom';
function remembered(code?:string) {
  try {
    if(code!==undefined) sessionStorage.setItem(remember,code);
    return sessionStorage.getItem(remember)??'';
  }catch{return ''}
}
export function openRaid(ctx:LobbyCtx,refresh:()=>void) {
  const dialog=h('dialog',{class:'raid','aria-label':'全班討伐'});
  const area=h('div',{class:'raid-area'});
  const message=h('div',{class:'raid-error',role:'status'});
  const bar=h('header');
  const button=(label:string,fn:()=>void,cls='')=>h('button',{class:cls,onclick:fn},label);
  const actions=(...nodes:HTMLElement[])=>h('div',{class:'raid-actions'},...nodes);
  const panel=(...nodes:HTMLElement[])=>area.replaceChildren(h('section',{class:'raid-panel'},...nodes));
  const warn=(text:string)=>{message.textContent=text};
  let account:Account={},snap:Snapshot|null=null,busy=false,seen=-1,last='',timer=0;
  const team:string[]=[];
  let pending:(()=>void)|undefined;
  let code=remembered();
  let projection:ReturnType<typeof raidProjection>|undefined;
  let interval=0;
  const stop=()=>{
    clearInterval(timer);timer=0;
    if(projection){
      projection.dispose();projection=undefined;
      if(document.fullscreenElement===document.documentElement && enteredWindowed)void document.exitFullscreen();
      bar.querySelector('.rp-room')?.remove();
    }
  };
  const enteredWindowed=!document.fullscreenElement;
  const close=()=>{stop();dialog.close();dialog.remove()};
  dialog.oncancel=e=>{e.preventDefault();close()};
  dialog.append(bar,message,area);
  document.body.append(dialog);dialog.showModal();

  function header(){
    bar.replaceChildren(h('strong',null,'梁山・全班討伐'),actions(
      ...(account.role?[button('登出',()=>void task(async()=>{
        await request('logout');stop();account={};snap=null;remembered('');code='';login();
      }))]:[]),button('回地圖',close)));
  }
  async function request<T>(op:string,data:unknown={}):Promise<T> {
    const res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-WaterHero':'1'},
      body:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!res.headers.get('content-type')?.includes('application/json')){
      stop();
      panel(h('h2',null,'此版本為單人版'),h('p',null,'全班討伐需要連到水滸的 Cloudflare 線上版。單人關卡可照常遊玩。'),button('返回江山圖',close));
      return Promise.reject(new Error('請使用老師提供的線上網址。'));
    }
    const obj=await res.json();
    if(!res.ok) {
      if(res.status===401 && op!=='login'){stop();pending=undefined;account={};snap=null;login();if(op==='me')return {} as T}
      if(res.status===404 && op==='room' && (timer || code)){stop();snap=null;remembered('');code='';home()}
      throw Error(obj.error||'連線失敗');
    }
    return obj;
  }
  async function task(fn:()=>Promise<void>) {
    if(busy){if(!pending)pending=()=>void task(fn);return}
    busy=true;warn('');
    try{await fn()}catch(e){warn(e instanceof Error && e.name==='Error'?e.message:'暫時連不上房間，請檢查網路。')}
    finally{busy=false;const next=pending;pending=undefined;if(dialog.open)next?.()}
  }
  function login(change=false){
    header();
    const name=h('input',{placeholder:'帳號',autocomplete:'username',required:true,maxlength:40,'aria-label':'帳號'});
    const password=h('input',{type:'password',placeholder:change?'目前的密碼':'密碼',autocomplete:'current-password',required:true,maxlength:128,'aria-label':'密碼'});
    const next=h('input',{type:'password',placeholder:'新密碼',autocomplete:'new-password',required:true,maxlength:128,'aria-label':'新密碼'});
    const form=h('form',{class:'raid-form',onsubmit:e=>{
      e.preventDefault();
      void task(async()=>{
        const data=change?{currentPassword:password.value,password:next.value}:{username:name.value,password:password.value};
        password.value='';next.value='';
        account=await request<Account>(change?'password':'login',data);
        if(account.mustChange)login(true);
        else home();
      });
    }},change?null:name,password,change?next:null,h('button',{class:'raid-main',type:'submit'},change?'更新共用密碼':'登入'));
    panel(h('h2',null,change?'初次登入，請更換密碼':'好漢集合'),
      h('p',null,change?'新密碼也會套用到題靈與 81 難。':'使用題靈、取經 81 難的同一組帳號與密碼。'),form);
  }
  function home(){
    stop();header();last='';seen=-1;snap=null;
    const resume=code?button('回到房間 '+code,()=>send('view')):h('span');
    if(account.role==='teacher'){
      const volume=h('select',{'aria-label':'討伐魔王'},...VOLUMES.map(v=>h('option',{value:v.id},v.name+' · '+BOSSES[v.boss].name)));
      const minutes=h('select',{'aria-label':'討伐時間'},...[5,10,15].map(n=>h('option',{value:n,selected:n===10},n+' 分鐘')));
      panel(h('h2',null,'老師投影台'),resume,h('p',null,'選擇魔王與倒數時間，開房後請學生輸入房號。每隊增加 120 點魔王體力。'),
        volume,minutes,button('建立討伐房',()=>send('create',{volume:+volume.value,minutes:+minutes.value}),'raid-main'));
      return;
    }
    const input=h('input',{placeholder:'6 位房號',inputmode:'numeric',maxlength:6,'aria-label':'房號',autocomplete:'off'});
    const info=h('strong',null,'選出 3 位好漢');
    const pick=roster.map(id=>{
      const hero=HERO_BY_ID[id];
      const b=button(hero.name,()=>{
        const pos=team.indexOf(id);
        if(pos>=0)team.splice(pos,1);
        else if(team.length<3)team.push(id);
        update();
      });
      b.prepend(heroFace(id,'raid-face'));return b;
    });
    const join=button('加入討伐',()=>{
      if(!/^\d{6}$/.test(input.value.trim()))return warn('請輸入 6 位房號。');
      send('join',{team,code:input.value.trim()});
    },'raid-main');
    function update(){
      info.textContent=team.map(id=>HERO_BY_ID[id].name).join(' → ')||'選出 3 位好漢';
      pick.forEach((b,k)=>b.setAttribute('aria-pressed',String(team.includes(roster[k]))));
      join.disabled=team.length!==3;
    }
    update();
    panel(h('h2',null,'組建我的隊伍'),resume,input,info,h('div',{class:'raid-roster'},...pick),
      h('small',null,'依選取順序輪流出戰。步、馬軍答對多得 2 點傷害，水軍、軍師擅長助威。'),join);
  }
  function send(action:Action,fields:Partial<Input>={}) {
    if(busy) {
      if(action!=='view' && !pending)pending=()=>send(action,fields);
      return;
    }
    void task(async()=>{
      const state=await request<Snapshot|null>('room',{code,action,since:projection?.cursor,...fields});
      if(!dialog.open)return;
      if(!state){code='';remembered('');home();return}
      snap=state;code=state.code;remembered(code);
      const rate=state.host && state.phase==='active'?650:1600;
      if(['ended','won'].includes(state.phase)){clearInterval(timer);timer=0}
      else if(!timer||rate!==interval){clearInterval(timer);interval=rate;timer=window.setInterval(()=>send('view'),rate)}
      draw(state);
    });
  }
  function draw(s:Snapshot) {
    const done=s.phase==='won'||s.phase==='ended', me=s.me;
    if(s.phase==='won'&&me){
      const saved=ctx.save.raidAwards??=[];
      if(!saved.includes(s.key)){
        saved.push(s.key);ctx.save.merit+=RAID_REWARD;ctx.persist();refresh();
      }
    }
    const v=VOLUMES[s.volume-1],boss=BOSSES[v.boss];
    const clock=Math.floor(s.seconds/60)+':'+String(s.seconds%60).padStart(2,'0');
    const stamp=[s.key,s.phase,me?.total,seen].join('/');
    const waiting=s.phase==='waiting';
    if(s.host && waiting)preloadRaid(boss.id);
    if(s.host && !waiting){
      if(!projection){
        bar.querySelector('strong')!.append(h('span',{class:'rp-room'},'房號 '+s.code+'　·　'+s.count+' 隊'));
        projection=raidProjection(area,s,send,()=>{code='';remembered('');home()});
      }else projection.update(s);
      return;
    }
    if(last!==stamp) {
      last=stamp;
      const board=h('section',{class:'raid-board',style:'--scene:url("'+asset('assets/bg/'+v.background+'.png')+'")'},
        h('div',{class:'raid-score'},h('b',null,'房號 '+s.code),h('span',{class:'raid-count'}),h('b',{class:'raid-clock'})),
        h('div',{class:'raid-scene'},h('img',{class:'raid-boss',src:asset(enemyArt(boss.id)),alt:boss.name}),
          h('div',null,h('h2',null,boss.name),h('strong',{class:'raid-life'}),h('progress',{max:Math.max(1,s.max),value:s.hp}))),
        h('div',{class:'raid-caption'}));
      const content=h('section',{class:'raid-content'});
      area.replaceChildren(h('div',{class:s.host?'raid-layout projection':'raid-layout'},board,content));
      if(waiting) {
        content.append(h('h2',null,s.host?'等待各隊報到':me!.name+' 已報到'));
        if(s.host)content.append(h('p',null,'學生從江山圖點「全班討伐」，登入後輸入房號。全員到齊再開戰。'),h('div',{class:'raid-names'}));
        else content.append(actions(...me!.team.map(id=>heroFace(id,'raid-face'))),h('p',null,'等老師開戰後，答對才能出擊。'),button('離隊重選',()=>send('leave')));
      }else if(s.phase==='paused')content.append(h('h2',null,'老師暫停中'),h('p',null,'倒數已停止，復戰後繼續作答。'));
      else if(done){
        content.append(h('h2',null,s.phase==='won'?'全班討伐成功！':'本次討伐結束'),
          h('p',null,s.phase==='won'?(s.host?'全體參戰隊伍獲得 '+RAID_REWARD+' 點聚義點。':'已獲得 '+RAID_REWARD+' 點聚義點。'):'下次再戰，聚義梁山！'));
        if(me)content.append(h('p',null,me.name+' · 答對 '+me.correct+' / '+me.total+' 題，貢獻 '+me.damage+' 傷害。'));
        content.append(button('返回討伐大廳',()=>{code='';remembered('');home()}));
      }else if(me && s.question) {
        const q=s.question,fb=me.feedback;
        content.append(h('strong',null,me.name+' · '+me.damage+' 傷害 · '+me.streak+' 連對'));
        if(fb && seen!==me.total) {
          content.append(h('h2',null,fb.ok?'命中！造成 '+fb.damage+' 傷害':'這一題再看一次'),
            h('p',null,'正解 '+fb.solution),h('p',null,fb.why),fb.boost?h('strong',null,'已為隊友助威 +'+fb.boost):h('span'),
            button('下一題',()=>{seen=me.total;draw(snap!)},'raid-main'));
        }else {
          let support=false;
          const assist=button(me.pending?'助威已送出':'改為助威',()=>{
            support=!support;
            assist.textContent=support?'已選助威 · 改回出擊':'改為助威';
            assist.setAttribute('aria-pressed',String(support));
          });
          assist.disabled=me.pending||s.count===1;
          content.append(actions(heroFace(me.team[me.total%3],'raid-face'),h('b',null,HERO_BY_ID[me.team[me.total%3]].name+' · 第 '+(me.total+1)+' 題'),assist),
            h('small',null,'助威答對時少打 4 點，下一位答對的隊友可多打 6 點以上。'),h('h3',null,q.text));
          if(q.image)content.append(h('img',{class:'raid-picture',src:q.image.startsWith('http')?q.image:asset(q.image),alt:'題目附圖'}));
          q.options.forEach((o,i)=>content.append(button('ABCD'[i]+'　'+o,()=>send('answer',{choice:i,seq:me.total,support}),'raid-choice')));
        }
      }
      if(s.host && waiting) {
        board.append(actions(button('全班開戰',()=>send('start'),'raid-main raid-toggle'),
          button('結束討伐',()=>{if(confirm('確定現在結束本次討伐？'))send('end')})));
      }
      if(done)content.append(h('div',{class:'raid-awards'}));
      area.scrollTop=0;
    }
    const put=(cls:string,line:string)=>{
      const el=area.querySelector<HTMLElement>('.raid-'+cls);
      if(el&&el.textContent!==line)el.textContent=line;
    };
    put('clock',clock);put('count',s.count+' 隊');put('life',waiting?'等待開戰':s.hp+' / '+s.max);
    put('caption',waiting?'集結令 · 最多 60 隊':'全班命中 '+s.hits+' 次　待接力 '+s.boosts+' 次');
    put('names',s.names.join('　'));put('feed',s.log.join('\n')||'等待第一擊…');
    const progress=area.querySelector('progress')!;
    if(progress.value>s.hp && !matchMedia('(prefers-reduced-motion: reduce)').matches)area.querySelector('.raid-boss')?.animate([{filter:'brightness(2)'},{filter:'brightness(1)'}],260);
    progress.value=s.hp;
    const toggle=area.querySelector<HTMLButtonElement>('.raid-toggle');
    if(toggle)toggle.disabled=!s.count;
    area.querySelector('.raid-awards')?.replaceChildren(...s.awards.map(a=>h('div',null,h('b',null,a.label),
      h('span',null,a.name+(a.ties>1?' 等 '+a.ties+' 隊':'')),h('strong',null,String(a.value)))));
  }
  header();panel(h('p',null,'確認共用帳號…'));
  void task(async()=>{
    account=await request<Account>('me');
    if(!account.role)return;
    if(account.mustChange)login(true);else home();
  });
}

import {layOptions,letterAt,optionOrder,recode} from '../core/options';
import {album,milestone} from '../core/recruit';
import { logoutGame,reset } from './account';
import { raidProjection } from './raidProjection';
import { preloadRaid } from '../render/raidStage';
import { earnReview } from '../core/recruit';
import { reviewAnswer } from '../core/progress';
import type { Student } from '../save/protocol';
import { FOCUS,RAID_REWARD,roster,type Action,type Input,type Snapshot } from '../core/raid';
import { HERO_BY_ID } from '../data/heroes';
import { BOSSES } from '../data/enemies';
import { VOLUMES } from '../data/volumes';
import { asset,h } from './dom';
import { heroFace,enemyArt } from './portrait';
import { coverMusic } from './music';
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
  /** 剛訂正的錯題說明，跟著那一題的回饋顯示。 */
  let mended={total:-1,text:''};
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
      ...(account.role?[button('登出',()=>logoutGame(ctx.cloud))]:[]),button('回地圖',close)));
  }
  async function request<T>(op:string,data:unknown={}):Promise<T> {
    const res=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-WaterHero':'1'},
      body:JSON.stringify(data),cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!res.headers.get('content-type')?.includes('application/json'))throw Error('帳號服務暫時無法使用。');
    const obj=await res.json();
    if(!res.ok) {
      if(res.status===401){stop();pending=undefined;reset()}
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
  function home(){
    coverMusic(dialog,'map');
    stop();header();last='';seen=-1;snap=null;
    const resume=code?button('回到房間 '+code,()=>send('view')):h('span');
    if(account.role==='teacher'){
      const volume=h('select',{'aria-label':'討伐魔王'},...VOLUMES.map(v=>h('option',{value:v.id},v.name+' · '+BOSSES[v.boss].name)));
      const minutes=h('select',{'aria-label':'討伐時間'},...[5,10,15].map(n=>h('option',{value:n,selected:n===10},n+' 分鐘')));
      const source=h('select',{'aria-label':'題目來源'},h('option',{value:''},'題目：全部題庫'));
      const note=h('p',{class:'raid-source'});
      source.onchange=()=>{
        note.textContent=source.value?'錯題魔王：只出'+source.value+'最多人答錯、還沒訂正的題目，最多 '+FOCUS.max+' 題，不足 '+FOCUS.min+' 題以其他題目補足。學生答對自己錯過的題目，會算一次訂正。':'';
      };
      if(ctx.cloud)void ctx.cloud.request<Student[]>({op:'students'}).then(list=>{
        const names=[...new Set(list.map(s=>s.className))].filter(c=>c!=='未分班').sort((a,b)=>a.localeCompare(b,'zh-TW',{numeric:true}));
        source.append(...names.map(c=>h('option',{value:c},'錯題魔王：'+c)));
      }).catch(()=>{note.textContent='暫時讀不到班級名單，錯題魔王無法使用。請回地圖後再試。'});
      panel(h('h2',null,'老師投影台'),resume,h('p',null,'選擇魔王與倒數時間，開房後請學生輸入房號。每隊增加 120 點魔王體力。'),
        volume,minutes,source,note,button('建立討伐房',()=>send('create',{volume:+volume.value,minutes:+minutes.value,mistakes:source.value||undefined}),'raid-main'));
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
      if(action==='answer')mend(state,fields.choice!);
      const rate=state.host && state.phase==='active'?650:1600;
      if(['ended','won'].includes(state.phase)){clearInterval(timer);timer=0}
      else if(!timer||rate!==interval){clearInterval(timer);interval=rate;timer=window.setInterval(()=>send('view'),rate)}
      draw(state);
    });
  }
  /** 錯題魔王：答對自己錯題本裡的題目，視為訂正一次。只在送出作答時計算，重新整理不會重複。 */
  function mend(s:Snapshot,choice:number){
    const fb=s.me?.feedback;
    if(!s.focus||!fb?.ok||!ctx.save.wrongBook[fb.id])return;
    const {removed,bonus}=reviewAnswer(ctx.save,fb.id,true);
    const ticket=earnReview(album(ctx.save,ctx.recordKey),fb.id);
    ctx.persist({kind:'review',question:fb.id,choice});
    mended={total:s.me!.total,text:(removed?'這題已移出你的錯題本！':'這題在你的錯題本裡，已訂正 1 次，再對一次就移除。')+(bonus?'　聚義點 +1':'')+(ticket?'　招賢令 +1':'')};
    refresh();
  }
  function draw(s:Snapshot) {
    const done=s.phase==='won'||s.phase==='ended', me=s.me;
    if(s.phase==='won'&&me){
      const saved=ctx.save.raidAwards??=[];
      const ticket=milestone(album(ctx.save,ctx.recordKey),'raid',s.key);
      const credit={kind:'raid' as const,room:s.key,code:s.code};
      if(!saved.includes(s.key)){
        saved.push(s.key);ctx.save.merit+=RAID_REWARD;ctx.persist(credit);refresh();
      }else if(ticket){ctx.persist(credit);refresh()}
    }
    const v=VOLUMES[s.volume-1],boss=BOSSES[v.boss];
    const clock=Math.floor(s.seconds/60)+':'+String(s.seconds%60).padStart(2,'0');
    const stamp=[s.key,s.phase,me?.total,seen].join('/');
    const waiting=s.phase==='waiting';
    // 音樂由投影台播放，學生平板保持安靜，全班才不會各播各的。
    coverMusic(dialog,!s.host?null:waiting?'story-tense':'raid');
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
      const board=h('section',{class:'raid-board',style:'--scene:url("'+asset('assets/bg/'+v.background+'.webp')+'")'},
        h('div',{class:'raid-score'},h('b',null,'房號 '+s.code),h('span',{class:'raid-count'}),h('b',{class:'raid-clock'})),
        h('div',{class:'raid-scene'},h('img',{class:'raid-boss',src:asset(enemyArt(boss.id)),alt:boss.name}),
          h('div',null,h('h2',null,(s.focus?'錯題魔王・':'')+boss.name),h('strong',{class:'raid-life'}),h('progress',{max:Math.max(1,s.max),value:s.hp}))),
        h('div',{class:'raid-caption'}));
      const content=h('section',{class:'raid-content'});
      area.replaceChildren(h('div',{class:s.host?'raid-layout projection':'raid-layout'},board,content));
      if(waiting) {
        content.append(h('h2',null,s.host?'等待各隊報到':me!.name+' 已報到'));
        if(s.host&&s.focus)content.append(h('p',null,'錯題魔王：收錄'+s.focus.name+'最常錯的 '+s.focus.count+' 題。'));
        if(s.host)content.append(h('p',null,'學生從江山圖點「全班討伐」，登入後輸入房號。全員到齊再開戰。'),h('div',{class:'raid-names'}));
        else content.append(actions(...me!.team.map(id=>heroFace(id,'raid-face'))),h('p',null,'等老師開戰後，答對才能出擊。'),button('離隊重選',()=>send('leave')));
      }else if(s.phase==='paused')content.append(h('h2',null,'老師暫停中'),h('p',null,'倒數已停止，復戰後繼續作答。'));
      else if(done){
        content.append(h('h2',null,s.phase==='won'?'全班討伐成功！':'本次討伐結束'),
          h('p',null,s.phase==='won'?(s.host?'全體參戰隊伍獲得 '+RAID_REWARD+' 點聚義點。':'已獲得 '+RAID_REWARD+' 點聚義點。'+(me?' 本場招賢令 +2（限領一次）':'')):'下次再戰，聚義梁山！'));
        if(me)content.append(h('p',null,me.name+' · 答對 '+me.correct+' / '+me.total+' 題，貢獻 '+me.damage+' 傷害。'));
        content.append(button('返回討伐大廳',()=>{code='';remembered('');home()}));
      }else if(me && s.question) {
        const q=s.question,fb=me.feedback;
        // 順序由房間、隊伍與題次決定，暫停或重新整理後不變。
        const seed=(n:number)=>[s.key,me.name,n].join('/');
        content.append(h('strong',null,me.name+' · '+me.damage+' 傷害 · '+me.streak+' 連對'));
        if(fb && seen!==me.total) {
          const order=optionOrder(!!fb.fixed,seed(me.total-1));
          content.append(h('h2',null,fb.ok?'命中！造成 '+fb.damage+' 傷害':'這一題再看一次'),
            h('p',null,'正解 '+letterAt(order,'ABCD'.indexOf(fb.solution[0]))+fb.solution.slice(1)),h('p',null,recode(order,fb.why)),fb.boost?h('strong',null,'已為隊友助威 +'+fb.boost):h('span'),
            mended.total===me.total?h('strong',{class:'raid-mended'},mended.text):h('span'),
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
          layOptions(q,seed(me.total)).slots.forEach(({i,letter,text})=>content.append(button(letter+'　'+text,()=>send('answer',{choice:i,seq:me.total,support}),'raid-choice')));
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
    if(!account.role||account.mustChange)reset();else home();
  });
}

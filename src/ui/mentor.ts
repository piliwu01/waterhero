import {h,toast} from './dom';
import {heroFace} from './portrait';
import {lessons} from './lessons';
import {album} from '../core/recruit';
import {guideState,awardGuide,missions,type Task,type GuideState} from '../core/onboarding';
import type {SaveData} from '../save/save';
import './mentor.css';

let guide:GuideState|undefined,saveProgress:()=>void,award:()=>number,tickets:()=>number;
let suspended=0,pausedAt:number|undefined;
export const teaching=()=>pausedAt!==undefined;
export const lessonClock=()=> (pausedAt??performance.now())-suspended;
const button=(label:string,onclick:()=>void,cls='')=>h('button',{type:'button',class:cls,onclick},label);
function pause(){
  pausedAt=performance.now();document.documentElement.dataset.teaching='1';
}
function resume(){
  if(pausedAt!==undefined)suspended+=performance.now()-pausedAt;
  pausedAt=undefined;delete document.documentElement.dataset.teaching;
}
function counter(){
  const b=document.querySelector('.mentor-tasks');
  if(b&&guide)b.textContent=guide.done.length===missions.length?'新手任務 ✓':'新手任務 '+guide.done.length+'/7';
}
export function task(id:Task){
  if(!guide||guide.done.includes(id))return false;
  guide.done.push(id);
  const n=award();
  saveProgress();counter();
  if(n)toast('新手任務「'+missions.find(m=>m[0]===id)![1]+'」完成\n招賢令 +'+n+'（現有 '+tickets()+' 枚）',3600);
  return true;
}

export function mentorTools(region:HTMLElement){
  if(!guide)return;
  region.append(button('新手任務',()=>{
    if(!guide)return;
    const state=guide;
    const d=h('dialog',{class:'mentor-list','aria-label':'新手任務'});
    const auto=h('input',{type:'checkbox',checked:!state.skip});
    auto.onchange=()=>{state.skip=!auto.checked;saveProgress()};
    const earned=missions.reduce((sum,[id,,n])=>sum+(state.done.includes(id)?n:0),0)+(state.done.length===7?2:0);
    const row=(done:boolean,title:string,n:number)=>h('li',{class:done?'earned':''},h('b',null,done?'✓':'○'),title,h('strong',null,'+'+n+' 枚'));
    d.append(h('header',null,heroFace('wuyong','mentor-portrait'),h('div',null,h('h2',null,'新手任務'),h('span',null,'任務獎勵　已領 '+earned+' / 10 枚')),button('關閉',()=>d.close())),
      h('ol',null,...missions.map(([id,label,n])=>row(state.done.includes(id),label,n)),row(state.done.length===7,'全部完成',2)),
      h('p',null,'完成即自動領取。點畫面上的「？」可以重看該頁教學。'),
      h('label',null,auto,' 首次進入時自動教學'),
      button('重看江山圖教學',()=>{d.close();requestAnimationFrame(()=>openLesson('map',region.parentElement!))},'mentor-go'));
    d.onclose=()=>d.remove();document.body.append(d);d.showModal();
  },'mentor-tasks'));
  counter();
}

// 只導覽最上層畫面。房間內使用伺服器時間，導覽僅出現在入房前。
const dialogs=[
  ['.captain-confirm','setup'],['.tie-grid','captain'],['.atlas-go','gate'],['.fork-roads','fork'],
  ['.siege-best','siege'],['.rc-stage','recruit'],['.rc-grid:not(.rc-results)','album'],
  ['.rc-detail:not(.tale)','card'],['.rc-tales','tales'],['.ledger','ledger'],['.raid-roster','raid'],['[aria-label="討伐魔王"]','host'],
];
const modals=[
  ['.hero-card','hero'],['.gallery','gallery'],['.hall','hall'],['.wrongbook','wrong'],['.story-tabs','story'],
  ['.tianshu','tome'],['.branch','branch'],['[data-dock=shop]','shop'],['[data-dock=books]','books'],['[data-dock=army]','army']
];
function page(){
  const d=Array.from(document.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1);
  const modal=Array.from(document.querySelectorAll<HTMLElement>('.modal-back')).at(-1);
  const game=document.querySelector<HTMLElement>('.game');
  const root=d??modal??game??document.querySelector<HTMLElement>('.atlas-lobby');
  if(!root)return;
  let id:string|undefined;
  if(d){
    if(d.matches('.bank'))id=d.querySelector('.actions button')?'bank':undefined;
    else if(d.matches('.duel'))id=d.matches('.guardian')?'guardian':d.matches('.fury')?'rescue':'duel';
    else if(d.matches('.cd'))id=d.querySelector('input[type=search]')?'rewards':undefined;
    else id=dialogs.find(([selector])=>d.querySelector(selector))?.[1];
  }else if(modal)id=modals.find(([selector])=>modal.querySelector(selector))?.[1];
  else if(game){
    if(game.querySelector('.bounty-go'))id='bounty';
    else if(game.querySelector('.tianshu'))id='tome';
    else if(game.querySelector('.wave-result'))id='settlement';
    else if(game.querySelector('.result'))id='result';
    else if(game.querySelector('.quiz-readiness'))id='summary';
    else if(game.querySelector('.quiz-head'))id='quiz';
    else if(game.dataset.phase==='battle')id='battle';
    else if(game.dataset.phase==='prep'&&!game.querySelector('.reels.spinning')){
      id=game.dataset.arrange||'prep';
    }
  }else id='map';
  if(id)return {id,root};
}

let help:HTMLButtonElement|undefined;
function openLesson(id:string,root:HTMLElement){
  if(!guide||teaching()||!root.isConnected)return;
  const state=guide,steps=lessons[id];
  const wasSeen=state.seen.includes(id);
  let index=0,closed=false;
  help?.remove();help=undefined;
  const d=h('dialog',{class:'mentor','aria-label':'軍師吳用的新手教學'});
  const frame=button('',()=>{},'mentor-focus');
  const arrow=h('span',{class:'mentor-arrow','aria-hidden':'true'},'▼');
  const card=h('article',{'aria-live':'polite'});
  d.append(frame,arrow,card);
  pause();
  (document.fullscreenElement??document.body).append(d);
  d.oncancel=e=>{e.preventDefault();finish()};
  d.showModal();
  function finish(){
    if(closed)return;
    closed=true;
    window.removeEventListener('resize',layout);
    window.removeEventListener('scroll',layout,true);
    d.close();d.remove();resume();
    if(!wasSeen){state.seen.push(id);saveProgress()}
    schedule();
  }
  let target:HTMLElement|null=null;
  function layout(){
    if(closed)return;
    const w=innerWidth,y=innerHeight;
    let rect=target?.getBoundingClientRect();
    const tag=target?.querySelector('.atlas-label')?.getBoundingClientRect();
    if(rect&&tag){
      const x=Math.min(rect.left,tag.left),y=Math.min(rect.top,tag.top);
      rect=new DOMRect(x,y,Math.max(rect.right,tag.right)-x,Math.max(rect.bottom,tag.bottom)-y);
    }
    const top=Math.max(4,(rect?.top??0)-5),bottom=Math.min(y-4,(rect?.bottom??0)+5);
    const left=Math.max(4,(rect?.left??0)-5),right=Math.min(w-4,(rect?.right??0)+5);
    const room=Math.max(top,y-bottom)-24;
    const visible=!!rect&&rect.width>0&&bottom>top&&right>left&&room>125;
    frame.hidden=arrow.hidden=!visible;
    d.classList.toggle('no-focus',!visible);
    const above=top>y-bottom;
    if(visible){
      Object.assign(frame.style,{left:left+'px',top:top+'px',width:right-left+'px',height:bottom-top+'px'});
      Object.assign(arrow.style,{left:(left+right)/2+'px',top:(above?top-13:bottom+13)+'px',transform:'translate(-50%,-50%) rotate('+(above?0:180)+'deg)'});
    }
    card.style.maxHeight=Math.min(y-16,visible?room:y-16)+'px';
    const ch=card.offsetHeight;
    card.style.top=(visible?(above?top-ch-22:bottom+22):(y-ch)/2)+'px';
  }
  function draw(){
    const [selector,title,tip,action]=steps[index];
    target=root.querySelector<HTMLElement>(selector);
    if(!target&&id==='map')target=root.querySelector<HTMLElement>('.map-volume.won');
    if(target&&!target.closest('.atlas-world'))target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    const go=()=>{
      if(closed)return;
      if(index<steps.length-1){index++;draw();return}
      finish();
      if(action&&target?.isConnected)target.click();
    };
    frame.onclick=go;
    frame.setAttribute('aria-label',action||title);
    const next=button(index<steps.length-1?'下一步':action&&target?action:'我知道了',go,'mentor-go');
    card.replaceChildren(h('header',null,heroFace('wuyong','mentor-portrait'),
      h('div',null,h('small',null,'軍師・吳用　'+(index+1)+' / '+steps.length),h('h2',null,title))),
      h('p',null,tip),h('footer',null,button('略過本頁',finish),button('略過全部',()=>{state.skip=true;if(wasSeen)saveProgress();finish()}),
      index?button('上一步',()=>{index--;draw()}):null,next));
    card.scrollTop=0;layout();next.focus({preventScroll:true});
  }
  window.addEventListener('resize',layout);
  window.addEventListener('scroll',layout,true);
  draw();
}
let queued=false;
function schedule(){
  if(queued||teaching())return;
  queued=true;
  requestAnimationFrame(()=>{
    queued=false;
    if(teaching()||!guide)return;
    const current=page();
    if(!current){help?.remove();help=undefined;return}
    const {id,root}=current;
    if(!guide.skip&&!guide.seen.includes(id)){openLesson(id,root);return}
    if(help?.isConnected&&help.dataset.lesson===id&&root.contains(help))return;
    help?.remove();
    help=button('？',()=>openLesson(id,root),'mentor-help');
    help.dataset.lesson=id;help.title='重看本頁教學';help.setAttribute('aria-label','重看本頁教學');
    if('showPopover' in help)help.setAttribute('popover','manual');
    root.append(help);
    help.showPopover?.();
  });
}

export function installMentor(save:SaveData,key:string,persist:()=>unknown){
  guide=guideState(save,key);
  saveProgress=()=>{persist()};
  const a=album(save,key);
  tickets=()=>a.tickets;
  award=()=>{
    const before=a.tickets;
    awardGuide(save,key,a,()=>{});
    return a.tickets-before;
  };
  const previous=guide.done.length;
  if(save.captains?.[key]&&!guide.done.includes('captain'))guide.done.push('captain');
  if(a.total&&!guide.done.includes('draw'))guide.done.push('draw');
  if(save.cleared.length&&!guide.done.includes('win'))guide.done.push('win');
  if(award()||previous!==guide.done.length)saveProgress();
  const observer=new MutationObserver(records=>{
    if(teaching())return;
    if(records.some(r=>r.type==='attributes'||[...r.addedNodes,...r.removedNodes].some(n=>
      n instanceof HTMLElement&&!n.matches('.mentor-help,.hud,.toasts,.toast,.cap-call,.bell-report,.pair-cut'))))schedule();
  });
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open','data-phase','data-arrange']});
  document.addEventListener('fullscreenchange',schedule);
  schedule();
}

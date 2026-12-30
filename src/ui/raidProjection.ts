import type { Snapshot,RaidStrike,Action } from '../core/raid';
import { RAID_REWARD } from '../core/raid';
import { VOLUMES } from '../data/volumes';
import { BOSSES } from '../data/enemies';
import { HERO_BY_ID } from '../data/heroes';
import { RaidStage } from '../render/raidStage';
import { asset,h,icon } from './dom';
import { sfxOn,setSfxOn } from './sfx';
import { coverMusic,musicButton } from './music';
import '../raidProjection.css';

export function raidProjection(area:HTMLElement,first:Snapshot,send:(action:Action)=>void,back:()=>void){
  const v=VOLUMES[first.volume-1],boss=BOSSES[v.boss];
  const dialog=area.closest('dialog')!;
  dialog.classList.add('projecting');
  const canvas=h('canvas',{'aria-label':'梁山好漢迎戰'+boss.name});
  const hp=h('strong',{class:'rp-life'});
  const fill=h('div',{class:'rp-fill'});
  const status=h('b',{class:'rp-mode'});
  const hits=h('b'),boosts=h('b'),clock=h('b',{class:'raid-clock'});
  const board=h('div',{class:'rp-ranking'});
  const news=h('div',{class:'rp-news'},'等待第一擊');
  const pause=h('button',{class:'raid-main raid-toggle',onclick:()=>send(current.phase==='paused'?'resume':'pause')},'暫停');
  const sound=h('button',{onclick:()=>{setSfxOn(!sfxOn());sound.textContent=sfxOn()?'音效開':'音效關'}},sfxOn()?'音效開':'音效關');
  const music=musicButton();
  const fullscreen=h('button',{onclick:async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{fullscreen.textContent='請按 F11'}
  }},'全螢幕');
  const change=()=>{fullscreen.textContent=document.fullscreenElement?'退出全螢幕':'全螢幕'};
  document.addEventListener('fullscreenchange',change);
  const end=h('button',{onclick:()=>{if(confirm('確定現在結束本次討伐？'))send('end')}},'結束討伐');
  const controls=h('div',{class:'rp-controls'},music,sound,document.fullscreenEnabled?fullscreen:null,pause,end);
  const overlay=h('div',{class:'rp-overlay',hidden:true});
  const stage=h('section',{class:'rp-stage',style:'--scene:url("'+asset('assets/bg/'+v.background+'.webp')+'")'},
    canvas,
    h('div',{class:'rp-banner'},h('img',{src:asset('assets/enemies/face/'+boss.id+'.png'),alt:''}),
      h('div',{class:'rp-vitals'},
        h('div',{class:'rp-title'},h('h2',null,(first.focus?'錯題魔王・':'')+boss.name),status,hp),
        h('div',{class:'rp-meter',role:'meter','aria-label':'魔王剩餘體力','aria-valuemin':0,'aria-valuemax':first.max},fill))),
    h('aside',null,h('div',{class:'rp-time'},icon('alarm'),clock),
      h('h3',null,'梁山戰功榜'),board),
    h('footer',null,h('div',{class:'rp-totals'},icon('battle'),'命中 ',hits,icon('chain'),'接力 ',boosts),news,controls),overlay);
  area.replaceChildren(stage);
  let current=first;
  let renderer:RaidStage|undefined;
  let finished=false;
  function health(left:number){
    const pct=left/first.max;
    fill.style.width=pct*100+'%';
    fill.parentElement!.setAttribute('aria-valuenow',String(left));
    hp.textContent=left+' / '+first.max;
    stage.classList.toggle('enraged',pct<=.3&&left>0);
    status.textContent=left===0?'已擊破':pct<=.3?'狂暴':'討伐中';
  }
  function impact(a:RaidStrike){
    health(a.left);
    hits.textContent=String(a.seq);
    news.textContent=a.team+' · '+HERO_BY_ID[a.hero].name+'　'+(!a.left?'最後一擊':a.critical?'暴擊':a.assist?'合擊':'命中')+' −'+a.damage+(a.boost?'　助威 +'+a.boost:'');
    stage.classList.toggle('finishing',!a.left);
  }
  function result(){
    if(finished)return;
    finished=true;
    renderer?.stop();
    const victory=current.phase==='won';
    coverMusic(dialog,victory?'clear':'story');
    health(current.hp);
    stage.classList.add('settled');
    overlay.hidden=false;
    overlay.replaceChildren(h('div',null,h('small',null,v.name+'　·　'+v.title),
      h('h2',null,victory?'全班討伐成功！':'本次討伐結束'),
      h('p',null,victory?'全體參戰隊伍獲得 '+RAID_REWARD+' 點聚義點。':'全班合力造成 '+(current.max-current.hp)+' 點傷害。'),
      h('button',{class:'raid-main',onclick:back},'返回討伐大廳')));
    controls.replaceChildren(music,sound,...(document.fullscreenEnabled?[fullscreen]:[]));
  }
  function update(s:Snapshot){
    if(finished)return;
    current=s;
    clock.textContent=Math.floor(s.seconds/60)+':'+String(s.seconds%60).padStart(2,'0');
    boosts.textContent=String(s.boosts);
    board.replaceChildren(...s.awards.map((a,k)=>h('div',null,
      h('small',null,icon(['battle','chain','star','streak'][k]),a.label),
      h('div',null,h('span',null,a.value?a.name+(a.ties>1?' 等 '+a.ties+' 隊':''):'尚無'),h('b',null,String(a.value))))));
    const paused=s.phase==='paused';
    pause.textContent=paused?'繼續討伐':'暫停';
    overlay.hidden=!paused;
    if(paused)overlay.replaceChildren(h('div',null,h('h2',null,'討伐暫停'),h('p',null,'倒數已停止')));
    if(s.phase==='won'||s.phase==='ended'){
      pause.disabled=true;end.disabled=true;
      if(!renderer||s.phase==='ended'){hits.textContent=String(s.hits);result();return}
    }
    renderer?.update(s);
  }
  health(first.hp);
  hits.textContent=String(first.hits);
  news.textContent=first.log[0]??'等待第一擊';
  if(first.phase==='active'||first.phase==='paused')renderer=new RaidStage(canvas,boss.id,first.max,first,impact,result);
  update(first);
  return {update,get cursor(){return renderer?.cursor??current.hits},dispose(){
    renderer?.stop();
    document.removeEventListener('fullscreenchange',change);
    dialog.classList.remove('projecting');
  }};
}

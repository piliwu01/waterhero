import {task} from './mentor';
import { awakened,spirits } from '../core/awakening';
import { bannerRack, trialCard } from './awakening';
import { bond, coats, createCaptain, dyes, hats, levels, rankOf, ranks, steps, swear, titles, type Captain } from '../core/captain';
import { HERO_BY_ID } from '../data/heroes';
import { CHAPTERS } from '../data/chapters';
import { secrets,encounters } from '../data/companions';
import { dress, portrait } from '../render/captain';
import { h } from './dom';
import { heroFace } from './portrait';
import { coverMusic } from './music';
import type { LobbyCtx } from './lobby';
import './captain.css';

function sheet(label:string){
  const d=h('dialog',{class:'captain-sheet','aria-label':label});
  d.onclose=()=>d.remove();
  document.body.append(d);
  return d;
}
export function captainBadge(ctx:LobbyCtx,region:HTMLElement){
  const {save,recordKey}=ctx;
  if(!recordKey)return;
  const book=save.captains??={};
  const badge=h('button',{class:'captain-badge',onclick:()=>profile(book[recordKey])});
  region.append(badge);
  function refresh(){
    const c=book[recordKey];
    badge.replaceChildren(portrait(c,true),h('span',null,c.name,h('small',null,Object.keys(c.ties).some(id=>bond(c,id)===3)?'可結義！':'情義簿')));
  }
  function edit(old?:Captain){
    const d=sheet('創建好漢');
    d.classList.add('captain-studio');
    let look:Captain=old?{...old}:createCaptain('',0);
    const name=h('input',{placeholder:'小山風',maxlength:6,'aria-label':'江湖名號',autocomplete:'off',value:old?.name||''});
    const stage=portrait(look);
    const caption=h('small',{'aria-live':'polite'});
    const panel=h('div',{class:'look-grid'});
    const pages=['角色','衣色','頭飾'];
    let page=0;
    const tabs=h('div',{class:'look-tabs'},...pages.map((label,i)=>h('button',{onclick:()=>{page=i;paint()}},label)));
    const option=(on:boolean,label:string,art:HTMLElement,next:Partial<Captain>)=>
      h('button',{'aria-pressed':String(on),onclick:()=>{look={...look,...next};paint()}},art,label);
    const swatch=(color?:string)=>{
      const dot=h('i',{class:'dye'+(color?'':' plain')});
      if(color)dot.style.background=color;
      return dot;
    };
    const paint=()=>{
      Array.from(tabs.children).forEach((el,i)=>el.setAttribute('aria-pressed',String(i===page)));
      dress(stage,look);
      caption.textContent=[coats[look.coat],dyes.find(x=>x.id===look.dye)?.name??'原色',hats.find(x=>x.id===look.hat)?.name??'原樣'].join(' ・ ');
      const bare={...look,hat:undefined};
      panel.classList.toggle('dyes',page===1);
      panel.replaceChildren(...(page===0
        ?coats.map((label,coat)=>option(look.coat===coat,label,portrait({...bare,coat},true),{coat}))
        :page===1
          ?[{id:undefined,name:'原色',color:undefined},...dyes].map(x=>option(look.dye===x.id,x.name,swatch(x.color),{dye:x.id}))
          :[{id:undefined,name:'原樣'},...hats].map(x=>option(look.hat===x.id,x.name,portrait({...look,hat:x.id},true),{hat:x.id}))));
    };
    const random=()=>{
      const pick=<T,>(list:T[])=>list[Math.floor(Math.random()*list.length)];
      look={...look,coat:Math.floor(Math.random()*coats.length),dye:pick([undefined,...dyes])?.id,hat:pick([undefined,...hats])?.id};
      paint();
    };
    d.oncancel=e=>{if(!old)e.preventDefault()};
    d.append(h('small',null,'梁山泊 ・ 第一百零九席'),h('h2',null,old?'更換行裝':'好漢，報上名來！'),
      h('div',{class:'studio'},
        h('div',{class:'look-stage'},h('div',null,stage),caption,h('button',{onclick:random},'隨機造型')),
        h('div',{class:'look-side'},tabs,panel)),
      h('label',null,'江湖名號 ',name),
      h('p',null,'暱稱限 6 字。造型只影響外觀，之後可在情義簿更換。請用自己的帳號保存角色與進度。'),
      ...(old?[]:[h('p',null,'你在寨門指揮，答對 3 題自動護陣，不占兵將名額。')]),
      h('button',{class:'captain-confirm',onclick:()=>{
        const c=createCaptain(name.value,look.coat);
        book[recordKey]={...(old??c),name:c.name,coat:look.coat,dye:look.dye,hat:look.hat};
        if(!task('captain'))ctx.persist();refresh();d.close();
      }},old?'保存行裝':'上梁山'));
    paint();
    d.showModal();
  }
  function profile(c:Captain){
    const d=sheet('情義簿');
    const rank=rankOf(c);
    const render=()=>{
      coverMusic(d,'menu');
      const ids=[...new Set([...Object.keys(c.ties),...save.unlocked])].filter(id=>HERO_BY_ID[id]).sort((a,b)=>(c.ties[b]||0)-(c.ties[a]||0));
      d.replaceChildren(h('div',{class:'cap-row'},portrait(c),h('div',null,h('small',null,titles[rank]+' ・ '+ranks[rank]),h('h2',null,c.name+'的情義簿'), '功勳 '+c.merit+(steps[rank+1]?' ／ '+steps[rank+1]+' 晉升':' ・ 已滿階'))),
        h('details',null,h('summary',null,'查看四階行裝'),
          h('div',{class:'captain-path'},...steps.map((merit,i)=>
            h('div',{'aria-current':i===rank?'step':null},portrait({...c,merit}),ranks[i],
              h('small',null,i===rank?'目前':merit+' 功勳'))))),
        h('p',null,'每波結算，整備每答對 1 題得 1 功勳。答對至少 1 題，出戰武將與本卷引路人情義 +1，全對 +2。'),
        h('p',null,'3 點聽私語，6 點並肩護陣，12 點可結義。點好漢查看覺醒試煉。'),
        bannerRack(c,()=>ctx.persist(),render),
        h('div',{class:'tie-grid'},...ids.map(id=>h('button',{onclick:()=>detail(id)},heroFace(id,'tie-face'),h('span',null,HERO_BY_ID[id].name,h('small',null,awakened(c,id)?spirits[id].title:levels[bond(c,id)]+' '+(c.ties[id]||0)+'/12'))))),
        h('footer',null,h('button',{onclick:()=>{d.close();edit(c)}},'更換行裝'),h('button',{onclick:()=>d.close()},'回江山圖')));
    };
    const detail=(id:string)=>{
      const lv=bond(c,id);
      coverMusic(d,'bond');
      d.replaceChildren(heroFace(id,'tie-large'),h('h2',null,HERO_BY_ID[id].name+' ・ '+levels[lv]),
        h('p',null,lv?c.name+'，'+secrets[id]:'再得 '+(3-(c.ties[id]||0))+' 點情義，聽他說一段往事。'),
        h('p',null,lv>=2?'並肩護陣已開啟，發動護陣時，這位好漢多受護 1 次。':'情義 6 點解鎖並肩護陣。'),
        h('p',null,lv===4?'「今日與你結義。此後寨門前，有你就有我！」':'情義 12 點可結義。'),
        h('p',null,'結義技「同心守寨」・ 這位好漢出戰時，整備全對可為全軍多護 1 次，多人不疊加。'),
        trialCard(c,id),
        h('footer',null,h('button',{onclick:render},'回情義簿'),lv===3?h('button',{onclick:()=>{swear(c,id);ctx.persist();refresh();detail(id)}},'與他結義'):null));
    };
    render();d.showModal();
  }
  if(book[recordKey])refresh();else edit();
}

export function meeting(c:Captain,vol:number,done:()=>void){
  const d=sheet('行前對話');
  coverMusic(d,'story');
  const id=CHAPTERS[vol].pages[0][0], lines=encounters[vol];
  d.oncancel=e=>e.preventDefault();
  d.append(h('small',null,'梁山紀事 ・ 行前對話'),heroFace(id,'tie-large'),h('h2',null,HERO_BY_ID[id].name),
    h('p',null,c.name+'，'+lines[0]),
    ...[1,2].map(i=>h('button',{class:'cap-answer',onclick:()=>{
      c.memories[vol]=i;d.close();done();
    }},(c.memories[vol]===i?'上回選了 ・ ':'')+lines[i])));
  d.showModal();
}

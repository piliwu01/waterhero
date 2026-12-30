import type { Run } from '../core/run';
import { layOptions } from '../core/options';
import type { Captain } from '../core/captain';
import { guardianArt, guardians, hues, paths, spirits, awakened, type Path } from '../core/awakening';
import { HERO_BY_ID } from '../data/heroes';
import { h, asset, modal } from './dom';
import { heroFace } from './portrait';
import { playHit, playSignature, warmStrikes } from './sfx';
import { SCENES,type SceneId } from '../data/ultimateScenes';
import { coverMusic } from './music';
import './awakening.css';

export function choosePath(id:string,select:(key:Path)=>void){
  const close=modal(h('div',{class:'destiny'},
    h('small',null,'★★★　流派傳承'),h('h3',null,HERO_BY_ID[id].name+'・選擇本局流派'),
    h('p',null,'保留原招式和必殺技，下局可以重新選。'),
    ...(Object.keys(paths) as Path[]).map(key=>{
      const [name,desc,color]=paths[key];
      const btn=h('button',{class:'branch-card alt',onclick:()=>{close();playHit('reelStop');select(key)}},
        h('b',null,name),h('span',null,desc));
      btn.style.setProperty('--ink',color);
      return btn;
    })));
}

export function trialCard(c:Captain,id:string){
  const s=spirits[id],done=awakened(c,id);
  return h('div',{class:'trial-card'},
    h('b',null,s.title+'　'+(done?'已覺醒':'覺醒試煉')),
    h('p',null,s.desc),
    done?h('button',{onclick:()=>celebrate(id)},'重看覺醒'):
    h('small',null,(c.sworn.includes(id)?'':'結義後，')+'帶他出戰並'+s.task+'　'+(c.trials?.[id]??0)+' / '+s.goal+' 波'));
}

export function celebrate(id:string,queue:string[]=[]){
  const spirit=spirits[id],scene=id as SceneId;
  const ready=warmStrikes();
  const card=h('div',{class:'destiny reveal'},h('small',null,'星宿歸位　◆　永久覺醒'),
    h('div',{class:'spirit-emblem'},
      h('img',{alt:'',class:'spirit-mark',src:asset('assets/fx/skills/'+HERO_BY_ID[id].skill.id+'.png')}),
      heroFace(id,'spirit-face',true)),h('h3',null,spirit.title+'・'+HERO_BY_ID[id].name),
    h('p',null,spirit.desc),h('button',{class:'btn primary',onclick:()=>close()},'好漢歸隊'));
  card.style.setProperty('--ink','hsl('+spirit.hue+' 95% 72%)');
  const d=h('dialog',{style:'padding:0;border:0;background:transparent'},card);
  const close=()=>d.close();
  d.onclose=()=>{d.remove();if(queue.length)celebrate(queue[0],queue.slice(1))};
  document.body.append(d);d.showModal();
  const [, ,motif,notes]=SCENES[scene];
  void Promise.race([ready,new Promise(resolve=>setTimeout(resolve,400))]).then(()=>{if(d.open)playSignature(notes,motif,scene,1480)});
}

export function bannerRack(c:Captain,save:()=>void,render:()=>void){
  if(!c.seals?.length)return document.createTextNode('');
  return h('details',null,h('summary',null,'限定戰旗・'+(guardians[c.banner??0]||'未裝備')),
    ...c.seals.map(n=>h('button',{onclick:()=>{c.banner=c.banner===n?undefined:n;save();render()}},
      (c.banner===n?'卸下':'裝備')+'「'+guardians[n]+'」')));
}

export function guardianButton(run:Run,c:Captain,volume:number,save:(wrong:string[])=>void){
  const name=guardians[volume];
  const launch=h('button',{class:'btn primary',disabled:run.hiddenTried,onclick:open},
    run.hiddenTried?'本局已挑戰':'隱藏魔王・'+name+'　挑戰三題');
  function open(){
    if(run.hiddenTried)return;
    run.hiddenTried=true;
    launch.disabled=true;
    launch.textContent='本局已挑戰';
    const qs=run.drawDuelQuestions(3);
    let index=0,wins=0;
    const status=h('strong');
    const img=h('img',{alt:name,src:asset('assets/enemies/'+guardianArt[volume]+'.png')});
    img.style.filter='hue-rotate('+hues[volume]+'deg) drop-shadow(0 0 9px gold)';
    const body=h('div',{class:'duel-body'});
    const dialog=h('dialog',{class:'duel fury guardian','aria-label':name,oncancel:e=>e.preventDefault()},
      h('header',null,name+'　答對 2 題奪旗',status),h('div',{class:'duel-stage'},img,h('strong',null,'不影響本卷通關')),body);
    document.body.append(dialog);
    coverMusic(dialog,'duel');
    dialog.showModal();
    function draw(){
      const q=qs[index];
      status.textContent='第 '+(index+1)+' / 3 題・已中 '+wins;
      let locked=false;
      body.replaceChildren(h('p',null,q.text));
      if(q.image)body.append(h('img',{class:'duel-picture',src:q.image.startsWith('https://')?q.image:asset(q.image),alt:'附圖'}));
      const lay=layOptions(q);
      lay.slots.forEach(({i,letter,text})=>body.append(h('button',{onclick:()=>{
        if(locked)return;
        locked=true;
        const ok=i===q.answer;
        if(ok)wins++;else save([q.id]);
        playHit(ok?'crit':'hurt');
        index++;
        const done=index===3;
        if(done&&wins>=2){
          const seals=c.seals??=[];
          if(!seals.includes(volume))seals.push(volume);
          c.banner=volume;save([]);
        }
        status.textContent='答對 '+wins+' / 3';
        body.replaceChildren(h('p',null,(ok?'命中！':'被反擊！')+' 正解 '+q.options[q.answer]),
          h('p',null,lay.why),
          h('strong',null,done?(wins>=2?'擊退守護神！已裝備「'+name+'」戰旗，可在情義簿換旗。':'挑戰結束，原通關獎勵保留。'):''),
          h('button',{onclick:()=>{if(done){dialog.close();dialog.remove()}else draw()}},done?'回到結算':'下一擊'));
        dialog.scrollTop=0;
        body.querySelector('button')?.focus();
      }},letter+'　'+text)));
      dialog.scrollTop=0;
    }
    draw();
  }
  return launch;
}

import { logoutGame } from './account';
import { CHAPTERS } from '../data/chapters';
import { BOSSES } from '../data/enemies';
import { HERO_BY_ID } from '../data/heroes';
import { TERRAIN } from '../data/terrain';
import { VOLUMES, rosterPool } from '../data/volumes';
import { savedRun } from '../core/resume';
import { volumeOpen } from '../save/save';
import { atlasLayout, landscape, paintAtlas } from '../render/atlas';
import { epilogue } from './chronicle';
import { asset, h, icon } from './dom';
import { coverMusic, musicButton } from './music';
import { heroArt, heroFace } from './portrait';
import type { LobbyCtx } from './lobby';

export interface Journey { from: number; arrive?: () => void }

function preview(i: number, ctx: LobbyCtx) {
  const { save } = ctx;
  const v = VOLUMES[i];
  const open = volumeOpen(save, i+1);
  const dialog = h('dialog', { class: 'atlas-dialog', 'aria-label': v?.title ?? '蓼兒洼' });
  const close = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.onclick = ev => { if (ev.target === dialog) close(); };
  const body = h('div', { class: 'waypoint' });
  dialog.append(body);
  if (v) {
    const mid = v.waves.flat().map(g => BOSSES[g.enemy]).find(b => b?.mid)!;
    const boss = BOSSES[v.boss];
    const [,, opening] = CHAPTERS[v.id].pages[0];
    const portrait = (id: string, name: string, role: string, hero=false) =>
      h('div', null, hero ? heroFace(id, 'post-face') : h('img', { src: asset('assets/enemies/face/' + id + '.png'), alt: '' }),
        h('small', null, role), h('b', null, name));
    body.append(
      h('div', { class: 'waypoint-scene', style: 'background-image:url("' + asset('assets/bg/' + v.background + '.webp') + '")' },
        h('span', null, v.name + '　◆　' + TERRAIN[v.terrain].name), h('h2', null, v.title)),
      h('p', null, opening),
      h('div', { class: 'waypoint-cast' },
        portrait(v.leads[0], HERO_BY_ID[v.leads[0]].name, '本卷主角', true),
        portrait(mid.id,mid.name,'第 3 波頭目'), portrait(boss.id,boss.name,'第 6 波魔王')),
      h('details', null, h('summary', null, '本卷好漢　' + rosterPool(v,save.unlocked).length + ' / ' + v.roster.length),
        h('p', null, v.roster.map(id=>HERO_BY_ID[id].name).join('、'))));
  } else if (open) body.append(epilogue());
  else body.append(h('h2', null, '終章　蓼兒洼'));
  if (!open) body.append(h('p', {class:'waypoint-lock'}, icon('lock'), ' 先通過' + VOLUMES[i-1].name + '〈' + VOLUMES[i-1].title + '〉'));
  const saved = v && open ? savedRun(save, ctx.recordKey, v.id) : undefined;
  if (saved) body.append(h('p', {class:'waypoint-saved'}, `上次打到第 ${saved.wave+1} 波，城防 ${saved.gate}，武將 ${saved.army.length} 位。`));
  body.append(h('div', {class:'waypoint-actions'}, h('button', { class:'btn', onclick:close }, '回地圖'),
    saved ? h('button', {class:'btn', onclick:()=>{close();ctx.start(v!,true);}}, '從第 1 波重來') : null,
    v && open ? h('button', {class:'btn primary atlas-go', onclick:()=>{close();ctx.start(v);}},
      saved ? `接續第 ${saved.wave+1} 波` : save.cleared.includes(v.id) ? '再戰此卷' : '進入關卡') : null));
  document.body.append(dialog);
  if (open && !v) coverMusic(dialog, 'ending');
  dialog.showModal();
  if (open && v) dialog.querySelector<HTMLButtonElement>('.atlas-go')?.focus({preventScroll:true});
  dialog.scrollTop=0;
}

/** 每次進入大廳都從已通關的卷別還原地圖，不增加存檔欄位。 */
export function campaignMap(ctx: LobbyCtx, journey?: Journey) {
  const cleared = ctx.save.cleared;
  const current = VOLUMES.find(v=>!cleared.includes(v.id));
  const active = current ? current.id-1 : VOLUMES.length;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = h('canvas', {'aria-hidden':'true'});
  const pen = canvas.getContext('2d')!;
  const world = h('div', {class:'atlas-world'}, canvas);
  const viewport = h('div', {class:'atlas-viewport',tabindex:0,'aria-label':'江山圖，拖曳或使用方向鍵探索'},world);
  const trip = journey ? journey.from-1 : -1;
  let travelling = !!journey && !calm;
  const points = [...VOLUMES.map(v=>v.title), '蓼兒洼'].map((title,i)=>{
    const won = cleared.includes(i+1);
    const locked = !volumeOpen(ctx.save, i+1);
    const name = VOLUMES[i]?.name ?? '終章';
    const state = locked ? '未解鎖' : won ? '已通關' : '可進入';
    const el = h('button', {
      class: 'atlas-node ' + (VOLUMES[i]?'map-volume ':'map-ending ') + (won?'won':locked?'sealed':'current'),
      'aria-label':name+' '+title+' '+state, title:name+'〈'+title+'〉 '+state,
      onclick:()=>preview(i,ctx),
    }, h('span', {class:'atlas-label'}, locked?icon('lock'):won?icon('check'):null,
      h('small',null,name), h('b',null,title)));
    world.append(el);
    return el;
  });
  const avatar = (id: string) => h('img', {class:'atlas-leader',src:heroArt(id),alt:'',draggable:false});
  const leader = avatar(current?.leads[0] ?? 'songjiang');
  const party = travelling ? ['songjiang','wusong','luzhishen'].map(avatar) : [];
  world.append(leader);
  for (const member of party) { member.classList.add('atlas-march'); member.hidden=true; world.append(member); }
  const focus = h('button', {class:'atlas-focus', title:'定位目前關卡'}, icon('map'), current ? current.name+'・'+current.title : '終章・蓼兒洼');
  const zoomIn = h('button',{'aria-label':'放大地圖'},'＋');
  const zoomOut = h('button',{'aria-label':'縮小地圖'},'−');
  const reset = h('button',{'aria-label':'恢復全圖'},'全圖');
  const tools = h('div',{class:'atlas-tools'},zoomOut,reset,zoomIn);
  const region = h('section',{class:'atlas-region','aria-label':'水滸江山圖'},viewport);
  const bar = h('header',{class:'atlas-head'},
    h('h1',null,icon('tianshu'),'水滸江山圖'),focus,
    h('div',{class:'atlas-progress'},icon('merit'),h('span',null,'通關'),h('b',null,String(VOLUMES.filter(v=>cleared.includes(v.id)).length)), ' / '+VOLUMES.length, musicButton('atlas-logout'), h('button',{class:'atlas-logout',onclick:()=>logoutGame(ctx.cloud)},'登出')), tools);
  const place = (el:HTMLElement, x:number,y:number)=>{
    el.style.left=100*x/map.width+'%';
    el.style.top=100*y/map.height+'%';
  };
  let map: ReturnType<typeof atlasLayout>;
  let art: ReturnType<typeof landscape>;
  const defaultZoom=1.5;
  let zoom=defaultZoom;
  function center(x:number,y:number,smooth=false) {
    if(map.tabletPortrait && zoom<=defaultZoom)x=map.width/2;
    viewport.scrollTo({left:world.clientWidth*x/map.width-viewport.clientWidth/2,
      top:world.clientHeight*y/map.height-viewport.clientHeight/2,behavior:smooth&&!calm?'smooth':'instant'});
  }
  function size() {
    const width=viewport.clientWidth, height=viewport.clientHeight;
    world.style.width=Math.round(width*zoom)+'px';
    world.style.height=Math.round(height*zoom)+'px';
    zoomOut.disabled=zoom<=1;
    zoomIn.disabled=zoom>=2;
  }
  const changeZoom=(z:number)=>{
    const x=(viewport.scrollLeft+viewport.clientWidth/2)/world.clientWidth*map.width;
    const y=(viewport.scrollTop+viewport.clientHeight/2)/world.clientHeight*map.height;
    zoom=Math.min(2,Math.max(1,z));
    size();center(x,y);
  };
  zoomIn.onclick=()=>changeZoom(zoom+.25);
  zoomOut.onclick=()=>changeZoom(zoom-.25);
  reset.onclick=()=>{zoom=1;size();center(...map.towns[active],true)};
  focus.onclick=()=>{if(zoom<defaultZoom){zoom=defaultZoom;size()}center(...map.towns[active],true);points[active].focus({preventScroll:true})};

  let drag: { x:number;y:number;left:number;top:number;id:number } | null=null;
  let dragged=false;
  viewport.onpointerdown=e=>{
    dragged=false;
    if(e.pointerType==='touch'||e.button!==0)return;
    drag={x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,id:e.pointerId};
  };
  viewport.onpointermove=e=>{
    if(!drag||e.pointerId!==drag.id)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!dragged&&Math.hypot(dx,dy)<5)return;
    if(!dragged)viewport.setPointerCapture(e.pointerId);
    dragged=true;viewport.scrollTo(drag.left-dx,drag.top-dy);
  };
  viewport.onpointerup=viewport.onpointercancel=()=>{drag=null};
  viewport.addEventListener('click',e=>{if(dragged&&e.detail){e.stopPropagation();dragged=false}},true);
  // 使用原生捲動處理手機的慣性與點按，桌機則按住滑鼠拖行。
  function resize() {
    const tall=viewport.clientWidth<590 || viewport.clientWidth/viewport.clientHeight<1.18;
    world.classList.toggle('compact', viewport.clientHeight < (tall ? 520 : 426) || (!tall && viewport.clientWidth < 960));
    const tabletPortrait=tall && viewport.clientWidth>=680;
    if(!map||map.tall!==tall||map.tabletPortrait!==tabletPortrait){
      map=atlasLayout(tall,tabletPortrait); world.classList.toggle('tall',tall);
      canvas.width=map.width;canvas.height=map.height;
      art=landscape(map,cleared);
      points.forEach((el,i)=>place(el,...map.towns[i]));
      const [x,y]=map.towns[active];
      place(leader,x+(tabletPortrait && x>map.width/2?-22:22),y+3);
    }
    size();
    if (zoom === 1) center(map.width/2,map.height/2);
    else center(...map.towns[travelling?trip:active]);
    paintAtlas(pen,map,art,cleared,active,0,travelling?trip:-1,travelling?0:1);
  }

  let frame=0, last=-1000;
  const observer = new ResizeObserver(resize);
  let cancelled=false;
  const interrupt=()=>{cancelled=true};
  const controls=new AbortController();
  function mount() {
    resize();
    observer.observe(viewport);
    if(travelling){
      for(const event of ['pointerdown','keydown','wheel'])region.parentElement?.addEventListener(event,interrupt,{capture:true,signal:controls.signal});
    }
    leader.hidden=travelling;
    const start=performance.now();
    const draw=(now:number)=>{
      if(!region.isConnected){observer.disconnect();return}
      if(!travelling&&document.querySelector('.arena-shell[open]')){frame=requestAnimationFrame(draw);return}
      if(now-last<(travelling?32:90)){frame=requestAnimationFrame(draw);return}
      last=now;
      const t=Math.min(1,Math.max(0,(now-start)/1950));
      const fraction=travelling?t:1;
      paintAtlas(pen,map,art,cleared,active,now/1000,travelling?trip:-1,Math.min(1,fraction*1.4));
      if(travelling){
        const path=map.roads[trip];
        const step=Math.round(fraction*100);
        party.forEach((el,i)=>{
          const n=step*1.4-i*20;
          el.hidden=n<0 || n>100;
          if(el.hidden)return;
          const [x,y]=path[Math.round(n)];
          place(el,x,y-Math.abs(Math.sin(n*.35))*2);
          el.style.transform='translate(-50%,-90%) scaleX('+(path[100][0]<path[0][0]?-1:1)+')';
        });
        if(!cancelled && zoom>1)center(...path[step]);
        if(t===1){
          party.forEach(el=>el.remove());
          leader.hidden=false;travelling=false;
          controls.abort();
          if(!cancelled)journey?.arrive?.();
        }
      }
      if(!calm&&region.isConnected)frame=requestAnimationFrame(draw);
    };
    if(calm) {
      if(journey?.arrive)frame=requestAnimationFrame(journey.arrive);
    } else frame=requestAnimationFrame(draw);
  }
  function dispose(){controls.abort();observer.disconnect();cancelAnimationFrame(frame)}
  return {bar,region,mount,dispose};
}

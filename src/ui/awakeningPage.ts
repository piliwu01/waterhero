import { awakened, spirits } from '../core/awakening';
import type { Captain } from '../core/captain';
import { HERO_BY_ID } from '../data/heroes';
import { asset, h } from './dom';
import './awakeningPage.css';

export function awakeningPage(id:string, captain?:Captain) {
  const s = spirits[id];
  const name = HERO_BY_ID[id].name;
  const done = awakened(captain,id);
  const sworn = captain?.sworn.includes(id);
  const count = Math.min(captain?.trials?.[id] ?? 0,s.goal);
  const modes = [['idle','站姿'],['attack','出招'],['face','頭像']];
  const pair = h('div',{class:'ap-pair'});
  const controls = h('div',{class:'hc-switch'});
  function select(mode:string, label:string) {
    for (const btn of controls.children) btn.setAttribute('aria-pressed',String(btn.textContent===label));
    const original = 'assets/heroes/'+(mode==='idle'?'':mode+'/')+id+'.png';
    const evolved = 'assets/awakened/'+mode+'/'+id+'.webp';
    pair.replaceChildren(...[original,evolved].map((path,i)=>{
      const title = i?s.title:'原始造型';
      const img = h('img',{src:asset(path),alt:name+'・'+title+'・'+label});
      return h('button',{onclick:()=>zoom(img)},img,title);
    }));
  }
  for (const [mode,label] of modes) controls.append(h('button',{onclick:()=>select(mode,label)},label));
  select('idle','站姿');
  return h('section',{class:'ap-sheet'},controls,pair,
    h('small',null,'點圖放大　·　'+(done?'已覺醒':'預覽中，完成試煉後能力生效')),
    h('div',{class:'ap-info'},
      h('b',null,s.title+' ・ 覺醒能力'),h('p',null,s.desc),
      h('b',null,done?'試煉完成':'覺醒試煉',h('span',null,count+' / '+s.goal+' 波')),
      h('progress',{max:s.goal,value:count,'aria-label':'覺醒試煉進度'}),
      !sworn&&!done?h('p',null,captain?'情義 '+(captain.ties[id]??0)+' / 12，滿 12 點後到情義簿結義。':'先建立角色並與好漢結義。'):null,
      h('p',null,'帶'+name+'出戰，'+s.task+'即可累計 1 波。')));
}

function zoom(img:HTMLImageElement) {
  const dialog=h('dialog',{class:'ap-zoom','aria-label':img.alt},
    h('b',null,img.alt),img.cloneNode(),h('button',{class:'btn primary',onclick:()=>dialog.close()},'返回對照'));
  dialog.onclose=()=>dialog.remove();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  document.body.append(dialog);
  dialog.showModal();
}

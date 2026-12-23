import { ENDLESS, BOONS, recordText, siegeScore, type SiegeRecord } from '../core/endless';
import type { Run } from '../core/run';
import type { GameCtx } from './game';
import type { LobbyCtx } from './lobby';
import { asset,h,icon } from './dom';
import './siege.css';

export function showSiege(ctx:LobbyCtx){
  const open=ctx.save.cleared.includes(1);
  const dialog=h('dialog',{class:'atlas-dialog siege-entry','aria-label':'死守梁山'});
  const close=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.onclick=e=>{if(e.target===dialog)close()};
  dialog.append(h('div',{class:'waypoint'},
    h('div',{class:'waypoint-scene',style:'background-image:url("'+asset('assets/bg/liangshan.webp')+'")'},
      h('span',null,'無盡守城　◆　個人挑戰'),h('h2',null,'死守梁山')),
    h('div',{class:'siege-best'},icon('merit'),'個人最佳　'+recordText(ctx.save.siegeRecords?.[ctx.recordKey])),
    h('p',null,'每波答 5 題，帶著兵將和銀兩繼續守城。敵軍逐漸變強，城防歸零才結束。'),
    h('div',{class:'siege-path'},...['第 5 波｜中頭目','第 10 波｜魔王','第 15 波｜中頭目','第 20 波｜魔王'].map(s=>{
      const [wave,kind]=s.split('｜');
      return h('div',null,h('small',null,wave),h('b',null,kind));
    })),
    h('p',null,'擊敗魔王可選一項本局強化。若全滅或時間到仍未擊敗魔王，城防只扣 7 點，重新答題再戰同一波。每本天書本局限領一次。'),
    h('p',null,open?'每波結算更新個人最佳紀錄。同波取整備正確率較高者。離開後從第 1 波開始。':'通過卷一〈景陽岡打虎〉後解鎖。'),
    h('div',{class:'waypoint-actions'},h('button',{class:'btn',onclick:close},'回地圖'),
      open?h('button',{class:'btn primary siege-start',onclick:()=>{close();ctx.start(ENDLESS)}},'開始守城'):null)));
  document.body.append(dialog);
  dialog.showModal();
}

export function siegeSummary(r:Run, best?:SiegeRecord){
  const s=siegeScore(r.log);
  return h('div',{class:'siege-best'},
    h('div',null,'本局整備　'+s.correct+' / '+s.asked+' 題 ・ '+Math.round(100*s.correct/s.asked)+'%'),
    h('div',null,'個人最佳　'+recordText(best)),
    h('small',null,'攻擊 +'+r.boons.attack*15+'%　城防上限 +'+r.boons.wall*5+'　每波 +'+r.boons.income*8+' 兩'));
}

export function chooseUpgrade(r:Run,go:()=>void){
  return h('section',{class:'boon-choice'},h('h3',null,'魔王已破，擇一強化後繼續'),
    h('p',null,'本局持續有效，可重複累加。'),
    h('div',null,...BOONS.map((b,i)=>h('button',{onclick:()=>{
      if(!r.boonPending)return;
      r.chooseBoon(b.id);
      go();
    }},icon(['battle','gate','silver'][i]),h('b',null,b.name),h('span',null,b.desc)))));
}

export function siegeResult(r:Run,ctx:GameCtx,news='',defeat:HTMLElement|null=null){
  return h('div',{class:'quiz-overlay',role:'dialog','aria-label':'無盡守城戰報'},
    h('div',{class:'result frame lost siege-end'},
      h('h2',null,'死守梁山 ・ 城防歸零'),
      h('div',{class:'rank-card'},h('strong',null,'挺進第 '+(r.wave+1)+' 波'),
        h('div',null,'擊敗魔王 '+Math.floor(r.wave/10)+' 次　單挑勝利 '+r.victories+' 次')),
      siegeSummary(r,ctx.save.siegeRecords?.[ctx.recordKey]),
      defeat,
      news?h('div',{class:'cap-news'},news):null,
      h('p',null,'每波結算後，答錯的題目會收入錯題本。'),
      h('div',{class:'actions'},h('button',{class:'btn',onclick:ctx.exit},'回地圖'),
      h('button',{class:'btn primary',onclick:ctx.retry},'重新挑戰'))));
}

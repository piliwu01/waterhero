import { Rng } from '../core/rng';
import type { Run } from '../core/run';
import { layOptions } from '../core/options';
import { questionVolume, type Question } from '../core/quiz';
import { FACTIONS, FACTION_IDS } from '../data/factions';
import { HERO_BY_ID } from '../data/heroes';
import { rosterPool,VOLUMES } from '../data/volumes';
import type { Volume } from '../data/types';
import { h,asset } from './dom';
import { heroFace } from './portrait';
import '../crossroads.css';

export type Reward = (run:Run)=>void;
const stops = {
  inn:['酒館','三選一招募好漢','songjiang'],
  smith:['鐵匠鋪','一個兵種升 1 級','linchong'],
  market:['神秘商人','4 兩購兵書套組','shiqian'],
  shrine:['山神廟','抽一份行軍祝福','gongsunsheng'],
  trap:['黑店','得銀或答題脫身','shixiu'],
  hall:['梁山聚義','聽故事得重轉令','wuyong'],
  camp:['山賊營寨','答題奪銀與兵書','likui'],
} as const;
type Stop = keyof typeof stops;
export function roads(rng:Rng) {
  return rng.shuffle(Object.keys(stops) as Stop[]).slice(0,2);
}

export function crossroads(v:Volume,unlocked:string[],questions:Question[],enter:(reward?:Reward)=>void) {
  if (v.id===1) return enter();
  const rng = new Rng();
  const from = VOLUMES[v.id-2];
  const dialog = h('dialog',{class:'atlas-dialog fork','aria-label':'行軍岔路'});
  const panel = h('div',{class:'fork-panel'});
  const title = h('h2',null,'行軍岔路');
  const header = h('div',{class:'fork-head',style:'background-image:linear-gradient(#11272c55,#102829f5),url("'+asset('assets/bg/'+v.background+'.webp")')},
    h('small',null,from.title+'　›　'+v.title),title);
  dialog.append(header,panel);
  document.body.append(dialog);
  dialog.onclose = ()=>dialog.remove();
  const leave = (reward?:Reward)=>{dialog.close();enter(reward)};
  const button = (label:string,fn:()=>void)=>h('button',{class:'btn primary',onclick:fn},label);
  function show(...nodes:HTMLElement[]) {
    panel.replaceChildren(...nodes);
    dialog.scrollTop=0;
  }
  function result(line:string, reward:Reward) {
    show(h('h3',null,line),h('p',null,'本次所得限本卷使用。'),button('前往'+v.title,()=>leave(reward)));
  }
  function challenge() {
    const eligible=questions.filter(q=>!questionVolume(q)||questionVolume(q)===v.id);
    const q=rng.pick(eligible.length?eligible:questions);
    const lay=layOptions(q);
    show(h('p',null,'答對可得 18 兩與鐵甲陣。這題不影響軍令。'),h('h3',null,q.text),
      q.image?h('img',{class:'fork-question',src:q.image.startsWith('http')?q.image:asset(q.image),alt:'題目圖片'}):h('span'),
      ...lay.slots.map(({i,letter,text})=>button(letter+'　'+text,()=>{
        if (i===q.answer) result('闖關成功！獲得 18 兩與鐵甲陣。',r=>{r.silver+=18;r.books.push('armor')});
        else result('正解是 '+ lay.letter(q.answer)+'　'+q.options[q.answer]+'。'+lay.why,r=>r.wrongIds.push(q.id));
      })));
  }
  function visit(stop:Stop) {
    dialog.oncancel=e=>e.preventDefault();
    title.textContent=stops[stop][0];
    switch(stop) {
      case 'inn':
        show(h('p',null,'挑一位好漢，從第 1 波起加入隊伍，占 1 個武將名額。'),
          ...rng.shuffle(rosterPool(v,unlocked)).slice(0,3).map(id=>{
            const hero=HERO_BY_ID[id];
            return h('button',{class:'road-choice',onclick:()=>leave(r=>r.recruitAtInn(id))},heroFace(id,'fork-face'),h('b',null,hero.name),hero.skill.name);
          }));
        break;
      case 'smith':
        show(h('p',null,'選一種兵，全卷享有 1 級練兵加成。'),...FACTION_IDS.map(f=>button(FACTIONS[f].troop,()=>leave(r=>{r.barracks[f]++}))));
        break;
      case 'market':
        show(h('p',null,'以首波保底的 4 兩購買一套行軍兵書。'),
          button('疾行套組 · 神行法＋激將法',()=>leave(r=>{r.silver-=4;r.books.push('haste','focus')})),
          button('守備套組 · 鐵甲陣＋修寨令',()=>leave(r=>{r.silver-=4;r.books.push('armor','repair')})),
          button('保留銀兩',()=>leave()));
        break;
      case 'shrine':
        rng.pick([()=>result('風調雨順 · 得 12 兩',r=>{r.silver+=12}),()=>result('時來運轉 · 得 3 張重轉令',r=>{r.tokens.reroll+=3}),()=>result('神行護佑 · 得神行法與疑兵計',r=>r.books.push('haste','slow'))])();
        break;
      case 'hall': {
        const id=v.leads[0];
        const lines=['','宋江攤開莊圖，石秀已把盤陀路畫在酒桌上。','林沖留下眾人議事，燈下又多了一張連環馬陣圖。','水寨的燈亮了一夜。李俊回來時，袖口還滴著湖水。','北行前，宋江把替天行道的舊旗仔細折好。','燕青從河北帶回一支小曲，唱到半途，席上都安靜了。','扈三娘一指淮西地圖，眾人紛紛靠了過來。','南下前夜，宋江請眾人記住今日同席的每一張臉。'];
        show(heroFace(id,'fork-face'),h('p',null,lines[v.id]),button('接下 2 張重轉令，繼續行軍',()=>leave(r=>{r.tokens.reroll+=2})));
        break;
      }
      case 'trap':
        if (rng.chance(.5)) result('店家認出梁山好漢，贈銀 16 兩。',r=>{r.silver+=16});
        else challenge();
        break;
      case 'camp': challenge();break;
    }
  }
  const choices = roads(rng);
  show(h('p',null,'選一條路前往'+v.name+'，沿途只能停留一處。'),
    h('div',{class:'fork-roads'},...choices.map(id=>{
      const [name,desc,portrait]=stops[id];
      return h('button',{class:'road-choice',onclick:()=>visit(id)},heroFace(portrait,'fork-face'),h('b',null,name),h('small',null,desc));
    })),
    h('button',{class:'btn',onclick:()=>leave()},'走官道，直接入關'));
  dialog.showModal();
}

import {task,mentorTools} from './mentor';
import {api} from './account';
import {toast} from './dom';
import type {CloudSync} from '../save/cloud';
import type {Credit} from '../save/protocol';
import {cloudTools} from './cloudDesk';
import { album, earnReview, type Album } from '../core/recruit';
import { openRecruit } from './recruit';
import { captainBadge } from './captain';
import { showSiege } from './siege';
import { showWeekly, weeklyNew } from './weekly';
import { questEntry } from './quest';
import { grades, feats, reviewAnswer } from '../core/progress';
import { Rng } from '../core/rng';
import { layOptions } from '../core/options';
import { COMBOS } from '../data/combos';
import { howTo } from './guide';
import { manageBank } from './bank';
import { openRaid } from './raid';
import { collection, looks } from '../core/collection';
import type { Question } from '../core/quiz';
import { campaignMap, type Journey } from './campaignMap';
import { FACTION_IDS, FACTIONS } from '../data/factions';
import { HEROES, INITIAL_HEROES } from '../data/heroes';
import type { Volume } from '../data/types';
import { VOLUMES } from '../data/volumes';
import { buyHall, hallPrice, recordWrong, type SaveData } from '../save/save';
import { HALL } from '../data/hall';
import { BONDS, bondDesc, bondMembers, bondsOf } from '../data/bonds';
import { asset, h, icon, modal } from './dom';
import { openHeroCard } from './heroCard';
import { heroToken } from './portrait';
import { openChronicle } from './chronicle';
import { coverMusic, playMusic } from './music';

export interface LobbyCtx {
  recordKey:string;
  teacher:boolean;
  save: SaveData;
  questions: Question[];
  notices: string[];
  /** fresh＝放棄續玩進度，從第 1 波開始。 */
  start: (v: Volume, fresh?: boolean) => void;
  cloud?:CloudSync;
  persist: (credit?:Credit) => void|boolean;
}

const RARITY = { legend: '傳奇', elite: '精英', common: '普通' } as const;

export function lobby(root: HTMLElement, ctx: LobbyCtx, journey?: Journey) {
  const { save } = ctx;
  const map = campaignMap(ctx, journey);
  const merit = h('small',null,String(save.merit));
  const book=album(save,ctx.recordKey);
  const tickets=h('small');
  const wrongCount = h('small');
  const refresh=()=>{
    tickets.textContent=String(book.tickets);
    merit.textContent=String(save.merit);
    wrongCount.textContent=String(ctx.questions.filter(q=>save.wrongBook[q.id]).length);
  };
  refresh();
  playMusic('map');
  root.replaceChildren(
    h(
      'div',
      { class: 'atlas-lobby' },
      map.bar,
      ...ctx.notices.map((n) => h('p', { class: 'notice' }, n)),
      map.region,
      h('nav', {class:'atlas-dock', 'aria-label':'大廳功能'},
        h('button',{class:'recruit-open',onclick:async e=>{
          const button=e.currentTarget as HTMLButtonElement;
          button.disabled=true;
          try{
            await ctx.cloud?.refresh();
            if(button.isConnected)openRecruit(ctx,refresh);
          }catch(err){toast(err instanceof Error?err.message:'無法更新卡冊，請稍後再試。')}
          finally{button.disabled=false}
        }},icon('tianshu'),'聚義招賢',tickets),
        h('button', {onclick: () => openChronicle(save.cleared)}, icon('books'), '梁山紀事'),
        h('button', {onclick: () => gallery(ctx)}, icon('gallery'), '好漢圖鑑', h('small',null,save.unlocked.length+' / '+HEROES.length)),
        h('button', {onclick: () => hall(save, ctx.persist, () => { merit.textContent = String(save.merit) })}, icon('gate'), '聚義廳', merit),
        h('button', {onclick: () => wrongBook(save, ctx.questions,book,credit=>{ctx.persist(credit);refresh()})}, icon('wrongbook'), '錯題本', wrongCount),
        h('button',{class:'siege-open',onclick:()=>showSiege(ctx)},icon(save.cleared.includes(1)?'gate':'lock'),'死守梁山'),
        h('button',{class:'weekly-open',onclick:()=>showWeekly(ctx)},icon(save.cleared.includes(1)?'star':'lock'),'每週軍情',weeklyNew(ctx)?h('small',null,'新'):null),
        ctx.cloud && questEntry(ctx,ctx.cloud,refresh),
        h('button',{class:'raid-open',onclick:()=>openRaid(ctx,refresh)},icon('battle'),'全班討伐'),
        h('button',{class:'arena-open',onclick:()=>openArena(ctx,refresh)},icon('battle'),'梁山擂臺'),
        h('button',{class:'realm-open',onclick:()=>openArena(ctx,refresh,true)},icon('tianshu'),'梁山奇境'),
        ctx.teacher && h('button',{class:'bank-open',onclick:manageBank},icon('tianshu'),'題庫管理'),
        h('button', {onclick: () => howTo()}, icon('rules'), '玩法說明')),
    ),
  );
  map.mount();
  if(ctx.cloud)cloudTools(ctx.cloud,ctx.teacher,map.region,refresh,ctx.questions);
  mentorTools(map.region);
  captainBadge(ctx,map.region);
  if(ctx.cloud&&!ctx.teacher)void api<{lost:boolean}>('arena',{key:ctx.recordKey,op:'news'}).then(({lost})=>{
    const button=root.querySelector('.arena-open')
    if(lost&&button?.isConnected){
      const notice=h('button',{class:'realm-alert',onclick:()=>{notice.remove();openArena(ctx,refresh)}},'擂臺易主！查看戰報與反攻 ›')
      button.addEventListener('click',()=>notice.remove(),{once:true})
      root.append(notice)
    }
  }).catch(()=>{})
  return map.dispose;
}

function openArena(ctx:LobbyCtx,refresh:()=>void,realm=false){
  const frame=h('iframe',{'data-mode':realm?'realm':'arena',title:realm?'梁山奇境':'梁山擂臺',src:asset('arena.html'),'data-player':ctx.recordKey})
  const shell=h('dialog',{class:'arena-shell'},frame)
  shell.oncancel=e=>e.preventDefault()
  const close=()=>{shell.close();shell.remove()}
  frame.addEventListener('arena-exit',close,{once:true})
  frame.addEventListener('arena-wrong',e=>{recordWrong(ctx.save,[(e as CustomEvent<string>).detail]);ctx.persist();refresh()})
  frame.addEventListener('arena-music',e=>coverMusic(shell,(e as CustomEvent).detail?'duel':null))
  const fallback=h('button',{class:'btn',onclick:close},'返回江山圖')
  shell.append(fallback)
  frame.addEventListener('arena-ready',()=>fallback.remove(),{once:true})
  document.body.append(shell)
  coverMusic(shell,null)
  shell.showModal()
}

function gallery({save, persist, recordKey}: LobbyCtx) {
  task('gallery');
  const captain = save.captains?.[recordKey];
  const c = collection(save);
  const unlockAt = (id: string) => {
    if (INITIAL_HEROES.includes(id)) return '';
    const v = VOLUMES.find((x) => x.unlocks.includes(id));
    const lead = VOLUMES.find((x) => x.leads.includes(id));
    return [v ? `通過${v.name}〈${v.title}〉解鎖` : '', lead ? `${lead.name}主角，直接可用` : ''].filter(Boolean).join('；');
  };
  const body = h('div', { class: 'gallery' }, h('h2', null, '好漢圖鑑'), h('p', { class: 'note' }, '點選已收服的好漢，查看招式、來歷與星級數值，也能提前欣賞覺醒形態。'));
  body.append(
    h('details',{class:'records'},h('summary',null,'八卷戰績與成就'),
      h('p',null,'每卷通關記錄最高評價。整備全對得吳用「文曲星」，城防無損得金城不破軍旗，單挑全勝得林沖「擂臺霸主」。'),
      h('p',null,'三項同卷完成得 SSS。其餘按整備正確率（70 分）、城防（20 分，每損失 1 點扣 2 分）與單挑勝率（10 分）加總。SS、S、A、B 各需 90、80、65、50 分，未達為 C。'),
      ...VOLUMES.map(v=>{
        const card=save.records?.[v.id];
        return h('div',null,h('b',null,v.name+'　'+v.title),
          h('span',null,card?grades[card.best].join(' '):'尚無評價'),
          h('small',null,card?.earned.map(f=>feats[f]).join(' ・ ')||''));
      })),
    h('details',{class:'records'},h('summary',null,'雙人組合技 ・ 每組每波自動發動一次'),
      ...COMBOS.map(c=>h('div',null,h('b',null,c.name),h('span',null,c.pair.map(id=>HEROES.find(x=>x.id===id)!.name).join(' ＋ ')),h('small',null,c.effect)))));
  body.append(h('p',{class:'note'}, '專屬裝備 '+c.gear.length+' / '+HEROES.length+'　特殊造型 '+Object.values(c.owned).flat().length+'　'+(c.banner?'已獲金城不破軍旗':'無損城防通關可得軍旗')),
    h('details',null,h('summary',null,'收藏條件與機率'),h('p',null,'每次召喚有 95% 原色、4.5% 異色、0.5% 天罡覺醒。卷一整備 30 題全對通關得醉武松，魯智深單挑勝利得花和尚覺醒。造型不影響戰力。升到 2 星永久取得專屬裝備。')));
  for (const f of FACTION_IDS) {
    const fac = FACTIONS[f];
    body.append(h('h3', { style: `color:${fac.color}` }, `${fac.name}（小兵是${fac.troop}・${fac.role}）`));
    const list = h('div', { class: 'gallery-list' });
    for (const hero of HEROES.filter((x) => x.faction === f)) {
      const got = save.unlocked.includes(hero.id) || !!c.owned[hero.id] || c.gear.includes(hero.id);
      const portrait = heroToken(hero.id, {size:'md',face:true});
      const appearance = h('small');
      const origins = bondsOf(hero.id).map(b=>b.name).join('、');
      const refresh = () => {
        const look = c.wearing[hero.id] ?? 'plain';
        portrait.style.filter = looks[look][1];
        appearance.textContent = RARITY[hero.rarity]+' · '+looks[look][0]+(c.gear.includes(hero.id)?' · 已裝備':'');
      };
      refresh();
      list.append(
        h(
          got ? 'button' : 'div',
          got ? { class: 'gallery-item', title: '查看武將資料與覺醒形態', onclick: () => openHeroCard(hero.id,{captain,collection:c,onChange:()=>{refresh();persist();}}) } : { class: 'gallery-item locked' },
          got ? portrait : h('div', { class: 'token token-md silhouette' }, '？'),
          h('b', null, got ? hero.name : '？？？'),
          got ? appearance : h('small', null, RARITY[hero.rarity]),
          got ? h('div', {class:'gallery-skill'}, h('span',null,'原招式'),hero.skill.name) : h('small', null, unlockAt(hero.id)),
          got ? h('div', {class:'gallery-skill alternate'}, h('span',null,'典故招式'),hero.alt.name) : null,
          got && origins ? h('small', {class:'bond-tags'+(origins.length>11?' long':'')}, '來歷　'+origins) : null,
        ),
      );
    }
    body.append(list);
  }
  body.append(h('h3', null, '聚義來歷（場上同組不同武將達人數就有加成）'));
  body.append(h('ul', { class: 'bond-list' }, ...BONDS.map((b) => h('li', null, h('b', null, `${b.name}：`), `${bondMembers(b)}。${b.story}（${b.thresholds.map((t, i) => `${t} 位 ${bondDesc(b, b.values[i])}`).join('；')}）`))));
  const close = modal(h('div', null, body, h('button', { class: 'btn primary', onclick: () => close() }, '關閉')), { closable: true });
  quietly(body);
}

/** 聚義廳：花聚義點做永久升級。 */
function hall(save: SaveData, persist: () => void, refreshLobby: () => void) {
  const body = h('div', { class: 'hall' });
  const draw = () => {
    body.replaceChildren(
      h('h2', null, '🏯 梁山聚義廳'),
      h('p', { class: 'note' }, '每打完一卷就得到聚義點：過關 3 點、失守 1 點，另外每答對 5 題 +1 點。升級永久有效，每一卷開局都用得到。'),
      h('p', { class: 'merit-now' }, icon('merit'), ` 目前有 ${save.merit ?? 0} 點聚義點`),
      h('div', { class: 'hall-list' }, ...HALL.map((u) => {
        const lv = save.hall[u.id] ?? 0, price = hallPrice(save, u.id), max = u.costs.length;
        const art = h('img', { class: 'hall-art', src: asset(`assets/ui/hall/${u.id}.png`), alt: '', draggable: 'false' });
        art.addEventListener('error', () => art.remove());
        return h('div', { class: `hall-item${lv ? ' on' : ''}` },
          art,
          h('b', null, `${u.name} Lv${lv}/${max}`),
          h('small', null, u.desc + (max > 1 ? '（每級）' : '')),
          h('button', { class: 'btn primary', disabled: price === null || (save.merit ?? 0) < price, onclick: () => {
            if (buyHall(save, u.id)) { persist(); draw(); refreshLobby(); }
          } }, price === null ? '已滿級' : `升級（${price} 點）`));
      })),
    );
  };
  draw();
  const close = modal(h('div', null, body, h('button', { class: 'btn primary', onclick: () => close() }, '關閉')), { closable: true });
  quietly(body);
}

function wrongBook(save: SaveData, questions: Question[],book:Album,persist:(credit?:Credit)=>void) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const items = Object.entries(save.wrongBook)
    .filter(([id]) => byId.has(id))
    .sort((a, b) => b[1] - a[1]);
  const body = h('div', { class: 'wrongbook' }, h('h2', null, '錯題本'));
  if (!items.length) body.append(h('p', null, '目前沒有錯題，太厲害了！'));
  if(items.length)body.append(h('button',{class:'btn primary',onclick:()=>{
    close();
    revenge(save,new Rng().shuffle(items.map(([id])=>byId.get(id)!)).slice(0,5),book,persist,()=>wrongBook(save,questions,book,persist));
  }},'錯題復仇 ・ '+Math.min(items.length,5)+' 題'),
    h('p',null,'同一題連續訂正 2 次就移出錯題本。每題首次訂正得 1 點聚義點，重複收錄也不會再給點。'));
  for (const [id, n] of items) {
    const q = byId.get(id)!;
    body.append(
      h(
        'details',
        { class: 'wrong-item' },
        h('summary', null, h('span', { class: 'count' }, `錯 ${n} 次`+(save.reviewStreaks?.[id]?' ・ 已答對 1 次':'')), q.text.length > 60 ? q.text.slice(0, 60) + '…' : q.text),
        h('p', null, q.text),
        q.image && h('img',{class:'bank-image',src:asset(q.image),alt:'題目附圖'}),
        h('ol', { type: 'A' }, ...q.options.map((o, i) => h('li', { class: i === q.answer ? 'correct' : '' }, o))),
        q.explanation ? h('p', { class: 'explain' }, q.explanation) : null,
      ),
    );
  }
  const close = modal(h('div', null, body, h('button', { class: 'btn primary', onclick: () => close() }, '關閉')), { closable: true });
  quietly(body);
}

/** 停留閱讀的視窗改放安靜的配樂。 */
const quietly = (body: HTMLElement) => coverMusic(body, 'menu');

function revenge(save:SaveData,questions:Question[],book:Album,persist:(credit?:Credit)=>void,back:()=>void) {
  let index=0, correct=0, bonus=0, removed=0;
  const body=h('div',{class:'revenge'});
  const close=modal(h('div',null,body,h('button',{class:'btn',onclick:()=>{close();back()}},'回錯題本')));
  quietly(body);
  function ask(){
    const q=questions[index];
    if(!q){
      body.replaceChildren(h('h2',null,'復仇戰報'),h('p',null,'答對 '+correct+' / '+questions.length+' 題　移除 '+removed+' 題'),
        h('strong',null,'聚義點 +'+bonus+'　現有 '+save.merit+' 點'));
      return;
    }
    const title=h('h2',null,'錯題復仇　'+(index+1)+' / '+questions.length);
    const feedback=h('p',{'aria-live':'polite'});
    let locked=false;
    const lay=layOptions(q);
    const buttons=lay.slots.map(({i,letter,text})=>h('button',{onclick:()=>{
      if(locked)return;
      locked=true;
      const ok=i===q.answer;
      const result=reviewAnswer(save,q.id,ok);
      const ticket=ok&&earnReview(book,q.id);
      persist(ok?{kind:'review',question:q.id,choice:i}:undefined);
      if(ok)correct++;
      if(result.removed)removed++;
      bonus+=result.bonus;
      buttons.forEach((b,k)=>{
        const j=lay.slots[k].i;
        b.disabled=true;
        if(j===q.answer)b.className='right';
        else if(i===j)b.className='miss';
      });
      feedback.textContent=(ok?(result.removed?'已移出錯題本！':'答對了，再答對一次即可移除。'):'正解是 '+ lay.letter(q.answer)+'，下次再試！')+
        (ticket?' 招賢令 +1':'')+(result.bonus?' 聚義點 +1':'')+' '+lay.why;
      index++;
      const next=h('button',{class:'btn primary',onclick:ask},index===questions.length?'查看戰報':'下一題');
      body.append(next);
      next.focus();
    }},letter+'　'+text));
    body.replaceChildren(title,h('p',null,q.text));
    if(q.image)body.append(h('img',{src:asset(q.image),class:'bank-image',alt:'題目附圖'}));
    body.append(...buttons,feedback);
    body.closest('.modal')?.scrollTo(0,0);
  }
  ask();
}

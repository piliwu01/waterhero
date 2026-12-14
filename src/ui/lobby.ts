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
import { buyHall, hallPrice, type SaveData } from '../save/save';
import { HALL } from '../data/hall';
import { BONDS, bondDesc, bondMembers, bondsOf } from '../data/bonds';
import { asset, h, icon, modal } from './dom';
import { openHeroCard } from './heroCard';
import { heroToken } from './portrait';
import { openChronicle } from './chronicle';

export interface LobbyCtx {
  teacher:boolean;
  save: SaveData;
  questions: Question[];
  notices: string[];
  start: (v: Volume) => void;
  persist: () => void;
}

const RARITY = { legend: '傳奇', elite: '精英', common: '普通' } as const;

export function lobby(root: HTMLElement, ctx: LobbyCtx, journey?: Journey) {
  const { save } = ctx;
  const map = campaignMap(ctx, journey);
  const merit = h('small',null,String(save.merit));
  const wrongCount = ctx.questions.filter(q=>save.wrongBook[q.id]).length;
  root.replaceChildren(
    h(
      'div',
      { class: 'atlas-lobby' },
      map.bar,
      ...ctx.notices.map((n) => h('p', { class: 'notice' }, n)),
      map.region,
      h('nav', {class:'atlas-dock', 'aria-label':'大廳功能'},
        h('button', {onclick: () => openChronicle(save.cleared)}, icon('books'), '梁山紀事'),
        h('button', {onclick: () => gallery(save,ctx.persist)}, icon('gallery'), '好漢圖鑑', h('small',null,save.unlocked.length+' / '+HEROES.length)),
        h('button', {onclick: () => hall(save, ctx.persist, () => { merit.textContent = String(save.merit) })}, icon('gate'), '聚義廳', merit),
        h('button', {onclick: () => wrongBook(save, ctx.questions)}, icon('wrongbook'), '錯題本', h('small',null,String(wrongCount))),
        h('button',{class:'raid-open',onclick:()=>openRaid(ctx,()=>{merit.textContent=String(save.merit)})},icon('battle'),'全班討伐'),
        ctx.teacher && h('button',{class:'bank-open',onclick:manageBank},icon('tianshu'),'題庫管理'),
        h('button', {onclick: () => howTo()}, icon('rules'), '玩法說明')),
    ),
  );
  map.mount();
  return map.dispose;
}

function gallery(save: SaveData,persist:()=>void) {
  const c = collection(save);
  const unlockAt = (id: string) => {
    if (INITIAL_HEROES.includes(id)) return '';
    const v = VOLUMES.find((x) => x.unlocks.includes(id));
    const lead = VOLUMES.find((x) => x.leads.includes(id));
    return [v ? `通過${v.name}〈${v.title}〉解鎖` : '', lead ? `${lead.name}主角，直接可用` : ''].filter(Boolean).join('；');
  };
  const body = h('div', { class: 'gallery' }, h('h2', null, '好漢圖鑑'), h('p', { class: 'note' }, '點選已收服的好漢，查看完整招式效果、來歷和各星級數值。'));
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
          got ? { class: 'gallery-item', title: '查看招式效果和詳細數值', onclick: () => openHeroCard(hero.id,{collection:c,onChange:()=>{refresh();persist();}}) } : { class: 'gallery-item locked' },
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
}

function wrongBook(save: SaveData, questions: Question[]) {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const items = Object.entries(save.wrongBook)
    .filter(([id]) => byId.has(id))
    .sort((a, b) => b[1] - a[1]);
  const body = h('div', { class: 'wrongbook' }, h('h2', null, '錯題本'));
  if (!items.length) body.append(h('p', null, '目前沒有錯題，太厲害了！'));
  for (const [id, n] of items) {
    const q = byId.get(id)!;
    body.append(
      h(
        'details',
        { class: 'wrong-item' },
        h('summary', null, h('span', { class: 'count' }, `錯 ${n} 次`), q.text.length > 60 ? q.text.slice(0, 60) + '…' : q.text),
        h('p', null, q.text),
        q.image && h('img',{class:'bank-image',src:asset(q.image),alt:'題目附圖'}),
        h('ol', { type: 'A' }, ...q.options.map((o, i) => h('li', { class: i === q.answer ? 'correct' : '' }, o))),
        q.explanation ? h('p', { class: 'explain' }, q.explanation) : null,
      ),
    );
  }
  const close = modal(h('div', null, body, h('button', { class: 'btn primary', onclick: () => close() }, '關閉')), { closable: true });
}

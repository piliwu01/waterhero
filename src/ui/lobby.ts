import { openRaid } from './raid';
import { collection, looks } from '../core/collection';
import type { Question } from '../core/quiz';
import { campaignMap, type Journey } from './campaignMap';
import { C } from '../data/constants';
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
  const wrongCount = Object.keys(save.wrongBook).length;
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
  const body = h('div', { class: 'gallery' }, h('h2', null, '好漢圖鑑'), h('p', { class: 'note' }, '點已收服的好漢，可以看攻擊、血量、射程和各星級數值。'));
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
      const refresh = () => {
        const look = c.wearing[hero.id] ?? 'plain';
        portrait.style.filter = looks[look][1];
        appearance.textContent = looks[look][0]+(c.gear.includes(hero.id)?' · 已裝備':'');
      };
      refresh();
      list.append(
        h(
          got ? 'button' : 'div',
          got ? { class: 'gallery-item', title: '點一下看詳細數值', onclick: () => openHeroCard(hero.id,{collection:c,onChange:()=>{refresh();persist();}}) } : { class: 'gallery-item locked' },
          got ? portrait : h('div', { class: 'token token-md silhouette' }, '？'),
          h('b', null, got ? hero.name : '？？？'),
          got ? appearance : null,
          h('small', null, RARITY[hero.rarity]),
          got ? h('small', null, `${hero.skill.name}：${hero.skill.desc}`) : h('small', null, unlockAt(hero.id)),
          got ? h('small', { class: 'alt-skill' }, `★★ 可改學「${hero.alt.name}」：${hero.alt.desc}`) : null,
          got && bondsOf(hero.id).length ? h('small', { class: 'bond-tags' }, '來歷：' + bondsOf(hero.id).map((b) => b.name).join('、')) : null,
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
        h('ol', { type: 'A' }, ...q.options.map((o, i) => h('li', { class: i === q.answer ? 'correct' : '' }, o))),
        q.explanation ? h('p', { class: 'explain' }, q.explanation) : null,
      ),
    );
  }
  const close = modal(h('div', null, body, h('button', { class: 'btn primary', onclick: () => close() }, '關閉')), { closable: true });
}

function howTo() {
  const close = modal(
    h(
      'div',
      { class: 'howto' },
      h('h2', null, '玩法說明'),
      h('p', null, '在江山圖上點選地標查看敵情，通過上一卷後即可進入下一卷。拖曳地圖探索，點上方卷名回到目前關卡。'),
      h('ol', null,
        h('li', null, h('b', null, '整備答題：'), '每波 5 題，每題 60 秒。答對賺銀兩（易 8、中 10、難 15 兩），答錯也有該題的 3 成；每波另有保底 4 兩。連對 3 題得到 1 張重轉令。'),
        h('li', null, h('b', null, '布陣拉霸：'), '答完題進入布陣，花銀兩拉霸招兵，每轉越來越貴（下一波重置）。石碣上有兵符、英雄格（好漢頭像）、帥旗、銀兩、兵書。同陣營三格連成一線才會出兵：線上有英雄格就召喚那位好漢，沒有就出 1 名小兵（步兵、騎兵、水兵、弓弩手），小兵下一波會回到原位並補滿血。轉完可以按 ⇩ 免費「微移」一直行（每波 1 次）湊連線。把兵將拖到戰場框內任何位置，按「繼續」才開戰。'),
        h('li', null, h('b', null, '出戰名額'), `武將 ${C.army.generalCap} 位、小兵 ${C.army.soldierCap} 名，名額分開算。小兵滿員時，每名改發 ${C.slot.overflowSilver} 兩。武將超過名額時，要選一位被另一位吸收，張數轉過去升星。`),
        h('li', null, h('b', null, '召喚武將：'), '英雄格要和同陣營的格子連成一線才召喚得到（橫、直、斜共 8 條，帥旗可代替任何陣營）。連續 2 轉沒召喚到英雄，下一轉保證連到英雄格。同一位武將再被召喚會吸收升星（2 張 ★★、4 張 ★★★）。武將會留下來，每波站回上次的位置。軍師營的安道全是神醫，會幫血量最低的隊友回血。'),
        h('li', null, h('b', null, '升星選招式：'), '武將升到 ★★ 時，可以保留原招式，或改學一招典故招式（例如武松「景陽岡打虎」、吳用「智取生辰綱」），選了就不能改。'),
        h('li', null, h('b', null, '聚義來歷：'), '上梁山前同出身或結義的好漢一起上場有加成，例如二龍山（魯智深、武松、楊志）、七星聚義（吳用、公孫勝、阮氏三雄）。詳見好漢圖鑑。'),
        h('li', null, h('b', null, '陣營羈絆：'), '場上同陣營有 2／3／4 位不同武將就啟動加成：步軍受傷減少、馬軍攻擊提高、水軍攻速提高、軍師營全軍攻擊提高。'),
        h('li', null, h('b', null, '每卷 6 波'), '第 3 波是中頭目，第 4 波是審判波，第 6 波是魔王。審判波守住可得銀兩和重轉令。'),
        h('li', null, h('b', null, '本波軍心'), `每波依答對題數調整全軍攻擊力，${C.battleReadiness.map((mult, i) => `${i} 題 ×${mult}`).join('、')}。下一波重新計算。`),
        h('li', null, h('b', null, '天書：'), '石碣累計轉到一定次數，九天玄女賜下三本天書任選一本，整卷有效：有的省錢、有的加戰力、有的改寫拉霸規則。越後面越容易出現較強的「天罡級」天書。'),
        h('li', null, h('b', null, '守住梁山：'), '敵兵不會衝寨門，只會找我方部隊打。我方全軍覆沒會扣 7 點城防，城防歸零就失守；時間到還有人活著就算守住。沒花完的銀兩會留到下一波。兵將會從擺放的位置出擊迎敵。'),
        h('li', null, h('b', null, '魔王弱點'), `第 ${C.wavesPerVolume} 波的第 1 題是典故題，答對就能揭露魔王弱點。`),
        h('li', null, h('b', null, '緊急敲鐘：'), '戰鬥中也能花較多銀兩敲鐘（每波 2 次），出的兵直接上場救急。'),
        h('li', null, h('b', null, '印記與鎖定：'), '同一位武將再被召喚或吸收別人時，可能得到印記（神力、神行、鐵布衫、破甲、回春），可以疊加。按 🔒 鎖定主力，就不會被吸收。'),
        h('li', null, h('b', null, '招安令：'), '商店裡可以花銀兩直接挑一位已解鎖的好漢。'),
        h('li', null, h('b', null, '地形與天氣：'), '每一卷有固定地形：山林利步軍、村莊利步軍與軍師營、平原利騎兵、水泊利水軍。每波還有晴、陰、雨、雪四種天氣，例如下雨弓箭射程變短、下雪大家走得慢。答題前就能看到，先想好要靠哪個軍種！'),
        h('li', null, h('b', null, '聚義廳：'), '每打完一卷得到聚義點，在大廳升級糧倉、寨牆、教頭等，永久有效。'),
      ),
      h('button', { class: 'btn primary', onclick: () => close() }, '知道了'),
    ),
    { closable: true },
  );
}

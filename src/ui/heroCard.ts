import { COMBOS } from '../data/combos';
import { effects, gear, looks, type Collection, type Look } from '../core/collection';
// 好漢詳細卡：在武將面板或好漢圖鑑點一位好漢就跳出來，列出各星級的戰場數值與招式。
import { starOf } from '../core/roster';
import { bondsOf } from '../data/bonds';
import { C } from '../data/constants';
import { FACTIONS } from '../data/factions';
import { HERO_BY_ID } from '../data/heroes';
import { previewUltimate } from './previewUltimate';
import { ULTIMATES } from '../data/ultimates';
import { h, modal } from './dom';
import { heroToken } from './portrait';
import type { Captain } from '../core/captain';
import { awakened } from '../core/awakening';
import { awakeningPage } from './awakeningPage';

const RARITY = { legend: '傳奇', elite: '精英', common: '普通' } as const;

export interface HeroCardOpts {
  captain?: Captain;
  collection?: Collection;
  onChange?: () => void;
  /** 目前張數（在一卷中）；沒有＝圖鑑，只看各星級。 */
  copies?: number;
  /** 星宿篇會把升星倍率改成 1.8。 */
  starMult?: number;
  /** 已改學典故招式。 */
  usingAlt?: boolean;
  /** 已做過 ★★ 招式二選一。 */
  branchDecided?: boolean;
}

/** 某星級在戰場上的數值（和 Battle.makeGeneral 同一套算法，不含羈絆、天書、兵書）。 */
export function heroStats(heroId: string, star: number, starMult: number = C.army.starMult) {
  const hero = HERO_BY_ID[heroId];
  const m = Math.pow(starMult, star - 1) * C.army.power;
  const atk = hero.atk * m;
  return { atk, hp: hero.hp * m, interval: hero.interval, range: hero.range, dps: atk / hero.interval, speed: C.speed[hero.faction] };
}

const n0 = (v: number) => String(Math.round(v));
const n1 = (v: number) => (Math.round(v * 10) / 10).toString();

export function openHeroCard(heroId: string, opts: HeroCardOpts = {}) {
  const hero = HERO_BY_ID[heroId];
  const f = FACTIONS[hero.faction];
  const evolved = awakened(opts.captain,heroId);
  const sm = opts.starMult ?? C.army.starMult;
  const star = opts.copies ? starOf(opts.copies) : 0;
  const stars = [1, 2, 3].map((s) => heroStats(heroId, s, sm));
  const melee = hero.range < 10;

  const head = (s: number) => h('th', { class: s === star ? 'now' : '' }, '★'.repeat(s), s === star ? h('small', null, '目前') : '');
  const row = (label: string, tip: string, cells: string[]) =>
    h('tr', null, h('th', { scope: 'row', title: tip }, label), ...cells.map((c, i) => h('td', { class: i + 1 === star ? 'now' : '' }, c)));
  const same = (v: string) => [v, v, v];
  const table = h('table', { class: 'hc-stats' },
    h('thead', null, h('tr', null, h('th', null, ''), head(1), head(2), head(3))),
    h('tbody', null,
      row('攻擊', '每一擊的基本傷害', stars.map((s) => n0(s.atk))),
      row('血量', '最多能挨多少傷害', stars.map((s) => n0(s.hp))),
      row('攻速', '幾秒打一下（越小越快）', same(`${n1(hero.interval)} 秒 1 擊`)),
      row('每秒傷害', '攻擊 ÷ 攻速', stars.map((s) => n0(s.dps))),
      row('射程', '近戰要貼身；遠程可以站遠一點', same(melee ? `近戰 ${hero.range}` : `遠程 ${hero.range}`)),
      row('移動', '在戰場上走多快', same(String(stars[0].speed))),
    ),
  );

  let starNote: string;
  if (!opts.copies) starNote = `★★ 要 ${C.army.starCopies[1]} 張、★★★ 要 ${C.army.starCopies[2]} 張（重複召喚同一位就吸收 1 張）。`;
  else {
    const next = C.army.starCopies[star];
    starNote = next ? `目前 ${opts.copies} 張，再 ${next - opts.copies} 張升到 ${'★'.repeat(star + 1)}。` : `目前 ${opts.copies} 張，已經是最高星級。`;
  }

  const skillBox = (which: 'skill' | 'alt') => {
    const sk = hero[which];
    const inUse = which === 'alt' ? !!opts.usingAlt : !opts.usingAlt;
    const label = which === 'skill' ? '原招式' : '典故招式（★★ 可改學）';
    const state = !opts.copies ? '' : inUse ? '使用中' : which === 'alt' && !opts.branchDecided ? '升到 ★★ 時可選' : '沒有選';
    return h('div', { class: `hc-skill${opts.copies && inUse ? ' on' : ''}` },
      h('span', { class: 'tag' }, label), h('b', null, sk.name), state ? h('small', { class: 'state' }, state) : '', h('p', null, sk.desc));
  };

  const ultBox = () => {
    const u = ULTIMATES[heroId];
    if (!u) return '';
    const on = star >= 3;
    const state = !opts.copies ? '' : on ? '已習得' : `升到 ★★★ 解鎖（還差 ${C.army.starCopies[2] - (opts.copies ?? 0)} 張）`;
    return h('div', { class: `hc-skill ult${opts.copies && on ? ' on' : ''}` },
      h('span', { class: 'tag' }, '★★★ 絕技（每波自動一次）'), h('b', null, u.name), state ? h('small', { class: 'state' }, state) : '',
      h('p', null, u.desc), h('p', { class: 'hc-story' }, `典故：${u.story}`),
      !opts.copies ? h('button',{class:'btn primary',onclick:()=>previewUltimate(heroId,c?.wearing[heroId],evolved)},'試看絕技') : null);
  };

  const bonds = bondsOf(heroId);
  const c = opts.collection;
  const token = heroToken(heroId, { size: 'lg', star: star || undefined, face: true, evolved:!!opts.copies&&evolved });
  const closet = h('div',{class:'look-picker'});
  function dress() {
    const current = c?.wearing[heroId] ?? 'plain';
    token.style.filter = opts.copies&&evolved?'none':looks[current][1];
    const choices:Look[] = ['plain',...(c?.owned[heroId] ?? [])];
    if (choices.length>1 && c && opts.onChange) closet.replaceChildren(...choices.map(look=>h('button',{class:'btn',disabled:look===current,onclick:()=>{
      c.wearing[heroId]=look;
      opts.onChange?.();
      dress();
    }},looks[look][0])));
  }
  dress();
  const [item,effect] = gear[heroId];
  const body = h('div', { class: 'hero-card', style: `--fc:${f.color}` },
    h('div', { class: 'hc-head' },
      token,
      h('div', null,
        h('h2', null, hero.name),
        h('p', { class: 'hc-tags' }, h('span', { class: 'hc-fac' }, f.name), h('span', null, RARITY[hero.rarity]), h('span', null, melee ? '近戰' : '遠程')),
        h('p', { class: 'note' }, `${f.name}：${f.role}`),
      ),
    ),
  );
  const details = h('div', {class:'hc-details'},
    closet,
    ...COMBOS.filter(c=>c.pair.some(id=>id===heroId)).map(c=>h('div',{class:'hc-skill'},
      h('span',{class:'tag'},'組合技'),h('b',null,c.name),
      h('p',null,c.pair.map(id=>HERO_BY_ID[id].name).join(' ＋ ')+' 同場，每波一次。'+c.effect))),
    h('div',{class:'hc-skill'},h('span',{class:'tag'},c?.gear.includes(heroId)?'已裝備':'升到 2 星解鎖'),h('b',null,item),h('p',null,effects[effect])),
    table,
    h('p', { class: 'note hc-foot' }, starNote, sm !== C.army.starMult ? `（星宿篇：每升一星 ×${sm}）` : '', '表內是基本數值，還沒算陣營羈絆、聚義來歷、天書和兵書的加成。'),
    skillBox('skill'),
    skillBox('alt'),
    ultBox(),
    bonds.length ? h('p', { class: 'hc-bonds' }, h('b', null, '聚義來歷：'), bonds.map((b) => b.name).join('、')) : '',
  );
  if (!opts.copies) {
    const panel = h('div');
    const basic = h('button', {onclick:()=>select(false)}, '武將資料');
    const spirit = h('button', {onclick:()=>select(true)}, '覺醒形態');
    function select(active:boolean) {
      basic.setAttribute('aria-pressed', String(!active));
      spirit.setAttribute('aria-pressed', String(active));
      details.hidden = active;
      panel.hidden = !active;
      if (active && !panel.firstChild) panel.append(awakeningPage(heroId,opts.captain));
    }
    select(false);
    body.append(h('div',{class:'hc-switch'},basic,spirit),panel);
  }
  body.append(details,h('button', { class: 'btn primary', onclick: () => close() }, '關閉'));
  const close = modal(body, { closable: true });
}

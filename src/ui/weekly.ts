import { album } from '../core/recruit';
import { ruleOf, weekEnd, weeklyRun, weeklyVolume, weekOf, WEEKLY_TICKETS } from '../core/weekly';
import { BOSSES } from '../data/enemies';
import { TERRAIN } from '../data/terrain';
import { asset, h, icon } from './dom';
import type { LobbyCtx } from './lobby';
import './weekly.css';

const day = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', weekday: 'short' });
const cleared = (ctx: LobbyCtx, week: number) => album(ctx.save, ctx.recordKey).claims.includes('weekly:' + week);

/** 本週還沒過關，而且已經能挑戰。 */
export const weeklyNew = (ctx: LobbyCtx) => ctx.save.cleared.includes(1) && !cleared(ctx, weekOf(Date.now()));

/** 戰場說明裡的本週規則；不是每週軍情就不顯示。 */
export function ruleLines(week: number | undefined) {
  if (week === undefined) return null;
  const rule = ruleOf(week);
  return h('div', { class: 'week-rule' }, h('b', null, '本週規則：' + rule.title), ...rule.lines.map((t) => h('span', null, t)));
}

export function showWeekly(ctx: LobbyCtx) {
  const week = weekOf(Date.now()), v = weeklyVolume(week), rule = ruleOf(week), boss = BOSSES[v.boss];
  const open = ctx.save.cleared.includes(1), done = cleared(ctx, week);
  const saved = weeklyRun(ctx.save, ctx.recordKey, week);
  const dialog = h('dialog', { class: 'atlas-dialog week-entry', 'aria-label': '每週軍情' });
  const close = () => dialog.close();
  const go = (fresh?: boolean) => { close(); ctx.start(v, fresh); };
  dialog.onclose = () => dialog.remove();
  dialog.onclick = (e) => { if (e.target === dialog) close(); };
  dialog.append(h('div', { class: 'waypoint' },
    h('div', { class: 'waypoint-scene', style: 'background-image:url("' + asset('assets/bg/' + v.background + '.webp') + '")' },
      h('span', null, '每週軍情　◆　' + TERRAIN[v.terrain].name), h('h2', null, rule.title)),
    h('p', null, rule.story),
    ruleLines(week),
    h('p', { class: 'week-prize' }, h('img', { src: asset('assets/enemies/face/' + boss.id + '.png'), alt: '' }), '第 6 波魔王　' + boss.name),
    h('p', { class: 'week-prize' }, icon('tianshu'), done ? '本週獎勵已領取，仍可再戰賺聚義點。' : '本週首次過關得招賢令 ' + WEEKLY_TICKETS + ' 枚。'),
    h('p', null, '共 6 波，每波答 5 題，題目不限單元，可用所有已解鎖的好漢。' + day.format(weekEnd(week)) + ' 零點換新規則，沒打完的進度不會保留到下週。'),
    open ? null : h('p', { class: 'waypoint-lock' }, icon('lock'), ' 先通過卷一〈景陽岡打虎〉'),
    saved ? h('p', { class: 'waypoint-saved' }, `上次打到第 ${saved.wave + 1} 波，城防 ${saved.gate}。`) : null,
    h('div', { class: 'waypoint-actions' }, h('button', { class: 'btn', onclick: close }, '回地圖'),
      saved ? h('button', { class: 'btn', onclick: () => go(true) }, '從第 1 波重來') : null,
      open ? h('button', { class: 'btn primary week-go', onclick: () => go() }, saved ? `接續第 ${saved.wave + 1} 波` : done ? '再戰一次' : '接下軍情') : null)));
  document.body.append(dialog);
  dialog.showModal();
}

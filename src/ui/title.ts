// 封面標題頁（HD-2D 風格）：三層 Codex 畫的梁山泊場景做視差與景深，好漢站在中央岩台，按「開始遊戲」進大廳。
import { HEROES } from '../data/heroes';
import { asset, h } from './dom';
import { heroArt } from './portrait';

/** 站在岩台上的好漢（左到右，中間最大）。 */
const LINEUP = ['huarong', 'linchong', 'wusong', 'songjiang', 'luzhishen', 'wuyong', 'ruanxiaoqi'];

export function titleScreen(root: HTMLElement, onStart: () => void) {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const layer = (cls: string, src: string) => h('div', { class: `tl ${cls}`, style: `background-image:url("${asset(src)}")` });

  const heroes = h(
    'div',
    { class: 'tl tl-heroes' },
    ...LINEUP.map((id, i) => {
      const mid = (LINEUP.length - 1) / 2;
      const d = Math.abs(i - mid);
      return h(
        'div',
        { class: 'tl-hero', style: `--s:${(1 - d * 0.07).toFixed(2)};--i:${i};z-index:${10 - Math.round(d)}` },
        h('img', { src: heroArt(id), alt: HEROES.find((x) => x.id === id)?.name ?? '', draggable: 'false' }),
      );
    }),
  );

  // 飄散的螢火與火星（純 CSS 動畫，位置固定亂數）
  const motes = h('div', { class: 'tl tl-motes', 'aria-hidden': 'true' });
  if (!calm) {
    let seed = 7;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 28; i++) {
      motes.append(h('i', { style: `left:${(rnd() * 100).toFixed(1)}%;top:${(40 + rnd() * 60).toFixed(1)}%;--d:${(6 + rnd() * 8).toFixed(1)}s;--delay:${(-rnd() * 10).toFixed(1)}s;--sz:${rnd() < 0.3 ? 6 : 4}px` }));
    }
  }

  const start = h('button', { class: 'btn primary title-start', onclick: () => go() }, '⚔ 開始遊戲');
  const stage = h(
    'div',
    { class: 'title-stage' },
    layer('tl-sky', 'assets/title/sky.png'),
    h('div', { class: 'tl tl-rays', 'aria-hidden': 'true' }),
    layer('tl-mid', 'assets/title/mid.png'),
    layer('tl-front', 'assets/title/front.png'),
    heroes, // 好漢站在最前面，兩側的前景草不會擋住邊上的人
    motes,
    h('div', { class: 'tl tl-grade', 'aria-hidden': 'true' }),
  );
  const ui = h(
    'div',
    { class: 'title-ui' },
    h('div', { class: 'title-logo' },
      h('small', null, '國中國文・《水滸傳》答題守城'),
      h('h1', null, '水滸英雄', h('span', null, '・'), '梁山守寨'),
    ),
    h('div', { class: 'title-bottom' }, start),
  );
  const screen = h('div', { class: 'title-screen', role: 'main' }, stage, ui);
  root.replaceChildren(screen);
  start.focus({ preventScroll: true });

  // 滑鼠視差：越近的圖層移動越多
  const onMove = (ev: PointerEvent) => {
    const x = ev.clientX / window.innerWidth - 0.5, y = ev.clientY / window.innerHeight - 0.5;
    stage.style.setProperty('--mx', x.toFixed(3));
    stage.style.setProperty('--my', y.toFixed(3));
  };
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); }
  };
  if (!calm) window.addEventListener('pointermove', onMove);
  window.addEventListener('keydown', onKey);
  let gone = false;
  function go() {
    if (gone) return;
    gone = true;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('keydown', onKey);
    screen.classList.add('leaving');
    setTimeout(onStart, calm ? 0 : 450);
  }
}

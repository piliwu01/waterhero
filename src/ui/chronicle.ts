import { CHAPTERS, EPILOGUE, type Scene } from '../data/chapters';
import { HERO_BY_ID } from '../data/heroes';
import { VOLUMES } from '../data/volumes';
import { h, modal } from './dom';
import { heroFace } from './portrait';
import { coverMusic } from './music';

export function sceneCard([speaker, title, line]: Scene, section: string) {
  return h('article', { class: 'chapter-scene' },
    h('div', { class: 'scene-person' }, heroFace(speaker, 'scene-face'), h('b', null, HERO_BY_ID[speaker].name)),
    h('div', null, h('small', null, section), h('strong', null, title), h('p', null, line)));
}

export function epilogue() {
  return h('section', { class: 'ending-pages' }, h('h3', null, '尾聲　蓼兒洼'),
    ...EPILOGUE.map((scene, i) => sceneCard(scene, '終章 ' + (i + 1) + ' / ' + EPILOGUE.length)),
    h('p', { class: 'ending-mark' }, '水滸英雄　全八卷完'),
    h('p', { class: 'note' }, '宋江為了保全「忠」的名聲，對李逵做的事，還算得上「義」嗎？'));
}

export function openChronicle(cleared: number[]) {
  const volumes = VOLUMES.filter(v => cleared.includes(v.id));
  const book = h('section', { class: 'chronicle' });
  const pages = h('div');
  const tabs = h('div', { class: 'story-tabs' });
  const show = (id: number) => {
    const v = volumes.find(x => x.id === id)!;
    const chapter = CHAPTERS[id];
    for (const tab of tabs.querySelectorAll('button')) tab.setAttribute('aria-pressed', String(tab.textContent === v.name));
    pages.replaceChildren(h('h3', null, v.title), ...chapter.pages.map((p, i) => sceneCard(p, '第 ' + (i + 1) + ' 波')),
      sceneCard(chapter.ending, '卷末'));
    if (v === VOLUMES.at(-1)) pages.append(epilogue());
  };
  for (const v of volumes) tabs.append(h('button', { class: 'btn small', onclick: () => show(v.id) }, v.name));
  const close = modal(book, { closable: true });
  coverMusic(book, 'menu');
  book.append(h('div', { class: 'story-head' }, h('h2', null, '梁山紀事'), h('button', { class: 'btn small', onclick: close }, '關閉')),
    h('p', null, '依《水滸傳》120 回本改寫。人物對白與戰鬥編排為遊戲創作。'), tabs, pages);
  if (volumes.length) show(volumes.at(-1)!.id);
  else pages.append(h('p', null, '每通過一卷，就能在此重讀這一卷的故事。'));
}

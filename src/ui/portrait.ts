import { BOSSES, ENEMIES } from '../data/enemies';
import { FACTIONS } from '../data/factions';
import { HERO_BY_ID } from '../data/heroes';
import { asset, h } from './dom';

// 美術圖片：有正式圖就顯示，沒有就用色塊＋字佔位。
const cache = new Map<string, HTMLImageElement | null>();
const missing = new Set<string>(); // 確定沒有圖的路徑，直接用色塊，避免閃一下空白

/** 擂臺獨立頁面離場後釋放角色與背景，保留共用特效圖集。 */
export function releaseArenaArt(){
  for(const path of cache.keys())if(/^assets\/(heroes|soldiers|bg)\//.test(path))cache.delete(path)
}
export function loadImage(path: string, fallback?:string): HTMLImageElement | null {
  if (fallback && missing.has(path)) return loadImage(fallback);
  if (cache.has(path)) return cache.get(path)!;
  const img = new Image();
  cache.set(path, null);
  img.onload = () => {if(cache.get(path)===null)cache.set(path,img)};
  img.onerror = () => missing.add(path);
  img.src = asset(path);
  return null;
}

export const heroArt = (id: string) => `assets/heroes/${id}.png`;
/** 只有頭部的小頭像（由 scripts/crop-heads.py 從全身圖裁出），拉霸格子用。 */
export const heroHead = (id: string) => `assets/heroes/head/${id}.png`;
/** 正面大頭像（Codex 畫的 public/assets/heroes/face），拉霸格子與絕技按鈕用；載入失敗退回側面頭像。 */
export const evolvedArt=(id:string,pose:'idle'|'attack'|'face')=>'assets/awakened/'+pose+'/'+id+'.webp';
export function heroFace(id: string, cls: string, evolved=false): HTMLImageElement {
  const img = h('img', { class: cls, src: asset(evolved?evolvedArt(id,'face'):`assets/heroes/face/${id}.png`), alt: '', draggable: 'false' }) as HTMLImageElement;
  img.addEventListener('error', () => { img.src = asset(heroHead(id)); }, { once: true });
  return img;
}
export const enemyArt = (id: string) => `assets/enemies/${id}.png`;

export function heroToken(heroId: string, opts: { star?: number; size?: 'sm' | 'md' | 'lg'; off?: boolean; face?: boolean; evolved?:boolean } = {}): HTMLElement {
  const hero = HERO_BY_ID[heroId];
  const f = FACTIONS[hero.faction];
  const el = h('div', { class: `token token-${opts.size ?? 'md'} rarity-${hero.rarity}${opts.off ? ' off' : ''}`, style: `--fc:${f.color}`, title: `${hero.name}（${f.name}）` });
  const path = heroArt(heroId);
  const char = () => h('span', { class: 'token-char' }, hero.name.slice(-1));
  if (missing.has(path)) el.append(char());
  else {
    // face＝正面大頭像（武將列用）；載入失敗退回全身圖
    const img = h('img', { alt: hero.name, src: asset(opts.evolved?evolvedArt(heroId,opts.face?'face':'idle'):opts.face ? `assets/heroes/face/${heroId}.png` : path), draggable: 'false' }) as HTMLImageElement;
    let fellBack = !opts.face;
    img.addEventListener('error', () => {
      if (!fellBack) { fellBack = true; img.src = asset(path); return; }
      missing.add(path); img.replaceWith(char());
    });
    el.append(img);
  }
  el.append(h('span', { class: 'token-name' }, hero.name));
  if (opts.star) el.append(h('span', { class: 'token-star' }, '★'.repeat(opts.star)));
  if (opts.off) el.append(h('span', { class: 'token-off' }, '傷害減半'));
  return el;
}

export function enemyName(id: string) {
  return (BOSSES[id] ?? ENEMIES[id]).name;
}

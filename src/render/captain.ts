import { coats, dyes, hats, rankOf, ranks, type Captain } from '../core/captain';
import { asset } from '../ui/dom';

// 順序沿用原存檔的造型編號，避免重新登入後貓狗互換。
const models = ['tabby','white','black','shiba','dog','corgi'] as const;
/** 戴頭飾的圖層比原立繪高，多出來的空間都在上方（scripts/make-captain-wear.py 的 PAD）。 */
export const WEAR_PAD = 24;

const modelOf = (c: Captain) => models[c.coat] ?? models[0];
export function captainArt(c: Captain, face = false) {
  return asset(`assets/captains/${modelOf(c)}-${rankOf(c)}${face ? '-face' : ''}.webp`);
}

/** 造型要疊的圖層。沒換衣色也沒戴頭飾時回 null，直接用原圖。 */
export function captainLayers(c: Captain, face = false) {
  const dye = dyes.find(x => x.id === c.dye), hat = hats.find(x => x.id === c.hat);
  if (!hat && (face || !dye)) return null; // 原頭像幾乎看不到衣服，只換衣色時沿用
  const wear = `assets/captains/wear/${modelOf(c)}-${rankOf(c)}`;
  return {
    base: hat ? asset(`${wear}-body.webp`) : captainArt(c),
    cloth: dye ? asset(`${wear}-cloth.webp`) : null,
    color: dye?.color ?? '',
    head: hat ? asset(`${wear}-${hat.id}.webp`) : null,
  };
}
type Layers = NonNullable<ReturnType<typeof captainLayers>>;

async function load(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
function canvas(w: number, h: number) {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  return [el, el.getContext('2d')!] as const;
}
async function compose(l: Layers, face: boolean, rank: number) {
  const [base, cloth, head] = await Promise.all([load(l.base), l.cloth ? load(l.cloth) : null, l.head ? load(l.head) : null]);
  const pad = head ? WEAR_PAD : 0;
  const [full, ctx] = canvas(192, 208 + pad);
  ctx.drawImage(base, 0, 0);
  if (cloth) {
    // 衣服圖層是灰階明暗，乘上衣色後只留衣服範圍
    const [dyed, t] = canvas(192, 208);
    t.drawImage(cloth, 0, 0);
    t.globalCompositeOperation = 'multiply';
    t.fillStyle = l.color;
    t.fillRect(0, 0, 192, 208);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(cloth, 0, 0);
    ctx.drawImage(dyed, 0, pad);
  }
  if (head) ctx.drawImage(head, 0, 0);
  if (!face) return full.toDataURL();
  const [crop, f] = canvas(160, 137);
  f.drawImage(full, rank === 3 ? -30 : -20, 137 - (93 + pad));
  return crop.toDataURL();
}

const done = new Map<string, string>();
const pending = new Map<string, Promise<string>>();

/** 把造型畫到指定的圖片上。合成好之前保留原本的畫面，失敗時用原裝立繪。 */
export function dress(img: HTMLImageElement, c: Captain, face = false) {
  const layers = captainLayers(c, face);
  const key = layers ? JSON.stringify([layers, face]) : '';
  img.dataset.look = key;
  img.alt = [coats[c.coat], ranks[rankOf(c)], dyes.find(x => x.id === c.dye)?.name, hats.find(x => x.id === c.hat)?.name].filter(Boolean).join('・');
  if (!layers) { img.src = captainArt(c, face); return; }
  const ready = done.get(key);
  if (ready) { img.src = ready; return; }
  if (!img.src) img.src = captainArt(c, face);
  let job = pending.get(key);
  if (!job) {
    job = compose(layers, face, rankOf(c));
    pending.set(key, job);
    job.then(url => done.set(key, url), () => {}).finally(() => pending.delete(key));
  }
  // 連續點選時只採用最後一次
  job.then(url => { if (img.dataset.look === key) img.src = url; },
    () => { if (img.dataset.look === key) img.src = captainArt(c, face); });
}

export function portrait(c: Captain, face = false) {
  const img = new Image();
  img.className = 'captain-art';
  img.draggable = false;
  dress(img, c, face);
  return img;
}

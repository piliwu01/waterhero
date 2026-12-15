import { coats, rankOf, ranks, type Captain } from '../core/captain';
import { asset } from '../ui/dom';

// 順序沿用原存檔的造型編號，避免重新登入後貓狗互換。
const models = ['tabby','white','black','shiba','dog','corgi'] as const;

export function captainArt(c: Captain, face = false) {
  const model = models[c.coat] ?? models[0];
  return asset(`assets/captains/${model}-${rankOf(c)}${face ? '-face' : ''}.webp`);
}

export function portrait(c: Captain, face = false) {
  const img = new Image(face ? 112 : 192, face ? 96 : 208);
  img.className = 'captain-art';
  img.draggable = false;
  img.alt = coats[c.coat] + '・' + ranks[rankOf(c)];
  img.src = captainArt(c,face);
  return img;
}

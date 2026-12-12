/**
 * 印記：同一位武將再被召喚（吸收升星）或合併時，有機率烙上一個被動印記，可以疊加。
 * glyph＝武將卡上顯示的單字徽章。
 */
export interface Sigil {
  id: SigilId;
  name: string;
  glyph: string;
  desc: string;
}

export type SigilId = 'iron' | 'swift' | 'pierce' | 'vamp' | 'might';

export const SIGILS: Sigil[] = [
  { id: 'might', name: '神力', glyph: '力', desc: '攻擊 +12%' },
  { id: 'swift', name: '神行', glyph: '疾', desc: '攻速 +12%' },
  { id: 'iron', name: '鐵布衫', glyph: '甲', desc: '受到傷害 −12%' },
  { id: 'pierce', name: '破甲', glyph: '破', desc: '無視敵人 35% 護甲，打戰船不減半' },
  { id: 'vamp', name: '回春', glyph: '春', desc: '每次攻擊回復傷害 10% 的血' },
];

export const SIGIL_BY_ID = Object.fromEntries(SIGILS.map((s) => [s.id, s])) as Record<SigilId, Sigil>;

/** 每層效果值。 */
export const SIGIL_VALUE: Record<SigilId, number> = { might: 0.12, swift: 0.12, iron: 0.12, pierce: 0.35, vamp: 0.1 };

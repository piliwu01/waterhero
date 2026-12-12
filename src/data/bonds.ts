import { HERO_BY_ID } from './heroes';

/** 聚義來歷：上梁山之前的出身或結義關係。場上同組不同武將達門檻就啟動加成。 */
export type BondEffect = 'dmgTaken' | 'silver' | 'speed' | 'atk' | 'boss' | 'atkMelee' | 'atkRanged' | 'shuiAtk' | 'reroll';

export interface Bond {
  id: string;
  name: string;
  members: string[];
  story: string;
  effect: BondEffect;
  thresholds: number[];
  values: number[];
}

export const BONDS: Bond[] = [
  { id: 'erlong', name: '二龍山', members: ['luzhishen', 'wusong', 'yangzhi'], story: '魯智深、楊志先占二龍山，武松後來投奔，三人一起歸順梁山。', effect: 'dmgTaken', thresholds: [2, 3], values: [0.08, 0.15] },
  { id: 'qixing', name: '七星聚義', members: ['wuyong', 'gongsunsheng', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi'], story: '晁蓋、吳用、公孫勝、阮氏三雄等七人結義，智取生辰綱。', effect: 'silver', thresholds: [2, 3], values: [4, 10] },
  { id: 'xunyang', name: '潯陽江', members: ['songjiang', 'likui', 'zhangshun', 'zhangheng', 'lijun'], story: '宋江發配江州，在潯陽江一帶結識李逵、張順、張橫、李俊。', effect: 'speed', thresholds: [2, 3], values: [0.08, 0.15] },
  { id: 'xiangjiang', name: '朝廷降將', members: ['guansheng', 'huyanzhuo', 'qinming', 'suochao', 'dongping'], story: '原是朝廷派來征討梁山的將領，戰敗後歸順。', effect: 'atk', thresholds: [2, 3], values: [0.08, 0.15] },
  { id: 'zhujia', name: '三打祝家莊', members: ['shixiu', 'xiezhen', 'shiqian'], story: '時遷偷雞惹禍、石秀探莊，梁山三打祝家莊。', effect: 'boss', thresholds: [2, 3], values: [0.15, 0.3] },
  { id: 'yezhulin', name: '野豬林', members: ['linchong', 'luzhishen'], story: '林沖被押解途中，魯智深在野豬林救了他。', effect: 'atkMelee', thresholds: [2], values: [0.12] },
  { id: 'qingfeng', name: '清風寨', members: ['songjiang', 'huarong'], story: '宋江在清風寨被擒，花榮冒險相救。', effect: 'atkRanged', thresholds: [2], values: [0.12] },
  { id: 'ruanshi', name: '阮氏三雄', members: ['ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi'], story: '阮小二、阮小五、阮小七三兄弟在石碣村打魚，水性極好，跟著吳用一起劫生辰綱。', effect: 'shuiAtk', thresholds: [2, 3], values: [0.12, 0.3] },
  { id: 'jishiyu', name: '及時雨・智多星', members: ['songjiang', 'wuyong'], story: '宋江仗義疏財人稱「及時雨」，吳用足智多謀人稱「智多星」，兩人一主一謀，帶領梁山。', effect: 'reroll', thresholds: [2], values: [1] },
  { id: 'qingyi', name: '請神醫', members: ['zhangshun', 'andaoquan'], story: '宋江背上生瘡，張順連夜到建康請來神醫安道全。', effect: 'dmgTaken', thresholds: [2], values: [0.08] },
];

export const BOND_BY_ID: Record<string, Bond> = Object.fromEntries(BONDS.map((b) => [b.id, b]));

export function bondsOf(heroId: string): Bond[] {
  return BONDS.filter((b) => b.members.includes(heroId));
}

/** 不同成員數 → 加成值（0＝未啟動）。 */
export function bondValue(b: Bond, count: number): number {
  const tier = b.thresholds.filter((t) => count >= t).length;
  return tier ? b.values[tier - 1] : 0;
}

export function bondDesc(b: Bond, v: number): string {
  const p = `${Math.round(v * 100)}%`;
  switch (b.effect) {
    case 'dmgTaken': return `全隊受到傷害 −${p}`;
    case 'silver': return `每波 +${v} 兩`;
    case 'speed': return `全隊攻速 +${p}`;
    case 'atk': return `全隊攻擊 +${p}`;
    case 'boss': return `對魔王傷害 +${p}`;
    case 'atkMelee': return `近戰單位攻擊 +${p}`;
    case 'atkRanged': return `遠程單位攻擊 +${p}`;
    case 'shuiAtk': return `水軍攻擊 +${p}`;
    case 'reroll': return `每波 +${v} 張重轉令`;
  }
}

/** 這些效果算「擁有的武將」（整備時就生效）；其他效果算戰場上存活的武將。 */
export function bondByArmy(b: Bond) {
  return b.effect === 'silver' || b.effect === 'reroll';
}

/** 擁有的武將達到的各組羈絆階數（0＝未啟動）。 */
export function bondTiers(has: (id: string) => boolean): Map<string, number> {
  const out = new Map<string, number>();
  for (const b of BONDS) out.set(b.id, b.thresholds.filter((t) => b.members.filter(has).length >= t).length);
  return out;
}

/** 成員名單（用名字）。 */
export function bondMembers(b: Bond): string {
  return b.members.map((id) => HERO_BY_ID[id].name).join('、');
}

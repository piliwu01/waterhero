import type { Boss, Enemy } from './types';

export const ENEMIES: Record<string, Enemy> = {
  wolf: { id: 'wolf', name: '山狼', hp: 30, atk: 4, interval: 0.8, speed: 11, range: 3, gateDmg: 1, armor: 0, tags: ['beast'] },
  boar: { id: 'boar', name: '野豬', hp: 70, atk: 9, interval: 1.2, speed: 7, range: 3, gateDmg: 1, armor: 0.1, tags: ['beast'] },
  villager: { id: 'villager', name: '莊丁', hp: 50, atk: 6, interval: 1.0, speed: 6, range: 3, gateDmg: 1, armor: 0, tags: [] },
  archer: { id: 'archer', name: '弓手', hp: 35, atk: 6, interval: 1.6, speed: 5, range: 24, gateDmg: 1, armor: 0, tags: ['ranged'] },
  ambusher: { id: 'ambusher', name: '盤陀路伏兵', hp: 45, atk: 7, interval: 1.0, speed: 7, range: 3, gateDmg: 1, armor: 0, tags: ['ambush'] },
  shield: { id: 'shield', name: '官軍盾兵', hp: 110, atk: 7, interval: 1.3, speed: 4.5, range: 3, gateDmg: 1, armor: 0.35, tags: ['shield'] },
  cavalry: { id: 'cavalry', name: '連環馬', hp: 80, atk: 10, interval: 1.0, speed: 12, range: 3, gateDmg: 2, armor: 0.1, tags: [] },
  guard: { id: 'guard', name: '禁軍精兵', hp: 140, atk: 12, interval: 1.0, speed: 6, range: 3, gateDmg: 3, armor: 0.2, tags: ['elite'] },
  ship: { id: 'ship', name: '水師戰船', hp: 160, atk: 10, interval: 1.8, speed: 4, range: 22, gateDmg: 3, armor: 0, tags: ['ship', 'ranged'] },
};

export const BOSSES: Record<string, Boss> = {
  tiger: {
    id: 'tiger', name: '吊睛白額虎', hp: 3100, atk: 30, interval: 1.2, speed: 6, range: 4, gateDmg: 20, armor: 0.1,
    tags: ['boss', 'beast', 'elite'],
    skills: [
      { id: 'pounce', name: '猛撲', desc: '跳過前排，撲咬後排好漢', every: 7 },
      { id: 'roar', name: '虎嘯', desc: '全場敵兵加速 30%（4 秒）', every: 11 },
    ],
    weakness: 'bu', weaknessReason: '武松徒手打虎',
  },
  zhubiao: {
    id: 'zhubiao', name: '祝彪', hp: 2000, atk: 30, interval: 1.1, speed: 6, range: 4, gateDmg: 20, armor: 0.2,
    tags: ['boss', 'elite'],
    skills: [
      { id: 'charge', name: '鐵騎衝陣', desc: '衝撞前排，擊退並造成傷害', every: 8 },
      { id: 'summon', name: '召喚莊丁', desc: '召喚 3 名莊丁', every: 10 },
    ],
    weakness: 'jun', weaknessReason: '三打祝家莊靠計謀內應攻破',
  },
  huyan: {
    id: 'huyan', name: '呼延灼', hp: 2100, atk: 24, interval: 1.0, speed: 6, range: 4, gateDmg: 20, armor: 0.25,
    tags: ['boss', 'elite'],
    skills: [
      { id: 'chainHorse', name: '連環馬陣', desc: '召喚一排 3 匹連環馬衝鋒', every: 14 },
      { id: 'whipSmash', name: '雙鞭重擊', desc: '對擋住他的好漢造成 3 倍傷害', every: 8 },
    ],
    weakness: 'ma', weaknessReason: '與梁山馬軍大將陣前交鋒',
  },
  gaoqiu: {
    id: 'gaoqiu', name: '高俅', hp: 1100, atk: 22, interval: 1.2, speed: 5, range: 25, gateDmg: 20, armor: 0.2,
    tags: ['boss', 'elite', 'ranged'],
    skills: [
      { id: 'cuju', name: '蹴鞠擊', desc: '遠距離踢球，打中後排好漢', every: 5 },
      { id: 'reinforce', name: '調兵增援', desc: '召喚 2 名禁軍精兵', every: 15 },
    ],
    weakness: 'shui', weaknessReason: '高俅在梁山泊水戰中被水軍擒獲',
  },
  // ── 中頭目（各卷第 6 波） ──
  leopard: {
    id: 'leopard', name: '花斑豹', hp: 600, atk: 18, interval: 0.9, speed: 9, range: 3, gateDmg: 4, armor: 0.05,
    tags: ['boss', 'beast', 'elite'], mid: true,
    skills: [{ id: 'dash', name: '疾撲', desc: '撲咬面前好漢（2 倍傷害），之後加速 3 秒', every: 6 }],
    weakness: 'bu', weaknessReason: '山中猛獸，步軍近身纏鬥',
  },
  husanniang: {
    id: 'husanniang', name: '扈三娘', hp: 420, atk: 20, interval: 1.0, speed: 6, range: 4, gateDmg: 4, armor: 0.15,
    tags: ['boss', 'elite'], mid: true,
    skills: [{ id: 'lasso', name: '紅綿套索', desc: '套住一位好漢，讓他 3 秒不能攻擊（原著活捉王英）', every: 9 }],
    weakness: 'jun', weaknessReason: '祝家莊一戰靠計謀取勝',
  },
  hantao: {
    id: 'hantao', name: '韓滔', hp: 450, atk: 18, interval: 1.0, speed: 7, range: 4, gateDmg: 4, armor: 0.2,
    tags: ['boss', 'elite'], mid: true,
    skills: [{ id: 'vanguardCharge', name: '先鋒衝鋒', desc: '挺棗木槊衝進前排，造成傷害並擊退', every: 8 }],
    weakness: 'ma', weaknessReason: '呼延灼的先鋒，與梁山馬軍交鋒',
  },
  liumenglong: {
    id: 'liumenglong', name: '劉夢龍', hp: 300, atk: 14, interval: 1.4, speed: 5, range: 22, gateDmg: 4, armor: 0.1,
    tags: ['boss', 'elite', 'ranged'], mid: true,
    skills: [{ id: 'fleet', name: '戰船齊射', desc: '調來一艘水師戰船助陣', every: 12 }],
    weakness: 'shui', weaknessReason: '水軍統制，在梁山泊被水軍擊敗',
  },
};

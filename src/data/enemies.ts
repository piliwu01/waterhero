import type { Boss, Enemy } from './types';

const footman = { hp: 50, atk: 6, interval: 1.0, speed: 6, range: 3, gateDmg: 1, armor: 0 };

export const ENEMIES: Record<string, Enemy> = {
  wolf: { id: 'wolf', name: '山狼', hp: 30, atk: 4, interval: 0.8, speed: 11, range: 3, gateDmg: 1, armor: 0, tags: ['beast'] },
  boar: { id: 'boar', name: '野豬', hp: 70, atk: 9, interval: 1.2, speed: 7, range: 3, gateDmg: 1, armor: 0.1, tags: ['beast'] },
  villager: { id: 'villager', name: '莊丁', ...footman, tags: [] },
  raider: { id: 'raider', name: '黑貓伏兵', ...footman, tags: [] },
  archer: { id: 'archer', name: '弓手', hp: 35, atk: 6, interval: 1.6, speed: 5, range: 24, gateDmg: 1, armor: 0, tags: ['ranged'] },
  ambusher: { id: 'ambusher', name: '盤陀路伏兵', hp: 45, atk: 7, interval: 1.0, speed: 7, range: 3, gateDmg: 1, armor: 0, tags: ['ambush'] },
  shield: { id: 'shield', name: '官軍盾兵', hp: 110, atk: 7, interval: 1.3, speed: 4.5, range: 3, gateDmg: 1, armor: 0.35, tags: ['shield'] },
  cavalry: { id: 'cavalry', name: '連環馬', hp: 80, atk: 10, interval: 1.0, speed: 12, range: 3, gateDmg: 2, armor: 0.1, tags: ['cavalry'] },
  guard: { id: 'guard', name: '禁軍精兵', hp: 140, atk: 12, interval: 1.0, speed: 6, range: 3, gateDmg: 3, armor: 0.2, tags: ['elite'] },
  ship: { id: 'ship', name: '水師戰船', hp: 160, atk: 10, interval: 1.8, speed: 4, range: 22, gateDmg: 3, armor: 0, tags: ['ship', 'ranged'] },
};

export const BOSSES: Record<string, Boss> = {
  yanshou: {
    id: 'yanshou', name: '兀顏延壽', hp: 430, atk: 18, interval: 1.1, speed: 9, range: 4, gateDmg: 4, armor: 0.15,
    tags: ['boss', 'elite', 'cavalry'], mid: true,
    skills: [{ id: 'vanguardCharge', name: '白旗突陣', desc: '擊退靠近的前排好漢', every: 7 }],
    weakness: 'ma', weaknessReason: '呼延灼在幽州陣前擒住小將軍',
  },
  wuyanguang: {
    id: 'wuyanguang', name: '兀顏光', hp: 1560, atk: 24, interval: 1.2, speed: 6, range: 4, gateDmg: 20, armor: 0.25,
    tags: ['boss', 'elite', 'cavalry'],
    skills: [
      { id: 'chainHorse', name: '星騎入陣', desc: '調來 3 名騎兵', every: 15 },
      { id: 'roar', name: '混天象陣', desc: '全軍加速 4 秒', every: 9 },
    ],
    weakness: 'ma', weaknessReason: '關勝等將合力破了兀顏光的重甲',
  },
  qiaodaoqing: {
    id: 'qiaodaoqing', name: '喬道清', hp: 360, atk: 15, interval: 1.4, speed: 5, range: 23, gateDmg: 4, armor: 0.1,
    tags: ['boss', 'elite', 'ranged'], mid: true,
    skills: [{ id: 'lasso', name: '幻霧迷途', desc: '使一名好漢迷失 3 秒', every: 8 }],
    weakness: 'jun', weaknessReason: '公孫勝在五龍山破了幻術',
  },
  tianhu: {
    id: 'tianhu', name: '田虎', hp: 1500, atk: 24, interval: 1.2, speed: 6, range: 4, gateDmg: 20, armor: 0.2,
    tags: ['boss', 'elite'],
    skills: [
      { id: 'charge', name: '突圍', desc: '擊退近身好漢並造成雙倍傷害', every: 9 },
      { id: 'reinforce', name: '晉軍護駕', desc: '調來 2 名精兵', every: 16 },
    ],
    weakness: 'jun', weaknessReason: '張清、瓊英裡應外合，設計擒住田虎',
  },
  dubo: {
    id: 'dubo', name: '杜壆', hp: 430, atk: 17, interval: 1.1, speed: 7, range: 4, gateDmg: 4, armor: 0.18,
    tags: ['boss', 'elite', 'cavalry'], mid: true,
    skills: [{ id: 'whipSmash', name: '蛇矛重擊', desc: '對面前的好漢造成 3 倍傷害', every: 9 }],
    weakness: 'ma', weaknessReason: '盧俊義與孫安聯手迎戰杜壆',
  },
  wangqing: {
    id: 'wangqing', name: '王慶', hp: 1320, atk: 21, interval: 1.25, speed: 6, range: 4, gateDmg: 20, armor: 0.18,
    tags: ['boss', 'elite'],
    skills: [
      { id: 'fleet', name: '渡口援船', desc: '調來 1 艘戰船', every: 12 },
      { id: 'whipSmash', name: '困獸一搏', desc: '對面前的好漢造成 3 倍傷害', every: 9 },
    ],
    weakness: 'shui', weaknessReason: '王慶逃到江邊，落入梁山水軍手中',
  },
  fangtianding: {
    id: 'fangtianding', name: '方天定', hp: 360, atk: 16, interval: 1.4, speed: 5, range: 23, gateDmg: 4, armor: 0.12,
    tags: ['boss', 'elite', 'ranged'], mid: true,
    skills: [{ id: 'cuju', name: '城樓飛矢', desc: '優先攻擊後排好漢', every: 7 }],
    weakness: 'shui', weaknessReason: '張順的魂魄引張橫追上方天定',
  },
  fangla: {
    id: 'fangla', name: '方臘', hp: 1460, atk: 23, interval: 1.2, speed: 5, range: 4, gateDmg: 20, armor: 0.22,
    tags: ['boss', 'elite'],
    skills: [
      { id: 'reinforce', name: '洞口伏軍', desc: '調來 2 名精兵', every: 14 },
      { id: 'charge', name: '背水一戰', desc: '擊退近身好漢並造成雙倍傷害', every: 8 },
    ],
    weakness: 'bu', weaknessReason: '魯智深在山中擒住方臘',
  },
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
    tags: ['boss', 'elite', 'cavalry'],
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
  // ── 中頭目（各卷第 3 波） ──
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
    tags: ['boss', 'elite', 'cavalry'], mid: true,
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

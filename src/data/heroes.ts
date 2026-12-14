import { C } from './constants';
import type { FactionId, Hero, Rarity, Skill } from './types';

// 陣營基礎數值（★1、普通稀有度）
const BASE: Record<FactionId, { atk: number; hp: number; interval: number; range: number }> = {
  bu: { atk: 12, hp: 120, interval: 1.0, range: 4 },
  ma: { atk: 9, hp: 200, interval: 1.1, range: 4 },
  shui: { atk: 7, hp: 80, interval: 1.2, range: 35 },
  jun: { atk: 8, hp: 70, interval: 1.2, range: 45 },
};

type Def = [id: string, name: string, faction: FactionId, rarity: Rarity, skillId: string, skillName: string, desc: string, tweak?: Partial<Pick<Hero, 'atk' | 'hp' | 'interval' | 'range'>>];

const DEFS: Def[] = [
  // 步軍
  ['wusong', '武松', 'bu', 'legend', 'drunkFist', '醉拳', '血量越低，攻擊越高（最多 ×2）'],
  ['luzhishen', '魯智深', 'bu', 'legend', 'uproot', '倒拔垂楊柳', '每 6 秒震退前方敵人'],
  ['likui', '李逵', 'bu', 'elite', 'twinAxe', '雙斧', '攻速最快，但血量較低', { interval: 0.6, hp: 90 }],
  ['yangzhi', '楊志', 'bu', 'elite', 'heirloomBlade', '祖傳寶刀', '25% 機率暴擊，傷害 ×2'],
  ['shixiu', '石秀', 'bu', 'common', 'desperado', '拚命三郎', '每擊倒 1 名敵人，本波攻速 +10%（上限 +50%）'],
  ['xiezhen', '解珍', 'bu', 'common', 'twoHeadSnake', '兩頭蛇', '對野獸傷害 +50%'],
  // 馬軍
  ['linchong', '林沖', 'ma', 'legend', 'serpentSpear', '丈八蛇矛', '近戰攻擊距離較長', { range: 9 }],
  ['qinming', '秦明', 'ma', 'elite', 'thunderFire', '霹靂火', '攻擊時對周圍敵人造成 50% 濺射'],
  ['huyanzhuo', '呼延灼', 'ma', 'elite', 'twinWhip', '雙鞭', '每第 3 擊傷害 ×2'],
  ['guansheng', '關勝', 'ma', 'elite', 'dragonBlade', '青龍偃月刀', '每次攻擊同時打到擋住的 2 名敵人'],
  ['suochao', '索超', 'ma', 'common', 'vanguard', '急先鋒', '開戰後前 5 秒攻速 +50%'],
  ['dongping', '董平', 'ma', 'common', 'twinSpear', '雙槍將', '每次攻擊打兩下，每下 60% 傷害'],
  // 水軍
  ['ruanxiaoer', '阮小二', 'shui', 'common', 'earthGod', '立地太歲', '水軍隊友攻擊 +10%'],
  ['ruanxiaowu', '阮小五', 'shui', 'common', 'shortLife', '短命二郎', '命中時 20% 機率暈眩敵人 1 秒'],
  ['ruanxiaoqi', '阮小七', 'shui', 'common', 'livingYama', '活閻羅', '對水師戰船傷害 +50%'],
  ['zhangshun', '張順', 'shui', 'elite', 'whiteStreak', '浪裡白條', '命中使敵人減速 30%（2 秒）'],
  ['lijun', '李俊', 'shui', 'elite', 'riverDragon', '混江龍', '全場敵人移速 −10%'],
  ['zhangheng', '張橫', 'shui', 'common', 'boatFire', '船火兒', '攻擊附帶小範圍水花傷害'],
  // 軍師營
  ['songjiang', '宋江', 'jun', 'legend', 'timelyRain', '及時雨', '每波開戰時寨門回復 1 點，全隊血量 +10%'],
  ['wuyong', '吳用', 'jun', 'legend', 'wiseStar', '智多星', '全隊攻擊 +10%'],
  ['gongsunsheng', '公孫勝', 'jun', 'legend', 'windRain', '呼風喚雨', '每 5 秒施放範圍法術'],
  ['huarong', '花榮', 'jun', 'elite', 'hundredPaces', '百步穿楊', '優先射擊精英與魔王', { range: 60 }],
  ['yanqing', '燕青', 'jun', 'elite', 'repeatingBow', '連珠弩', '攻速快，優先攻擊遠程敵兵', { interval: 0.7, atk: 6 }],
  ['daizong', '戴宗', 'jun', 'common', 'vanguard', '神行太保', '入場前 5 秒攻速 +50%'],
  ['shiqian', '時遷', 'jun', 'common', 'fleaOnDrum', '鼓上蚤', '每波 +6 兩銀子'],
  ['andaoquan', '安道全', 'jun', 'elite', 'divineDoctor', '神醫', '每 4 秒治療血量最低的我方單位（回復 30% 血量）', { atk: 3 }],
];


/** 升到 ★★ 時二選一的典故招式：[id, 名稱, 說明, 套用的效果] */
const ALT: Record<string, [string, string, string, string]> = {
  wusong: ['tigerSlayer', '景陽岡打虎', '對魔王與野獸傷害 +60%', 'tigerSlayer'],
  luzhishen: ['threePunches', '拳打鎮關西', '每第 3 擊傷害 ×3', 'threePunches'],
  likui: ['fourTigers', '沂嶺殺四虎', '對野獸傷害 +50%', 'twoHeadSnake'],
  yangzhi: ['sellBlade', '汴京賣刀', '寶刀吹毛斷髮，每次攻擊同時打到擋住的 2 名敵人', 'dragonBlade'],
  shixiu: ['jumpExecution', '跳樓劫法場', '開戰後前 5 秒攻速 +50%', 'vanguard'],
  xiezhen: ['dengzhouTiger', '登州射虎', '25% 機率暴擊，傷害 ×2', 'heirloomBlade'],
  linchong: ['snowTemple', '風雪山神廟', '血量越低，攻擊越高（最多 ×2）', 'drunkFist'],
  qinming: ['wolfMace', '狼牙棒', '命中時 20% 機率暈眩敵人 1 秒', 'shortLife'],
  huyanzhuo: ['chainedHorses', '連環馬', '馬軍隊友攻擊 +10%', 'auraMa'],
  guansheng: ['guanDescendant', '關公之後', '25% 機率暴擊，傷害 ×2', 'heirloomBlade'],
  suochao: ['goldAxe', '金蘸斧', '攻擊時對周圍敵人造成 50% 濺射', 'thunderFire'],
  dongping: ['braveTwinSpear', '風流雙槍', '每擊倒 1 名敵人，本波攻速 +10%（上限 +50%）', 'desperado'],
  ruanxiaoer: ['stoneVillage', '石碣村漁家', '對水師戰船傷害 +50%', 'livingYama'],
  ruanxiaowu: ['castNet', '撒網', '命中使敵人減速 30%（2 秒）', 'whiteStreak'],
  ruanxiaoqi: ['sinkBoat', '鑿船', '攻擊附帶小範圍水花傷害', 'boatFire'],
  zhangshun: ['drownLikui', '水裡淹李逵', '命中時 20% 機率暈眩敵人 1 秒', 'shortLife'],
  lijun: ['xunyangLord', '潯陽江霸主', '水軍隊友攻擊 +10%', 'earthGod'],
  zhangheng: ['ferryman', '潯陽江擺渡', '對水師戰船傷害 +50%', 'livingYama'],
  songjiang: ['loyaltyHall', '忠義堂', '全隊攻擊 +10%', 'wiseStar'],
  wuyong: ['birthdayGifts', '智取生辰綱', '每波 +6 兩銀子', 'fleaOnDrum'],
  gongsunsheng: ['breakSorcery', '破高廉妖法', '全場敵人移速 −10%', 'riverDragon'],
  huarong: ['shootGeese', '射雁', '25% 機率暴擊，傷害 ×2', 'heirloomBlade'],
  yanqing: ['wrestling', '泰山相撲', '命中時 20% 機率暈眩敵人 1 秒', 'shortLife'],
  daizong: ['express', '千里送信', '每波 +6 兩銀子', 'fleaOnDrum'],
  shiqian: ['stealArmor', '盜甲', '命中使敵人減速 30%（2 秒）', 'whiteStreak'],
  andaoquan: ['miracleHands', '妙手回春', '每波開戰時寨門回復 1 點，全隊血量 +10%', 'timelyRain'],
};

export const HEROES: Hero[] = DEFS.map(([id, name, faction, rarity, skillId, skillName, desc, tweak]) => {
  const b = BASE[faction];
  const m = C.unitTypeMult[rarity];
  return {
    id,
    name,
    faction,
    rarity,
    atk: Math.round((tweak?.atk ?? b.atk) * m),
    hp: Math.round((tweak?.hp ?? b.hp) * m),
    interval: tweak?.interval ?? b.interval,
    range: tweak?.range ?? b.range,
    skill: { id: skillId, name: skillName, desc, mech: skillId },
    alt: altSkill(id),
  };
});

function altSkill(id: string): Skill {
  const a = ALT[id];
  if (!a) throw new Error(`缺少典故招式：${id}`);
  return { id: a[0], name: a[1], desc: a[2], mech: a[3] };
}

export const HERO_BY_ID: Record<string, Hero> = Object.fromEntries(HEROES.map((h) => [h.id, h]));

/** 一開始就在圖鑑裡的好漢＝卷一〈景陽岡打虎〉之前已登場的人（武松是卷一主角，打通後才收進圖鑑）。 */
export const INITIAL_HEROES = [
  'luzhishen', 'yangzhi',
  'linchong', 'suochao',
  'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi',
  'songjiang', 'wuyong', 'gongsunsheng',
];

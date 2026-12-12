import type { SpawnGroup, Volume } from './types';

const g = (enemy: string, count: number, delay = 0, gap = 1.5): SpawnGroup => ({ enemy, count, delay, gap });

/** 這卷拉霸實際會出現的好漢：劇情名單裡「已解鎖」的人，加上主角。 */
export function rosterPool(v: Volume, unlocked: readonly string[]): string[] {
  return v.roster.filter((id) => unlocked.includes(id) || v.leads.includes(id));
}

export const VOLUMES: Volume[] = [
  {
    id: 1, name: '卷一', title: '景陽岡打虎', aliases: ['卷一', '第一卷', '景陽岡打虎', '景陽岡'],
    boss: 'tiger', scale: 14.5, bossScale: 3, background: 'jingyang',
    terrain: 'forest', weather: { sunny: 40, cloudy: 35, rain: 15, snow: 10 },
    // 第 23 回：武松打虎。此時已登場：魯智深、楊志、林沖、索超（第 13 回與楊志比武）、阮氏三雄、晁蓋一夥的吳用、公孫勝，以及在柴進莊上結識武松的宋江
    roster: ['wusong', 'luzhishen', 'yangzhi', 'linchong', 'suochao', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi', 'songjiang', 'wuyong', 'gongsunsheng'],
    leads: ['wusong'],
    // 第 24～46 回陸續上梁山：清風寨的花榮、秦明，潯陽江的李逵、張順、李俊、張橫
    unlocks: ['wusong', 'huarong', 'qinming', 'likui', 'zhangshun', 'lijun', 'zhangheng'],
    waves: [
      // 2026-12-12 老師訂：每卷 10 波，敵軍數量按比例分配。普通波 3～5、精英波 6～8、第 5 波軍團波（審判波）12～14、第 6 波小頭目＋4 兵、第 10 波最終決戰＝主將＋2 副將＋6 兵
      [g('wolf', 3, 0, 2)],
      [g('wolf', 4, 0, 1.8)],
      [g('wolf', 4, 0, 1.6), g('boar', 1, 5)],
      [g('wolf', 4, 0, 1.6), g('boar', 2, 4, 3)],
      [g('wolf', 9, 0, 0.8), g('boar', 4, 3, 1.6)],
      [g('leopard', 1, 2), g('wolf', 4, 0, 1.5)],
      [g('wolf', 3, 0, 1.4), g('boar', 3, 3, 2)],
      [g('wolf', 4, 0, 1.3), g('boar', 3, 2, 2)],
      [g('wolf', 4, 0, 1.2), g('boar', 4, 2, 1.8)],
      [g('wolf', 6, 0, 1.2), g('boar', 2, 3, 2), g('tiger', 1, 6)],
    ],
  },
  {
    id: 2, name: '卷二', title: '三打祝家莊', aliases: ['卷二', '第二卷', '三打祝家莊', '祝家莊'],
    boss: 'zhubiao', scale: 11.5, bossScale: 2.5, background: 'zhujiazhuang',
    terrain: 'village',
    // 第 47～50 回：宋江三打祝家莊。時遷偷雞惹禍、石秀探莊、花榮射燈、解珍解寶入夥
    roster: ['likui', 'shixiu', 'xiezhen', 'linchong', 'qinming', 'zhangshun', 'lijun', 'ruanxiaoqi', 'songjiang', 'wuyong', 'shiqian', 'huarong'],
    leads: ['songjiang', 'shixiu', 'shiqian'],
    unlocks: ['shixiu', 'shiqian', 'xiezhen'],
    waves: [
      // 2026-12-12 老師訂：每卷 10 波，敵軍數量按比例分配。普通波 3～5、精英波 6～8、第 5 波軍團波（審判波）12～14、第 6 波小頭目＋4 兵、第 10 波最終決戰＝主將＋2 副將＋6 兵
      [g('villager', 3, 0, 2)],
      [g('villager', 3, 0, 1.8), g('archer', 1, 4)],
      [g('villager', 3, 0, 1.6), g('archer', 1, 3), g('ambusher', 1, 5)],
      [g('villager', 2, 0, 1.8), g('archer', 2, 3, 2), g('ambusher', 2, 5, 2)],
      [g('villager', 8, 0, 0.8), g('archer', 3, 2, 1.5), g('ambusher', 3, 6, 1.2)],
      [g('husanniang', 1, 2), g('villager', 4, 0, 1.5)],
      [g('villager', 2, 0, 1.5), g('archer', 2, 2, 2), g('ambusher', 2, 5, 1.5)],
      [g('villager', 3, 0, 1.5), g('archer', 2, 2, 2), g('ambusher', 2, 5, 1.5)],
      [g('villager', 3, 0, 1.3), g('archer', 2, 2, 1.8), g('ambusher', 3, 4, 1.5)],
      [g('villager', 4, 0, 1.2), g('archer', 2, 2, 2), g('ambusher', 2, 4, 2), g('zhubiao', 1, 6)],
    ],
  },
  {
    id: 3, name: '卷三', title: '大破連環馬', aliases: ['卷三', '第三卷', '大破連環馬', '連環馬'],
    boss: 'huyan', scale: 5.8, bossScale: 3.5, background: 'plain',
    terrain: 'plain', weather: { sunny: 35, cloudy: 30, rain: 15, snow: 20 },
    // 第 55～58 回：大破連環馬。時遷盜甲取鉤鐮槍；呼延灼敗走青州，又遇二龍山的魯智深、楊志、武松
    roster: ['luzhishen', 'yangzhi', 'wusong', 'linchong', 'qinming', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi', 'songjiang', 'wuyong', 'shiqian', 'huarong'],
    leads: ['shiqian'],
    // 第 58～70 回陸續上梁山：呼延灼、燕青、關勝、安道全、董平
    unlocks: ['huyanzhuo', 'yanqing', 'guansheng', 'andaoquan', 'dongping'],
    waves: [
      // 2026-12-12 老師訂：每卷 10 波，敵軍數量按比例分配。普通波 3～5、精英波 6～8、第 5 波軍團波（審判波）12～14、第 6 波小頭目＋4 兵、第 10 波最終決戰＝主將＋2 副將＋6 兵
      [g('shield', 3, 0, 2.2)],
      [g('shield', 2, 0, 2.2), g('cavalry', 2, 4, 1.2)],
      [g('shield', 2, 0, 2), g('cavalry', 3, 3, 1)],
      [g('shield', 3, 0, 2), g('cavalry', 3, 3, 1)],
      [g('cavalry', 9, 0, 0.6), g('shield', 4, 3, 1.5)],
      [g('hantao', 1, 2), g('cavalry', 4, 0, 1)],
      [g('shield', 2, 0, 1.8), g('cavalry', 4, 3, 0.9)],
      [g('shield', 3, 0, 1.8), g('cavalry', 4, 3, 0.9)],
      [g('shield', 3, 0, 1.6), g('cavalry', 5, 2, 0.8)],
      [g('shield', 6, 0, 1.4), g('cavalry', 2, 3, 1), g('huyan', 1, 6)],
    ],
  },
  {
    id: 4, name: '卷四', title: '高俅征梁山', aliases: ['卷四', '第四卷', '高俅征梁山', '高俅'],
    boss: 'gaoqiu', scale: 4.6, bossScale: 4, background: 'liangshan',
    terrain: 'marsh', weather: { sunny: 30, cloudy: 30, rain: 30, snow: 10 },
    // 第 78～80 回：高俅征梁山。五虎將迎戰，張順鑿船、水軍在梁山泊擒住高俅
    roster: ['wusong', 'luzhishen', 'likui', 'huyanzhuo', 'guansheng', 'dongping', 'zhangshun', 'zhangheng', 'lijun', 'songjiang', 'yanqing', 'andaoquan'],
    leads: ['zhangshun'],
    unlocks: [],
    waves: [
      // 2026-12-12 老師訂：每卷 10 波，敵軍數量按比例分配。普通波 3～5、精英波 6～8、第 5 波軍團波（審判波）12～14、第 6 波小頭目＋4 兵、第 10 波最終決戰＝主將＋2 副將＋6 兵
      [g('shield', 2, 0, 2.5), g('guard', 1, 4)],
      [g('ship', 1, 0), g('guard', 2, 2, 3), g('shield', 1, 5)],
      [g('guard', 2, 0, 2.5), g('shield', 2, 3, 2), g('ship', 1, 5)],
      [g('guard', 2, 0, 2.5), g('cavalry', 3, 3, 1.2), g('ship', 1, 5)],
      [g('cavalry', 6, 0, 0.7), g('shield', 4, 2, 1.4), g('guard', 2, 5, 2), g('ship', 2, 3, 4)],
      [g('liumenglong', 1, 2), g('shield', 2, 0, 2), g('ship', 2, 3, 4)],
      [g('guard', 2, 0, 2), g('cavalry', 2, 3, 1), g('ship', 2, 4, 4)],
      [g('guard', 3, 0, 2), g('cavalry', 2, 3, 1), g('ship', 2, 4, 4)],
      [g('guard', 4, 0, 1.8), g('shield', 2, 3, 2), g('ship', 2, 5, 4)],
      [g('shield', 4, 0, 1.6), g('ship', 2, 2, 4), g('guard', 2, 3, 2), g('gaoqiu', 1, 6)],
    ],
  },
];

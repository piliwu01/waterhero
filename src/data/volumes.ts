import type { SpawnGroup, Volume } from './types';

const g = (enemy: string, count: number, delay = 0, gap = 1.5): SpawnGroup => ({ enemy, count, delay, gap });

const army = (name: string) => ({
  shield: name + '盾兵', archer: name + '弓手', cavalry: name + '騎兵', guard: name + '親軍', ship: name + '戰船',
});

/** 這卷拉霸實際會出現的好漢：劇情名單裡「已解鎖」的人，加上主角。 */
export function rosterPool(v: Volume, unlocked: readonly string[]): string[] {
  return v.roster.filter((id) => unlocked.includes(id) || v.leads.includes(id));
}

// 前兩波建立隊伍，第 3 波中頭目、第 4 波審判、第 5 波精英戰、第 6 波魔王。
export const VOLUMES: Volume[] = [
  {
    id: 1, name: '卷一', title: '景陽岡打虎', aliases: ['卷一', '第一卷', '景陽岡打虎', '景陽岡'],
    boss: 'tiger', scale: 7.6, bossScale: 0.61, background: 'jingyang',
    terrain: 'forest', weather: { sunny: 40, cloudy: 35, rain: 15, snow: 10 },
    // 第 23 回：武松打虎。此時已登場：魯智深、楊志、林沖、索超（第 13 回與楊志比武）、阮氏三雄、晁蓋一夥的吳用、公孫勝，以及在柴進莊上結識武松的宋江
    roster: ['wusong', 'luzhishen', 'yangzhi', 'linchong', 'suochao', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi', 'songjiang', 'wuyong', 'gongsunsheng'],
    leads: ['wusong'],
    // 第 24～46 回陸續上梁山：清風寨的花榮、秦明，潯陽江的李逵、張順、李俊、張橫
    unlocks: ['daizong', 'wusong', 'huarong', 'qinming', 'likui', 'zhangshun', 'lijun', 'zhangheng'],
    waves: [
      [g('wolf', 2, 0, 3.5)],
      [g('wolf', 3, 0, 2.5)],
      [g('wolf', 3, 0, 1.6), g('leopard', 1, 4)],
      [g('wolf', 7, 0, 0.9), g('boar', 3, 3, 1.8)],
      [g('wolf', 3, 0, 1.6), g('boar', 2, 3, 2)],
      [g('wolf', 4, 0, 1.3), g('boar', 2, 3, 2), g('tiger', 1, 6)],
    ],
  },
  {
    id: 2, name: '卷二', title: '三打祝家莊', aliases: ['卷二', '第二卷', '三打祝家莊', '祝家莊'],
    boss: 'zhubiao', scale: 6.8, bossScale: 0.62, background: 'zhujiazhuang',
    terrain: 'village',
    // 第 47～50 回：宋江三打祝家莊。時遷偷雞惹禍、石秀探莊、花榮射燈、解珍解寶入夥
    roster: ['likui', 'shixiu', 'xiezhen', 'linchong', 'qinming', 'zhangshun', 'lijun', 'daizong', 'songjiang', 'wuyong', 'shiqian', 'huarong'],
    leads: ['songjiang', 'shixiu', 'shiqian'],
    unlocks: ['shixiu', 'shiqian', 'xiezhen'],
    waves: [
      [g('villager', 2, 0, 3.5)],
      [g('villager', 2, 0, 2.5), g('archer', 1, 5)],
      [g('villager', 2, 0, 1.7), g('archer', 1, 2.8), g('husanniang', 1, 4)],
      [g('villager', 6, 0, 0.9), g('archer', 3, 2, 1.5), g('ambusher', 2, 6, 1.4)],
      [g('villager', 2, 0, 1.8), g('archer', 2, 2.5, 2), g('ambusher', 1, 5)],
      [g('villager', 3, 0, 1.3), g('archer', 2, 2, 2), g('ambusher', 1, 5), g('zhubiao', 1, 6)],
    ],
  },
  {
    id: 3, name: '卷三', title: '大破連環馬', aliases: ['卷三', '第三卷', '大破連環馬', '連環馬'],
    boss: 'huyan', scale: 3.3, bossScale: 0.83, background: 'plain',
    terrain: 'plain', weather: { sunny: 35, cloudy: 30, rain: 15, snow: 20 },
    // 第 55～58 回：大破連環馬。時遷盜甲取鉤鐮槍；呼延灼敗走青州，又遇二龍山的魯智深、楊志、武松
    roster: ['luzhishen', 'yangzhi', 'wusong', 'linchong', 'qinming', 'ruanxiaoer', 'ruanxiaowu', 'ruanxiaoqi', 'songjiang', 'wuyong', 'shiqian', 'huarong'],
    leads: ['shiqian'],
    // 第 58～70 回陸續上梁山：呼延灼、燕青、關勝、安道全、董平
    unlocks: ['huyanzhuo', 'yanqing', 'guansheng', 'andaoquan', 'dongping'],
    waves: [
      [g('shield', 2, 0, 3.5)],
      [g('shield', 2, 0, 2.5), g('cavalry', 1, 5)],
      [g('shield', 1), g('cavalry', 2, 1.7, 1.5), g('hantao', 1, 4)],
      [g('cavalry', 7, 0, 0.85), g('shield', 3, 2.5, 1.6)],
      [g('shield', 2, 0, 1.8), g('cavalry', 4, 2.5, 1.2)],
      [g('shield', 3, 0, 1.4), g('cavalry', 3, 2.5, 1.2), g('huyan', 1, 6)],
    ],
  },
  {
    id: 4, name: '卷四', title: '高俅征梁山', aliases: ['卷四', '第四卷', '高俅征梁山', '高俅'],
    boss: 'gaoqiu', scale: 2.4, bossScale: 1.07, background: 'liangshan',
    terrain: 'marsh', weather: { sunny: 30, cloudy: 30, rain: 30, snow: 10 },
    // 第 78～80 回：高俅征梁山。五虎將迎戰，張順鑿船、水軍在梁山泊擒住高俅
    roster: ['wusong', 'luzhishen', 'likui', 'huyanzhuo', 'guansheng', 'dongping', 'zhangshun', 'zhangheng', 'lijun', 'songjiang', 'yanqing', 'andaoquan'],
    leads: ['zhangshun'],
    unlocks: [],
    waves: [
      [g('shield', 2, 0, 3.5)],
      [g('ship', 1), g('guard', 1, 2.5), g('shield', 1, 5)],
      [g('shield', 2, 0, 1.8), g('ship', 1, 3), g('liumenglong', 1, 4.5)],
      [g('cavalry', 4, 0, 0.9), g('shield', 4, 2, 1.4), g('guard', 2, 5, 2), g('ship', 1, 3)],
      [g('guard', 2, 0, 2), g('cavalry', 2, 2.5, 1.5), g('ship', 2, 3.5, 2.8)],
      [g('shield', 3, 0, 1.5), g('ship', 2, 2, 3), g('guard', 1, 4), g('gaoqiu', 1, 6)],
    ],
  },
  {
    id: 5, name: '卷五', title: '奉詔破大遼', aliases: ['卷五', '第五卷', '奉詔破大遼', '征遼', '混天象陣'],
    boss: 'wuyanguang', scale: 3.35, bossScale: 1.22, background: 'plain',
    troopNames: army('遼軍'),
    terrain: 'plain', weather: { sunny: 20, cloudy: 40, rain: 5, snow: 35 },
    roster: ['songjiang', 'wuyong', 'huarong', 'huyanzhuo', 'guansheng', 'qinming', 'linchong', 'likui', 'luzhishen', 'lijun', 'zhangshun', 'ruanxiaoer'],
    leads: ['huyanzhuo', 'guansheng'], unlocks: [],
    waves: [
      [g('archer', 2, 0, 3.5)],
      [g('cavalry', 2, 0, 2.5), g('archer', 1, 4)],
      [g('cavalry', 2, 0, 2), g('shield', 1, 3), g('yanshou', 1, 5)],
      [g('cavalry', 5, 0, 1.3), g('archer', 3, 1, 2), g('shield', 2, 3, 3)],
      [g('shield', 2, 0, 2), g('cavalry', 2, 2, 2), g('guard', 2, 4, 2)],
      [g('cavalry', 3, 0, 2), g('archer', 2, 1, 3), g('guard', 1, 6), g('wuyanguang', 1, 7)],
    ],
  },
  {
    id: 6, name: '卷六', title: '河北征田虎', aliases: ['卷六', '第六卷', '河北征田虎', '征田虎', '田虎'],
    boss: 'tianhu', scale: 2.35, bossScale: 0.8, background: 'jingyang',
    troopNames: army('晉軍'),
    terrain: 'forest', weather: { sunny: 25, cloudy: 35, rain: 30, snow: 10 },
    roster: ['songjiang', 'wuyong', 'gongsunsheng', 'huarong', 'guansheng', 'suochao', 'yangzhi', 'likui', 'luzhishen', 'lijun', 'zhangheng', 'ruanxiaowu'],
    leads: ['gongsunsheng', 'lijun'], unlocks: [],
    waves: [
      [g('shield', 2, 0, 3.5)],
      [g('archer', 2, 0, 2.5), g('guard', 1, 4)],
      [g('shield', 2, 0, 2), g('archer', 1, 3), g('qiaodaoqing', 1, 5)],
      [g('archer', 4, 0, 1.8), g('shield', 4, 1, 1.6), g('cavalry', 3, 3, 1.5)],
      [g('ship', 2, 0, 2.5), g('guard', 2, 2, 2), g('shield', 1, 5)],
      [g('guard', 2, 0, 2), g('shield', 2, 1, 3), g('cavalry', 2, 4, 2), g('tianhu', 1, 7)],
    ],
  },
  {
    id: 7, name: '卷七', title: '淮西擒王慶', aliases: ['卷七', '第七卷', '淮西擒王慶', '征王慶', '王慶'],
    boss: 'wangqing', scale: 2.05, bossScale: 0.84, background: 'liangshan',
    troopNames: army('楚軍'),
    terrain: 'marsh', weather: { sunny: 20, cloudy: 35, rain: 45, snow: 0 },
    roster: ['songjiang', 'wuyong', 'yanqing', 'gongsunsheng', 'linchong', 'qinming', 'dongping', 'shixiu', 'lijun', 'zhangshun', 'ruanxiaoqi', 'zhangheng'],
    leads: ['lijun', 'yanqing'], unlocks: [],
    waves: [
      [g('cavalry', 2, 0, 3.5)],
      [g('ship', 1), g('shield', 2, 2, 2)],
      [g('guard', 1), g('cavalry', 2, 1, 2), g('dubo', 1, 5)],
      [g('shield', 4, 0, 1.7), g('cavalry', 4, 1, 1.7), g('archer', 2, 3, 2)],
      [g('guard', 2, 0, 2), g('ship', 2, 2, 2), g('archer', 2, 4, 2)],
      [g('ship', 2, 0, 3), g('cavalry', 2, 1, 3), g('guard', 2, 3, 2), g('wangqing', 1, 7)],
    ],
  },
  {
    id: 8, name: '卷八', title: '江南征方臘', aliases: ['卷八', '第八卷', '江南征方臘', '征方臘', '方臘'],
    boss: 'fangla', scale: 2.6, bossScale: 1.07, background: 'zhujiazhuang',
    troopNames: army('南軍'),
    terrain: 'village', weather: { sunny: 35, cloudy: 30, rain: 35, snow: 0 },
    roster: ['songjiang', 'wuyong', 'yanqing', 'huarong', 'wusong', 'luzhishen', 'likui', 'huyanzhuo', 'guansheng', 'lijun', 'ruanxiaoqi', 'daizong'],
    leads: ['luzhishen', 'wusong'], unlocks: [],
    waves: [
      [g('shield', 2, 0, 3.5)],
      [g('ship', 1), g('archer', 2, 1.5, 2)],
      [g('guard', 1), g('archer', 2, 1, 2), g('fangtianding', 1, 5)],
      [g('shield', 4, 0, 1.5), g('archer', 4, 1, 1.6), g('guard', 3, 3, 1.6)],
      [g('cavalry', 2, 0, 2), g('guard', 2, 2, 2), g('archer', 2, 3, 2)],
      [g('guard', 3, 0, 2), g('shield', 2, 1, 3), g('archer', 1, 6), g('fangla', 1, 7)],
    ],
  },
];

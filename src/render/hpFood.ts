/** 立繪是狗的角色。新增武將或敵兵時，畫成狗的要加進來。 */
export const DOGS: ReadonlySet<string> = new Set([
  // 武將
  'andaoquan', 'daizong', 'guansheng', 'huarong', 'huyanzhuo', 'lijun', 'likui', 'luzhishen',
  'qinming', 'ruanxiaoqi', 'songjiang', 'suochao', 'xiezhen', 'zhangheng',
  // 敵兵（山狼同屬犬科）
  'wolf', 'villager', 'shield', 'cavalry', 'guard',
]);

/** 血條圖案看物種，不分敵我：貓是魚乾、狗是雞腿。倉鼠小兵沿用魚乾，野豬沿用雞腿。 */
export const hpFood = (id: string): 'fish' | 'leg' => DOGS.has(id) || id === 'boar' ? 'leg' : 'fish';

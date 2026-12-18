import type { SceneId } from '../data/ultimateScenes';
import type { Captain } from './captain';
import type { Battle,HeroUnit } from './battle';

export const paths = {
  frost:['寒冰','主目標緩速 1.5 秒，每 3 擊凍結 0.6 秒','#80eaff'],
  blaze:['烈焰','點燃主目標，每 0.6 秒燒灼一次，共 3 次','#ff8658'],
  storm:['雷霆','雷電跳向另外 2 名敵人，各受 28% 攻擊傷害','#e6abff'],
} as const;
export type Path=keyof typeof paths;
export type Progress={trials?:Record<string,number>; seals?:number[]; banner?:number};
export const guardians=['','白虎山神','赤焰獅王','玄甲戰神','怒海龍王','朔風狼王','紫霄天師','幽冥槍王','日蝕明王'];
export const guardianArt=['','tiger','zhubiao','huyan','gaoqiu','wuyanguang','qiaodaoqing','dubo','fangla'];
export const hues=[0,165,315,175,200,110,280,230,15];
const titles={
  wusong:'伏虎武神',luzhishen:'伏魔羅漢',likui:'修羅旋風',yangzhi:'青鋒刀聖',shixiu:'破陣孤狼',xiezhen:'獵山神叉',
  linchong:'風雪槍神',qinming:'霹靂火將',huyanzhuo:'雙鞭雷騎',guansheng:'青龍武聖',suochao:'開山神斧',dongping:'雙龍飛將',
  ruanxiaoer:'鎮海太歲',ruanxiaowu:'踏浪蛟王',ruanxiaoqi:'碧水閻羅',zhangshun:'白浪龍君',lijun:'滄海龍帥',zhangheng:'赤焰船王',
  songjiang:'天魁星主',wuyong:'七星智聖',gongsunsheng:'九天雷尊',huarong:'天弓神將',yanqing:'流星神弩',daizong:'神行太保',shiqian:'無影飛星',andaoquan:'杏林仙師',
} satisfies Record<SceneId,string>;
const powers={
  rage:'半血以下普攻傷害提高 45%',guard:'受到的攻擊減傷 18%',chase:'擊殺後立刻追擊另一人，造成 80% 攻擊傷害',
  frost:'每 3 擊凍結目標 1 秒，寒冰流派延長至 1.6 秒',storm:'每 3 擊引雷，另擊 2 人各 65%',rain:'每 4 擊放箭，另擊 4 人各 40%',
  heal:'每 4 擊為傷勢最重的友軍回復 10% 體力',haste:'攻擊速度提高 16%',fire:'每 3 擊點燃敵人，灼燒 3 次',
};
const kinds={
  wusong:'rage',luzhishen:'guard',likui:'chase',yangzhi:'haste',shixiu:'chase',xiezhen:'rage',
  linchong:'frost',qinming:'fire',huyanzhuo:'storm',guansheng:'chase',suochao:'rage',dongping:'haste',
  ruanxiaoer:'guard',ruanxiaowu:'frost',ruanxiaoqi:'chase',zhangshun:'frost',lijun:'storm',zhangheng:'fire',
  songjiang:'heal',wuyong:'storm',gongsunsheng:'storm',huarong:'rain',yanqing:'rain',daizong:'haste',shiqian:'haste',andaoquan:'heal',
} as const satisfies Record<SceneId,keyof typeof powers>;
// 同系好漢擅長的對手各異，搭配原招式與流派自由選將。
const targets={
  wusong:'beast',luzhishen:'boss',likui:'shield',yangzhi:'elite',shixiu:'ranged',xiezhen:'elite',
  linchong:'cavalry',qinming:'shield',huyanzhuo:'cavalry',guansheng:'boss',suochao:'shield',dongping:'cavalry',
  ruanxiaoer:'ship',ruanxiaowu:'ship',ruanxiaoqi:'ship',zhangshun:'ranged',lijun:'ship',zhangheng:'ranged',
  songjiang:'elite',wuyong:'ranged',gongsunsheng:'boss',huarong:'boss',yanqing:'ranged',daizong:'beast',shiqian:'ranged',andaoquan:'boss',
} as const satisfies Record<SceneId,string>;
const targetNames={beast:'野獸',elite:'精英',ranged:'遠程兵',boss:'頭目',shield:'盾兵',ship:'戰船',cavalry:'騎兵'};
export const spirits=Object.fromEntries((Object.keys(titles) as SceneId[]).map((id,i)=>{
  const power=kinds[id];
  return [id,{title:titles[id],power,target:targets[id],desc:powers[power]+'，對'+targetNames[targets[id]]+'的攻擊再增傷 12%',hue:(i*137+36)%360,index:i,
    task:['整備答對至少 4 題','守住並存活','整備全對'][i%3],goal:[3,4,2][i%3]}];
})) as Record<string,{title:string;power:keyof typeof powers;target:keyof typeof targetNames;desc:string;hue:number;index:number;task:string;goal:number}>;
export function awakened(c:Progress|undefined,id:string){
  return !!spirits[id] && (c?.trials?.[id]??0)>=spirits[id].goal;
}
export function train(c:Captain,b:Battle,correct:number) {
  const news:string[]=[];
  for(const id of new Set(c.sworn)){
    const s=spirits[id],u=b.heroes.find(h=>h.heroId===id && h!==b.guest);
    if(!u || !s || awakened(c,id) || ![correct>=4,!b.wiped&&u.alive,correct===5][s.index%3])continue;
    const trials=c.trials??={};
    trials[id]=(trials[id]??0)+1;
    news.push(s.title+(awakened(c,id)?'・覺醒！':' '+trials[id]+'/'+s.goal));
  }
  return news.join('　');
}
export function styleOf(h:HeroUnit){
  return h.heroId && h.star>=3 ? h.path : undefined;
}
export function hiddenReady(won:boolean,correct:number,total:number){
  return won && total>0 && correct*10>=total*9;
}

import { starOf } from './roster';
import { HERO_BY_ID } from '../data/heroes';
import type { SaveData } from '../save/save';

export const looks = {
  champion: ['擂臺霸主','saturate(2) hue-rotate(318deg) drop-shadow(0 0 5px #ff672d)'],
  scholar: ['文曲星','hue-rotate(100deg) brightness(1.3) drop-shadow(0 0 5px #77eaff)'],
  plain: ['原色','none'],
  rare: ['異色','hue-rotate(145deg) saturate(1.7) drop-shadow(0 0 3px #68ffea)'],
  heaven: ['天罡覺醒','sepia(.8) saturate(3) brightness(1.2) drop-shadow(0 0 5px #ffcb54)'],
  drunk: ['醉武松','sepia(.6) saturate(3) hue-rotate(315deg) drop-shadow(0 0 4px #ff744b)'],
  monk: ['花和尚覺醒','hue-rotate(245deg) saturate(2) drop-shadow(0 0 5px #eab4ff)'],
} as const;
export type Look = keyof typeof looks;
export interface Collection {
  owned: Record<string,Look[]>;
  wearing: Record<string,Look>;
  gear: string[];
  banner: boolean;
}
export function collection(save: SaveData): Collection {
  return save.collection ??= {owned:{},wearing:{},gear:[],banner:false};
}
export function rollLook(n:number): Look {
  return n < .95 ? 'plain' : n < .995 ? 'rare' : 'heaven';
}
export function discover(c:Collection,id:string,look:Look) {
  if (look === 'plain') return false;
  const list = c.owned[id] ??= [];
  if (list.includes(look)) return false;
  list.push(look);
  c.wearing[id] = look;
  return true;
}

type Effect = 'rage'|'pierce'|'shock'|'pursuit'|'repeat'|'strategy'|'force'|'swift'|'guard'|'boss'|'recover';
export const gear: Record<string,[string,Effect]> = {
  wusong:['雪花鑌鐵戒刀','rage'],linchong:['丈八蛇矛','pierce'],luzhishen:['水磨禪杖','shock'],
  likui:['板斧','pursuit'],huarong:['寶雕弓','repeat'],wuyong:['軍師書卷','strategy'],
  yangzhi:['楊家寶刀','force'],shixiu:['拼命護腕','pursuit'],xiezhen:['雙尾獵囊','boss'],
  qinming:['霹靂火印','shock'],huyanzhuo:['連環馬鎧','guard'],guansheng:['青龍戰袍','boss'],
  suochao:['急先鋒令','swift'],dongping:['雙槍將印','repeat'],ruanxiaoer:['石碣村藤甲','guard'],
  ruanxiaowu:['赤鯉玉佩','rage'],ruanxiaoqi:['閻羅令','pursuit'],zhangshun:['浪裏白條帶','swift'],
  lijun:['混江龍旗','force'],zhangheng:['船火符','force'],songjiang:['及時雨錦囊','recover'],
  daizong:['神行甲馬','swift'],
  gongsunsheng:['松紋道符','strategy'],yanqing:['浪子護指','swift'],shiqian:['飛簷靴','swift'],andaoquan:['神醫藥囊','strategy'],
};
export const effects:Record<Effect,string> = {
  rage:'體力越低，攻擊越強，最多 +25%',pierce:'貫穿同排後方 1 人，造成 50% 傷害',
  shock:'震盪附近其他敵軍，造成 20% 傷害',pursuit:'每擊倒 1 人攻速 +8%，最多 +32%',
  repeat:'25% 機率追加一次 60% 傷害',strategy:'全隊定時招式冷卻縮短 20%',
  force:'攻擊 +10%',swift:'攻速 +12%',guard:'受傷減少 12%',boss:'對頭目傷害 +20%',recover:'每次普攻回復自身 2% 體力',
};
export function acquire(c:Collection,id:string,copies:number,roll?:number) {
  const news:string[] = [];
  if (roll !== undefined) {
    const look = rollLook(roll);
    if (discover(c,id,look)) news.push(HERO_BY_ID[id].name+'・'+looks[look][0]);
  }
  if (starOf(copies) >= 2 && !c.gear.includes(id)) {
    c.gear.push(id);
    news.push(HERO_BY_ID[id].name+' 裝備「'+gear[id][0]+'」');
  }
  return news;
}

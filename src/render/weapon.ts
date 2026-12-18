import type { EnemyUnit, HeroUnit } from '../core/battle';
import type { Weapon } from '../ui/sfx';

// 依原著兵器分類，決定命中時的打擊聲。沒列到的武將依攻擊距離判斷：近戰當刀、遠程當箭。
const HERO_WEAPON: Record<string, Weapon> = {
  wusong: 'blunt', luzhishen: 'blunt', qinming: 'blunt', huyanzhuo: 'blunt', // 醉拳、禪杖、狼牙棒、雙鞭
  linchong: 'spear', dongping: 'spear', xiezhen: 'spear', // 丈八蛇矛、雙槍、鋼叉
  yangzhi: 'blade', likui: 'blade', guansheng: 'blade', suochao: 'blade', shixiu: 'blade', // 寶刀、雙斧、偃月刀、金蘸斧、朴刀
  gongsunsheng: 'magic', wuyong: 'magic', songjiang: 'magic', andaoquan: 'magic', // 法術、羽扇、仁義、醫術
};

/** 我方單位的兵器：武將看原著，小兵看兵種轉職與陣營。 */
export function heroWeapon(h: Pick<HeroUnit, 'heroId' | 'faction' | 'range' | 'soldierJob'>): Weapon {
  if (h.heroId && HERO_WEAPON[h.heroId]) return HERO_WEAPON[h.heroId];
  if (h.soldierJob === 'spear' || h.soldierJob === 'lancer') return 'spear';
  if (h.range >= 10) return 'arrow';
  return h.faction === 'ma' ? 'spear' : 'blade';
}

/** 敵兵的兵器：野獸用爪牙，遠程用箭，其餘當刀槍。 */
export function enemyWeapon(e: Pick<EnemyUnit, 'def'>): Weapon {
  const tags = e.def.tags;
  if (tags.includes('beast')) return 'claw';
  if (tags.includes('ranged')) return 'arrow';
  if (tags.includes('cavalry')) return 'spear';
  return 'blade';
}

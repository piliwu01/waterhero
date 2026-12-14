import type { FactionId } from './types';

export const SOLDIER_JOBS = {
  shield: { faction: 'bu', name: '牌手', icon: '🛡', detail: '每波前 3 次受擊減傷 35%。' },
  spear: { faction: 'bu', name: '槍手', icon: '🔱', detail: '可在同列友軍身後出手，對騎兵傷害 +35%。' },
  lancer: { faction: 'ma', name: '槍騎手', icon: '⚑', detail: '每波第一擊傷害 +50%，平原上提高到 +80%。' },
  horseArcher: { faction: 'ma', name: '騎射手', icon: '🏹', detail: '改用中距離射擊，換列速度 +45%。' },
  cutter: { faction: 'shui', name: '走舸水兵', icon: '⛵', detail: '在水泊時換列速度 +65%。' },
  warship: { faction: 'shui', name: '鬥艦水兵', icon: '⚓', detail: '在水泊時，攻擊令目標減速 1.5 秒。' },
  archer: { faction: 'jun', name: '弓箭手', icon: '🏹', detail: '縮短普攻間隔，擅長對付成群小兵。' },
  crossbow: { faction: 'jun', name: '神臂弩手', icon: '➶', detail: '普攻較慢、單發傷害較高，並忽略目標一半護甲。' },
} as const satisfies Record<string, { faction: FactionId; name: string; icon: string; detail: string }>;

export type SoldierJob = keyof typeof SOLDIER_JOBS;
export const SOLDIER_JOB_IDS = Object.keys(SOLDIER_JOBS) as SoldierJob[];

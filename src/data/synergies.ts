import { C } from './constants';
import type { FactionId } from './types';

/** 陣營羈絆：名稱與說明（數值在 constants.synergy）。 */
export const SYNERGIES: Record<FactionId, { name: string; desc: (v: number) => string }> = {
  bu: { name: '同袍', desc: (v) => `步軍單位受到傷害 −${Math.round(v * 100)}%` },
  ma: { name: '鐵騎', desc: (v) => `馬軍單位攻擊 +${Math.round(v * 100)}%` },
  shui: { name: '浪裡', desc: (v) => `水軍單位攻速 +${Math.round(v * 100)}%` },
  jun: { name: '運籌', desc: (v) => `全軍攻擊 +${Math.round(v * 100)}%` },
};

/** 不同武將數 → 羈絆階段（0＝未啟動）。 */
export function synergyTier(count: number): number {
  return C.synergy.thresholds.filter((t) => count >= t).length;
}

export function synergyValue(faction: FactionId, count: number): number {
  const tier = synergyTier(count);
  return tier ? C.synergy.values[faction][tier - 1] : 0;
}

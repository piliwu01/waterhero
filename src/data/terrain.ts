import type { FactionId } from './types';

/**
 * 地形與天氣：每卷有固定地形，每波開打前依該卷機率決定天氣。
 * 兩者的效果相加後套用到戰鬥（數字是加成比例，+0.2＝+20%）。
 */
export interface FieldMods {
  /** 各陣營攻擊加成（武將與小兵都算） */
  atk?: Partial<Record<FactionId, number>>;
  /** 各陣營移動速度加成 */
  speed?: Partial<Record<FactionId, number>>;
  /** 各陣營受到傷害增減（負數＝受傷減少） */
  taken?: Partial<Record<FactionId, number>>;
  /** 遠程單位（射程 ≥ 10）射程增減 */
  range?: number;
  /** 遠程單位攻擊增減 */
  rangedAtk?: number;
  /** 敵兵移速增減 */
  enemySpeed?: number;
  /** 火攻（雷火、船火的濺射）傷害倍率增減 */
  fire?: number;
}

export type TerrainId = 'forest' | 'village' | 'plain' | 'marsh';
export type WeatherId = 'sunny' | 'cloudy' | 'rain' | 'snow';

export interface Terrain {
  id: TerrainId;
  name: string;
  /** 一句話說明（教學用：為什麼這種地形對誰有利） */
  story: string;
  mods: FieldMods;
}

export interface Weather {
  id: WeatherId;
  name: string;
  story: string;
  mods: FieldMods;
}

export const TERRAIN: Record<TerrainId, Terrain> = {
  forest: {
    id: 'forest', name: '山林', story: '山路崎嶇、林木茂密：步軍穿林近戰有利，騎兵跑不開，箭矢常被樹木擋住。',
    mods: { atk: { bu: 0.2, ma: -0.15 }, speed: { ma: -0.25 }, range: -0.15 },
  },
  village: {
    id: 'village', name: '村莊', story: '祝家莊盤陀路曲折難認：巷戰靠步軍，騎兵施展不開，軍師營探路設伏最有用。',
    mods: { atk: { bu: 0.15, ma: -0.15, jun: 0.15 }, speed: { ma: -0.15 } },
  },
  plain: {
    id: 'plain', name: '平原', story: '一望無際的平地：騎兵衝鋒最快最猛，弓弩視野開闊，步軍與水軍無險可守。',
    mods: { atk: { ma: 0.25, bu: -0.1, shui: -0.15 }, speed: { ma: 0.2 }, range: 0.1 },
  },
  marsh: {
    id: 'marsh', name: '水泊', story: '八百里梁山泊蘆葦連天：水軍如魚得水，騎兵陷在泥沼裡，步軍行動也慢。',
    mods: { atk: { shui: 0.25, ma: -0.25 }, speed: { shui: 0.2, ma: -0.3, bu: -0.1 } },
  },
};

export const WEATHER: Record<WeatherId, Weather> = {
  sunny: { id: 'sunny', name: '晴', story: '天朗氣清，視野好：遠程單位攻擊 +10%。', mods: { rangedAtk: 0.1 } },
  cloudy: { id: 'cloudy', name: '陰', story: '烏雲蔽日，風平浪靜：雙方都沒有特別影響。', mods: {} },
  rain: {
    id: 'rain', name: '雨', story: '大雨滂沱：弓弦受潮射程 −20%，道路泥濘敵兵移速 −10%，火攻減半；水軍攻擊 +15%。',
    mods: { range: -0.2, enemySpeed: -0.1, fire: -0.5, atk: { shui: 0.15 } },
  },
  snow: {
    id: 'snow', name: '雪', story: '風雪交加：雙方移速 −20%，騎兵馬蹄打滑攻擊 −15%；步軍披甲耐寒，受到傷害 −10%。',
    mods: { speed: { bu: -0.2, ma: -0.2, shui: -0.2, jun: -0.2 }, enemySpeed: -0.2, atk: { ma: -0.15 }, taken: { bu: -0.1 } },
  },
};

export const WEATHER_IDS: WeatherId[] = ['sunny', 'cloudy', 'rain', 'snow'];

/** 預設天氣機率（各卷可以覆寫）。 */
export const DEFAULT_WEATHER: Record<WeatherId, number> = { sunny: 40, cloudy: 30, rain: 20, snow: 10 };

/** 地形＋天氣合併成一組效果。 */
export function combineMods(...list: FieldMods[]): Required<FieldMods> {
  const out: Required<FieldMods> = { atk: {}, speed: {}, taken: {}, range: 0, rangedAtk: 0, enemySpeed: 0, fire: 0 };
  for (const m of list) {
    for (const k of ['atk', 'speed', 'taken'] as const) for (const [f, v] of Object.entries(m[k] ?? {})) out[k][f as FactionId] = (out[k][f as FactionId] ?? 0) + v;
    out.range += m.range ?? 0;
    out.rangedAtk += m.rangedAtk ?? 0;
    out.enemySpeed += m.enemySpeed ?? 0;
    out.fire += m.fire ?? 0;
  }
  return out;
}

/** 效果的短說明，例如「步軍攻+20%、騎兵速−25%」，給介面列出優劣勢。 */
export function describeMods(m: FieldMods, names: Record<FactionId, string>): { good: string[]; bad: string[] } {
  const good: string[] = [], bad: string[] = [];
  const pct = (v: number) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
  const put = (label: string, v: number, goodWhenPositive = true) => { if (v) ((v > 0) === goodWhenPositive ? good : bad).push(`${label}${pct(v)}`); };
  const fs = Object.keys(names) as FactionId[];
  for (const f of fs) {
    put(`${names[f]}攻`, m.atk?.[f] ?? 0);
    put(`${names[f]}速`, m.speed?.[f] ?? 0);
    put(`${names[f]}受傷`, m.taken?.[f] ?? 0, false);
  }
  put('遠程射程', m.range ?? 0);
  put('遠程攻', m.rangedAtk ?? 0);
  put('敵兵移速', m.enemySpeed ?? 0, false);
  put('火攻', m.fire ?? 0);
  return { good, bad };
}

export type FactionId = 'bu' | 'ma' | 'shui' | 'jun';
export type Rarity = 'common' | 'elite' | 'legend';
export type Difficulty = '易' | '中' | '難';

export interface Faction {
  id: FactionId;
  name: string;
  troop: string; // 兵符召喚的小兵名稱
  short: string; // 兵符上的字
  role: string;
  color: string;
}

export interface Hero {
  id: string;
  name: string;
  faction: FactionId;
  rarity: Rarity;
  atk: number;
  hp: number;
  interval: number; // 攻擊間隔（秒）
  range: number; // 攻擊距離（戰場單位）
  skill: Skill;
  /** 升到 ★★ 時可改學的典故招式 */
  alt: Skill;
}

/** 武將招式。mech＝戰鬥程式實際套用的效果（典故招式多半沿用既有效果）。 */
export interface Skill {
  id: string;
  name: string;
  desc: string;
  mech: string;
}

export type EnemyTag = 'beast' | 'ranged' | 'ship' | 'elite' | 'ambush' | 'shield' | 'boss' | 'cavalry';

export interface Enemy {
  id: string;
  name: string;
  hp: number;
  atk: number;
  interval: number;
  speed: number; // 每秒移動的戰場單位
  range: number;
  gateDmg: number;
  armor: number; // 受到傷害減免比例 0～1
  tags: EnemyTag[];
}

export interface Boss extends Enemy {
  skills: { id: string; name: string; desc: string; every: number }[];
  weakness: FactionId;
  weaknessReason: string;
  /** 中頭目：血條顯示「頭目」，弱點加成不算在他身上 */
  mid?: boolean;
}

export interface SpawnGroup {
  enemy: string;
  count: number;
  delay: number; // 第一隻出現的秒數
  gap: number; // 每隻間隔秒數
}

export interface Volume {
  endless?:boolean;
  /** 每週軍情：第幾週、沿用哪一卷的敵軍，以及本週規則。 */
  week?: number;
  base?: number;
  twist?: import('../core/weekly').Twist;
  id: number;
  name: string; // 卷一
  title: string; // 景陽岡打虎
  aliases: string[]; // 題庫「單元」可對應的名稱
  boss: string;
  /** 招安後的各地敵軍，共用兵種數值與圖像。 */
  troopNames?: Record<string, string>;
  scale: number; // 敵兵數值倍率
  /** 魔王、中頭目的數值倍率（2026-12-12 起魔王也跟著放大，最後一波才是決戰） */
  bossScale?: number;
  waves: SpawnGroup[][];
  /** 打通這卷後加入圖鑑的好漢＝這段劇情之後上梁山的人 */
  unlocks: string[];
  /** 這卷拉霸的劇情名單（最多 12 人，只放到這一回為止已登場、和這段故事有關的好漢） */
  roster: string[];
  /** 這卷的主角：不用解鎖，直接出現在拉霸 */
  leads: string[];
  background: string;
  /** 地形（決定各軍種優劣） */
  terrain: import('./terrain').TerrainId;
  /** 天氣機率（省略就用預設） */
  weather?: Partial<Record<import('./terrain').WeatherId, number>>;
}

export interface Book {
  id: string;
  name: string;
  desc: string;
  price: number;
}

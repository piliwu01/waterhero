import type { Faction, FactionId } from './types';

export const FACTIONS: Record<FactionId, Faction> = {
  bu: { id: 'bu', name: '步軍', troop: '步兵', short: '步', role: '近戰高傷害', color: '#c0392b' },
  ma: { id: 'ma', name: '馬軍', troop: '騎兵', short: '騎', role: '耐打、跑得快', color: '#d68910' },
  shui: { id: 'shui', name: '水軍', troop: '水兵', short: '水', role: '中距離、減速控場', color: '#2471a3' },
  jun: { id: 'jun', name: '軍師營', troop: '弓弩手', short: '弓', role: '遠程、輔助、經濟', color: '#7d3c98' },
};

export const FACTION_IDS: FactionId[] = ['bu', 'ma', 'shui', 'jun'];

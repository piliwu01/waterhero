import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { battleTrack, gameTrack, TRACKS } from '../src/ui/music';
import { VOLUMES } from '../src/data/volumes';

const base = { phase: 'quiz' as const, volume: 1, endless: false, boss: false, judgment: false, bounty: false, finale: false };

it('26 首配樂都有音檔', () => {
  expect(TRACKS).toHaveLength(26);
  for (const t of TRACKS) expect(existsSync(`public/assets/music/${t}.mp3`), t).toBe(true);
});

it('每一卷有自己的戰鬥曲，審判波與魔王另外換曲', () => {
  for (const v of VOLUMES) expect(TRACKS).toContain(battleTrack({ ...base, volume: v.id }));
  expect(battleTrack({ ...base, volume: 3 })).toBe('battle-3');
  expect(battleTrack({ ...base, judgment: true })).toBe('judgment');
  expect(battleTrack({ ...base, boss: true })).toBe('boss');
  expect(battleTrack({ ...base, volume: 8, boss: true, finale: true })).toBe('boss-final');
  expect(battleTrack({ ...base, endless: true })).toBe('endless');
  expect(battleTrack({ ...base, endless: true, boss: true })).toBe('boss');
});

it('關卡各階段換成對應的配樂', () => {
  expect(gameTrack({ ...base, bounty: true })).toBe('story-tense');
  expect(gameTrack(base)).toBe('quiz');
  expect(gameTrack({ ...base, settled: 'win' })).toBe('win');
  expect(gameTrack({ ...base, settled: 'lose' })).toBe('lose');
  expect(gameTrack({ ...base, phase: 'prep' })).toBe('prep');
  expect(gameTrack({ ...base, phase: 'won' })).toBe('clear');
  expect(gameTrack({ ...base, phase: 'won', finale: true })).toBe('ending');
  expect(gameTrack({ ...base, phase: 'lost' })).toBe('lose');
});

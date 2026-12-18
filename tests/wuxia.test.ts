import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { BOSSES, ENEMIES } from '../src/data/enemies';
import { HEROES } from '../src/data/heroes';
import { SCENES } from '../src/data/ultimateScenes';
import { SOLDIER_JOB_IDS } from '../src/data/soldierJobs';
import { bases, enemyVoices, friendlyVoice, heroVoices, hostileVoice, soldierVoices, textures } from '../src/data/voices';

describe('武俠音效', () => {
  it('好漢及絕技逐人對應，沒有共用完全相同的配置', () => {
    const ids = HEROES.map(h => h.id).sort();
    expect(Object.keys(heroVoices).sort()).toEqual(ids);
    expect(Object.keys(SCENES).sort()).toEqual(ids);
    const voices = HEROES.map(h => friendlyVoice(h.id, undefined, 'blade', h.faction));
    expect(new Set(voices.map(v => JSON.stringify(v))).size).toBe(ids.length);
    expect(friendlyVoice('wusong', undefined, 'blunt', 'bu').base).toBe('fist');
    expect(friendlyVoice('luzhishen', undefined, 'blunt', 'bu').base).toBe('staff');
  });

  it('涵蓋全部敵兵、頭目及轉職小兵', () => {
    expect(Object.keys(enemyVoices).sort()).toEqual(Object.keys({...ENEMIES, ...BOSSES}).sort());
    for (const id of Object.keys(enemyVoices)) expect(hostileVoice(id, 'blade')).toBe(enemyVoices[id]);
    for (const job of SOLDIER_JOB_IDS) expect(friendlyVoice(null, job, 'blade', 'bu')).toBe(soldierVoices[job]);
    expect(friendlyVoice(null, undefined, 'arrow', 'shui').accent).toBe('water');
    expect(hostileVoice('unknown', 'spear').base).toBe('spear');
  });

  it('每格音效長 0.8 秒，出招和命中都有訊號', () => {
    const wav = readFileSync('public/assets/wuxia/strikes-v1.wav');
    const size = 24000 * .8 * 2;
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.length).toBe(44 + size * (bases.length*6 + Object.keys(textures).length));
    for (let i=0; i<47; i++) {
      const start = 44 + size*i;
      const data = wav.subarray(start, start+size);
      const audible = (from:number, to:number) => {
        for (let j=from; j<to; j+=2) if (Math.abs(data.readInt16LE(j))>100) return true;
        return false;
      };
      if (i<42) expect(audible(0,8880), '出招 '+i).toBe(true);
      expect(audible(8880,size), '音效 '+i).toBe(true);
    }
  });
});

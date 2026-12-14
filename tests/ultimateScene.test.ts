import { expect,it,vi } from 'vitest';
import { existsSync } from 'node:fs';
import { HEROES } from '../src/data/heroes';
import { SCENES } from '../src/data/ultimateScenes';
import { ULTIMATES } from '../src/data/ultimates';
import { UltimateShow } from '../src/render/ultimateScene';
import { playSignature } from '../src/ui/sfx';

vi.mock('../src/ui/portrait',()=>({loadImage:vi.fn(),heroArt:vi.fn(),enemyArt:vi.fn()}));
vi.mock('../src/ui/sfx',()=>({playSignature:vi.fn()}));

it('每位好漢皆有立繪、絕技、不同台詞與音型',()=>{
  const ids=HEROES.map(h=>h.id).sort();
  expect(Object.keys(SCENES).sort()).toEqual(ids);
  expect(Object.keys(ULTIMATES).sort()).toEqual(ids);
  for(const id of ids)expect(existsSync('public/assets/heroes/attack/'+id+'.png')).toBe(true);
  const scenes=Object.values(SCENES);
  expect(new Set(scenes.map(s=>s[0])).size).toBe(ids.length);
  expect(new Set(scenes.map(s=>s[3].join())).size).toBe(ids.length);
});

it.each([true,false])('多人連發逐一播放，暫停時保留進度，減少動態效果 %s',calm=>{
  vi.clearAllMocks();
  const show=new UltimateShow(calm);
  show.enqueue('unknown');
  expect(show.active).toBe(false);
  for(const id of ['wusong','daizong','linchong'])show.enqueue(id);
  show.advance(3000,true);
  expect(show.playing).toBe(false);
  show.advance(16,false);
  expect(show.id).toBe('wusong');
  show.advance(600,false);
  show.advance(3000,true);
  expect(show.id).toBe('wusong');
  show.advance(600,false);
  expect(show.id).toBe('daizong');
  show.advance(1200,false);
  expect(show.id).toBe('linchong');
  show.advance(1500,false);
  expect(show.active).toBe(false);
  expect(playSignature).toHaveBeenCalledTimes(3);
});

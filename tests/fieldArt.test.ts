import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {fieldArt,fieldPath} from '../src/render/fieldArt';
import {SKILL_FX,skillFxPath} from '../src/render/skillFx';
import {HEROES} from '../src/data/heroes';
it('戰場圖集與轉職徽章完整',()=>{
  for(const key of fieldArt)
    expect(readFileSync('public/'+fieldPath(key)).toString('ascii',8,12)).toBe('WEBP');
});
it('武將招式及典故招式均有註冊特效和圖檔',()=>{
  for(const hero of HEROES)for(const s of [hero.skill,hero.alt])expect(SKILL_FX[s.id]).toBeTruthy();
  for(const id of Object.keys(SKILL_FX))
    expect(readFileSync('public/'+skillFxPath(id)).toString('ascii',1,4)).toBe('PNG');
});

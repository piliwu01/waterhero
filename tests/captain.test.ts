import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {captainArt,captainLayers} from '../src/render/captain';
import {bond,charges,createCaptain,dyes,hats,rankOf,rally,settleCaptain,swear} from '../src/core/captain';
import type {Battle} from '../src/core/battle';
import {secrets,encounters} from '../src/data/companions';
import {HEROES} from '../src/data/heroes';
import {VOLUMES} from '../src/data/volumes';
import {MemoryStorage,loadSave,writeSave,freshSave} from '../src/save/save';

describe('梁山第 109 席',()=>{
  it('舊存檔的六個造型在四階晉升後都有對應立繪與頭像',()=>{
    const assets=new Set<string>();
    for(const [coat,id] of ['tabby','white','black','shiba','dog','corgi'].entries()){
      for(const [tier,merit] of [0,15,50,120].entries()){
        for(const face of [true,false]){
          const url=captainArt({...createCaptain('',coat),merit},face);
          const file='assets/captains/'+id+'-'+tier+(face?'-face':'')+'.webp';
          expect(url.endsWith(file)).toBe(true);
          expect(readFileSync('public/'+file).toString('ascii',8,12)).toBe('WEBP');
          assets.add(url);
        }
      }
    }
    expect(assets.size).toBe(48);
  });
  it('六種角色四階的每款衣色與頭飾都有圖層，舊角色維持原圖',()=>{
    const old=createCaptain('',0);
    expect(captainLayers(old)).toBeNull();
    expect(captainLayers({...old,dye:'不存在',hat:'不存在'})).toBeNull();
    for(let coat=0;coat<6;coat++)for(const merit of [0,15,50,120])for(const hat of hats){
      const l=captainLayers({...createCaptain('',coat),merit,dye:dyes[0].id,hat:hat.id})!;
      for(const url of [l.base,l.cloth!,l.head!]){
        expect(readFileSync('public/'+url.slice(url.indexOf('assets/'))).toString('ascii',8,12)).toBe('WEBP');
      }
    }
  });
  it('造型隨帳號存檔，晉升後保留',()=>{
    const s=new MemoryStorage(),data=freshSave();
    data.captains={a:{...createCaptain('山風',2),dye:'blue',hat:'flower'}};
    settleCaptain(data.captains.a,5,[]);
    writeSave(s,data);
    expect(loadSave(s).data.captains?.a).toMatchObject({dye:'blue',hat:'flower',merit:5});
  });
  it('每卷各有兩組對話，每位好漢有私語',()=>{
    for(const v of VOLUMES)expect(encounters[v.id]).toHaveLength(5);
    for(const h of HEROES)expect(secrets[h.id]).toBeTruthy();
  });
  it('舊存檔與帳號分開保存',()=>{
    const s=new MemoryStorage(),data=freshSave();
    data.cleared=[1,2];
    writeSave(s,data);
    const old=loadSave(s).data;
    old.captains={a:createCaptain(' 山風 ',2),b:createCaptain('',5)};
    old.captains.a.memories[1]=2;
    writeSave(s,old);
    const saved=loadSave(s).data;
    expect(saved.cleared).toEqual([1,2]);
    expect(saved.captains?.a.name).toBe('山風');
    expect(saved.captains?.b.memories).toEqual({});
  });
  it('引路人與出戰武將不重複，無正解不給情義，結義不可重複',()=>{
    const c=createCaptain('',0);
    const go=(n:number)=>settleCaptain(c,n,['wusong'],'wusong');
    go(0);expect(bond(c,'wusong')).toBe(0);
    go(5);go(1);expect(c.ties.wusong).toBe(3);
    expect(bond(c,'wusong')).toBe(1);
    expect(swear(c,'wusong')).toBe(false);
    go(5);go(1);expect(bond(c,'wusong')).toBe(2);
    go(5);go(5);go(5);
    expect(bond(c,'wusong')).toBe(3);
    expect(swear(c,'wusong')).toBe(true);
    expect(swear(c,'wusong')).toBe(false);
    go(5);expect(c.ties.wusong).toBe(12);
    expect(bond(c,'wusong')).toBe(4);
  });
  it('晉升各級',()=>{
    const c=createCaptain('',0);
    expect([0,14,15,49,50,119,120,150].map(n=>rankOf({...c,merit:n}))).toEqual([0,0,1,1,2,2,3,3]);
  });
  it('護陣保留原有盾兵次數，不加員額，結義多人不疊加',()=>{
    expect([0,1,2,3,4,5].map(charges)).toEqual([0,0,0,1,1,2]);
    const c=createCaptain('',4);
    c.sworn=['linchong','wusong'];
    const b={heroes:[{heroId:'linchong'},{heroId:'wusong'},{heroId:null,guardHits:3}]} as Battle;
    expect(rally(c,b,2)).toEqual([]);
    expect(rally(c,b,5)).toHaveLength(2);
    expect(b.heroes.map(h=>h.guardHits)).toEqual([4,4,6]);
  });
});

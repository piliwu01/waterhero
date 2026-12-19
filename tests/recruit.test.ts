import {describe,it,expect} from 'vitest';
import {album,newAlbum,drawCards,chooseSP,earnAnswer,earnReview,exchange,milestone,solveTale,tiers,rates} from '../src/core/recruit';
import {createCaptain} from '../src/core/captain';
import {freshSave,MemoryStorage,writeSave,loadSave} from '../src/save/save';
import {tales} from '../src/data/tales';
import {HEROES} from '../src/data/heroes';
import {existsSync} from 'node:fs';

describe('聚義招賢',()=>{
  it('舊存檔按帳號獨立建立，重開可接續抽數，自選及收藏',()=>{
    const storage=new MemoryStorage(),s=freshSave();
    const a=album(s,'甲');
    expect(a.tickets).toBe(10);
    drawCards(a,10,()=>0);
    expect(a.tickets).toBe(0);
    expect(drawCards(a,1)).toEqual([]);
    expect(album(s,'乙')).toEqual(newAlbum());
    expect(writeSave(storage,s)).toBe(true);
    const saved=loadSave(storage).data;
    expect(album(saved,'甲')).toEqual(a);
    expect(saved.unlocked).toEqual(freshSave().unlocked);
    expect(saved.merit).toBe(0);
  });
  it('基礎機率邊界與 26 位武將、130 款卡面完整',()=>{
    expect(rates.reduce((n,x)=>n+x)).toBe(100);
    expect(HEROES.length).toBe(26);
    HEROES.forEach(({id},i)=>{
      const a=newAlbum();
      for(const [j,r] of [0,.5,.8,.95,.99].entries()){
        const values=[r,(i+.5)/26,0];
        expect(drawCards(a,1,()=>values.shift()!)[0]).toMatchObject({id,tier:tiers[j],repeat:false});
      }
      for(const path of ['heroes/'+id+'.png','heroes/face/'+id+'.png','heroes/attack/'+id+'.png','awakened/idle/'+id+'.webp','awakened/attack/'+id+'.webp'])
        expect(existsSync('public/assets/'+path)).toBe(true);
    });
  });
  it('連續低階抽卡觸發 10、30 保底，跨批次共享，自選不花令也不影響保底',()=>{
    const a=newAlbum();a.tickets=60;
    for(let i=1;i<=9;i++)drawCards(a,1,()=>0);
    const ten=drawCards(a,10,()=>0);
    expect(ten[0].guarantee).toBe('SSR');
    for(let i=20;i<=60;i++){
      const card=drawCards(a,1,()=>0)[0];
      expect(card.tier).toBe(i%30===0?'UR':i%10===0?'SSR':'R');
    }
    expect(a.choices).toBe(1);
    expect(a.tickets).toBe(0);
    expect(chooseSP(a,'unknown')).toBe(false);
    expect(chooseSP(a,'linchong')).toBe(true);
    expect(chooseSP(a,'wusong')).toBe(false);
    expect(a.cards.linchong).toEqual(['SP']);
    expect([a.total,a.sinceSSR,a.sinceUR]).toEqual([60,0,0]);
  });
  it('提前抽中高階卡會重置對應計數，保底不降低自然抽中的卡階',()=>{
    const a=newAlbum();
    a.sinceSSR=9;a.sinceUR=28;
    drawCards(a,1,()=>.85);
    expect([a.sinceSSR,a.sinceUR]).toEqual([0,29]);
    expect(drawCards(a,1,()=>.999)[0].tier).toBe('SP');
    expect([a.sinceSSR,a.sinceUR]).toEqual([0,0]);
  });
  it('重複卡變信物，全套後轉萬用；兌換不越過結義與覺醒',()=>{
    const a=newAlbum(),c=createCaptain('寨主',0);
    const [one,two]=drawCards(a,10,()=>0);
    expect(two.tokens).toBe(1);
    const id=one.id;
    a.cards[id]=[...tiers];a.tickets=1;
    expect(drawCards(a,1,()=>0)[0].wild).toBe(true);
    a.tokens[id]=4;
    expect(exchange(a,c,id,'tie')).toBe(true);
    expect([a.tokens[id],a.wild,c.ties[id]]).toEqual([0,0,1]);
    expect(exchange(a,c,id,'heaven')).toBe(false);
    a.wild=20;c.ties[id]=12;
    expect(exchange(a,c,id,'tie')).toBe(false);
    expect(c.sworn).toEqual([]);
    expect(exchange(a,c,id,'rare')).toBe(true);
    expect(exchange(a,c,id,'rare')).toBe(false);
    expect(a.equipped[id]).toBe('rare');
    expect(a.wild).toBe(10);
  });
  it('名場面不重複，首次答對才獎勵，集滿後改發萬用信物',()=>{
    const a=newAlbum();a.tickets=35;
    expect(solveTale(a,tales[0].id,tales[0].answer)).toBe(false);
    for(let i=0;i<3;i++)drawCards(a,10,()=>0);
    expect(new Set(a.tales).size).toBe(6);
    for(const t of tales){
      expect(t.options[t.answer]).toBeTruthy();
      expect(solveTale(a,t.id,(t.answer+1)%3)).toBe(false);
      expect(solveTale(a,t.id,t.answer)).toBe(true);
      expect(solveTale(a,t.id,t.answer)).toBe(false);
    }
    expect(a.tickets).toBe(11);
    for(let i=0;i<5;i++)drawCards(a,1,()=>0);
    expect(a.wild).toBe(1);
  });
  it('答題可同時得滿分與累積獎勵，首通、SSS、討伐及訂正不重複發放',()=>{
    const a=newAlbum();
    for(let i=0;i<9;i++)earnAnswer(a,false);
    expect(earnAnswer(a,true)).toBe(2);
    for(let i=0;i<5;i++)earnReview(a,String(i));
    expect(earnReview(a,'0')).toBe(0);
    expect(a.corrections).toBe(0);
    for(const key of ['clear','sss','raid'] as const){
      expect(milestone(a,key,1)).toBeGreaterThan(0);
      expect(milestone(a,key,1)).toBe(0);
    }
    expect(a.tickets).toBe(23);
  });
});

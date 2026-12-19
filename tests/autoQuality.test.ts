import { expect, it } from 'vitest';
import { AutoQuality } from '../src/render/autoQuality';

function feed(q:AutoQuality,ms:number,frames:number) {
  let changes=0;
  for(let i=0;i<frames;i++)if(q.sample(ms))changes++;
  return changes;
}
it('正常戰鬥、零星掉幀與單次特寫不會降級',()=>{
  const q=new AutoQuality();
  for(let i=0;i<10;i++){
    feed(q,34,30);
    q.sample(350);
  }
  feed(q,60,24);
  feed(q,34,60);
  expect(q.level).toBe(0);
  expect(q.ratio(3)).toBe(2);
});
it('持續低幀率循序降級，流暢後才逐級恢復',()=>{
  const q=new AutoQuality();
  expect(feed(q,50,52)).toBe(1);
  expect(q.ratio(2)).toBe(1.5);
  expect(q.particles).toBe(.6);
  expect(feed(q,50,52)).toBe(1);
  expect(q.ratio(2)).toBe(1);
  expect(q.particles).toBe(.3);
  expect(feed(q,50,100)).toBe(0);
  expect(feed(q,40,300)).toBe(0);
  expect(feed(q,34,210)).toBe(0);
  expect(feed(q,34,30)).toBe(1);
  expect(feed(q,34,260)).toBe(1);
  expect(q.level).toBe(0);
});
it('暫停、旋轉與切回分頁後重新觀察，不會跨過中斷累計慢幀',()=>{
  const q=new AutoQuality();
  for(const gap of [0,NaN,800,60000]){
    feed(q,50,48);
    q.sample(gap);
  }
  feed(q,50,48);
  expect(q.level).toBe(0);
  feed(q,50,4);
  q.reset();
  expect(q.level).toBe(1);
  expect(q.ratio(1)).toBe(1);
});
it('升級後立即卡頓會延長下一次升級等待，低解析度裝置不升採樣',()=>{
  const q=new AutoQuality();
  feed(q,50,52);
  feed(q,34,260);
  expect(q.level).toBe(0);
  feed(q,50,52);
  expect(q.level).toBe(1);
  feed(q,34,300);
  expect(q.level).toBe(1);
  expect(q.ratio(.9)).toBe(.9);
  feed(q,34,200);
  expect(q.level).toBe(0);
});

it('裝置初始畫質只決定一套圖集，流暢度可繼續升降',()=>{
  const device=(cores:number,memory?:number,touch=0)=>AutoQuality.forDevice({
    hardwareConcurrency:cores,deviceMemory:memory,maxTouchPoints:touch
  });
  expect(device(8,8).level).toBe(0);
  expect(device(4,8).level).toBe(1);
  expect(device(8,4).level).toBe(1);
  expect(device(8,undefined,5).level).toBe(1);
  expect(device(2,8).level).toBe(2);
  const weak=device(8,2);
  expect(weak.level).toBe(2);
  feed(weak,34,270);
  expect(weak.level).toBe(1);
  expect(weak.initial).toBe(2);
});

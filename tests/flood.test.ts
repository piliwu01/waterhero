import {it,expect} from 'vitest';
import {floodPhase} from '../src/render/flood';
import {readFileSync} from 'node:fs';

it('洪水由左向右推進，退潮時泡沫比水色晚消散',()=>{
  const start=floodPhase(0,8,false);
  expect(start.front).toBe(0);
  expect(start.water).toBe(0);
  expect(floodPhase(.5,7.5,false).front).toBeGreaterThan(.5);
  const full=floodPhase(1,7,false);
  expect(full.front).toBeGreaterThan(1);
  const tail=floodPhase(7.3,.7,false);
  expect(tail.top).toBeGreaterThan(full.top);
  expect(tail.foam).toBeGreaterThan(tail.water);
  expect(floodPhase(8,0,false)).toMatchObject({water:0,foam:0});
});

it('減少動態時保留靜態水面',()=>{
  expect(floodPhase(.1,7.9,true)).toEqual(floodPhase(7.8,.2,true));
  expect(floodPhase(2,6,true).water).toBe(1);
});

it('戰場水流、白沫、寶箱素材總計小於 12 KiB',()=>{
  const images=['current','foam','chest'].map(id=>readFileSync('public/assets/fx/field/'+id+'.webp'));
  for(const image of images)expect(image.toString('ascii',8,12)).toBe('WEBP');
  expect(images.reduce((n,img)=>n+img.length,0)).toBeLessThan(12*1024);
});

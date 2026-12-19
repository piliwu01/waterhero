import { describe,expect,it,vi } from 'vitest';
import { readFileSync,existsSync } from 'node:fs';
import { HEROES } from '../src/data/heroes';
import { pixelRows } from '../src/render/pixelRows';
import { PixelCombat,sheets,signatures } from '../src/render/pixelCombat';

vi.mock('../src/ui/portrait',()=>({loadImage:()=>({})}));
function canvas(){
  const drawImage=vi.fn();
  const ctx={save(){},restore(){},translate(){},scale(){},rotate(){},drawImage,globalAlpha:1} as unknown as CanvasRenderingContext2D;
  return {ctx,drawImage};
}
describe('武將戰鬥原畫與逐格特效',()=>{
  it('全員有專屬命中效果與三種圖像',()=>{
    expect(Object.keys(signatures).sort()).toEqual(HEROES.map(h=>h.id).sort());
    expect(new Set(Object.values(signatures)).size).toBe(26);
    for(const {id} of HEROES)for(const pose of ['idle','attack','face']){
      expect(existsSync('public/assets/awakened/'+pose+'/'+id+'.webp')).toBe(true);
    }
  });
  it.each(sheets)('每格 $cell 像素的所有特效都在圖集內，彼此不重疊',async sheet=>{
    const {atlas,cell}=sheet;
    const fx=new PixelCombat(sheet);
    const image=readFileSync('public/'+atlas);
    const {width:w,height:h}=await (await import('sharp')).default(image).metadata();
    expect([w,h]).toEqual([cell*24,cell*24]);
    const {ctx,drawImage}=canvas();
    for(const key of pixelRows)for(let i=0;i<12;i++)fx.paint(ctx,key,0,0,90,i/11);
    const cells=new Set<string>();
    for(const [,x,y,cw,ch] of drawImage.mock.calls){
      expect(x+cw).toBeLessThanOrEqual(w);
      expect(y+ch).toBeLessThanOrEqual(h);
      cells.add(x+','+y);
    }
    expect(cells.size).toBe(pixelRows.length*12);
  });
  it('混戰的特效受到上限約束，到期立即移除',()=>{
    const fx=new PixelCombat(),{ctx,drawImage}=canvas();
    fx.limit=8;
    for(let i=0;i<100;i++)fx.add('spawn/poof',20,20,50,100,300);
    fx.draw(ctx,50);expect(drawImage).not.toHaveBeenCalled();
    fx.draw(ctx,150);expect(drawImage).toHaveBeenCalledTimes(8);
    fx.draw(ctx,400);expect(drawImage).toHaveBeenCalledTimes(8);
  });
  it('減少動態模式只播放短促命中提示',()=>{
    const fx=new PixelCombat(),{ctx,drawImage}=canvas();
    fx.reduced=true;
    fx.hit(undefined,'claw',0,0,80,0,true,false);
    fx.draw(ctx,50);fx.draw(ctx,145);
    expect(drawImage).toHaveBeenCalledTimes(1);
  });
});

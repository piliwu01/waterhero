import {expect,it,vi} from 'vitest';
import {loadImage} from '../src/ui/portrait';
import {UltimateShow,warmScene} from '../src/render/ultimateScene';
import {HEROES} from '../src/data/heroes';

vi.mock('../src/ui/portrait',async importOriginal=>({
  ...await importOriginal<typeof import('../src/ui/portrait')>(),
  loadImage:vi.fn(()=>null)
}));
vi.mock('../src/ui/sfx',()=>({playSignature:vi.fn()}));

it('覺醒與一般武將預載及排入絕技時只請求當前造型',()=>{
  for(const evolved of [true,false]){
    const show=new UltimateShow(false);
    for(const {id} of HEROES){
      vi.mocked(loadImage).mockClear();
      warmScene(id,evolved);
      show.enqueue(id,evolved);
      const paths=vi.mocked(loadImage).mock.calls.map(([path])=>path)
        .filter(path=>/^assets\/(heroes|awakened)\//.test(path));
      const expected=evolved
        ? ['assets/awakened/idle/'+id+'.webp','assets/awakened/attack/'+id+'.webp']
        : ['assets/heroes/'+id+'.png','assets/heroes/attack/'+id+'.png'];
      expect(paths).toEqual([...expected,...expected]);
    }
  }
});

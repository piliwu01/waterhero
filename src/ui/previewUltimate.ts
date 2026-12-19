import type { Look } from '../core/collection';
import { SCENES,type SceneId } from '../data/ultimateScenes';
import { ULTIMATES } from '../data/ultimates';
import { HERO_BY_ID } from '../data/heroes';
import { drawScene,warmScene } from '../render/ultimateScene';
import { h } from './dom';
import { stopBank } from './wuxia';
import { playSignature, warmStrikes } from './sfx';

export function previewUltimate(heroId:string,look?:Look,evolved=false){
  const id=heroId as SceneId;
  const [quote,,motif,notes]=SCENES[id];
  const title=HERO_BY_ID[id].name+' ・ '+ULTIMATES[id].name;
  const canvas=h('canvas',{width:1200,height:630,'aria-label':title+'　'+quote});
  const ctx=canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled=false;
  const dialog=h('dialog',{class:'ultimate-preview','aria-label':title},
    canvas,h('footer',null,h('button',{class:'btn',onclick:play},'再看一次'),
    h('button',{class:'btn primary',onclick:()=>dialog.close()},'關閉')));
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  warmScene(id,evolved);
  let raf=0;
  let generation=0;
  async function play(){
    const token=++generation;
    stopBank();
    await Promise.race([warmStrikes(),new Promise(resolve=>setTimeout(resolve,350))]);
    if(!dialog.open || token!==generation)return;
    cancelAnimationFrame(raf);
    const start=performance.now();
    playSignature(notes,motif,id,1700);
    function draw(now:number){
      if(!dialog.open)return;
      const t=Math.max(0,(now-start)/1700);
      ctx.fillStyle='#201d2b';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      drawScene(ctx,canvas.width,canvas.height,id,Math.min(.79,t),calm,look,1,evolved);
      if(t<1)raf=requestAnimationFrame(draw);
    }
    raf=requestAnimationFrame(draw);
  }
  dialog.onclose=()=>{stopBank();cancelAnimationFrame(raf);dialog.remove()};
  document.body.append(dialog);
  dialog.showModal();
  play();
}

import type { BellResult } from '../core/emergency';
import type { Run } from '../core/run';
import { C } from '../data/constants';
import { heroArt } from './portrait';
import { HERO_BY_ID } from '../data/heroes';
import { h,icon,asset } from './dom';
import './cinema.css';

/** 同一張戰場畫布切換版面。只退出由這場戰鬥開啟的瀏覽器全螢幕。 */
export class Cinema {
  private ownsScreen=false;
  private readonly toggle=h('button',{class:'cinema-toggle',onclick:()=>this.set(!this.active)});
  private readonly status=h('div',{class:'cinema-status'});
  private readonly report=h('div',{class:'bell-report',role:'status',hidden:true});
  private readonly pair=h('div',{class:'pair-cut',role:'status',hidden:true});
  private pairTimer=0;
  private pending?:BellResult;
  private hideTimer=0;
  private readonly price=h('small');
  private readonly label=h('strong');
  private readonly bell=h('button',{class:'cinema-bell'},icon('bell'),this.label,this.price);
  private readonly events=new AbortController();
  get active(){return this.game.classList.contains('cinema')}

  constructor(private game:HTMLElement,private run:Run,private resize:()=>void){
    const options={signal:this.events.signal};
    document.addEventListener('fullscreenchange',()=>{
      if(this.ownsScreen&&!document.fullscreenElement){
        this.ownsScreen=false;
        this.set(false);
      }
    },options);
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&this.active&&!document.fullscreenElement&&!document.querySelector('dialog[open],.modal-back'))this.set(false);
    },options);
  }
  mount(box:HTMLElement,spin:()=>void){
    this.bell.onclick=spin;
    box.querySelector('.field-tools')!.append(this.toggle);
    this.pending=undefined;
    this.report.hidden=true;
    box.append(this.status,this.bell,this.report,this.pair);
    this.refresh();
    this.syncToggle();
  }
  announce(result:BellResult){
    this.report.hidden=true;
    this.report.getAnimations().forEach(a=>a.cancel());
    this.pending=result;
  }
  refresh(showingUlt=false){
    const r=this.run,b=r.battle;
    if(!b)return;
    this.game.classList.toggle('showing-ult',showingUlt);
    if(!showingUlt && !b.done && b.combo && !b.duel && !b.challenge && !this.pending && this.report.hidden && r.collected) {
      const c=b.combo;
      b.combo=undefined;
      const [a,d]=c.pair.map(id=>h('img',{src:asset(heroArt(id)),alt:HERO_BY_ID[id].name}));
      this.pair.replaceChildren(a,h('div',null,h('small',null,c.pair.map(id=>HERO_BY_ID[id].name).join(' × ')),
        h('strong',null,c.name),h('span',null,c.effect)),d);
      this.pair.hidden=false;
      clearTimeout(this.pairTimer);
      this.pairTimer=window.setTimeout(()=>this.pair.hidden=true,1900);
    }
    if(b.done || b.challenge || this.pending)this.pair.hidden=true;
    if(b.done){
      this.pending=undefined;
      if(!this.report.hidden)this.report.hidden=true;
    }else if(!showingUlt&&this.pending&&!b.duel&&!b.challenge&&!r.needsMerge&&!r.pendingBranch.length){
      const {title,detail,promotions,arrivals}=this.pending;
      this.pending=undefined;
      this.report.replaceChildren(h('strong',null,title),h('span',null,detail));
      this.report.dataset.kind=promotions.length?'star':arrivals.length?'army':'goods';
      this.report.hidden=false;
      clearTimeout(this.hideTimer);
      this.hideTimer=window.setTimeout(()=>this.report.hidden=true,2600);
    }
    const time=Math.max(0,Math.ceil(C.battle.maxSeconds-b.time));
    const clock=Math.floor(time/60)+':'+String(time%60).padStart(2,'0');
    const line='第 '+(r.wave+1)+' 波　城防 '+Math.max(0,b.gateHp)+'　'+clock;
    if(this.status.textContent!==line)this.status.textContent=line;
    const label=!r.collected?'敲鐘中…':!r.emergencyLeft?'本波已用完':'緊急敲鐘 ×'+r.emergencyLeft;
    const price=r.emergencyLeft?'現有 '+r.silver+' 兩 · 需 '+r.emergencyCost+' 兩':'剩餘 '+r.silver+' 兩';
    if(this.label.textContent!==label)this.label.textContent=label;
    if(this.price.textContent!==price)this.price.textContent=price;
    if(this.bell.disabled===r.canEmergencySpin)this.bell.disabled=!r.canEmergencySpin;
  }
  private syncToggle(){
    this.toggle.textContent=this.active?'縮小':'全螢幕';
    this.toggle.setAttribute('aria-label',this.active?'縮小戰場':'全螢幕戰鬥');
  }
  set(on:boolean){
    if(on===this.active)return;
    this.game.classList.toggle('cinema',on);
    this.syncToggle();
    if(on){
      const root=document.documentElement;
      if(!document.fullscreenElement&&document.fullscreenEnabled&&root.requestFullscreen){
        // 部分平板不支援原生全螢幕，仍會保留滿版戰場。
        void root.requestFullscreen().then(()=>{
          this.ownsScreen=true;
          if(!this.active)this.release();
        }).catch(()=>{});
      }
    }else this.release();
    this.resize();
  }
  private release(){
    if(this.ownsScreen&&document.fullscreenElement===document.documentElement){
      void document.exitFullscreen().catch(()=>{});
    }
    this.ownsScreen=false;
  }
  destroy(){
    clearTimeout(this.hideTimer);
    clearTimeout(this.pairTimer);
    this.events.abort();
    this.game.classList.remove('cinema','showing-ult');
    this.release();
  }
}

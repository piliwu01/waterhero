import { asset } from './dom';
import { bases, heroVoices, textures, type Accent, type Voice } from '../data/voices';
import type { Motif, SceneId } from '../data/ultimateScenes';

const SLOT=.8, CONTACT=.185;
let bank:AudioBuffer|undefined, loading:Promise<void>|undefined;
let bus:GainNode|undefined, retryAfter=0;
const live=new Set<AudioBufferSourceNode>();
const variants=new Map<Voice,number>();
const last=new Map<string,number>();

// 共用一個單聲道音檔。下載慢或解碼失敗時，戰鬥照常進行，沿用原版合成聲。
export function loadBank(a:AudioContext) {
  if(bank || performance.now()<retryAfter) return;
  return loading ??= (async()=>{
    const response=await fetch(asset('assets/wuxia/strikes-v1.wav'));
    if(!response.ok) throw Error('音效下載失敗');
    const buffer=await a.decodeAudioData(await response.arrayBuffer());
    if(Math.abs(buffer.duration-47*SLOT)>.01) throw Error('音效長度不符');
    const output=a.createGain(), limiter=a.createDynamicsCompressor();
    output.gain.value=.73;
    limiter.threshold.value=-11;
    limiter.knee.value=8;
    limiter.ratio.value=7;
    limiter.attack.value=.002;
    limiter.release.value=.13;
    output.connect(limiter).connect(a.destination);
    bus=output;
    bank=buffer;
  })().catch(()=>{retryAfter=performance.now()+15000}).finally(()=>{loading=undefined});
}

export function stopBank() {
  for(const source of live) source.stop();
  live.clear();
  last.clear();
}

function sample(a:AudioContext, slot:number, at:number, rate:number, volume:number, offset=0, end=SLOT) {
  if(!bank || !bus || live.size>=36) return;
  const s=a.createBufferSource(), g=a.createGain();
  s.buffer=bank;
  s.playbackRate.value=rate;
  const until=at+(end-offset)/rate;
  g.gain.setValueAtTime(0,at);
  g.gain.linearRampToValueAtTime(volume,at+.003);
  g.gain.setValueAtTime(volume,until-.012);
  g.gain.linearRampToValueAtTime(0,until);
  s.connect(g).connect(bus);
  live.add(s);
  s.onended=()=>live.delete(s);
  s.start(at,slot*SLOT+offset,end-offset);
}

function detail(a:AudioContext, sound:Accent, t:number, rate:number, gain:number, v:number) {
  if(sound in textures) sample(a,textures[sound as keyof typeof textures],t,rate,gain);
  else sample(a,bases.indexOf(sound as Voice['base'])*6+v,t,rate,gain,CONTACT);
}

function next(v:Voice) {
  const n=((variants.get(v)??-1)+1)%3;
  variants.set(v,n);
  return n;
}

export function swing(a:AudioContext, v:Voice, ms:number, enemy:boolean) {
  if(!bank || live.size>=18) return;
  const t=a.currentTime, key='wind'+enemy;
  if(t-(last.get(key)??-1)<.07) return;
  last.set(key,t);
  const duration=Math.max(.05,ms/1000);
  const rate=Math.min(1.65,Math.max(v.rate,CONTACT/duration));
  const offset=Math.max(0,CONTACT-duration*rate);
  const at=t+Math.max(0,duration-CONTACT/rate);
  sample(a,bases.indexOf(v.base)*6+((variants.get(v)??-1)+1)%3,at,rate,enemy?.38:.78,offset,CONTACT);
  if(v.accent==='hoof') detail(a,'hoof',t,v.rate,.21,0);
}

// 回傳 true 表示已處理，包含混戰時略過的同類聲響，避免又播一次合成音。
export function strike(a:AudioContext,v:Voice,heavy:boolean,enemy=false,boss=false) {
  if(!bank) return false;
  const t=a.currentTime, key=(boss?'boss':enemy?'enemy':'ally')+v.base;
  if(t-(last.get(key)??-1)<(heavy?.038:.06) || live.size>=(boss?30:23)) return true;
  last.set(key,t);
  const n=next(v), gain=boss?.94:enemy?.54:.88;
  sample(a,bases.indexOf(v.base)*6+(heavy||boss?3:0)+n,t,v.rate,gain,CONTACT);
  if(v.accent && v.accent!=='hoof') detail(a,v.accent,t+v.delay,v.rate,gain*(v.accent==='bell'?.16:.46),n);
  if(boss) detail(a,'fist',t+.035,.62,.34,n);
  return true;
}

export function bossCall(a:AudioContext,v:Voice) {
  if(!bank || a.currentTime-(last.get('call')??-1)<.45)return;
  const t=a.currentTime;
  last.set('call',t);
  detail(a,v.accent??'wind',t,.72,.37,0);
  sample(a,bases.indexOf(v.base)*6+4,t+.09,v.rate*.84,.78);
}

const finish:Record<Motif,Accent> = {
  tiger:'growl',quake:'staff',whirl:'wind',slash:'blade',leaf:'wind',snow:'bell',fire:'claw',
  double:'spear',wave:'water',flag:'staff',stars:'bell',bolt:'magic',volley:'arrow',
  wind:'wind',coin:'bell',heal:'bell',
};

// 沿用原有三音的音程，蓄力、重擊、收尾按每次演出的長度排列。
export function signature(a:AudioContext,id:SceneId,motif:Motif,notes:readonly number[],ms:number) {
  if(!bank) return false;
  const t=a.currentTime, length=ms/1000, v=heroVoices[id], n=next(v);
  const peak=t+length*.36;
  detail(a,'wind',t,.93,.3,n);
  sample(a,bases.indexOf(v.base)*6+3+n,peak-CONTACT/v.rate,v.rate,1);
  if(v.accent) detail(a,v.accent,peak+v.delay,v.rate,.42,n);
  if(motif==='tiger'||motif==='volley'||motif==='whirl'||motif==='double'){
    for(let i=1;i<=(motif==='tiger'?4:2);i++) detail(a,v.base,peak+i*.078,v.rate+i*.06,.48,(n+i)%3);
  }
  detail(a,finish[motif],peak+.18,Math.min(1.5,Math.max(.72,notes[2]/310)),finish[motif]==='bell'?.15:.4,n);
  notes.forEach((f,i)=>sample(a,textures.bell,t+[.02,.19,.63][i]*length,Math.max(.35,f/630),.075,0,.18));
  return true;
}

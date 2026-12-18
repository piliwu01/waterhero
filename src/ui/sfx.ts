import type { Voice } from '../data/voices';
import type { Motif, SceneId } from '../data/ultimateScenes';
import { bossCall, loadBank, signature, stopBank, strike, swing } from './wuxia';

// 武俠音效未就緒時，用 Web Audio 現場合成。
// 狀態存在 localStorage，戰場右下角的喇叭鈕可以關掉。

const KEY = 'waterhero.sfx';
let ac: AudioContext | null = null;
const lastAt: Record<string, number> = {};

export type HitSound = 'hit' | 'crit' | 'hurt' | 'kill' | 'bossKill' | 'gate' | 'reelTick' | 'reelStop' | 'bell' | 'raid';

export function sfxOn() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setSfxOn(on: boolean) {
  if(!on) stopBank();
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* 無痕模式不能存，就只在這次有效 */ }
}

/** 逆轉題的兩拍心跳與答對時的短樂句，沿用音效開關。 */
export function rescueCue(victory=false){
  const a=sfxOn()&&ctx();
  if(!a)return;
  const t=a.currentTime;
  if(victory){
    [196,294,392,494,587,784].forEach((f,i)=>{
      tone(a,t+i*.12,'triangle',f,f,.54,.12);
      tone(a,t+i*.12,'sine',f/2,f/2,.63,.11);
    });
  }else{
    tone(a,t,'sine',138,58,.24,.26);
    tone(a,t+.18,'sine',121,63,.17,.17);
  }
}

export function warmStrikes() {
  const a=sfxOn() && ctx();
  if(a) return loadBank(a);
}
export function playSwing(voice:Voice, ms:number, enemy:boolean) {
  const a=sfxOn() && ctx();
  if(a) { void loadBank(a); swing(a,voice,ms,enemy); }
}
export function playBossCall(voice:Voice) {
  const a=sfxOn() && ctx();
  if(a) bossCall(a,voice);
}

/** 音效與配樂共用同一個 AudioContext。 */
export const audioContext = () => ctx();

function ctx() {
  if (!ac) {
    try { ac = new AudioContext(); } catch { return null; }
  }
  if (ac.state === 'suspended') void ac.resume();
  return ac;
}

function noise(a: AudioContext, t: number, len: number, vol: number, filter: BiquadFilterType, freq: number) {
  const buf = a.createBuffer(1, Math.max(1, Math.round(a.sampleRate * len)), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

function tone(a: AudioContext, t: number, type: OscillatorType, f0: number, f1: number, len: number, vol: number) {
  const o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

/** 同一種聲音在很短時間內只響一次，混戰時才不會吵成一團。 */
const GAP: Record<HitSound, number> = { hit: 70, hurt: 90, crit: 40, kill: 50, bossKill: 0, gate: 120, reelTick: 30, reelStop: 60, bell: 200, raid: 500 };

export function playHit(kind: HitSound) {
  if (!sfxOn()) return;
  const now = performance.now();
  if (now - (lastAt[kind] ?? 0) < GAP[kind]) return;
  lastAt[kind] = now;
  const a = ctx();
  if (!a) return;
  const t = a.currentTime, V = 0.5;
  switch (kind) {
    case 'raid':
      // 兩短一長的警號，與我方敲鐘分開。
      for (const [delay, hz, length] of [[0,392,.11],[.15,392,.11],[.30,523,.32]]) {
        tone(a,t+delay,'triangle',hz*.94,hz,length,.42*V);
        tone(a,t+delay,'sine',155,60,.13,.33*V);
      }
      break;
    case 'bell':
      // 金屬起音與不同衰減長度的泛音。
      noise(a,t,.045,.35*V,'bandpass',1700);
      for(const [freq,len,vol] of [[196,2.6,.5],[394,2.1,.26],[528,1.7,.18],[820,1.2,.12],[1160,.7,.09]]){
        tone(a,t,'sine',freq,freq,len,vol*V);
      }
      break;
    case 'reelTick': // 喀：石碣翻動
      noise(a, t, 0.018, 0.22 * V, 'highpass', 3200);
      tone(a, t, 'square', 1500, 1100, 0.02, 0.04 * V);
      break;
    case 'reelStop': // 咚：一直行停下
      tone(a, t, 'sine', 260, 110, 0.14, 0.55 * V);
      noise(a, t, 0.05, 0.35 * V, 'lowpass', 900);
      break;
    case 'hit': // 啪：短促的劈砍聲
      noise(a, t, 0.06, 0.55 * V, 'bandpass', 1900);
      tone(a, t, 'triangle', 320, 110, 0.08, 0.35 * V);
      break;
    case 'crit': // 咚啪：重擊
      noise(a, t, 0.12, 0.8 * V, 'lowpass', 1400);
      tone(a, t, 'sine', 170, 45, 0.22, 0.9 * V);
      tone(a, t, 'square', 900, 300, 0.05, 0.08 * V);
      break;
    case 'hurt': // 我方挨打：悶一點
      noise(a, t, 0.07, 0.4 * V, 'lowpass', 700);
      tone(a, t, 'sine', 210, 90, 0.1, 0.35 * V);
      break;
    case 'kill': // 啵：打倒
      noise(a, t, 0.09, 0.5 * V, 'highpass', 1200);
      tone(a, t, 'triangle', 420, 980, 0.09, 0.3 * V);
      break;
    case 'bossKill': // 魔王倒下：長長一聲轟
      noise(a, t, 0.5, 1 * V, 'lowpass', 500);
      tone(a, t, 'sine', 140, 32, 0.7, 1 * V);
      tone(a, t + 0.05, 'triangle', 660, 220, 0.4, 0.2 * V);
      break;
    case 'gate': // 寨門被撞：低沉的咚
      noise(a, t, 0.25, 0.8 * V, 'lowpass', 380);
      tone(a, t, 'sine', 95, 38, 0.32, 1 * V);
      break;
  }
}

/** 兵器類別：決定命中時的打擊聲。 */
export type Weapon = 'blade' | 'spear' | 'blunt' | 'arrow' | 'magic' | 'claw';
const strikeAt: Record<string, number> = {};

/**
 * 依兵器分聲的命中音：刀劍「鏘」、槍矛「刺」、拳棒鞭「咚」、箭與暗器「咻噗」、法術「叮」、野獸「嘶咬」。
 * 每下音高隨機微調，混戰連續命中才不會像機關槍；重擊再疊一層低頻撞擊。
 * ally＝我方挨打，整體壓低、偏悶，和我方出手分得出來。
 */
export function playStrike(weapon: Weapon, heavy: boolean, ally = false, voice?:Voice, boss=false) {
  if (!sfxOn()) return;
  const audio=ctx();
  if(audio && voice && strike(audio,voice,heavy,ally,boss)) return;
  const key = weapon + (ally ? '-ally' : '');
  const now = performance.now();
  if (now - (strikeAt[key] ?? 0) < (heavy ? 35 : 55)) return;
  strikeAt[key] = now;
  const a = ctx();
  if (!a) return;
  const t = a.currentTime;
  const p = 0.92 + Math.random() * 0.16; // 音高微調
  const V = 0.5 * (ally ? 0.7 : 1);
  const bright = ally ? 0.55 : 1; // 我方挨打時把高頻壓低
  switch (weapon) {
    case 'blade': // 鏘：金屬撞擊，兩個不和諧泛音很快消失
      noise(a, t, 0.045, 0.5 * V, 'highpass', 3200 * bright);
      tone(a, t, 'triangle', 1850 * p * bright, 1500 * p * bright, 0.13, 0.16 * V);
      tone(a, t, 'square', 2760 * p * bright, 2400 * p * bright, 0.07, 0.035 * V);
      tone(a, t, 'sine', 160 * p, 70, 0.07, 0.4 * V);
      break;
    case 'spear': // 刺：銳利的破風，接短促的戳入
      noise(a, t, 0.035, 0.45 * V, 'bandpass', 2600 * p * bright);
      tone(a, t + 0.012, 'triangle', 720 * p, 380 * p, 0.06, 0.22 * V);
      tone(a, t + 0.012, 'sine', 240 * p, 110, 0.08, 0.45 * V);
      break;
    case 'blunt': // 咚：拳棒鞭的悶擊，低頻重、帶一點碎裂感
      noise(a, t, 0.09, 0.6 * V, 'lowpass', 750);
      tone(a, t, 'sine', 135 * p, 48, 0.16, 0.85 * V);
      tone(a, t, 'square', 260 * p, 95, 0.045, 0.06 * V);
      break;
    case 'arrow': // 咻噗：短短的破空聲，接著命中的悶響
      noise(a, t, 0.03, 0.22 * V, 'highpass', 5200 * bright);
      noise(a, t + 0.03, 0.05, 0.45 * V, 'lowpass', 1000);
      tone(a, t + 0.03, 'sine', 300 * p, 130, 0.06, 0.4 * V);
      break;
    case 'magic': // 叮：上揚的亮音加細碎閃光
      tone(a, t, 'sine', 880 * p, 1320 * p, 0.12, 0.22 * V);
      tone(a, t + 0.03, 'triangle', 1760 * p, 1760 * p, 0.16, 0.07 * V);
      noise(a, t, 0.08, 0.18 * V, 'bandpass', 3400);
      break;
    case 'claw': // 嘶咬：粗糙的撕裂聲
      noise(a, t, 0.08, 0.55 * V, 'bandpass', 1300 * p);
      tone(a, t, 'sawtooth', 210 * p, 90, 0.07, 0.07 * V);
      tone(a, t, 'sine', 170 * p, 70, 0.09, 0.4 * V);
      break;
  }
  if (heavy) { // 重擊：多一層低頻轟擊與尾音
    noise(a, t, 0.12, 0.55 * V, 'lowpass', 1100);
    tone(a, t, 'sine', 120 * p, 38, 0.24, 0.85 * V);
  }
}

/** 和一般打擊聲共用靜音設定，依絕技使用不同音色、音高與節奏。 */
export function playSignature(notes:readonly number[], motif:Motif, id:SceneId, ms:number) {
  if(!sfxOn()) return;
  const a=ctx();
  if(!a)return;
  if(signature(a,id,motif,notes,ms)) return;
  const t=a.currentTime;
  const heavy=['quake','tiger','bolt','fire','slash','whirl'].includes(motif);
  const bright=['stars','coin','heal','snow'].includes(motif);
  const step=heavy?.105:bright?.14:.085;
  noise(a,t,heavy?.35:.21,.11,heavy?'lowpass':'bandpass',heavy?700:2100);
  notes.forEach((freq,i)=>{
    const at=t+i*step;
    tone(a,at,bright?'sine':'triangle',freq*(heavy?1.6:1),freq,bright?.49:.28,.135);
    if(bright)tone(a,at,'sine',freq*2,freq*2,.2,.04);
    if(heavy)tone(a,at,'sine',130,48,.16,.18);
  });
  if(motif==='tiger')for(let i=0;i<5;i++)noise(a,t+.28+i*.09,.09,.29,'lowpass',1100+i*120);
}

// 戰場打擊音效：用 Web Audio 現場合成，不另載音檔。
// 狀態存在 localStorage，戰場右下角的喇叭鈕可以關掉。

const KEY = 'waterhero.sfx';
let ac: AudioContext | null = null;
const lastAt: Record<string, number> = {};

export type HitSound = 'hit' | 'crit' | 'hurt' | 'kill' | 'bossKill' | 'gate' | 'reelTick' | 'reelStop' | 'bell' | 'raid';

export function sfxOn() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}
export function setSfxOn(on: boolean) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* 無痕模式不能存，就只在這次有效 */ }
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

/** 和一般打擊聲共用靜音設定，依絕技使用不同音色、音高與節奏。 */
export function playSignature(notes:readonly number[], motif:import('../data/ultimateScenes').Motif) {
  if(!sfxOn()) return;
  const a=ctx();
  if(!a)return;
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

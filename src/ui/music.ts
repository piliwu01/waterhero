// 背景配樂：public/assets/music/ 的 MP3，換畫面時淡入淡出。
// 正式站不支援分段下載（Range），iPad Safari 直接播網址會失敗，所以先整首抓成 Blob 再播。
import { asset, h } from './dom';
import { audioContext } from './sfx';

export const TRACKS = ['title', 'map', 'quiz', 'prep', 'menu', 'story', 'story-tense', 'bond',
  'battle-1', 'battle-2', 'battle-3', 'battle-4', 'battle-5', 'battle-6', 'battle-7', 'battle-8',
  'judgment', 'boss', 'boss-final', 'duel', 'endless', 'raid', 'win', 'clear', 'lose', 'ending'] as const;
export type Track = typeof TRACKS[number];
/** 短曲只播一次，播完接下一首。 */
const AFTER: Partial<Record<Track, Track>> = { win: 'story', lose: 'story' };

const LEVELS = ['on', 'low', 'off'] as const;
type Level = typeof LEVELS[number];
const NAME: Record<Level, string> = { on: '音樂開', low: '音樂小', off: '音樂關' };
/** 比打擊音效小聲，讓音效聽得清楚。 */
const VOLUME: Record<Level, number> = { on: 0.45, low: 0.16, off: 0 };
const KEY = 'waterhero.music';
const FADE = 0.7;
const KEEP = 4;

interface Scene {
  phase: 'quiz' | 'prep' | 'battle' | 'won' | 'lost';
  volume: number; endless: boolean; boss: boolean; judgment: boolean;
  bounty: boolean; settled?: 'win' | 'lose'; finale: boolean;
}
/** 關卡裡每個階段該放哪一首。 */
export function gameTrack(s: Scene): Track {
  if (s.phase === 'won') return s.finale ? 'ending' : 'clear';
  if (s.phase === 'lost') return 'lose';
  if (s.phase === 'prep') return 'prep';
  if (s.phase === 'battle') return battleTrack(s);
  return s.settled ?? (s.bounty ? 'story-tense' : 'quiz');
}
export function battleTrack(s: Pick<Scene, 'volume' | 'endless' | 'boss' | 'judgment' | 'finale'>): Track {
  if (s.boss) return s.finale ? 'boss-final' : 'boss';
  if (s.endless) return 'endless';
  return s.judgment ? 'judgment' : `battle-${s.volume}` as Track;
}

// ── 播放 ──
interface Deck { el: HTMLAudioElement; gain: GainNode | null; track: Track | null; timer: number }
let level: Level = 'on';
try {
  const saved = localStorage.getItem(KEY) as Level;
  if (LEVELS.includes(saved)) level = saved;
} catch { /* 不能存檔就用預設 */ }

let decks: Deck[] = [];
let live: Deck | null = null;
let scene: Track | null = null;
/** 這個畫面的短曲播完後改放的曲子。 */
let followed: Track | null = null;
/** 蓋在畫面上的視窗各自的配樂，視窗離開頁面就自動回到原曲。null 代表安靜。 */
let covers: { el: Element; track: Track | null }[] = [];
let resume: { track: Track; at: number } | null = null;
let unlocked = false;
let turn = 0;
const files = new Map<Track, Promise<string>>();

const wanted = (): Track | null => level === 'off' || document.hidden ? null
  : covers.length ? covers[covers.length - 1].track : followed ?? scene;

function load(track: Track): Promise<string> {
  let file = files.get(track);
  if (!file) {
    file = fetch(asset(`assets/music/${track}.mp3`)).then(async r => {
      if (!r.ok) throw Error(`配樂載入失敗：${track}`);
      return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'audio/mpeg' }));
    });
    file.catch(() => files.delete(track));
  }
  // 最近用到的排最後，只留幾首在記憶體
  files.delete(track);
  files.set(track, file);
  for (const [old, url] of files) {
    if (files.size <= KEEP) break;
    if (old === track || decks.some(d => d.track === old)) continue;
    files.delete(old);
    url.then(u => URL.revokeObjectURL(u), () => {});
  }
  return file;
}

function fade(d: Deck, to: number, seconds = FADE) {
  const ac = audioContext();
  if (!d.gain || !ac) { d.el.volume = to; return; }
  const now = ac.currentTime, g = d.gain.gain;
  const from = g.value;
  g.cancelScheduledValues(now);
  g.setValueAtTime(from, now);
  g.linearRampToValueAtTime(to, now + seconds);
}
function release(d: Deck) {
  // 只是被視窗蓋住的曲子，記下位置好接著播
  if (d.track && d.track === (followed ?? scene)) resume = { track: d.track, at: d.el.currentTime };
  d.track = null;
  fade(d, 0);
  clearTimeout(d.timer);
  d.timer = window.setTimeout(() => d.el.pause(), FADE * 1000 + 50);
}

async function apply() {
  if (!unlocked) return;
  const track = wanted();
  const mine = ++turn;
  if (live?.track === track && track) { fade(live, VOLUME[level]); return; }
  if (!track) { if (live) release(live); live = null; return; }
  let url: string;
  try { url = await load(track); } catch {
    if (mine === turn && live) { release(live); live = null; }
    return;
  }
  if (mine !== turn) return; // 等待下載時又換了畫面
  if (live) release(live);
  const d = decks.find(x => x !== live)!;
  clearTimeout(d.timer);
  live = d;
  d.track = track;
  d.el.src = url;
  d.el.loop = !AFTER[track];
  if (resume?.track === track) { d.el.currentTime = resume.at; resume = null; }
  fade(d, 0, 0);
  fade(d, VOLUME[level]);
  // 被瀏覽器擋下時，下一次點擊的 wake() 會再試
  void d.el.play().catch(() => {});
}

const SILENCE = 'data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQIAAAAAAA==';
/** 瀏覽器規定要先點一下畫面才能出聲，兩個播放器都要在點擊當下啟用。 */
function wake() {
  if (level === 'off') return;
  const ac = audioContext();
  if (!unlocked) {
    unlocked = true;
    decks = [0, 1].map(() => {
      const el = new Audio(SILENCE);
      let gain: GainNode | null = null;
      if (ac) {
        gain = ac.createGain();
        gain.gain.value = 0;
        ac.createMediaElementSource(el).connect(gain).connect(ac.destination);
      }
      const d: Deck = { el, gain, track: null, timer: 0 };
      el.addEventListener('ended', () => {
        const next = d.track && d === live ? AFTER[d.track] : undefined;
        if (next && d.track === scene) { followed = next; void apply(); }
      });
      void el.play().catch(() => {});
      return d;
    });
    void apply();
  } else if (live?.track && live.el.paused && !live.el.ended) void live.el.play().catch(() => {});
}

if (typeof document !== 'undefined') {
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(type, wake, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => void apply());
  new MutationObserver(() => {
    const open = covers.filter(c => c.el.isConnected);
    if (open.length === covers.length) return;
    covers = open;
    void apply();
  }).observe(document.body, { childList: true });
  if (import.meta.env.DEV) (window as unknown as { __music: unknown }).__music = () => ({
    wanted: unlocked ? wanted() : null, playing: live?.track ?? null, paused: live?.el.paused ?? true,
    time: live?.el.currentTime ?? 0, gain: live?.gain?.gain.value ?? 0, state: audioContext()?.state, level, files: files.size,
    seek: (s: number) => { if (live) live.el.currentTime = s; },
  });
}

/** 切換畫面的配樂，同一首不會重頭播。 */
export function playMusic(track: Track) {
  if (track === scene) return;
  scene = track;
  followed = null;
  resume = null;
  void apply();
}
/** 視窗（直接掛在 body 下）開著時改放另一首，視窗關掉自動回到原曲並接著播。 */
export function coverMusic(el: Element, track: Track | null) {
  const old = covers.find(c => c.el === el);
  if (old?.track === track) return;
  if (old) old.track = track;
  else covers.push({ el, track });
  void apply();
}
/** 先下載下一個畫面的曲子，開戰時才不用等。 */
export function preloadMusic(track: Track) {
  if (level !== 'off') load(track).catch(() => {});
}

function dress(btn: HTMLElement) {
  btn.textContent = NAME[level];
  btn.setAttribute('aria-pressed', String(level !== 'off'));
}
/** 開 → 小聲 → 關。畫面上可能同時有好幾顆，一起更新。 */
export function musicButton(cls = '') {
  const btn = h('button', { class: `music-btn ${cls}`.trim(), type: 'button', title: '切換配樂音量', onclick: () => {
    level = LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length];
    try { localStorage.setItem(KEY, level); } catch { /* 這次有效 */ }
    document.querySelectorAll<HTMLElement>('.music-btn').forEach(dress);
    if (level !== 'off' && !unlocked) wake();
    else void apply();
  } });
  dress(btn);
  return btn;
}

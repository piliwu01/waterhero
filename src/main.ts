import { crossroads, type Reward } from './ui/crossroads';
import './style.css';
import './theme-guofeng.css';
import './theme-pixel.css';
import './theme-title.css';
import './theme-battle.css';
import './atlas.css';
import type { Journey } from './ui/campaignMap';
import { FALLBACK_QUESTIONS } from './core/fallback-questions';
import { chapterQuestions } from './data/chapters';
import { VOLUMES } from './data/volumes';
import type { Question } from './core/quiz';
import type { Volume } from './data/types';
import { getStorage, loadSave, writeSave } from './save/save';
import { asset } from './ui/dom';
import { GameScreen } from './ui/game';
import { lobby } from './ui/lobby';
import { titleScreen } from './ui/title';

async function loadQuestions(): Promise<{ questions: Question[]; fallback: boolean }> {
  try {
    const res = await fetch(asset('questions.json'), { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as { questions: Question[] };
    if (!data.questions?.length) throw new Error('empty');
    return { questions: data.questions, fallback: false };
  } catch {
    return { questions: FALLBACK_QUESTIONS, fallback: true };
  }
}

/** Codex 畫的介面圖：CSS 不能直接寫 /assets 絕對路徑（base 是 /waterhero/），改用 CSS 變數。 */
function setSkinVars() {
  const root = document.documentElement.style;
  const frame = ['panel-lacquer', 'panel-paper', 'panel-dark', 'btn-red', 'btn-red-press', 'btn-muted', 'btn-bronze', 'btn-paper', 'btn-stone', 'chip', 'card-volume', 'card-volume-locked', 'option', 'dot', 'dot-now', 'dot-done', 'dot-judge', 'dot-boss', 'badge-letter'];
  for (const k of frame) root.setProperty(`--img-${k}`, `url("${asset(`assets/ui/frame/${k}.png`)}")`);
  for (const k of ['lobby', 'pattern', 'title-plaque']) root.setProperty(`--img-${k}`, `url("${asset(`assets/scene/${k}.png`)}")`);
}

/** 內嵌字型：思源宋體子集（標題、卷軸、角色名）。最多等 1.5 秒，載不到就先用系統字型。 */
async function loadFonts() {
  if (!('fonts' in document) || typeof FontFace === 'undefined') return;
  try {
    const face = new FontFace('WH Serif', `url("${asset('assets/fonts/wh-serif.woff2')}") format("woff2")`, { weight: '500 900', display: 'swap' });
    document.fonts.add(face);
    await Promise.race([face.load(), new Promise((r) => setTimeout(r, 1500))]);
  } catch {
    /* 載不到就用系統字型 */
  }
}

async function boot() {
  setSkinVars();
  await loadFonts();
  const root = document.getElementById('app')!;
  const { storage, persistent } = getStorage();
  const { data: save, reset } = loadSave(storage);
  const { questions: bank, fallback } = await loadQuestions();
  const questions = [...bank, ...chapterQuestions().filter(q => !bank.some(item => item.id === q.id))];
  const notices: string[] = [];
  if (fallback) notices.push('目前使用內建的 10 題範例題，請老師匯入題庫。');
  if (!persistent) notices.push('這個瀏覽器不能存檔（可能是無痕模式），這次的進度不會保存。');
  if (reset) notices.push('存檔資料損壞或版本不符，已重新開始。');
  const persist = () => {
    if (!writeSave(storage, save)) notices.push('存檔失敗，進度可能不會保存。');
  };

  let game: GameScreen | null = null;
  let disposeMap: (() => void) | undefined;
  const showLobby = (journey?: Journey) => {
    disposeMap?.();
    game?.destroy();
    game = null;
    disposeMap = lobby(root, { save, questions, notices, start, persist }, journey);
    window.scrollTo(0, 0);
  };
  const start = (v: Volume) => crossroads(v,save.unlocked,questions,reward=>begin(v,reward));
  const begin = (v:Volume,reward?:Reward) => {
    game?.destroy();
    disposeMap?.();
    disposeMap = undefined;
    const replay = save.cleared.includes(v.id);
    const next = VOLUMES.find(other => other.id === v.id + 1);
    game = new GameScreen(root, v, { reward, save, persist, questions, exit: () => showLobby(!replay && save.cleared.includes(v.id) ? {from:v.id} : undefined), retry: () => start(v),
      next: next ? () => showLobby({from:v.id, arrive:()=>start(next)}) : undefined });
    window.scrollTo(0, 0);
  };
  // 開發模式：讓自動測試可以快轉戰鬥
  if (import.meta.env.DEV) (window as unknown as { __wh: unknown }).__wh = { get game() { return game; } };
  // 先進封面，按「開始遊戲」才到大廳
  titleScreen(root, showLobby);
}

boot();

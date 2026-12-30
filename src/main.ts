import {installMentor} from './ui/mentor';
import {CloudSync} from './save/cloud';
import type {Credit} from './save/protocol';
import { api, type PlayData } from './ui/account';
import { savedRun, type SavedRun } from './core/resume';
import { weeklyRun } from './core/weekly';
import { crossroads, type Reward } from './ui/crossroads';
import './style.css';
import './theme-guofeng.css';
import './theme-pixel.css';
import './theme-title.css';
import './theme-battle.css';
import './atlas.css';
import type { Journey } from './ui/campaignMap';
import { VOLUMES } from './data/volumes';
import type { Volume } from './data/types';
import { freshSave, getStorage, loadSave, writeSave } from './save/save';
import { h, asset, toast } from './ui/dom';
import { GameScreen } from './ui/game';
import { lobby } from './ui/lobby';
import { titleScreen } from './ui/title';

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
  titleScreen(root,questions=>startGame(root,questions));
}

async function startGame(root:HTMLElement,play:PlayData) {
  const {questions,teacher}=play;
  const { storage, persistent } = getStorage();
  const { data: old, reset } = loadSave(storage);
  const save=play.cloud?freshSave():old;
  const cloud=play.cloud?new CloudSync(play.recordKey,save,storage):undefined;
  if(cloud){
    root.replaceChildren(h('p',{class:'loading'},'讀取雲端進度…'));
    try{await cloud.connect(old)}catch(e){
      root.replaceChildren(h('div',{class:'loading'},h('p',null,e instanceof Error?e.message:'無法讀取雲端進度。'),
        h('button',{class:'btn',onclick:()=>location.reload()},'回到登入頁重試')));
      return;
    }
  }
  const notices: string[] = [];
  if (!persistent&&!cloud) notices.push('這個瀏覽器不能存檔（可能是無痕模式），這次的進度不會保存。');
  if (reset&&!cloud) notices.push('存檔資料損壞或版本不符，已重新開始。');
  const persist = (credit?:Credit) => {
    if(cloud)return cloud.persist(credit);
    const ok=writeSave(storage,save);
    if(!ok&&!notices.includes('存檔失敗，進度可能不會保存。'))notices.push('存檔失敗，進度可能不會保存。');
    return ok;
  };

  installMentor(save,play.recordKey,persist);
  let game: GameScreen | null = null;
  let disposeMap: (() => void) | undefined;
  const showLobby = (journey?: Journey) => {
    disposeMap?.();
    game?.destroy();
    game = null;
    disposeMap = lobby(root, { cloud,save, questions, teacher, notices, start, persist,recordKey:play.recordKey }, journey);
    window.scrollTo(0, 0);
  };
  let checking=false;
  const start = async (v: Volume, fresh = false) => {
    if(checking || ((v.endless || v.week !== undefined) && !save.cleared.includes(1)))return;
    checking=true;
    try {
      await cloud?.refresh();
      const update=await api<PlayData>('play',{version:play.version});
      if(update.recordKey!==play.recordKey){location.reload();return}
      if(update.version!==play.version){
        questions.splice(0,questions.length,...update.questions);
        play.version=update.version;
        toast('已套用最新的全校題庫。');
      }
      if(v.endless){begin(v);return}
      const saved=fresh?undefined:v.week===undefined?savedRun(save,play.recordKey,v.id):weeklyRun(save,play.recordKey,v.week);
      if(saved){begin(v,undefined,saved);toast('接續第 '+(saved.wave+1)+' 波',3000);return}
      if(v.week!==undefined){begin(v);return}
      crossroads(v,save.unlocked,questions,reward=>begin(v,reward));
    }catch(e){toast(e instanceof Error?e.message:'無法確認登入狀態，請檢查網路後再試。')}
    finally{checking=false}
  };
  const begin = (v:Volume,reward?:Reward,resume?:SavedRun) => {
    game?.destroy();
    disposeMap?.();
    disposeMap = undefined;
    const replay = save.cleared.includes(v.id);
    const next = !v.endless && VOLUMES.find(other => other.id === v.id + 1);
    game = new GameScreen(root, v, { reward, resume, save, persist, questions,recordKey:play.recordKey, exit: () => showLobby(!replay && save.cleared.includes(v.id) ? {from:v.id} : undefined), retry: () => start(v),
      next: next ? () => showLobby({from:v.id, arrive:()=>start(next)}) : undefined });
    window.scrollTo(0, 0);
  };
  // 開發模式：讓自動測試可以快轉戰鬥
  if (import.meta.env.DEV) (window as unknown as { __wh: unknown }).__wh = { get game() { return game; } };
  showLobby();
}

boot();

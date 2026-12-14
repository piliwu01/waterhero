// 武將招式特效：招式發動時，跳出呼應招式名稱的物件（圖由 Codex 畫：public/assets/fx/skills/<招式 id>.png）。
// 例如魯智深「倒拔垂楊柳」＝拿出整棵柳樹橫掃；花榮「百步穿楊」＝金箭飛向敵人。

/** sweep 在武將前方揮掃；fly 從武將飛向目標；drop 從天而降打在目標；pop 在目標身上爆開；aura 在武將頭上升起光環；heal 在治療對象身上升起。 */
export type FxMode = 'sweep' | 'fly' | 'drop' | 'pop' | 'aura' | 'heal';

export const SKILL_FX: Record<string, FxMode> = {
  // 揮掃類（圖是橫向、握把在左）
  uproot: 'sweep', dragonBlade: 'sweep', serpentSpear: 'sweep', twinAxe: 'sweep', twinWhip: 'sweep', twinSpear: 'sweep',
  heirloomBlade: 'sweep', sellBlade: 'sweep', goldAxe: 'sweep', wolfMace: 'sweep', braveTwinSpear: 'sweep', guanDescendant: 'sweep',
  // 飛射類
  hundredPaces: 'fly', repeatingBow: 'fly', shootGeese: 'fly', dengzhouTiger: 'fly', castNet: 'fly',
  // 天降類
  thunderFire: 'drop', windRain: 'drop', sinkBoat: 'drop', jumpExecution: 'drop',
  // 命中爆開類
  drunkFist: 'pop', tigerSlayer: 'pop', threePunches: 'pop', fourTigers: 'pop', twoHeadSnake: 'pop', shortLife: 'pop',
  wrestling: 'pop', whiteStreak: 'pop', livingYama: 'pop', boatFire: 'pop', drownLikui: 'pop', desperado: 'pop',
  snowTemple: 'pop', stealArmor: 'pop', stoneVillage: 'pop', ferryman: 'pop', vanguard: 'pop',
  // 開戰光環類
  earthGod: 'aura', riverDragon: 'aura', wiseStar: 'aura', timelyRain: 'aura', fleaOnDrum: 'aura', express: 'aura', chainedHorses: 'aura',
  loyaltyHall: 'aura', birthdayGifts: 'aura', xunyangLord: 'aura', breakSorcery: 'aura', miracleHands: 'aura',
  // 治療
  divineDoctor: 'heal',
  // ★★★ 絕技（依效果類型共用 8 張圖：ult_<類型>.png）
  ult_quake: 'pop', ult_whirl: 'sweep', ult_strike: 'pop', ult_volley: 'fly', ult_sky: 'drop', ult_rally: 'aura', ult_heal: 'heal', ult_trick: 'pop',
};

/** 每種特效播多久（毫秒，一倍速）。 */
export const FX_DUR: Record<FxMode, number> = { sweep: 520, fly: 320, drop: 480, pop: 560, aura: 1200, heal: 900 };

export const skillFxPath = (skillId: string) => `assets/fx/skills/${skillId}.png`;

export interface SkillFxDraw {
  mode: FxMode;
  img: HTMLImageElement;
  /** 0～1 */
  p: number;
  /** 武將（揮掃、光環）的螢幕座標：腳底中央 */
  hx: number; hy: number;
  /** 目標的螢幕座標：腳底中央 */
  tx: number; ty: number;
  /** 角色大小（像素） */
  size: number;
  /** 主動招式（倒拔垂楊柳、呼風喚雨、神醫）畫大一點 */
  big: boolean;
  calm: boolean;
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** 畫一個招式特效。 */
export function drawSkillFx(ctx: CanvasRenderingContext2D, f: SkillFxDraw) {
  const { img, p, size } = f;
  const fade = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (f.calm) {
    // 減少動態：原地淡入淡出
    const S = size * (f.big ? 1.5 : 1.1);
    const [x, y] = f.mode === 'sweep' || f.mode === 'aura' ? [f.hx + (f.mode === 'sweep' ? size * 0.6 : 0), f.hy - size * (f.mode === 'aura' ? 1.4 : 0.6)] : [f.tx, f.ty - size * 0.6];
    ctx.globalAlpha = Math.min(1, p * 5) * fade;
    ctx.drawImage(img, x - S / 2, y - S / 2, S, S);
    ctx.restore();
    return;
  }
  switch (f.mode) {
    case 'sweep': {
      // 握把貼在武將手上，從頭頂往前下方揮出去，後面拖兩道殘影
      const S = size * (f.big ? 2.3 : 1.5);
      const ax = f.hx + size * 0.1, ay = f.hy - size * 0.5;
      const a0 = -1.5, a1 = 0.7;
      const ang = (t: number) => a0 + (a1 - a0) * easeOut(Math.min(1, t / 0.7));
      for (const [lag, alpha] of [[0.16, 0.22], [0.08, 0.4], [0, 1]] as const) {
        if (p - lag < 0) continue;
        ctx.save();
        ctx.globalAlpha = alpha * fade;
        ctx.translate(ax, ay);
        ctx.rotate(ang(p - lag));
        ctx.drawImage(img, -S * 0.12, -S / 2, S, S);
        ctx.restore();
      }
      break;
    }
    case 'fly': {
      const S = size * (f.big ? 1.4 : 1.05);
      const x0 = f.hx + size * 0.3, y0 = f.hy - size * 0.55, x1 = f.tx, y1 = f.ty - size * 0.5;
      const t = Math.min(1, p / 0.8);
      const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * size * 0.35;
      ctx.globalAlpha = fade;
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(y1 - y0, x1 - x0) + (Math.cos(t * Math.PI) * -0.3));
      ctx.drawImage(img, -S / 2, -S / 2, S, S);
      break;
    }
    case 'drop': {
      const S = size * (f.big ? 1.9 : 1.3);
      const t = Math.min(1, p / 0.35);
      const y = f.ty - size * 0.6 - (1 - easeOut(t)) * size * 2.4;
      ctx.globalAlpha = Math.min(1, p * 6) * fade;
      ctx.drawImage(img, f.tx - S / 2, y - S / 2, S, S);
      break;
    }
    case 'pop': {
      const base = size * (f.big ? 1.6 : 1.15);
      const t = Math.min(1, p / 0.25);
      const S = base * (p < 0.25 ? 0.4 + 0.85 * easeOut(t) : 1.25 - Math.min(0.25, (p - 0.25) * 1.2));
      ctx.globalAlpha = fade;
      ctx.drawImage(img, f.tx - S / 2, f.ty - size * 0.6 - S / 2, S, S);
      break;
    }
    case 'aura': {
      const S = size * (f.big ? 1.6 : 1.2);
      const cx = f.hx, cy = f.hy - size * 1.25 - easeOut(p) * size * 0.4;
      // 金色光環
      ctx.globalAlpha = 0.55 * fade;
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = Math.max(2, size * 0.05);
      ctx.beginPath();
      ctx.ellipse(f.hx, f.hy - size * 0.05, size * (0.4 + p * 0.5), size * (0.12 + p * 0.15), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = Math.min(1, p * 4) * fade;
      const s = S * (0.7 + 0.3 * easeOut(Math.min(1, p / 0.3)));
      ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
      break;
    }
    case 'heal': {
      const S = size * 1.1;
      const y = f.ty - size * 0.9 - easeOut(p) * size * 0.6;
      ctx.globalAlpha = Math.min(1, p * 4) * fade;
      ctx.drawImage(img, f.tx - S / 2, y - S / 2, S, S);
      break;
    }
  }
  ctx.restore();
}

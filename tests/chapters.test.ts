import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHAPTERS, EPILOGUE, chapterQuestions } from '../src/data/chapters';
import { VOLUMES } from '../src/data/volumes';
import { HERO_BY_ID } from '../src/data/heroes';
import { BOSSES } from '../src/data/enemies';
import { C } from '../src/data/constants';
import { QuizDeck, questionVolume } from '../src/core/quiz';
import { Rng } from '../src/core/rng';
import { FALLBACK_QUESTIONS } from '../src/core/fallback-questions';
import { freshSave, loadSave, recordClear, volumeOpen } from '../src/save/save';

describe('梁山八卷', () => {
  it('讀取卷四舊存檔後只開放到卷五，之後逐卷解鎖', () => {
    const old = freshSave();
    for (const v of VOLUMES.slice(0, 4)) recordClear(old, v.id, v.unlocks);
    const { data, reset } = loadSave({ getItem: () => JSON.stringify(old), setItem() {}, removeItem() {} });
    expect(reset).toBe(false);
    expect(VOLUMES.map(v => v.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const v of VOLUMES.slice(4)) {
      expect(volumeOpen(data, v.id)).toBe(true);
      expect(volumeOpen(data, v.id + 1)).toBe(false);
      recordClear(data, v.id, v.unlocks);
    }
    expect(data.unlocked).toEqual(old.unlocked);
    expect(data.cleared).toHaveLength(8);
  });

  it('六波、卷末和尾聲都有人物、標題及正文，圖像齊全', () => {
    const pages = VOLUMES.flatMap(v => [...CHAPTERS[v.id].pages, CHAPTERS[v.id].ending]);
    expect(pages).toHaveLength(56);
    expect(EPILOGUE).toHaveLength(4);
    for (const [hero, title, line] of [...pages, ...EPILOGUE]) {
      expect(HERO_BY_ID[hero]).toBeDefined();
      expect(existsSync('public/assets/heroes/face/' + hero + '.png'), hero).toBe(true);
      expect(title.length).toBeGreaterThan(0);
      expect(line.length).toBeGreaterThan(10);
    }
    for (const v of VOLUMES.slice(4)) {
      for (const { enemy } of v.waves.flat()) {
        if (!BOSSES[enemy]) {
          expect(v.troopNames?.[enemy]).toBeTruthy();
          continue;
        }
        for (const path of ['', 'attack/', 'face/']) {
          expect(existsSync('public/assets/enemies/' + path + enemy + '.png'), enemy).toBe(true);
        }
      }
    }
  });

  it.each(VOLUMES)('$name 的典故只在本卷決戰出現', v => {
    const lore = chapterQuestions();
    const own = lore.filter(q => questionVolume(q) === v.id);
    expect(own).toHaveLength(1);
    const deck = new QuizDeck([...FALLBACK_QUESTIONS, ...lore], v, new Rng(9));
    expect(deck.loreCount).toBe(1);
    for (let wave = 0; wave < C.wavesPerVolume; wave++) {
      const questions = deck.drawWave(wave);
      const ids = questions.filter(q => q.type === '典故').map(q => q.id);
      expect(ids).toEqual(wave === 5 ? [own[0].id] : []);
      if (wave === 5) {
        expect(questions[0].revealsWeakness).toBe(true);
        expect(questions[0].options[questions[0].answer]).toBeTruthy();
      }
    }
  });
});

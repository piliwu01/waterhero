// 畫面實測：npm run e2e
// 啟動開發伺服器，用系統 Chrome 在四種尺寸各玩一波（含魔王波與結算畫面），檢查版面並截圖到 work/screenshots/。
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { createServer } from 'vite';

const SIZES = [
  { name: '投影-1920x1080', width: 1920, height: 1080 },
  { name: '筆電-1366x768', width: 1366, height: 768 },
  { name: '平板-1024x768', width: 1024, height: 768 },
  { name: '手機-390x844', width: 390, height: 844 },
];
const OUT = 'work/screenshots';

interface Issue {
  size: string;
  step: string;
  problem: string;
}

async function checkLayout(page: Page, size: string, step: string, issues: Issue[]) {
  await sleep(350); // 等彈窗的彈出動畫（縮放）播完再量尺寸
  const r = await page.evaluate(() => {
    const vw = window.innerWidth;
    const overflowX = document.documentElement.scrollWidth > vw + 1;
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('button, .cell, .slot, canvas')) {
      const b = el.getBoundingClientRect();
      if (b.width === 0) continue;
      // 江山圖預設放大、可拖曳捲動，地圖內的元素本來就會超出視窗，不算超出畫面（按鈕大小照查）
      const scrollable = !!el.closest('.atlas-viewport');
      if (!scrollable && (b.right > vw + 1 || b.left < -1)) out.push(`${el.className || el.tagName} 超出畫面（${Math.round(b.left)}～${Math.round(b.right)}）`);
      if (el.tagName === 'BUTTON' && b.height < 43 && !el.closest('.modal')) out.push(`按鈕太小：${(el.textContent ?? '').trim().slice(0, 12)}（高 ${Math.round(b.height)}）`);
    }
    return { overflowX, out: [...new Set(out)].slice(0, 8) };
  });
  if (r.overflowX) issues.push({ size, step, problem: '頁面出現水平捲軸' });
  for (const p of r.out) issues.push({ size, step, problem: p });
}

const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function phase(page: Page): Promise<string> {
  return page.evaluate(() => (window as unknown as { __wh: { game: { run: { phase: string } } } }).__wh.game.run.phase);
}

/** 天書三選一、吸收視窗：有就點第一個。 */
async function handleModals(page: Page) {
  // 第一次布陣自動跳出的石碣規則：截一張圖後關掉
  // 關閉後彈窗會先播收起動畫才移除，只處理還開著的那個
  if (await page.locator('dialog.rule-panel[open]').count()) {
    if (!ruleShot) { ruleShot = true; await sleep(350); await page.screenshot({ path: 'work/screenshots/石碣規則彈窗.png' }); }
    await page.locator('dialog.rule-panel[open] button', { hasText: '關閉' }).click();
  }
  const ts = page.locator('.tianshu-card').first();
  if (await ts.count()) {
    if (!tsShot) {
      // 第一次天書：截圖，再試一次「答一題重抽」
      tsShot = true;
      await sleep(250);
      await page.screenshot({ path: 'work/screenshots/天書三選一.png' });
      const rr = page.locator('.ts-reroll');
      if (await rr.count()) {
        await rr.click();
        await page.locator('.tianshu .option').first().click();
        await sleep(200);
        await page.screenshot({ path: 'work/screenshots/天書重抽結果.png' });
      }
    }
    await page.locator('.tianshu-card').first().click();
  }
  for (let k = 0; k < 6 && (await page.locator('.merge .pick').count()); k++) await page.locator('.merge .pick').first().click();
  for (let k = 0; k < 6 && (await page.locator('.branch-card').count()); k++) {
    if (!branchShot) { branchShot = true; await page.screenshot({ path: `work/screenshots/升星選招式.png` }); }
    await page.locator('.branch-card.alt').first().click();
    await sleep(150);
  }
}
let branchShot = false;
let tsShot = false;
let ruleShot = false;
let shopShot = false;

async function answerAll(page: Page) {
  await handleModals(page);
  while (await page.locator('.quiz .option').count()) {
    await page.locator('.option').first().click();
    await page.locator('.feedback .btn').click();
  }
}

/** 布陣時把銀兩拉完（有重轉令時按「出兵！」）。 */
let lineShot = false;
let onLine: (() => Promise<void>) | null = null;
async function spinAll(page: Page) {
  for (let k = 0; k < 20; k++) {
    await handleModals(page);
    const collect = page.locator('.machine-ctrl .btn', { hasText: '出兵' });
    if (await collect.count()) await collect.click();
    // 連環篇：等新格落下、再結算
    for (let w = 0; w < 10 && (await page.locator('.machine-ctrl .btn', { hasText: '連環' }).count()); w++) await sleep(400);
    await handleModals(page);
    const pick = page.locator('.machine-ctrl .btn', { hasText: '選一本天書' });
    if (await pick.count()) { await pick.click(); await handleModals(page); }
    const spin = page.locator('.machine-ctrl .btn', { hasText: '敲鐘' });
    if (!(await spin.count()) || (await spin.isDisabled())) break;
    await spin.click();
    // 轉輪由快而慢、逐行停下，等它轉完
    for (let w = 0; w < 30 && (await page.evaluate(() => (window as unknown as { __wh: { game: { spinning: boolean } } }).__wh.game.spinning)); w++) await sleep(150);
    await sleep(150);
    if (onLine && (await page.locator('.line-overlay').count())) { await onLine(); onLine = null; }
  }
}

async function goPrep(page: Page) {
  await page.locator('.summary .btn').click();
  await sleep(300);
}

/** 自由布陣：把第一個我方單位斜著拖到布陣區另一處，測試前後、上下都能移動。 */
/** 回傳 null＝場上沒有單位可拖（新規則下第一波可能沒連到線），不算錯誤。 */
type DeployGame = { __wh: { game: { run: { battle: { heroes: { x: number; y: number; alive: boolean }[] } | null }; view: { px(x: number): number; py(y: number): number } } } };
async function dragOne(page: Page): Promise<boolean | null> {
  await page.locator('canvas').scrollIntoViewIfNeeded(); // 手機上拉霸後畫面可能捲到下面
  // 用戰場本身的換算取腳底位置，再往上取身體中段，才點得到角色
  const pos = await page.evaluate(() => {
    const g = (window as unknown as DeployGame).__wh.game;
    const h = g.run.battle?.heroes.find((u) => u.alive);
    if (!h) return null;
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    return { x: h.x, y: h.y, sx: r.left + g.view.px(h.x), sy: r.top + g.view.py(h.y) - r.height * 0.06 };
  });
  if (!pos) return null;
  const before = await page.evaluate(() => (window as unknown as DeployGame).__wh.game.run.battle!.heroes.map((u) => [u.x, u.y]));
  const box = (await page.locator('canvas').boundingBox())!;
  const dx = (pos.x > 20 ? -1 : 1) * box.width * 0.1; // 往布陣框中間拖
  const dy = (pos.y > 50 ? -1 : 1) * box.height * 0.08; // 同時往上或往下
  await page.mouse.move(pos.sx, pos.sy);
  await page.mouse.down();
  await page.mouse.move(pos.sx + dx, pos.sy + dy, { steps: 5 });
  await sleep(120);
  await page.locator('canvas').screenshot({ path: `${OUT}/${page.viewportSize()!.width}-拖曳發光.png` });
  await page.mouse.up();
  const after = await page.evaluate(() => (window as unknown as DeployGame).__wh.game.run.battle!.heroes.map((u) => [u.x, u.y]));
  // 有單位被拖動，而且前後、上下都有位移
  return after.some(([x, y], i) => Math.abs(before[i][0] - x) > 3 && Math.abs(before[i][1] - y) > 3);
}

async function startBattle(page: Page) {
  await handleModals(page);
  await page.locator('.go-btn').click();
  await sleep(200);
  await handleModals(page);
  if ((await phase(page)) === 'prep') await page.locator('.go-btn').click();
  await sleep(300);
}

/** 快轉戰鬥：直接讓模擬跑完，畫面在下一格偵測到結束。 */
async function fastForward(page: Page) {
  await page.evaluate(() => {
    const g = (window as unknown as { __wh: { game: { run: { battle: { runToEnd(): void } | null } } } }).__wh.game;
    g.run.battle?.runToEnd();
  });
  await sleep(900);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const issues: Issue[] = [];
  try {
    for (const s of SIZES) {
      const page = await browser.newPage({ viewport: { width: s.width, height: s.height } });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      // 僅在版面測試的瀏覽器中模擬已登入的學生。
      await page.route('**/api/me', r=>r.fulfill({json:{role:'student',mustChange:false}}));
      await page.route('**/api/play', r=>r.fulfill({json:{...JSON.parse(readFileSync('public/questions.json','utf8')),recordKey:'layout'}}));
      await page.goto('http://localhost:5199/waterhero/');
      const shot = async (step: string) => {
        await checkLayout(page, s.name, step, issues);
        await page.screenshot({ path: `${OUT}/${s.name}-${step}.png` });
      };
      // 封面：等動畫跑完再截圖，然後按「開始遊戲」
      await page.locator('.title-start').waitFor();
      await page.waitForTimeout(1300);
      await shot('0封面');
      await page.locator('.title-start').click();
      await page.locator('.mentor').getByText('略過全部').click();
      await page.locator('.captain-confirm').click();
      await page.locator('.map-volume').first().waitFor();
      const zoom = () => page.locator('.atlas-world').evaluate(el=>el.clientWidth/el.parentElement!.clientWidth);
      if (Math.abs(await zoom()-1.5)>.01) throw new Error('江山圖預設倍率錯誤');
      await shot('1大廳');
      await page.locator('.atlas-dock button', {hasText:'好漢圖鑑'}).click();
      await page.locator('.gallery').waitFor();
      const overflow = await page.locator('.gallery-skill, .gallery-item .bond-tags').evaluateAll(rows=>
        rows.filter(el=>el.scrollWidth>el.clientWidth+1 || getComputedStyle(el).whiteSpace!=='nowrap').map(el=>el.textContent));
      if(overflow.length)throw new Error('好漢圖鑑文字折行或超出卡片 '+overflow.join('、'));
      await page.locator('.modal:has(.gallery) .btn.primary').click();
      if (await page.locator('.map-volume').count() !== 8 || await page.locator('.map-ending').count() !== 1) {
        throw new Error('江山圖缺少關卡或終章');
      }
      await page.locator('.map-volume.sealed').first().click();
      await page.locator('.waypoint-lock').waitFor();
      if (await page.locator('.atlas-go').count()) throw new Error('未解鎖的卷別可進入');
      await page.locator('.waypoint-actions button').first().click();
      await page.getByLabel('放大地圖').click();
      await page.getByLabel('恢復全圖').click();
      if (await zoom()!==1) throw new Error('無法恢復全圖');
      await page.locator('.atlas-focus').click();
      if (Math.abs(await zoom()-1.5)>.01) throw new Error('無法回到目前關卡');
      await page.locator('.map-volume').first().click();
      await shot('1關卡預覽');
      await page.locator('.atlas-go').click();
      // 開場懸賞令：等告示垂下來再截圖，按「接下懸賞」才開始答題
      await page.locator('.bounty-go').waitFor();
      await page.waitForTimeout(900);
      await shot('2懸賞令');
      await page.locator('.bounty-go').click();
      await page.locator('.cap-answer').first().click();
      await shot('2答題');
      await answerAll(page);
      await shot('3答題結果');
      await goPrep(page);
      onLine = lineShot ? null : async () => { lineShot = true; await page.locator('.machine').screenshot({ path: `work/screenshots/${s.name}-連線.png` }); };
      await spinAll(page);
      await sleep(800);
      await shot('4布陣');
      if (!shopShot) {
        shopShot = true;
        await page.locator('.dock-btn', { hasText: '商店' }).click();
        await sleep(350);
        await page.screenshot({ path: `work/screenshots/${s.name}-商店彈窗.png` });
        await page.locator('.modal .btn.primary', { hasText: '關閉' }).click();
      }
      if ((await dragOne(page)) === false) issues.push({ size: s.name, step: '布陣', problem: '拖曳單位沒有移動' });
      await startBattle(page);
      await sleep(2500);
      await shot('5戰鬥中');
      if(await phase(page)==='battle'){
        await page.locator('.cinema .cinema-toggle').click();
        await page.locator('.dock').waitFor();
      }
      // 假裝用了兩本兵書，看圖示列右邊的「本波兵書」
      await page.evaluate(() => {
        const g = (window as unknown as { __wh: { game: { run: { usedBooks: { id: string; note: string }[] }; update(): void } } }).__wh.game;
        g.run.usedBooks.push({ id: 'haste', note: '全隊攻速 +20%' }, { id: 'armor', note: '全軍血量 +30%' });
        g.update();
      });
      await sleep(150);
      await page.locator('.dock').screenshot({ path: `${OUT}/${s.name}-本波兵書.png` });
      // 點一下我方單位，看數值表
      const spot = await page.evaluate(() => {
        const g = (window as unknown as { __wh: { game: { run: { battle: { heroes: { x: number; y: number; alive: boolean; heroId: string | null }[] } | null }; view: { px(x: number): number; py(y: number): number } } } }).__wh.game;
        // 這一波可能已經打完（例如全軍覆沒），battle 會是 null
        const hs = g.run.battle?.heroes ?? [];
        const h = hs.find((u) => u.alive && u.heroId) ?? hs.find((u) => u.alive);
        if (!h) return null;
        const r = document.querySelector('canvas')!.getBoundingClientRect();
        return { x: r.left + g.view.px(h.x), y: r.top + g.view.py(h.y) - 20 };
      });
      if (spot) {
        await page.mouse.click(spot.x, spot.y);
        await sleep(200);
        await page.screenshot({ path: `${OUT}/${s.name}-點選數值.png` });
      }
      await fastForward(page);
      // 快速打完剩下的波次，看魔王波與結算畫面
      for (let w = 0; w < 10; w++) {
        const ph = await phase(page);
        if (ph === 'won' || ph === 'lost') break;
        // 每波守住後先出現結算畫面，按繼續才答題
        if (await page.locator('.wave-result').count()) {
          if (w === 0) await shot('5b波次結算');
          await page.locator('.wave-result .btn.primary').click();
          await sleep(200);
        }
        if (ph === 'quiz') {
          await answerAll(page);
          await goPrep(page);
        }
        if ((await phase(page)) === 'prep') {
          await spinAll(page);
          if (await page.locator('.boss-warn').count()) await shot('6魔王波布陣');
          await startBattle(page);
        }
        await fastForward(page);
      }
      await shot('7結算');
      if (errors.length) for (const e of errors) issues.push({ size: s.name, step: '執行', problem: `頁面錯誤：${e}` });
      await page.close();
      console.log(`✔ ${s.name}`);
    }
  } finally {
    await browser.close();
    await server.close();
  }
  if (issues.length) {
    console.log(`\n發現 ${issues.length} 個問題：`);
    for (const i of issues) console.log(`  [${i.size}] ${i.step}：${i.problem}`);
    process.exitCode = 1;
  } else console.log('\n四種尺寸都沒有發現版面問題。截圖在 work/screenshots/');
}

main();

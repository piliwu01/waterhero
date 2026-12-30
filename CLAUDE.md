# 水滸英雄・梁山守寨｜Claude、ChatGPT 與 Codex 共編交接

最後更新於 2026-12-31（台北時間）。先讀 [AGENTS.md](AGENTS.md) 的協作規則，再依任務查 [README.md](README.md)。最新進度也記在 Obsidian 的 `waterhero/專案工作流程.md`。接手時請比對實際程式與 Git。

## 2026-12-31 選項隨機排列（已正式部署）

所有答題畫面每次出題重新排列選項：單人闖關（含天書加考、陣前單挑、狂暴、逆轉、守護神、岔路）、錯題復仇、擂臺、奇境、全班討伐、軍師密令、名場面。只換畫面位置，判分、存檔、錯題本與老師報告都用題庫原編號，存檔與計分格式未改。正解代號與解析中有括號的「（Ａ）」同步換字母，解析各段的先後不變。

核心在 src/core/options.ts。密令與討伐用固定 seed，每位學生不同，重新整理不變，密令重做換新順序。附圖題、「以上皆非」類選項、解析代號沒括號的題目維持原順序（`keepsOrder`）。學生作答前拿不到解析，由伺服器在密令與討伐的題目加 `fixed` 告知。專案內 300 題有 16 題固定，全是附圖題。新增答題畫面時用 `layOptions` 或 `heldOptions`，勿直接列 `q.options`。

新增 src/core/options.ts、tests/options.test.ts。修改 server/quest.ts、src/core/{quest,raid}.ts、src/arena/game.js、src/realm/game.js、src/ui/{awakening,command,crossroads,game,lobby,quest,raid,recruit}.ts、scripts/check-{mentor,quest,toast}.mjs、README.md。檢查腳本改以選項文字找按鈕。

356 項測試、兩種建置、e2e 四尺寸、check-quest、check-toast、check-wrong、check-mentor、奇境檢查通過。check-arena 與其他瀏覽器並行時曾點「暫停」逾時，單獨重跑通過。未測實體平板、正式帳號與正式站題庫。

已部署遊戲提交 0407b6d，Cloudflare Workers 版本 34db153f-0126-4cce-b375-68a270a22aa8。發布前重跑 356 項測試與兩種建置通過。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致（剛部署時有檔案短暫 404，複查一致），題庫 403、未登入查詢密令與雲端存檔 401。GitHub Pages 工作流程 52866278509 於記錄時仍在執行，結果請查 Actions。

## 2026-12-30 軍師密令、錯題魔王與每週軍情（已正式部署）

- 軍師密令：老師選班級、單元、難易度、題數與截止日發布，全班同一份。逐題由伺服器計分，記首次與最佳，可重做。期限內完成 2 枚招賢令，全對再 1 枚。過期可補交、不發獎。老師看完成名單與各題選項人數，可收回。
- 錯題魔王：開討伐房可選班級，由伺服器取該班最常錯、未訂正的題目（最多 30，不足 10 題補足）。學生答對自己錯題本的題目算一次訂正，答錯仍不收錄。
- 每週軍情：卷一後開放，每週一台北零點輪換 8 條規則，卷號固定為 9，當週首通 3 枚招賢令，可中途續玩到當週結束，不影響主線紀錄。

新增 src/core/{quest,weekly}.ts、server/quest.ts、src/ui/{quest,weekly}.{ts,css}、tests/{quest,weekly}.test.ts、scripts/{check-quest.mjs,sim-weekly.ts}。修改 server/{vault,worker}.ts、src/core/{quiz,raid,recruit,resume,run}.ts、src/data/types.ts、src/save/{cloud,protocol}.ts、src/main.ts、src/ui/{game,guide,lobby,raid,raidProjection}.ts、tests/{cloudFixture,raid.test}.ts、README.md。PLAYERS 新增 quests、quest_classes、quest_items、quest_work 四張表，首次使用時自動建立。wrangler 綁定未改。存檔新增卷號 9 的續玩進度，部署後若要退回舊版，舊伺服器不認得它，會捨棄該進度。

352 項測試、兩種建置、e2e 四尺寸、check-quest（連跑 2 次）、check-toast、check-wrong、check-mentor、check-arena、奇境檢查通過。每週規則各 80 局模擬，答對 80% 過關率約 84～100%，「背水一戰」調高兩次仍最容易（答對 50% 為 73～83%）。未測實體平板、正式帳號與全班同時作答。題庫有 8 組題幹相同的題目，寫檢查腳本時要連選項一起比對。

已部署遊戲提交 eca6327，Cloudflare Workers 版本 db8f1719-51cd-401d-84e4-873793c011e9。發布前重跑 352 項測試與兩種建置通過。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致（剛部署時首頁短暫為舊版，複查一致），題庫 403、未登入查詢密令與雲端存檔 401。GitHub Pages 工作流程 52784344422 成功（52783869707 因後續推送取消）。

## 2026-12-24 戰場背景轉 WebP（已正式部署）

public/assets/bg/ 的 4 張背景由 PNG 改為 WebP（sharp quality 90、smartSubsample、effort 6），合計 11.7 MB 降為 2.1 MB，尺寸 1536×1024 不變。原圖備份在本機 work/bg/original/，Git 歷史也有。新增背景時依 scripts/art-prompts.md 轉檔。程式一律引用 `.webp`，舊的 `.png` 網址已不存在。

修改 arena.html、src/arena/game.js、src/render/battleView.ts、src/ui/{campaignMap,crossroads,game,raid,raidProjection,recruit,siege}.ts、scripts/{check-arena.mjs,art-prompts.md}。

339 項測試、兩種建置、e2e 四尺寸、check-toast、check-wrong、check-mentor、check-arena、奇境檢查通過（check-mentor 與其他瀏覽器並行時曾截圖逾時，單獨重跑兩次通過）。work/bg/check.mjs 確認關卡預覽、岔路、4 種戰場、死守梁山與擂臺都載入 WebP。全班討伐與名場面的背景只改路徑，未逐頁截圖。未測實體平板與學校網路。

已部署遊戲提交 e2ecae9，Cloudflare Workers 版本 493800d4-92fa-4b65-8ef6-bb5d77c083b3。正式站首頁、擂臺頁、程式、樣式與 4 張背景共 15 個檔案與本機一致，題庫 403、未登入雲端 401。GitHub Pages 工作流程 51454450675 成功。

## 2026-12-23 提示訊息移到上方（已正式部署）

原本提示固定在畫面底部，會蓋住並擋下大廳功能列、戰鬥軍令的點擊，手機上寬度被壓窄，多則提示互相重疊。現在所有尺寸都放在上方的 `.toasts` 容器，多則往下排，寬度依文字調整，點擊可穿透。答題、布陣時仍會短暫遮住上方標題與音樂鈕，但按得到。

修改 src/ui/{dom,mentor}.ts、src/style.css、src/theme-battle.css（移除答題時的舊位置規則）。新增 scripts/check-toast.mjs，執行 `node --import tsx scripts/check-toast.mjs`，檢查 6 個畫面、4 種寬度。

339 項測試、兩種建置、e2e 四尺寸、check-toast、check-wrong、check-mentor、check-arena、奇境檢查通過。未測實體手機與平板。

已部署遊戲提交 a10712e，Cloudflare Workers 版本 b7068bf8-21b3-4870-be6c-e57df50d627f。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致，題庫 403、未登入雲端 401。GitHub Pages 工作流程 51376910817 成功。

## 2026-12-23 擂臺與奇境錯題收錄及解析（已正式部署）

擂臺（挑戰擂主、同班挑戰、練習賽）與梁山奇境答錯當下就收進錯題本，答題後顯示解析。擂臺頁以 `arena-wrong` 事件把題號交給江山圖，由 src/ui/lobby.ts 呼叫 `recordWrong` 並存檔，和單人闖關共用錯題本、錯題復仇與學習報告。伺服器與存檔格式未改。奇境答到一半離開會重抽題組，已答錯的仍保留。全班討伐維持不收錄。

修改 src/arena/game.js、src/realm/game.js、src/ui/{lobby,studyDesk,guide}.ts、arena.html（解析樣式，「下一題」最小高度 44 像素）、README.md。另修正滑鼠停在答題選項下緣時按鈕上下抖動（src/theme-guofeng.css，移除 hover 位移），此問題原本就有，曾讓平板尺寸 e2e 逾時。新增 scripts/check-wrong.mjs，執行 `node --import tsx scripts/check-wrong.mjs`。

339 項測試、兩種建置、check-wrong、check-mentor、check-arena、奇境檢查及 e2e 四尺寸通過。未測實體平板與正式帳號。

已部署遊戲提交 250bd6d，Cloudflare Workers 版本 75b21615-9afc-4009-ab5c-11ee64a0cdf9。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致（剛部署時兩個 HTML 短暫為舊版，數秒後複查一致），題庫 403、未登入雲端與擂臺 401。GitHub Pages 工作流程 51375162408 成功。

## 2026-12-23 老師學習報告（已正式部署）

老師帳號的江山圖右下新增「學習報告」。選班級後列出全班最常錯的前 20 題（先比人數再比次數，可展開正解、解析與答錯學生）及學生狀況表，點姓名看個人錯題。資料來自雲端存檔的 `wrongBook`，只含單人闖關與死守梁山中還沒訂正完成的題目，沒有作答總數，無法算答對率。討伐、擂臺、奇境不列入。

新增 src/core/learning.ts（彙整）、src/ui/studyDesk.ts、tests/learning.test.ts。修改 server/{worker,vault}.ts（新操作 `study`，限老師及名單內學生，每批最多 100 人，只回傳錯題、訂正數、通關數與更新時間）、src/save/protocol.ts、src/ui/{cloudDesk,lobby}.ts、src/ui/cloudDesk.css、README.md。沒有更動存檔格式。

339 項測試、兩種建置、e2e 四尺寸、check-mentor、check-arena、奇境檢查通過。work/study-check.mjs 以模擬帳號與 35 人模擬班級檢查 390、1024、1366、1920 寬。未測實體平板與正式班級名單。

已部署遊戲提交 c43a961，Cloudflare Workers 版本 42ee1728-ad9c-4db3-841d-481795e9d27d。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致，題庫 403、未登入查詢學習報告 401。GitHub Pages 工作流程 51362439326 成功。

## 2026-12-23 主線關卡中途續玩（已正式部署）

主線守住第 1 波後，每波結算與每答一題自動存檔，存在 `save.runs[帳號][卷]`，隨帳號跨裝置同步。江山圖的關卡視窗顯示「接續第 N 波」與「從第 1 波重來」。已作答保留、未作答重新抽題，避免離開後重答拿全對。銀兩、武將、站位、印記、天書、天氣、商店與評價紀錄都會還原。布陣與戰鬥不存檔，因此戰況不利時離開可重打該波，屬已知取捨。死守梁山維持從第 1 波開始。

新增 src/core/resume.ts（格式與檢查）、tests/resume.test.ts。修改 src/core/{run,quiz}.ts、src/save/{save,cloud}.ts、server/vault.ts、src/main.ts、src/ui/{game,campaignMap,lobby}.ts、src/atlas.css、README.md。Run 新增整卷有效的欄位時，要同步 `snapshot`、`resume` 與 `validRun`。壞掉的續玩進度由伺服器捨棄，不擋其他存檔。

337 項測試、兩種建置、e2e 四尺寸、check-mentor、check-arena、奇境檢查通過。work/resume-check.mjs 以模擬帳號驗證重新整理、換裝置、重來與過關清除。未測實體平板與正式帳號。

已部署遊戲提交 a964ad0，Cloudflare Workers 版本 e531343e-d4b2-4e4c-8b6a-c7930760a75d。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致，題庫 403、未登入雲端 401。GitHub Pages 工作流程 51360402005 成功。

## 2026-12-23 總體檢第一批修正（已正式部署）

老師同意先修 4 項。單人闖關答錯當下就存進錯題本，離開或重新整理不遺失，`keepWrong` 以已存筆數避免重複計。建置後移除 questions.json，GitHub Pages 與正式站都不再附題庫檔，倉庫與歷史紀錄仍公開。第 1 波沒有兵將時派 1 位武將，每局一次（`sendFirstAid`）。修正城防扣點、「開戰」、討伐招賢令說明，玩法說明增為 9 頁。「？」改 44 像素，寬 901 以上布陣時移到右下角。新手任務鈕改 44 像素。

老師選擇第一波保底派武將（依稀有度抽一位已解鎖好漢）。各 400 局模擬，第一波全滅率答對 0%／30%／50% 由 78.5／43.8／19.3% 降為 41.3／16.8／6.0%，腳本 work/first-aid.ts。8 卷各 40 局整卷過關率在答對 30%／50%／80% 為 33.1／66.9／96.3%，無保底為 30.6／65.9／96.3%。

修改 src/ui/{game,guide,lessons}.ts、src/ui/mentor.css、src/core/run.ts、vite.config.ts、tests/core.test.ts、README.md。330 項測試、兩種建置、e2e 四尺寸（0 個版面問題）、check-mentor、check-arena、奇境檢查通過。e2e 用 work/ 副本分尺寸執行，升星選招卡強制點擊。未測實體平板與正式帳號。

已部署遊戲提交 ae98bfd，Cloudflare Workers 版本 810119cd-e3ca-4e2c-ae2e-274c4c9410c8。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致，題庫 403、未登入雲端 401。GitHub Pages 工作流程 51355275369 成功，題庫檔已回 404。

體檢第二批尚未做：典故題增加。

## 2026-12-22 答題版面與直向布陣捷徑（已正式部署）

Muse 建議第二批。招賢令 22 與 23 的差異不是算錯：以模擬帳號重現，結算 22 枚，回江山圖打開「好漢圖鑑」完成新手任務再得 1 枚，客戶端與伺服器全程一致。任務提示改寫出任務名稱與現有枚數。

寬 901 以上且高 960 以下時收緊答題卡，作答後選項在左、解析在右，答題小結的地形與天氣並排。1366×650 作答後原需捲動 267 像素才看得到「下一題」，現在直接可見（1280×600 遇長題仍需小幅捲動）。橫向布陣原本就沒有裁切，未改。寬 900 以下的石碣在戰場下方，「開戰」旁新增「到下方敲鐘」捷徑。手機長題與小結仍需捲動。

修改 src/ui/{game,mentor}.ts、src/theme-battle.css。327 項測試、兩種建置、check-mentor、e2e 四尺寸跑完，只剩原有的教學「？」與新手任務鈕高度不足。e2e 使用 work/ 的本機副本分尺寸執行，升星選招卡改強制點擊。量測與重現腳本為 work/batch2.mjs（參數：埠號、layout 或 ticket、檔名標籤）。未測實體平板。

已部署遊戲提交 06877c7，Cloudflare Workers 版本 8b37b1cd-acf4-40b2-aa59-a8fed3e6be5a。發布前重跑 327 項測試與兩種建置通過。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致，未登入讀取題庫回傳 403。未使用正式師生帳號試玩。

## 2026-12-22 銀兩提醒、敗因建議與文案修正（已正式部署）

依 Muse 試玩建議完成第一批。開戰前還能敲鐘 3 次以上時顯示提醒，魔王波另跳出一次確認。全卷失敗與死守梁山結束時，列出最多 2 句敗因建議及銀兩、星數、魔王體力、弱點。答對也顯示題庫解析。題目銀兩改含士氣加成，結算分列保底與答題收入，倍速鈕改顯示目前速度，新手任務獎勵與絕境逆轉條件改寫清楚。答題時的提示移到上方，避免蓋住「下一題」。戰鬥數值未改。

判斷依據：答對率 93%、8 卷各 60 局的簡化模擬，每波最多轉 3 次且滿 6 人就停，過關率 40～58%，銀兩花光則 98～100%。因此不降低魔王血量，也不調高敲鐘價格。

新增 src/core/advice.ts、tests/advice.test.ts，修改 src/ui/{game,siege,mentor,command,guide}.ts、src/theme-battle.css。327 項測試、兩種建置、check-mentor 通過。Chrome 模擬 390、1024、1366、1920 寬檢查新畫面，e2e 四尺寸跑完，只剩原有的教學「？」與新手任務鈕高度不足 43 像素。手機 e2e 曾卡在升星選招卡的滑鼠懸停位移，改用強制點擊的本機副本後跑完，scripts/e2e.ts 未改。檢查腳本為 work/advice-check.mjs，伺服器已關閉。未測實體平板。

已部署遊戲提交 ac39c9c，Cloudflare Workers 版本 08443363-bef5-4f85-ada2-2de4c69cbf3e。發布前重跑 327 項測試與兩種建置通過（兩種建置同時執行曾有一個失敗，原因未查明，分開跑即成功）。正式站首頁、擂臺頁、程式與樣式共 11 個檔案與本機一致。未登入讀取題庫回傳 403。未使用正式師生帳號試玩。

第二批已完成，見上一節。

## 2026-12-21 擂主榮耀與梁山奇境已正式部署

擂臺維持 6 對 6 與原戰力。新增主將皇冠、紅袍、烈焰、金龍、黑金光環，挑戰前對峙、換主演出、失守通知、重播、反攻及同班週榜。梁山奇境為獨立 10 層分岔路線，使用現行題庫，每戰 3 題。3 位隨機好漢、24 種可疊加祕笈、商人、休息、奇遇、隱王與兩場關主戰。伺服器依帳號保存狀態，以版本號拒絕過期操作，雙端共用戰鬥規則。答題途中離開會重抽題組，戰鬥途中離開會重演同一場。

改動在 server/{arena,realm,worker}.ts、src/arena/{game.js,glory.css}、src/realm/、src/core/battle.ts、src/render/battleView.ts、src/ui/{lobby.ts,recruit.css}、public/assets/realm/、tests/{arena.test,cloudFixture}.ts、scripts/play-realm.mjs、README.md 與 CLAUDE.md。雙擊本機 work/梁山試玩.cmd 可用模擬班級體驗，關閉 Chrome 試玩視窗會清空測試紀錄並停止服務。work/ 不提交。

npm.cmd test 共 323 項通過，build、build:online 通過。Chrome 模擬觸控測試 scripts/check-arena.mjs 與 scripts/play-realm.mjs --check 通過，含 390、1024、1366、1920 寬度、4 場連戰、失守反攻、奇境戰中離場與選完祕笈後續玩。固定亂數的伺服器測試通過全部 10 層。尚未驗證實體平板、正式帳號跨裝置、真實班級與長期平衡。

已部署遊戲提交 949ca11，Cloudflare Workers 版本 506093be-96a5-4f6b-af8b-2dcbb42fe726。發布前重跑 323 項測試、一般建置與正式建置均通過。正式站首頁、擂臺、程式、樣式及奇境美術共 14 個檔案與本機完全一致。未登入讀取奇境進度回傳 401。

## 2026-12-21 梁山三大擂臺、食物血條與全螢幕答題

每班 3 位初代擂主，勝者接任並原陣守擂，每人限一臺。記錄守擂場次、連勝、最高連勝及任內稱號，可卸任。一般同班防守和練習賽分開。敵我頭頂及隊伍欄改用雞腿或魚乾。答題填滿遊戲視窗，長題和附圖可捲動。

改動在 arena.html、src/arena/{game.js,duel.d.ts}、server/{arena,worker}.ts、scripts/check-arena.mjs、tests/arena.test.ts、README.md 和 CLAUDE.md。321 項測試、一般和線上建置、Wrangler dry-run、Chrome 模擬 390、1024、1366、1920 寬度與長題附圖通過。workerd 本機 30 個測試帳號搶同一臺，僅 1 位接任，其餘 29 場保留戰報。測試伺服器已關閉。尚未實測實體平板或真實全班。

已推送遊戲提交 `69f27f3`，Cloudflare Workers 版本 `c768094e-69bc-418c-871e-19893681511c`。正式站首頁、擂臺、程式、樣式、血條與特效共 14 個檔案和本機一致，GitHub Pages 發布成功。未登入讀取擂臺與雲端回傳 401，題庫 403。Chrome 在正式站前端以本機模擬帳號與 API 驗證挑戰、戰報、雙方血條、4 種尺寸全螢幕答題、長題附圖和練習賽通過。未使用真實師生帳號。

## 2026-12-20 梁山擂臺 B 已正式發布

遊戲提交 `969f51c` 已推送 main，Cloudflare Workers 版本 `7d2df72e-cee4-4ad6-a926-98ebaa805966`。江山圖「梁山擂臺」提供同班編號、登錄／撤下防守、練習賽、正式抽題、6 對 6、伺服器重新結算及雙方各 10 場戰報。使用獨立的 PLAYERS 實例，沒有改動原存檔。未加入段位或發獎。限制與操作見 README.md。

改動在 arena.html、src/arena/、src/ui/{lobby,campaignMap,portrait}.ts、src/ui/recruit.css、server/{worker,arena}.ts、vite.config.ts、tests/{cloudFixture,arena.test}.ts、scripts/check-arena.mjs 及 README、CLAUDE。依裝置選特效圖集，調節畫布與幀率，離場釋放角色背景，擂臺開啟時暫停江山圖重繪。

320 項測試、一般與線上建置、Wrangler dry-run 通過。Chrome 390、1024、1366、1920 寬模擬師生系統中的兩名學生，低記憶體觸控設定連續 4 場、重播、練習與離場通過。本機 workerd SQLite 30 個模擬帳號並行通過。正式站 12 個檔案與本機一致，匿名擂臺與雲端回傳 401、題庫 403。正式前端搭配攔截 API 的模擬學生通過，正式帳號、實體平板連續試玩及真實全班負載尚待驗證。測試伺服器已關閉。

## 2026-12-20 梁山擂臺 B 兩軍交鋒（僅本機）

老師擱置山寨經營，保留前版。直接開啟 `work/梁山擂臺試玩.html`。原始碼、打包與驗證在 `work/arena/`，執行 `node work/arena/build.mjs` 重新產生頁面和 game.js。沿用 Battle 及原美術、特寫、音效。12 將、4 兵種、3 支模擬隊、5 題練習、本機最近 10 場戰報與重播。未接正式名單、雲端與題庫。等老師試玩回饋。

180 場模擬、318 項測試、一般及線上建置通過。Chrome 390、1024、1366、1920 寬操作通過，1366 寬另核對完整重播戰績。未驗實體平板及真人班級平衡。未啟動伺服器，未提交、推送或部署，HEAD 9a5c975，正式遊戲仍為 d6b0c9b。

## 2026-12-20 梁山泊經營 B 版（僅本機試玩）

直接開啟 `work/梁山泊經營試玩.html`。素材與驗證腳本在 `work/village/`，沿用 public 的武將與配樂。6 位好漢、6 棟建築各 3 級、5 種奇遇、物資收取、日夜切換。進度限同瀏覽器本機，未接正式帳號與題庫。等老師試玩回饋。

318 項測試及兩種建置通過。Chrome 以 390、1024、1366、1920 寬測試升級、收取、對話、奇遇、日夜、重載與重建，升滿測試使用模擬資源。未測實體平板。未啟動伺服器，未提交或部署，HEAD 9a5c975，正式遊戲維持 d6b0c9b。

## 2026-12-20 吳用新手教學與天罡附體正式發布

- 遊戲提交 `d6b0c9b`，Cloudflare Workers 版本 `bb7e2e5e-ccf2-4c46-9ecb-77b184630666`。下方兩項功能已合併發布。帳號、教學與新手任務存檔沿用既有綁定。
- 發布前重跑 318 項測試、一般與線上建置，以及 390、1024、1366、1920 寬的新手流程與附體演出檢查，均通過。本機測試伺服器已關閉。
- 正式站核對首頁、主程式、樣式、卡面與背景等 139 個檔案，均與本機相符。已確認教學與天罡附體文字在正式主程式中，舊事件 tigerRun 已移除。匿名讀取題庫回傳 403，雲端存檔與教師名單回傳 401。未以正式師生帳號操作或實測實體平板、全班負載。

## 2026-12-20 吳用新手教學與任務 A＋B＋C＋D（發布前紀錄）

- 37 組情境教學，依當前頁面顯示聚光框、指向箭頭與吳用頭像。從江山圖「新手任務」管理自動教學，右側「？」重看。單人戰鬥與計時答題在教學中暫停，全班討伐只在入房前導覽。
- 7 項操作任務加全完成禮共 10 枚，獨立於初始招賢令。伺服器依帳號與領取紀錄去重，部分單人操作由客戶端回報。舊帳號可依寨主、通關與已抽卡紀錄補認。進度、略過與發獎說明見 README.md。
- 本次未提交變更包括 src/core/onboarding.ts、src/ui/{mentor.ts,mentor.css,lessons.ts}、src/main.ts、src/save/{save,cloud}.ts、src/ui/{captain,command,game,lobby,recruit}.ts、src/render/battleView.ts、server/vault.ts、tests/onboarding.test.ts、scripts/{e2e.ts,check-mentor.mjs}、README.md、CLAUDE.md。另包含下方天罡附體尚未提交的改動。HEAD 1e91fb7，兩項功能都未推送或部署。
- 318 項測試、一般及線上建置、git diff --check 通過。用 node --import tsx scripts/check-mentor.mjs 測試 Chrome，主流程檢查 390、1024、1366、1920 寬。含答題與戰鬥暫停、重看、略過、換裝置及師生導覽，使用本機測試名單、SQLite、模擬題庫狀態、固定首轉與快轉勝利。伺服器已關閉。未驗證正式師生帳號、實體平板或全班同時使用。

## 2026-12-20 天罡附體取代猛虎出沒（發布前紀錄）

- 每波隨機事件用「天罡附體」取代「猛虎出沒」。存活武將隨機一人獲得 10 秒覺醒，立即施放額外絕技。近戰可投向最近的敵人，索超立即重擊，吳用需有可倒戈的小兵。無合適對象改出寶箱。永久覺醒、三星絕技、天降神兵和猛虎魔王維持原規則。
- 未提交檔案包含 src/core/battle.ts、src/render/{awakening,battleView,ultimateScene}.ts、src/ui/awakening.css、src/ui/{command,guide}.ts、tests/awakening.test.ts、README.md 和 CLAUDE.md。絕技佇列記錄施放當下的造型，避免提前結算讓特寫變回普通版。
- npm.cmd test 共 315 項通過，build 及 build:online 通過。Chrome 以林沖測試附體特寫、戰場造型、提示與說明頁，390、1024、1366、1920 寬均通過。本機伺服器已關閉。尚未驗證實體平板與正式環境。HEAD 1e91fb7，本次尚未提交、推送或部署。

## 2026-12-20 跨裝置同步與教師獎勵 A＋B＋C 正式站已發布

- 同帳號同步卡冊、招賢明細、保底、信物、名場面與既有存檔。江山圖顯示同步狀態。教師可查詢學生卡冊與紀錄、批次發放或補發。首次移轉、衝突和補發方式見 README.md。
- 本次變更包含 server/worker.ts、server/vault.ts、wrangler.jsonc、src/main.ts、src/save/{cloud,protocol}.ts、src/ui/{account,campaignMap,captain,cloudDesk,game,lobby,raid,recruit,siege}.ts、src/ui/cloudDesk.css、tests/{cloud.test,cloudFixture}.ts 及 README.md、CLAUDE.md。
- npm.cmd test 通過 27 個檔案、286 項測試，build 與 build:online 通過。Wrangler dry-run 和本機 workerd SQLite 十連抽、重送、紀錄回讀通過。Chrome 模擬 390、1024、1366、1920 寬，測試帳號跨情境讀取、教師查詢、故意丟失抽卡與補發回覆後重試通過。測試伺服器已關閉。
- 遊戲提交 91cceef，正式站於 2026-12-19 部署 Cloudflare Workers 版本 4cf2bda2-9e9a-45cf-8e4b-c71206b86cea，已綁定 PLAYERS、ROOMS 及 ACCOUNTS。12 月 20 日核對正式站首頁、程式、樣式與卡面等 139 個檔案，全部與本機建置相符。未登入讀取題庫回傳 403，存檔與教師名單均回傳 401。
- 尚未使用正式師生帳號驗證名單與實體跨裝置同步，也未測全班負載。請先用原裝置登入移轉，舊版只保留最後一批抽卡明細。原始本機存檔可自行修改。

## 2026-12-19 聚義招賢 A＋B＋D 正式發布

下方本機版已發布，遊戲提交 `962055c`，Cloudflare Workers 版本 `7d1c8469-da1b-4e4a-bc02-cab6b84d863f`。發布前重跑 281 項測試、一般與線上建置及模擬錯題訂正、討伐重領測試均通過。正式站首頁、主程式、樣式、130 張卡面素材、4 張背景與虎圖合計 138 個檔案，逐一比對均與本機相符。未登入要求題庫回傳 403。獨立試玩的加令功能沒有發布。未測真人班級與實體平板，卡冊仍依帳號存於本機瀏覽器。這筆交接紀錄與遊戲提交一起推送 main。

## 2026-12-19 聚義招賢 A＋B＋D（發布前紀錄）

江山圖加入免費單抽與十連、保底及 SP 自選、26 位武將的 130 款收藏卡面、信物換情義或造型、6 張附閱讀挑戰的名場面。卡面沿用現有素材，亮相有台詞及專屬音效。遊戲內依 recordKey 保存於本機瀏覽器，沒有雲端同步。未加入神兵池或新 SP 戰鬥造型。機率、招賢令來源與首次獎勵起算方式見 README。work/聚義招賢試玩.html 是獨立展示，重整清空，關閉聚義堂可加 50 枚試玩令，不放進正式站。

未提交的變更有 README、CLAUDE、src/main.ts、save/save、core/recruit、data/tales、render/battleView、ui 的 game、lobby、raid、recruit.ts、recruit.css、taleArt.ts 和 tests/recruit.test.ts。281 項測試、兩種建置通過。Chrome 檢查 390、1024、1366、1920 寬度。一般戰役測試前三尺寸以 1920、1366、1024 的順序通過，390 的滑鼠選招等待位置穩定逾時，改用 work/mobile-recruit.ts 模擬觸控重跑通過至結算。另驗證十連、存檔接續、額度不足回復、SP 自選、信物、帳號隔離、名場面、整備全對、錯題首次訂正、模擬 SSS 與討伐勝利防重領。未測實體平板及真人班級連線。伺服器已關閉，未推送或部署，GitHub main 仍為 ece3013，正式站遊戲為 a02e81c。

## 2026-12-19 戰鬥特效、覺醒美術與戰場奇遇正式發布

下方三段本機紀錄已合併發布。遊戲提交 `a02e81c` 共 35 個檔案，Cloudflare Workers 版本 `87b9c743-f8f9-43d3-a8cc-e7775e73a7fc`。發布前 274 項測試、一般及線上建置均通過。正式站首頁、主程式、樣式、3 套特效圖集、2 份授權與來源文件、3 張奇遇素材及 78 張覺醒圖，共 89 個檔案與建置內容逐位元組一致。未登入直接要求題庫回傳 403。未測正式帳號完整遊戲與實體平板。本段僅補記部署，GitHub Pages 狀態請查本次 main 推送的 Actions。

## 2026-12-19 戰場奇遇美術（本機待發布）

延續下方未提交的戰鬥更新。新增 src/render/flood.ts、scripts/bake-incidents.mjs、public/assets/fx/field 的 current、foam、chest 三張 WebP 與 tests/flood.test.ts。修改 render 的 awakening、battleView、fieldArt，ui 的 command、awakening.css 和 README。洪水改為浪頭、水面、白沫、受推退小兵的水花和退潮，沿用事件時間。調整火場、霧氣、援軍、奇襲、猛虎、寶箱與單挑造型。糧草車保留原圖。本次未改戰鬥規則。

274 項測試、一般與線上建置通過。用本機 Chrome 檢查 4 種寬度洪水、減少動態、各奇遇畫面與 3 種點擊獎勵。work/洪水退敵.webp 為 8 秒模擬展示。尚未測實體平板，未提交、推送或部署。舊離線對照不含本次修改。

## 2026-12-19 戰鬥資源最佳化（本機待發布）

接續下方未提交的戰鬥特效。修改 README、package.json 與鎖檔、scripts/bake-pixelfx.mjs、public/assets/pixelfx、render 的 autoQuality、battleView、pixelCombat、ultimateScene，ui 的 game、portrait、previewUltimate，以及 autoQuality、battleAssets、pixelCombat 測試。圖集改用 sharp 製作三種 WebP，每次只下載一種。依裝置選初始畫質，沿用幀率自動升降。覺醒戰鬥與絕技只預載當前造型。

271 項測試及兩種建置通過，檢查 390、1024、1366、1920 寬戰場與 26 位命中特效。work/opt-cost.mjs 在 Chrome 軟體繪圖模擬 6 位覺醒武將對 12 名敵人，圖片解碼估算由 73.2 MiB 降為高 61.2、中 49.9、低 46.0 MiB。未測實體平板或總記憶體。舊離線對照頁仍是最佳化前版本。尚未提交、推送或部署，版本同下。

## 2026-12-19 戰鬥特效與覺醒原畫（待發布）

D 方案已完成本機版。單人戰役接入 26 位好漢的 78 張覺醒圖，覺醒優先於收藏濾鏡，原穿戴紀錄保留。班級共同討伐維持原樣。PixelFX 特效圖集共 48 組、每組 12 格，保留 MIT 與來源聲明。`work/梁山演武場.html` 為離線無聲預覽，使用示範敵人和數值，不上傳。

改動包含 README、CLAUDE、`scripts/bake-pixelfx.mjs`、`public/assets/pixelfx/`、`src/core/battle.ts` 的視覺事件標記、`src/render/` 的 awakening、battleView、ultimateScene、pixelCombat、pixelRows、`src/ui/` 的 awakening、game、heroCard、portrait、previewUltimate 與 `tests/` 的 awakening、pixelCombat。重製方式見 README。

267 項測試、兩種建置與四尺寸完整流程重跑通過。第一次流程執行中頁面重載，重跑期間避免改檔。已檢查 26 位特效和覺醒圖，208 場前後模擬一致，660 格低畫質與減少動態檢查通過。未測實體平板。本次尚未提交、推送或部署，線上仍為 `b30d646`，GitHub main 停在 `5d50895`。

## 2026-12-18 好漢圖鑑覺醒分頁（正式站已發布）

遊戲提交 `b30d646`，Cloudflare 版本 `ff4c2b4d-f023-45ce-82ab-8a2556845197`。263 項測試及兩種建置通過。正式站首頁、JS、CSS 與 78 張覺醒圖共 81 個檔案，逐一比對均與本機建置相同。已更新 `src/ui/heroCard.ts`、`lobby.ts`、`awakeningPage.ts`、`awakeningPage.css`、`public/assets/awakened/`、README 與交接手冊。未測實體平板及正式帳號登入後操作。

## 2026-12-18 好漢圖鑑覺醒分頁（本機）

「好漢圖鑑」已收服武將的資料卡新增「覺醒形態」，可提前比較與放大原始及覺醒站姿、出招、頭像，查看能力與目前帳號的試煉進度。更新 src/ui 的 lobby.ts、heroCard.ts、新增 awakeningPage.ts 與 CSS、public/assets/awakened 下 78 張 WebP、README.md 和 CLAUDE.md。原圖仍存於 work/awakening26。未換戰鬥造型或更動存檔規則。263 項測試、兩種建置、全部 78 組對照及 390、1024、1366、1920 寬度的 Chrome 模擬檢查通過。未測實體平板。僅本機，尚未提交、推送或部署，上一版遊戲為 a392a4c。

## 2026-12-18 武將覺醒原畫（僅本機）

依林沖「風雪槍神」風格完成 26 位武將的站姿、出招、頭像，放在 `work/awakening26/` 的 `idle`、`attack`、`face`。開啟 `梁山覺醒圖鑑.html` 預覽，`梁山覺醒78張.zip` 含原圖、圖鑑與提示詞。78 張透明 PNG 均為 1254 × 1254，已核對縮圖、透明邊界、圖片解碼、檔案唯一性及壓縮檔完整性。圖鑑通過 390、1024、1366、1920 寬度測試。尚未接入遊戲或驗證實機戰鬥比例。本次未提交、推送或部署，遊戲維持 `a392a4c`。

## 2026-12-18 武將覺醒與戰鬥進化（已發布）

- 老師選 A、C，不做山寨經營。26 位好漢結義後完成試煉，自動解鎖稱號、戰場披風、星環、能力與剋敵加成。沿用角色圖、招式圖與武俠音效編排。新增 3 星流派、猛虎、洪水、寶箱、每局一次逆轉與 8 卷通關後的隱藏魔王問答及戰旗。舊存檔相容，詳見 README.md。試煉、戰旗放在各帳號本機 captain 的 trials、seals、banner。
- 本次改動的檔案為 README.md、CLAUDE.md、src/core 下的 awakening、battle、captain、run，src/render 下的 awakening、battleView，src/ui 下的 awakening.ts、awakening.css、captain.ts、command.ts、game.ts、guide.ts、sfx.ts 及 tests/awakening.test.ts。
- 22 檔 263 項測試、靜態與線上建置通過。Chrome 本機模擬 390、1024、1366、1920 寬度，指定戰況驗證選流派、收虎、洪水、逆轉、隱藏問答、授旗、情義簿及覺醒重播。腳本 work/ac-check3.mjs，測試伺服器已關。尚未用實體平板或真實班級試玩，未完整測試長期難度。已推送 GitHub main 並部署 [a392a4c](https://github.com/piliwu01/waterhero/commit/a392a4c)，Cloudflare 版本 5a9aa8dd-5ffb-4837-8f88-2bdf23656176。正式站首頁、2 個 JS、CSS、音效檔及來源紀錄共 6 檔與本機一致。

## 2026-12-18 武俠版全角色音效（已發布）

- 2026-12-18 已推送 GitHub main 並部署遊戲版本 [7695b18](https://github.com/piliwu01/waterhero/commit/7695b18)，Cloudflare 版本 `c713f82a-51c5-4e58-ae4d-50a0b1528d79`。發布前重跑 255 項測試及兩種建置通過。正式站首頁、2 個 JS、CSS、音效及來源檔共 6 檔與本機建置逐位元組一致，Chrome 成功解碼 37.6 秒音效。未使用真實學生帳號試玩。

- 老師選 C 並同意直接實作。26 位武將各有普攻、重擊及必殺技編排，涵蓋 4 類基礎兵、8 種轉職、10 種敵軍、16 位頭目。頭目技能依頭目分聲，同一頭目的招式共用。原戰鬥規則與配樂不變。
- 新增 `src/data/voices.ts`、`src/ui/wuxia.ts`、`public/assets/wuxia/`、`tests/wuxia.test.ts`。修改 `src/ui/game.ts`、`src/ui/sfx.ts`、`src/ui/previewUltimate.ts`、`src/render/battleView.ts`、`src/render/ultimateScene.ts` 及本手冊。音檔 47 格各 0.8 秒，前 42 格按 7 種基音、一般／重擊、3 種變化排列，後 5 格為合成音。出手與命中分開觸發，載入失敗回退原版。來源見 credits.txt。本機產製與試聽在 `work/wuxia/`，完整版開啟 `梁山全角色試聽.html`。
- 21 檔 255 項測試、靜態與線上建置通過，音檔雜湊相同。Chrome 四尺寸模擬登入及試聽頁版面通過，154 個試聽按鈕有觸發。快轉會清空戰鬥事件，另跑正常速度確認出手、命中、靜音與恢復，另測 26 位絕技預覽、16 位頭目、下載失敗回退。伺服器已關閉。未經人耳逐一確認或實體平板試玩。

## 2026-12-18 武俠版攻擊音效（早期試聽，已接續實作）

- 老師選 B，先聽 `work/wuxia/梁山兵器試聽.html` 再決定是否接進遊戲。素材為 Freesound CC0 與合成聲，來源列在頁尾。產製與驗證檔在同目錄，僅本手冊有追蹤中的修改。
- 252 項測試與兩種建置通過。Chrome 四種寬度、84 段音訊訊號、混戰對照與停止已檢查。待確認音色及實體平板聽感，未接戰鬥動畫。未提交、推送或部署，遊戲沿用 03e47b9。

## 目前狀態與接手方式

- 目前正式站與 GitHub 的遊戲版本為 a392a4c，已啟用武將覺醒與戰鬥進化。
- 實體平板待確認創角造型的點選與換色速度、混戰音效、配樂音量與 iPad 播放。
- 特殊配件是否用功勳或通關解鎖，老師尚未決定。背飾試過小樣，會被尾巴擋住，暫不做。

| 使用方式 | 能做什麼 | 注意 |
|---|---|---|
| Codex，開啟 `D:\waterhero` | 改檔、測試、畫圖，老師同意後提交與部署 | 會自動讀 `AGENTS.md`，接著讀本檔 |
| ChatGPT 網頁版，讀公開 GitHub | 讀程式、討論玩法、提出修改內容 | 看不到本機 `work/`、`music/` 與未推送的變更。改法需由 Codex 或 Claude 套用並測試，未測試不要宣稱完成 |

給 ChatGPT 的開場白：

```text
請接手「水滸英雄・梁山守寨」教學網頁遊戲，全程使用繁體中文。
專案：https://github.com/piliwu01/waterhero（本機位置 D:\waterhero）
請先讀 AGENTS.md，再讀 CLAUDE.md，最後依需要查 README.md。
先用幾句話告訴我目前進度、你能不能直接改檔與測試，再問我這次要做什麼。
有設計分歧時列 2～3 個選項讓我選。沒有我的同意，不要提交、推送或部署。
收工時在 CLAUDE.md 最上方補上這次的交接紀錄。
```

換回 Claude 時，說「開工，先看 ChatGPT 改了什麼」。Claude 會先比對 Git 與這份手冊。

## 2026-12-18 撤回 Kenney 音效檔（已發布）

- 老師在正式站聽過後覺得不好聽，要求還原為合成聲版本。以 `git revert` 撤回 36e2a76，刪除 `public/assets/sfx/`，`sfx.ts`、`battleView.ts` 與 9ee1066 相同。下一段的音檔紀錄已不適用，只供回溯，原始音效包仍在本機 `work/sfx-kenney/`。
- 252 項測試與兩種建置通過。遊戲版本 [03e47b9](https://github.com/piliwu01/waterhero/commit/03e47b9)。

## 2026-12-18 命中音改用 Kenney 音效檔（已撤回）

- 老師試聽後同意。`public/assets/sfx/` 放 16 個 Kenney Impact Sounds（CC0，附 `LICENSE-kenney.txt`），轉成 96 kbps 單聲道 MP3，共約 76 KB：刀 `blade-*`（impactMetal_light）、槍 `spear-*`（impactMetal_medium）、拳棒 `blunt-*`（impactPunch_medium）、箭 `arrow-*`（impactGeneric_light）、法術 `magic-*`（impactGlass_light）、重擊加層 `heavy-*`（impactSoft_medium）。依長度、起音、頻譜量測挑選。
- `src/ui/sfx.ts` 的 `preloadStrikes` 在戰場建立時整檔下載並解碼（正式站不支援分段下載），`playStrike` 優先播音檔、同兵器輪流換檔，我方挨打時低通 1800 Hz。爪牙沒有合適音檔，與未載好時都退回合成聲。檔案清單在 `SAMPLE_FILES`，換檔時同步更新。
- 原始音效包與試聽頁在本機 `work/sfx-kenney/`（`listen.html` 全部候選、`picks.html` 精選）。
- 252 項測試與兩種建置通過，瀏覽器確認 16 檔載入成功、播放路徑正確。老師已在本機試聽，實體平板未測。
- 遊戲版本 [36e2a76](https://github.com/piliwu01/waterhero/commit/36e2a76)。

## 2026-12-18 命中音依兵器分聲（已發布）

- `src/ui/sfx.ts` 新增 `playStrike(weapon, heavy, ally)`，合成刀「鏘」、槍「刺」、拳棒鞭「咚」、箭「咻噗」、法術「叮」、爪牙「嘶咬」六種聲音。音高每下隨機 ±8%，重擊多一層低頻。各兵器分開計算最短間隔，敵人打我方時音量較小、高頻壓低。
- `src/render/weapon.ts` 依原著兵器分類武將（名單外近戰當刀、遠程當箭），小兵看轉職與陣營，敵兵看 beast、ranged、cavalry 標籤。`battleView.ts` 的 `impact` 改呼叫 `playStrike`。新增兵器分類或武將時同步 `HERO_WEAPON`。
- 新增 `tests/weapon.test.ts`，252 項測試與兩種建置通過。瀏覽器實際播放 24 種組合無錯誤，但音色與音量未經人耳確認，實體平板未測。
- 遊戲版本 [9ee1066](https://github.com/piliwu01/waterhero/commit/9ee1066)。

## 2026-12-18 手機江山圖按鈕與 e2e（已發布）

- 手機寬度的江山圖底部功能列（`src/ui/siege.css`）及音樂、登出鈕（`src/atlas.css`）最小高度改為 44 像素。
- `scripts/e2e.ts` 版面檢查略過 `.atlas-viewport` 內的超出畫面判定（地圖預設放大可捲動），按鈕大小照查。
- e2e 四種尺寸結果為「都沒有發現版面問題」，兩種建置通過。遊戲版本 [713abbf](https://github.com/piliwu01/waterhero/commit/713abbf)。

## 2026-12-18 三路改為自由 2D 混戰（已發布）

- 老師選定：敵兵成群湧入、近戰衝向最近敵人、保留隱形前線、布陣區內任意擺。下方「三路守城」「布陣站位落地」「支援後歸隊」等紀錄已不適用，只供回溯。
- `src/core/battle.ts`：刪除 `LANES`、`laneOf`、`moveSupport`、換路邏輯。`gap` 以畫面距離計（y 乘 `yScale` 0.3，頭目上下先扣 `bossBand` 30）。`walk` 斜走、`separate` 讓同陣營主要往上下散開（`bodyGap` 4.5）。近戰出手距離多 `meleeSlack` 2。`sameRow` 改為上下 `band` 20 內，供隱形前線與橫掃、穿透類招式使用。`formPacks` 把 2.5 秒內的小兵每 3 隻編一群，同一高度、0.25 秒間隔出場。
- `src/render/battleView.ts`：`updateSpread` 改為照模擬位置平滑跟隨，布陣框拿掉分路線與路名。`game.ts`、`guide.ts`、`soldierJobs.ts`、README 移除三路文字，轉職清單改以上方、中間、下方標示。
- 難度：混戰集火較快，敵兵血量乘 `mixHp` 1.1。8 卷各 60 局，答對 50%／80%／90% 過關率為 71.3／97.4／98.8%，舊版 70.6／97.3／99.3%。
- 248 項測試與兩種建置通過。Chrome 模擬 1366 寬度可見斜衝圍攻、遠程留後。390 寬度、實體平板與拖曳手感未測。`scripts/e2e.ts` 已改用戰場 `px`、`py` 斜向拖曳，並只關閉仍開著的規則彈窗（收起動畫期間重複點擊會逾時）。四種尺寸重跑，拖曳全過，剩下的 46 項都是江山圖預設 1.5 倍放大造成的超出畫面誤報。
- 遊戲版本 [c0908b9](https://github.com/piliwu01/waterhero/commit/c0908b9)。

## 2026-12-18 命中閃白與擊退（已發布）

- `src/render/battleView.ts`。`flashOf` 讓挨打前 50 毫秒近全白（重擊 80），再 90 毫秒淡回，`drawSprite` 的 `flashed` 改成 0～1 濃度。
- 原本擊退與出招位移合併後被夾在 ±1 單位內，幾乎看不見。現在 `recoil` 的位移另外加在夾限之外，一般 2.5、重擊 4.5 單位（1366 寬約 20、36 像素），頭目乘 0.35。只影響畫面，不改戰鬥位置與數值。
- 249 項測試與兩種建置通過。Chrome 1366 寬度連拍可見挨打全白。擊退幅度未實際手感確認，實體平板未測。
- 遊戲版本 [cb5aec3](https://github.com/piliwu01/waterhero/commit/cb5aec3)。

## 2026-12-18 近戰貼身與換路斜走（已發布）

- 參考 SlotBound 影片的衝鋒感。近戰間距 `meleeGap` 8→5、隱形前線 `frontGap` 7→4（`src/data/constants.ts`），兩軍貼近、圖略重疊。
- `src/core/battle.ts`：換路不再停攻。`rowOf` 讓換路中的單位歸屬目的地那一路，`sameRow` 改用它，所以邊換路邊往前推進，走成斜線。`canHit` 規定近戰離目標橫列 `CROSS_HIT`（14）內才出手，遠程不限。敵兵同規則。
- 測試裡寫死 8 的距離改用 `C.battle.meleeGap`（core、formation），換路測試改為驗證「靠近即可邊走邊打」。測試迴圈要加 `!b.done`，否則戰鬥結束時間不前進會卡住。
- 249 項測試與兩種建置通過。8 卷新舊各 60 局模擬平均差 0.5 個百分點，答對 50% 時卷一 69→75%、卷三 70→76%，其餘差 3 個百分點內。Chrome 模擬 1366 寬度第 1 波可見柯基由下路斜衝上路。實體平板與小螢幕擁擠程度未看。
- 遊戲版本 [976922e](https://github.com/piliwu01/waterhero/commit/976922e)。
- 已接續完成命中閃白與擊退，見上一節。

## 2026-12-17 創角造型編輯（已發布）

- 創角與「更換行裝」改為左側大圖、右側「角色、衣色、頭飾」分頁，另有隨機造型。衣色 6 種，頭飾有斗笠、頭巾、簪花、書生帽。造型只影響外觀，四階服裝、情義簿、地圖頭像與開戰後的寨門指揮官都會套用。
- 存檔在 `captains[recordKey]` 加選填的 `dye`、`hat`，舊角色沒有這兩欄就照用原圖。id 定義在 `src/core/captain.ts`，只增不改。
- `src/render/captain.ts` 的 `dress` 疊圖並快取，衣服為灰階圖層乘上衣色。圖層在 `public/assets/captains/wear/`（144 檔），由 `scripts/make-captain-wear.py` 產生，需要本機 `work/outfit/raw/` 的原稿。第三階換的是披風與袖子，第四階換袍子、披風維持紅色。
- 戴頭飾的圖高 232，比原圖 208 高，`battleView.ts` 依圖片比例畫並固定腳底。改 `PAD` 時要同步 `WEAR_PAD`。
- 249 項測試與兩種建置通過。Chrome 模擬 390、1024、1366、1920 寬度的創角、重開、換裝、換回原樣與開戰，功勳和情義不變。390 寬度需捲動才看得到「上梁山」。實體平板未測。
- 遊戲版本 [0fd4304](https://github.com/piliwu01/waterhero/commit/0fd4304)，Cloudflare 版本 `05f8093e-b9fd-4193-80f2-a7171c21eb83`。兩站各比對 148 檔，均與本機建置一致。

## 2026-12-17 兵書書名被角標蓋住（已發布）

- 同種兵書 2 本以上時，「我的兵書」的書名會落在右上角 ×2 角標底下。`src/theme-pixel.css` 讓 `.book.owned b` 獨立一行，排在圖示下方。
- 247 項測試與兩種建置通過。Chrome 模擬 390、1024、1366、1920 寬度均無重疊，實體平板未測。
- 遊戲版本 [bca7f1e](https://github.com/piliwu01/waterhero/commit/bca7f1e)，Cloudflare 版本 `e6cbb8b0-5b8e-4aac-a485-228944d6198c`。兩站首頁、JS、CSS 與本機建置一致。

## 2026-12-17 背景配樂（已發布）

- 26 首 Suno 配樂接進各畫面，處理後的 MP3 在 `public/assets/music/`（約 65 MB、128 kbps），原檔 `music/` 不進 repo。
- `src/ui/music.ts` 負責播放。`gameTrack`、`battleTrack` 決定關卡曲目，`playMusic` 換畫面，`coverMusic` 給視窗用，視窗離開 body 後自動回原曲。`sfx.ts` 與配樂共用一個 AudioContext。
- Cloudflare 正式站對 Range 請求回 200，所以音檔整首抓成 Blob 再播，勿改回直接指定網址。
- 音樂鈕（開、小、關）放在標題、江山圖、關卡狀態列、答題橫幅、戰場與討伐投影台。討伐時學生端刻意不播。
- 247 項測試與兩種建置通過。Chrome 模擬逐畫面確認曲目與播放狀態。未實際聽過混音大小，未測實體平板與 iPad Safari。
- 兩站各比對首頁、JS、CSS、26 首音檔與音樂圖示，均與本機建置一致，標題曲在兩站都能播放。Cloudflare 版本 `047b1b6e-200a-4a96-8aab-6e6c73870d34`。

## 2026-12-16 最新交接

[正式站](https://waterhero.piliwu.workers.dev/waterhero/) 已部署遊戲版本 [83aca29](https://github.com/piliwu01/waterhero/commit/83aca29)。[GitHub Pages](https://piliwu01.github.io/waterhero/) 為登入引導入口。下方舊版資料只供回溯。

### 布陣站位落地

- 布陣三路原本間距過大，上路會站到天空。`src/render/battleView.ts` 的 `deployY` 改為上、中、下路腳底落在畫布高 64%、77.5%、91%，背景地面約從 57% 開始。調整間距時勿讓上路高過地平線。
- 布陣框線改深褐色，分隔線與路名標籤對齊各路。`scripts/e2e.ts` 的拖曳座標同步更新，該腳本尚未重跑。
- 241 項測試與兩種建置通過，Chrome 模擬 390、1024、1366、1920 寬度拖曳正常，僅實看景陽岡背景，實體平板未測。

### 支援後歸隊、陣亡淡出、血條圖案與 8 位頭目重畫

- 先前我方追小兵會擠到同一路，頭目登場後也不散開。`moveSupport` 改為剩頭目或場上暫無敵兵時，回到 `homeY` 那一路，手動集中的站位照舊。新兵預設站位改以 `homeY` 計算各路人數。
- 我方陣亡殘影改為約 0.9 秒淡出（`battleView.ts` 的 `ghostOf`）。
- 血條圖案改看物種，名單在 `src/render/hpFood.ts`。新增狗角色時要加入 `DOGS`。
- 244 項測試與兩種建置通過，8 卷新舊各 60 局模擬，過關率差距 2 個百分點內。實體平板未測。
- 卷五至卷八 8 位頭目（兀顏延壽、兀顏光、喬道清、田虎、杜壆、王慶、方天定、方臘）原為程式拼出的粗塊點陣圖，已由 Codex 重畫站姿、攻擊、頭像共 24 張。造型見 `scripts/art-prompts.md`，提示詞在本機 `work/newboss/`。出招圖的武器不可低於腳底，否則影子會偏。Chrome 已逐位查看戰場出招，頭像未逐頁查看。

### 敵軍奇襲辨識

- 新增 `public/assets/enemies/raider.png` 及 `public/assets/enemies/attack/raider.png`。僅奇襲改用紅巾蒙面黑貓，關卡莊丁不變。事件抽選後等開場喊話結束才出場，戰鬥照常進行。短暫紅色警示搭配專屬警號，伏兵標記保留到陣亡，吳用策反時加註倒戈。
- `src/ui/game.ts` 在開場喊話結束時解除 `openingCallPending`。抽選與出場分開處理，勿用固定戰鬥秒數取代，否則 2 倍速會讓伏兵提前出現。
- `src/data/enemies.ts` 的 `raider` 與莊丁共用基礎數值。畫面以 `raiderUid` 追蹤伏兵，勿讓標記和短暫橫幅一起消失。`src/ui/command.ts`、`src/command.css`、`src/ui/sfx.ts` 分別控制警示、樣式和警號。

### 三路守城

- 主線與無盡改為上、中、下三路，滿編自動分配每路 1 將 1 兵，可拖曳集中。頭目三路共戰，全班討伐投影維持原設定。
- 主要改動在 `src/core/battle.ts`、`src/render/battleView.ts`、`src/ui/game.ts`、`src/ui/guide.ts`。同步 README 及 core、formation 測試。
- `moveSupport` 決定實際換路，`updateSpread` 負責畫面分排。普攻只打同路或頭目，換路途中停攻，支援不覆寫下一波布陣。

### 接手後如何複驗

1. 跑文末 3 個驗證指令。針對三路檢查 `tests/core.test.ts`、`tests/formation.test.ts`，針對奇襲檢查 `tests/command.test.ts`。
2. 滿編後拖曳角色跨越三路，確認下一波保留站位。再測單人守中路、上下敵兵合圍與三路共戰頭目。
3. 用 2 倍速觀察開場喊話與奇襲順序。警號只響一次，靜音時仍有紅色提示。檢查橫幅消失後標記仍在，伏兵陣亡後移除。
4. Chrome 已模擬 390 × 844 和 1024 × 768 視窗，測試使用模擬登入與指定戰況。實體平板的觸控、音量、低效能裝置表現及整堂課試玩仍待確認。

## 2026-12-16 戰場美術更新（已發布）

- 新增 `src/render/fieldArt.ts`、`public/assets/fx/field/` 的 35 張 WebP、戴宗 `public/assets/fx/skills/express.png` 與 `tests/fieldArt.test.ts`。更新 battleView、ultimateScene、command、game、cinema 樣式及事件顯示。battle.ts 記錄突襲兵編號供旗幟跟隨，未調整戰鬥數值。
- 5 種事件、審判波、開場卷軸、天候、命中、升星、套索、8 種轉職徽章與 26 位武將必殺技已接圖。保留原貓狗角色及效能調節。
- 235 項測試全過，靜態與線上建置成功。Chrome 模擬登入與指定事件，驗證 3 種視窗、糧草車點 3 次得 20 兩、全武將招式繪製。尚未實測學生平板。預覽見本機 work/fx-check.png、work/ultimate-gallery.png。
- 2026-12-16 已推送 GitHub main（[30f672a](https://github.com/piliwu01/waterhero/commit/30f672a)），GitHub Pages 工作流程 49811293362 成功。兩站各比對首頁、JS、CSS 與 36 張圖，共 39 個檔案均與本機建置一致。交接手冊隨專案共編，`work/` 留在本機。本機測試伺服器已關閉。

## 2026-12-15 交接快照

- 遊戲已上線。[Cloudflare 正式站](https://waterhero.piliwu.workers.dev/waterhero/) 提供登入、遊戲與班級功能。[GitHub Pages](https://piliwu01.github.io/waterhero/) 為靜態備用入口，會引導到正式站登入。AGENTS.md 中「尚未設定」是早期部署狀態。
- 2026-12-15 當時版本為 [e7e7be1](https://github.com/piliwu01/waterhero/commit/e7e7be1edd0a0893f6daf5270c5560222f09bed9)。
- 上一版 `185dfed` 加入死守梁山、戴宗、組合技、必殺演出與自動效能調節。再前一版 `f218ed7` 完成題庫匯入、分頁教學、全螢幕戰鬥與敲鐘調整。初版規格與舊審查報告只供回溯。
- 沒有已指定的下一個開發項目。接手先看老師最新要求。先前只確認前三階段及指揮官方案 A1。改寫角色命運、多重結局、可探索山寨、跨裝置角色同步及無盡班級排行都尚未實作，未排入本次工作。

## 最近完成的玩法

1. 首次進江山圖建立梁山第 109 席，6 種貓狗、4 階服裝。整備答對每題加 1 功勳，每波結算。0、15、50、120 點依序為無名小卒、巡山隊正、守寨統領、梁山頭領。地圖左下角進情義簿，可更名、換造型及預覽四階行裝。
2. 主線 8 卷各有行前二選一，第一波結算回應選擇。選項改變對白，情義依整備答題累積。答對至少 1 題，出戰武將及本卷引路人各 +1，全對 +2，同人只算一次。26 位好漢各有原創私語。3 點相知、6 點並肩、12 點生死之交，需進情義簿手動結義。
3. 指揮官站在寨門，不占原有 3 位武將與 3 名小兵名額。答對 3 或 4 題，全軍首次受擊減傷 35%，全對保護前 2 次。並肩武將額外受護 1 次。全對且結義武將出戰時「同心守寨」全軍再加 1 次，多人不疊加。
4. 戰場上下工具列已套用梁山軍令牌。9 款圖示、木紋銅角、可用金邊、生效倒數、停用灰階。按鈕文字、軍令、價格由程式動態更新。老師以平板教學為主，優先保持大字和操作空間。

## 常改的檔案

| 功能 | 入口與注意事項 |
|---|---|
| 啟動與登入 | `src/main.ts`、`src/ui/account.ts`、`server/worker.ts`。所有人先登入，與題靈及取經 81 難共用帳密。ACCOUNTS 綁定 chinese-raid，ROOMS 綁定 ClassRoom。 |
| 存檔 | `src/save/save.ts` 的 `waterhero.save.v1`。只有 `captains[recordKey]`、`siegeRecords[recordKey]` 按登入帳號區分。主線解鎖、聚義點、收藏和錯題等仍共用瀏覽器存檔。共用平板切換學生時要留意，清除網站資料會失去本機進度。 |
| 角色與劇情 | `src/core/captain.ts`、`src/data/companions.ts`、`src/data/chapters.ts`、`src/ui/captain.ts`、`src/ui/captain.css`、`src/render/captain.ts`。保留舊造型編號順序，依序為橘貓、白貓、黑貓、柴犬、黑犬、柯基。 |
| 戰鬥 | `src/ui/game.ts` 串起答題、布陣、開戰、結算。`src/core/run.ts` 管本局流程，`src/core/battle.ts` 管即時戰鬥，`src/render/battleView.ts` 畫戰場。敲鐘留在戰場，避免重建畫布或重複發動護陣。 |
| 軍令牌 | `src/ui/command.ts`、`src/command.css`、`src/ui/cinema.ts`、`src/ui/cinema.css`、`src/ui/plaques.css`。同時檢查放大及縮小模式。 |
| 美術 | `public/assets/captains/` 含 24 張立繪及 24 張獨立頭像，`wear/` 是衣色與頭飾圖層，`public/assets/ui/orders/` 含 9 張圖示。新增人物沿用原武將的貓狗像素風、側身全身比例及宋代服飾。原圖、提示詞和測試截圖在本機 `work/`，不進公開倉庫。 |
| 其他玩法 | `src/core/endless.ts`、`src/ui/siege.ts` 管無盡。全班討伐看 `src/ui/raid.ts` 和 `server/`，題庫管理看 `src/ui/bank.ts`。 |

## 已確認的數值

- 主線每卷 6 波，第 3 波中頭目、第 4 波審判、第 6 波魔王。每波 5 題，答對 0～5 題攻擊倍率依序為 0.3、0.6、0.8、1、1.2、1.5。
- 每波轉陣從 8 兩起，每轉加 3 兩，緊急敲鐘另加 4 兩。每答對 1 題得 20 軍令，消耗 40 下令，當波有效。
- 卷一通關解鎖「死守梁山」。每 10 波循環，第 5 波中頭目、第 10 波魔王。魔王未倒時全滅或超時合計扣 7 城防，尚有城防就重新答 5 題重挑。打贏才選強化。每本天書每局限領一次。個人最高波次同分比整備正確率，離開後由第 1 波重開。

## 驗證與協作

- 目前版本（a392a4c）的 22 個測試檔、263 項測試全過，兩種建置成功並已部署。
- 本機以模擬帳號及快轉戰局驗證創角、對話、護陣、結義、換帳號、戰場切換與軍令牌版面。尚未以真實班級帳號在實體平板完成整堂課試玩。若安排課堂試玩，建議觀察共用平板換帳號、直向文字、低效能裝置與軍令操作。
- 共編開始先執行 `git status -sb`、`git log -3 --oneline`、`git diff`、`git diff --cached`。若另一方有未提交工作，先確認分工，保留對方變更。特別注意 `src/ui/game.ts`、`src/main.ts`、`src/save/save.ts` 等共用檔。
- 驗證用 `npm.cmd test`、`npm.cmd run build`、`npm.cmd run build:online`。版面測試可用 `npm.cmd run e2e`，只模擬登入。本機入口使用 `/waterhero/`。測試完關閉伺服器。
- 重要改動先與老師確認。老師要求時才提交與推送，部署需另有當次授權。推送 main 會觸發 GitHub Pages，Cloudflare 另用線上建置及 Wrangler 部署。公開倉庫排除憑證、學生資料、題庫原始 Excel、`work/`、`.wrangler/` 與 `.claude/`。
- 交班請記下日期、完成內容、改動檔案、測試結果、未驗證項目、提交及部署狀態，並同步 Obsidian 專案工作流程。

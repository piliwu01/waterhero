# AGENTS.md — waterhero

這份檔案記錄本專案的固定規則；進度、下一步與踩坑請看 Obsidian 駕駛艙 `waterhero/專案工作流程.md`。

## 專案概要

- 類型：教學網頁遊戲（學生用）
- 工作資料夾：`D:\waterhero`
- GitHub：<https://github.com/piliwu01/waterhero>（公開）
- 正式站：Cloudflare Workers <https://waterhero.piliwu.workers.dev/waterhero/>，登入、遊戲與班級功能都在這裡
- 備用入口：GitHub Pages <https://piliwu01.github.io/waterhero/>，只引導到正式站登入

## 開始工作前

1. 讀 `CLAUDE.md`。這是所有 AI 工具共用的交接手冊，最上面是目前狀態與接手方式，不限 Claude 使用。
2. 執行 `git status -sb`、`git log -3 --oneline`、`git diff`、`git diff --cached`。看到別人未提交的變更先問老師，不要覆蓋或還原。
3. 玩法與操作說明查 `README.md`，美術提示詞查 `scripts/art-prompts.md`。

## 工作規則

1. 回覆與文件一律使用繁體中文（zh-TW），程式識別字保留原文。
2. 有設計分歧時先列 2～3 個選項請老師選。
3. 本機實作並測試後，老師同意才部署；老師要求時才 commit 與 push。收尾時把「推送 GitHub」與「部署正式站」合成一個問題詢問。
4. 電腦只有 8 GB 記憶體：測試完立刻關閉本機伺服器。
5. 同一時間只由一個工具改檔。換手前先提交，或在 `CLAUDE.md` 寫明哪些檔案還沒提交。
6. 電腦是 Windows，檔案為 UTF-8。不要用 PowerShell 5.1 的 `Get-Content`／`Set-Content` 改寫中文檔，會變亂碼。
7. 收工時在 `CLAUDE.md` 最上方加一段：日期、完成內容、改動檔案、測試結果、未驗證項目、提交與部署版本。能使用 Obsidian 時同步駕駛艙。

## 驗證與部署

- 驗證：`npm.cmd test`、`npm.cmd run build`、`npm.cmd run build:online`，三項都要通過。畫面有改時，另外檢查 390、1024、1366、1920 寬度。
- 推送 main 會自動發布 GitHub Pages，不會更新正式站。
- 部署正式站：先 `npm.cmd run build:online`，再 `npx.cmd wrangler deploy`。部署後比對線上檔案與本機建置是否一致。

## 安全

- repo 是公開的：不得提交 token、密碼、API key、Admin 憑證、`.env`、學生姓名或成績。
- `work/`、`.wrangler/`、`.claude/` 不上傳 GitHub。

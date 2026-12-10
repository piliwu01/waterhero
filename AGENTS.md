# AGENTS.md — waterhero

這份檔案記錄本專案的固定規則；進度、下一步與踩坑請看 Obsidian 駕駛艙 `waterhero/專案工作流程.md`。

## 專案概要

- 類型：教學網頁遊戲（學生用）
- 工作資料夾：`D:\waterhero`
- GitHub：<https://github.com/piliwu01/waterhero>（公開）
- 部署目標：Cloudflare（Pages／Workers，尚未設定）；GitHub Pages 作為備用靜態網址

## 工作規則

1. 回覆與文件一律使用繁體中文（zh-TW），程式識別字保留原文。
2. 有設計分歧時先列 2～3 個選項請老師選。
3. 本機實作並測試後，老師同意才部署；老師要求時才 commit 與 push。
4. 電腦只有 8 GB 記憶體：測試完立刻關閉本機伺服器。

## 安全

- repo 是公開的：不得提交 token、密碼、API key、Admin 憑證、`.env`、學生姓名或成績。
- `work/`、`.wrangler/`、`.claude/` 不上傳 GitHub。

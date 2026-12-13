# 測試工具（不影響網頁版）

- `node tools/sim.js <局數> <難度> <完整牌組 1/0>`：不開畫面，4 個 AI 互打，檢查卡住、報錯、牌數守恆。
  - 難度：fool、dumb、normal、smart、crazy。`USE=1` 列出每種牌的使用次數；`MIX=crazy,smart,smart,smart` 指定各座位難度並統計勝場。
- `node tools/unit.js`：20 項擴充牌規則檢查（嘲諷、沉默、繳械、懸賞、誘餌、保險庫、替換、離間、牌組權重等）。
- 瀏覽器實測（Playwright）：先在專案根目錄跑 `python3 -m http.server 8765`，再跑 `python3 tools/ui1.py`（單機＋17 種擴充牌）、`ui2.py`（連線版，?local=1 兩個分頁）、`ui3.py`（暫停、思考時間）。截圖存到 shots/。

## 注意事項
- 先把訊息時間調快、回合時間調長：`C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5)`。
- AI 會跳出防禦、結盟等詢問視窗，測試要自動回答（點「不使用」或第一張牌）。
- 會開視窗的指令要用 `void Dlg.useCard(...)`，否則 evaluate 會一直等視窗關閉。
- 背景分頁的 `wait_for_function` 要加 `polling=500`。
- 每次測試限時 3 分鐘，跑完不管成功失敗都直接回報，不要自己反覆重試。

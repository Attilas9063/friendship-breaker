# 測試工具（不影響網頁版）

- `node tools/sim.js <局數> <難度> <完整牌組 1/0>`：不開畫面，AI 互打（`P=8` 指定人數，預設 4），檢查卡住、報錯、牌數守恆。
  - 難度：fool、dumb、normal、smart、crazy。`USE=1` 列出每種牌的使用次數；`MIX=crazy,smart,smart,smart` 指定各座位難度並統計勝場。
- `node tools/unit.js`：49 項規則檢查（擴充牌、v0.5.2 修正、D2 的通緝、策反、決鬥、替身、黑幕、抵抗、國王技能、升級棋子）。
- `WR=1 node tools/sim.js …`：另外列出每個國王技能、每種職業的勝率（平均勝率＝1／人數）。
- 瀏覽器實測（Playwright）：先在專案根目錄跑 `python3 -m http.server 8765`，再跑 `python3 tools/ui1.py`（單機＋17 種擴充牌）、`ui2.py`（連線版，?local=1 兩個分頁）、`ui3.py`（暫停、思考時間）、`ui6.py`（D2：升級、盜賊、替身、黑幕、通緝、策反、決鬥、狡詐、戰鬥爽、坦克、抵抗與決鬥的回應視窗）、`ui5.py`（D1：4／8 人弧形座位、對手小卡與放大面板、手機橫拿、8 人連線一局）。截圖存到 shots/。

## 注意事項
- 先把訊息時間調快、回合時間調長：`C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5)`。
- AI 會跳出防禦、結盟等詢問視窗，測試要自動回答（點「不使用」或第一張牌）。
- 會開視窗的指令要用 `void Dlg.useCard(...)`，否則 evaluate 會一直等視窗關閉。
- 背景分頁的 `wait_for_function` 要加 `polling=500`。
- 每次測試限時 3 分鐘，跑完不管成功失敗都直接回報，不要自己反覆重試。

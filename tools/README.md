# 測試與打包工具

- `node tools/rules.js`：現行規則檢查（改規則時一起補）。
- `node tools/unit.js`：用 v0.8.1 的設定檢查沒改過的舊規則。
- `node tools/sim.js 局數 難度 1`：AI 互打。難度 fool／dumb／normal／smart／crazy；環境變數 `P=8` 人數、`M=surv` 生存模式、`WR=1` 勝率統計、`SET='{"SKILLS":false}'` 覆寫規則常數、`CUT=id,id` 拿掉某些牌。
- `python3 tools/ui1.py`～`ui13.py`：瀏覽器實測，先在專案根目錄跑 `python3 -m http.server 8765`；連線用 `?local=1` 開多個分頁。可直接用的是 ui2（連線）、ui8（黑色牌與骰子）、ui9（單機和房間設定）、ui10（新手教學從頭玩到尾）、ui11（演出、音效、本局統計）、ui12（表情、對話、貼圖）、ui13（AI 說明頁、個性）；其他是舊選單寫的，用之前要先更新。跑之前先 `mkdir shots`。
- `node tools/duel.js 局數 人數 elim|surv 難度 [對照難度]`：1 個新 AI 對其他舊 AI 的勝率；`NEW=1` 全用新 AI。`node tools/pers.js 局數 人數 模式 難度`：各個性的勝率與行為。
- `node tools/habit.js 系列數 elim|surv smart`：用固定習慣的假真人連打 5 局，看 AI 讀不讀得到。
- 訓練超扯：`P=人數 node tools/train.js elim|surv 秒數 起點.json > a.json`（可同時跑兩份），再 `python3 tools/train.py 新起點.json 6 a.json b.json`，重複幾次後把倍率填進 js/brain.js 的 `TUNED`。改了規則或牌價後要重練。
- `python3 tools/build.py 輸出.html`：打包成單一 HTML。

規則常數都在 js/data.js 的 `C`。發新版時，`js/data.js` 的 VERSION 和 `index.html` 裡所有 `?v=` 要一起改（rules.js 會檢查），玩家才會自動更新。

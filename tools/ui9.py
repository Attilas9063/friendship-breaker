import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); er=[]
    for nm,w,hh in (('pc',1280,720),('ph',844,390)):
        x=b.new_context(viewport={'width':w,'height':hh}).new_page(); x.set_default_timeout(8000); x.on('pageerror',lambda e:er.append(str(e))); x.goto('http://localhost:8765/index.html'); x.click('text=不用，我很強'); x.click('text=單機遊玩'); time.sleep(.2); x.screenshot(path=f'shots/solo_{nm}.png')
        for t in ('8 人','生存模式','有點屌','關閉','不限時'): x.click(f'.seg .btn:has-text("{t}")')
        print([e for e in x.locator('.set-row label').all_inner_texts()],'選中',x.locator('.seg .btn.on').all_inner_texts())
        x.click('text=開始遊戲'); x.click('.king-pick .pc >> nth=1'); time.sleep(.5)
        print(x.evaluate("JSON.stringify([UI.g.st.players.length,UI.g.st.mode,UI.g.st.skillsOn,UI.g.turnTime,UI.g.st.players.find(p=>p.ai).ai])"),'技能按鈕',x.locator('.skill-btn').count())
        x.reload(); x.click('text=單機遊玩'); print('重開後記住',x.locator('.seg .btn.on').all_inner_texts()); x.click('text=返回'); print('主選單',x.locator('.main-btns .btn').all_inner_texts())
    y=b.new_context(viewport={'width':1280,'height':720}).new_page(); y.on('pageerror',lambda e:er.append(str(e))); y.goto('http://localhost:8765/index.html?local=1'); y.click('text=創建房間'); y.fill('.txt-in','房主'); y.click('.dlg .btn.ok'); y.wait_for_selector('text=複製邀請連結'); print('房間',y.locator('.set-row label').all_inner_texts()); y.screenshot(path='shots/room.png')
    y.click('.seg .btn:has-text("8 人")'); y.click('text=開始遊戲'); y.click('.king-pick .pc >> nth=0'); y.click('.dlg .btn.primary:has-text("準備")'); time.sleep(1); print('一個人開 8 人房',y.evaluate("Online.g.st.players.length+' 開始='+(Online.g.st.turnCount>0)"),'errors',er); b.close()

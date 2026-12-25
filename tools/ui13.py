# 新 AI：說明頁、AI 會講話、結算揭曉個性
import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); er=[]
    for nm,o in (('pc',dict(viewport={'width':1280,'height':720})),('ph',dict(viewport={'width':844,'height':390},has_touch=True,is_mobile=True))):
        x=b.new_context(**o).new_page(); x.set_default_timeout(9000); x.on('pageerror',lambda e:er.append(str(e))); x.goto('http://localhost:8765/index.html'); x.click('text=不用，我很強'); x.screenshot(path=f'shots/menu_{nm}.png')
        x.click('text=🤖 AI 強度'); time.sleep(.2); x.screenshot(path=f'shots/lv_{nm}.png'); x.click('.tabs .btn:has-text("個性")'); time.sleep(.2); x.screenshot(path=f'shots/per_{nm}.png'); x.evaluate("Dlg.closeAll()")
        x.click('text=單機遊玩'); x.click('.set-row .btn.q'); print(nm,'❓',x.locator('.ai-help').count()); x.evaluate("Dlg.closeAll()"); x.screenshot(path=f'shots/solo_{nm}.png'); x.click('.seg .btn:has-text("有點屌")'); x.click('.seg .btn:has-text("8 人")'); x.click('.seg .btn:has-text("生存模式")')
        x.evaluate("window.SAY=[];const o=Say.show;Say.show=e=>{SAY.push([PER[UI.g.ai[e.pid].per].name,(e.k==='A'?AI_LINES:Say[e.k])[e.i]].join(' '));o(e)};MSG_MS.fill(5);SPEED_MS.fill(20);0"); x.click('text=開始遊戲'); x.click('.king-pick .pc >> nth=0'); x.evaluate("UI.g.setAI(UI.me,'smart');0"); x.wait_for_selector('text=📊 本局統計',timeout=110000); x.click('text=📊 本局統計'); time.sleep(.3); x.screenshot(path=f'shots/end_{nm}.png'); print('AI 講話',x.evaluate("SAY")[:12]); print(x.locator('.award.wide').inner_text().replace('\n',' '))
    print('errors',er); b.close()

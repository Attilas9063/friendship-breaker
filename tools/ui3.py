import time
from playwright.sync_api import sync_playwright
errs=[]
def log(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':720})
    pg=ctx.new_page(); pg.set_default_timeout(15000)
    pg.on('pageerror', lambda e: errs.append('single: '+str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'fool'}))"); pg.reload(); pg.evaluate("MSG_MS.fill(40); SPEED_MS.fill(5)")
    pg.click('text=單機遊玩'); pg.locator('.opt-list .btn', has_text='傻子').click(); pg.locator('.opt-list .btn', has_text='3 個 AI').click(); pg.locator('.opt-list .btn', has_text='基本牌組').click(); pg.locator('.opt-list .btn', has_text='淘汰模式').click()
    log('time options', pg.locator('.opt-list .btn').all_inner_texts())
    pg.locator('.opt-list .btn', has_text='90 秒').click(); pg.click('.king-pick .pc >> nth=0')
    E=pg.evaluate
    def until(cond, t=60):
        end=time.time()+t
        while time.time()<end:
            if E(cond): return True
            n=pg.locator('#layer .mask .btn.no')
            if n.count(): n.last.click()
            elif pg.locator('#layer .mask .card').count(): pg.locator('#layer .mask .card').first.click()
            time.sleep(0.3)
        raise Exception('timeout: '+cond)
    log('turnTime', E('UI.g.turnTime'), 'cfg', E('App.cfg.turnTime'))
    until('UI.myTurn()')
    time.sleep(0.5); log('timer', pg.inner_text('#timer'))
    pg.click('.top-btns .btn >> nth=0'); time.sleep(1.5)
    log('paused', E('UI.g.paused'), 'overlay', pg.locator('.pause-ov').count(), 'timer', pg.inner_text('#timer'), 'free', E('UI.free()'))
    pg.screenshot(path='shots/8pause.png')
    pg.click('.pause-ov .btn'); time.sleep(1.2); log('resumed', not E('UI.g.paused'), 'timer', pg.inner_text('#timer'))
    # 不限時
    E("UI.g.endHumanTurn()"); E("UI.g.turnTime=0; UI.turnTime=0")
    until('UI.myTurn()'); time.sleep(0.5); log('unlimited timer', pg.inner_text('#timer'), 'deadline', E('UI.g.deadline'))
    # AI 回合暫停：AI 應該停住
    E("UI.g.endHumanTurn()"); time.sleep(0.2); E("UI.g.pause()"); t0=E('UI.g.st.log.length'); time.sleep(3); t1=E('UI.g.st.log.length')
    log('AI frozen while paused', t1-t0 <= 3, t0, t1); E("UI.g.resume()"); log('AI continues', until('UI.g.st.log.length>%d' % t1, 20))
    # 選單自動暫停
    pg.click('.top-btns .btn >> nth=1'); time.sleep(0.3); log('menu pauses', E('UI.g.paused')); pg.click('text=繼續遊戲'); time.sleep(0.3); log('menu resumes', not E('UI.g.paused'))
    # 連線
    H=ctx.new_page(); G=ctx.new_page()
    for x,n in ((H,'host'),(G,'guest')): x.set_default_timeout(15000); x.on('pageerror', lambda e,n=n: errs.append(n+': '+str(e)))
    pg.close()
    H.goto('http://localhost:8765/index.html?local=1'); H.evaluate("MSG_MS.fill(40); SPEED_MS.fill(5)")
    H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結')
    log('room time row', H.locator('.set-row', has_text='思考時間').inner_text().replace('\n',' '))
    H.click('.set-row:has-text("思考時間") .btn:has-text("不限時")')
    G.goto(H.input_value('.invite .txt-in')); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok')
    H.wait_for_function("Lobby.room.members.length===2", polling=500); H.click('text=開始遊戲')
    for x in (H,G): x.click('.king-pick .pc >> nth=1'); x.click('.dlg .btn.primary:has-text("準備")')
    H.wait_for_function("!Object.keys(Online.picks).length", polling=500)
    log('host turnTime', H.evaluate('Online.g.turnTime'), 'guest', G.evaluate('UI.turnTime'))
    time.sleep(1); H.click('.top-btns .btn >> nth=0'); time.sleep(1.5)
    log('host paused', H.evaluate('Online.g.paused'), 'guest sees', G.evaluate('UI.g.paused'), G.locator('.pause-ov').inner_text().replace('\n',' ') if G.locator('.pause-ov').count() else 'none', 'guest resume btn', G.locator('.pause-ov .btn').count())
    G.click('.top-btns .btn >> nth=0'); time.sleep(0.5); log('guest click -> still paused', H.evaluate('Online.g.paused'))
    G.screenshot(path='shots/9guestpause.png')
    H.click('.pause-ov .btn'); time.sleep(1.5); log('resumed both', H.evaluate('Online.g.paused'), G.evaluate('UI.g.paused'))
    log('errors', errs[:5]); b.close()

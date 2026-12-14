import time
from playwright.sync_api import sync_playwright
# D1 8 人：弧形座位、對手小卡與放大面板、單機選人數、8 人連線一局
U='http://localhost:8765/index.html'
FAST="C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5);"
errs=[]
def log(*a): print(*a, flush=True)
def watch(pg,n):
    pg.set_default_timeout(15000)
    pg.on('pageerror', lambda e: errs.append(n+': '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(n+': '+m.text))
def auto(pg, cond, t=60):
    end=time.time()+t
    while time.time()<end:
        if pg.evaluate(cond): return True
        n=pg.locator('#layer .mask .btn.no')
        if n.count(): n.last.click()
        elif pg.locator('#layer .mask .card').count(): pg.locator('#layer .mask .card').first.click()
        time.sleep(0.3)
    raise Exception('timeout: '+cond)
def single(pg, n, shot):
    pg.goto(U); pg.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'fool',turnTime:120}))"); pg.reload(); pg.evaluate(FAST)
    log('old 120 → ', pg.evaluate('App.cfg.turnTime'))
    pg.click('text=單機遊玩'); pg.locator('.opt-list .btn', has_text='傻子').click()
    log('count options', pg.locator('.opt-list .btn').all_inner_texts())
    pg.locator('.opt-list .btn', has_text=f'{n} 個 AI').click(); pg.locator('.opt-list .btn', has_text='完整牌組').click(); pg.locator('.opt-list .btn', has_text='淘汰模式').click()
    log('time options', pg.locator('.opt-list .btn').all_inner_texts())
    pg.locator('.opt-list .btn', has_text='60 秒').click(); pg.click('.king-pick .pc >> nth=0')
    auto(pg, 'UI.myTurn()')
    log(n+1, 'players', pg.evaluate('UI.g.st.players.length'), 'seats', pg.locator('.seat-o').count(), 'dots', pg.locator('.seat-o .dot').count())
    pg.screenshot(path=f'shots/d1_{shot}.png')
with sync_playwright() as p:
    b=p.chromium.launch()
    # 電腦：8 人與 4 人
    ctx=b.new_context(viewport={'width':1280,'height':720}); pg=ctx.new_page(); watch(pg,'pc')
    single(pg, 7, '8p')
    pg.click('.seat-o >> nth=3'); time.sleep(0.3)
    log('focus panel', pg.locator('.opp.focus').count(), pg.locator('.opp.focus .pc').count(), 'pcs')
    pg.screenshot(path='shots/d1_8p_focus.png')
    pg.click('.opp.focus .pc >> nth=0'); time.sleep(0.3)
    log('piece menu', pg.locator('.opt-list .btn').all_inner_texts()[:3])
    pg.locator('.opt-list .btn', has_text='攻擊').first.click(); time.sleep(1)
    log('attacks left', pg.evaluate('UI.g.P(UI.me).attacksLeft'))
    pg.evaluate("(()=>{const me=UI.g.P(UI.me); me.hand.push(S.newCard('steal')); UI.refresh();})()"); time.sleep(0.3)
    pg.evaluate("void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='steal'))"); time.sleep(0.4)
    if pg.locator('#layer .btn:has-text("使用")').count(): pg.click('#layer .btn:has-text("使用")'); time.sleep(0.3)
    log('target seats lit', pg.locator('.seat-o.hot').count())
    pg.screenshot(path='shots/d1_8p_target.png')
    if pg.locator('.seat-o.hot').count(): pg.click('.seat-o.hot >> nth=0'); time.sleep(0.8)
    pg.click('.top-btns .btn[title^="資訊"]'); time.sleep(0.3); pg.screenshot(path='shots/d1_info.png'); pg.keyboard.press('Escape')
    single(pg, 3, '4p')
    # 手機橫拿
    m=b.new_context(viewport={'width':844,'height':390}, has_touch=True, is_mobile=True); mp=m.new_page(); watch(mp,'phone')
    single(mp, 7, 'phone8')
    mp.tap('.seat-o >> nth=0'); time.sleep(0.3); mp.screenshot(path='shots/d1_phone8_focus.png')
    # 連線 8 人：房主＋7 個加入者，全部交給 AI 打完一局
    c2=b.new_context(viewport={'width':1120,'height':630})
    H=c2.new_page(); watch(H,'host')
    H.goto(U+'?local=1'); H.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'fool',full:true}))"); H.reload(); H.evaluate(FAST)
    H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結')
    H.click('.room-set .btn:has-text("8 人")'); link=H.input_value('.invite .txt-in')
    Gs=[]
    for i in range(7):
        G=c2.new_page(); watch(G,f'g{i}'); G.goto(link); G.evaluate(FAST); G.fill('.txt-in',f'玩家{i}'); G.click('.dlg .btn.ok'); Gs.append(G)
    H.wait_for_function("Lobby.room.members.length===8", polling=500)
    H.screenshot(path='shots/d1_room8.png')
    H.click('text=開始遊戲')
    for x in [H]+Gs: x.click('.king-pick .pc >> nth=1'); x.click('.dlg .btn.primary:has-text("準備")')
    H.wait_for_function("!Object.keys(Online.picks).length", polling=500)
    H.evaluate("Online.g.st.players.forEach(p=>Online.g.setAI(p.id,'fool'))")
    log('online players', H.evaluate('Online.g.st.players.length'), 'guest seats', Gs[0].locator('.seat-o').count())
    t0=time.time()
    H.wait_for_function("Online.g.st.over", polling=1000, timeout=120000)
    time.sleep(2)
    log('online over in', round(time.time()-t0), 's turns', H.evaluate('Online.g.st.turnCount'))
    hw=H.evaluate("JSON.stringify(Online.g.st.result.winners)")
    log('guests see result', [G.locator('.result').count() for G in Gs])
    Gs[3].screenshot(path='shots/d1_guest8.png')
log('errors', errs[:5])

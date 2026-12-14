import time
from playwright.sync_api import sync_playwright
# D3 生存模式：選模式、怨念空白 5 秒、淘汰變幽靈、幽靈三技能、結算名次；連線版加入者當幽靈
U='http://localhost:8765/index.html'
FAST="C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5);"
errs=[]
def log(*a): print(*a, flush=True)
def watch(pg,n):
    pg.set_default_timeout(10000)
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
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':720}); watch(pg,'single'); E=pg.evaluate
    pg.goto(U); pg.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'fool'}))"); pg.reload(); E(FAST)
    pg.click('text=單機遊玩'); pg.locator('.opt-list .btn', has_text='傻子').click(); pg.locator('.opt-list .btn', has_text='3 個 AI').click(); pg.click('text=完整牌組')
    log('modes', pg.locator('.opt-list .btn').all_inner_texts()[:2]); pg.locator('.opt-list .btn', has_text='生存模式').click(); pg.click('.opt-list .btn >> text=不限時')
    pg.click('.king-pick .pc >> nth=0'); log('mode', E('UI.g.st.mode'))
    auto(pg, 'UI.free()')
    # 怨念：自己的一張手牌空白 5 秒
    E("UI.fx({kind:'curse', pid:UI.me, uid:UI.g.P(UI.me).hand[0].uid})"); time.sleep(0.3)
    log('blank now', pg.locator('.hand .card.blank').count()); time.sleep(5.2); log('blank after 5s', pg.locator('.hand .card.blank').count())
    E("SPEED_MS.fill(600); MSG_MS.fill(300)")  # 淘汰後放慢 AI，避免測試途中遊戲就結束
    # 讓自己被淘汰
    E("(()=>{const g=UI.g, me=g.P(UI.me); me.pieces=me.pieces.map(()=>null); try{ g.survEnd([me]); }catch(e){} UI.refresh();})()"); time.sleep(0.5)
    log('out', E('UI.g.P(UI.me).out'), 'ghost bar', pg.locator('.ghost-bar').count(), 'my seat chips', pg.locator('.seat-o').count())
    pg.screenshot(path='shots/d3_ghost.png')
    # 搗蛋
    pg.locator('.ghost-bar .btn', has_text='搗蛋').click(); time.sleep(0.2); pg.click('.seat-o.hot >> nth=0'); pg.locator('.opt-list .btn', has_text='雞蛋').click(); time.sleep(0.3)
    log('throw anim', pg.locator('.throw').count()); pg.screenshot(path='shots/d3_throw.png')
    # 調皮：點小卡放大後點棋子
    pg.locator('.ghost-bar .btn', has_text='調皮').click(); time.sleep(0.2); pg.click('.seat-o.hot >> nth=0'); time.sleep(0.2)
    pg.locator('.opt.focus .pc, .opp.focus .pc.target').first.click(); pg.locator('.opt-list .btn', has_text='豬').click(); time.sleep(0.3)
    log('skins', E("UI.v.players.map(p=>p.skins.filter(x=>x).length)"), 'skin dots', pg.locator('.seat-o .dot.skin').count())
    pg.locator('.ghost-bar .btn', has_text='怨念').click(); time.sleep(0.3)
    log('used', E('UI.v.players[UI.me].ghost'), 'disabled', pg.locator('.ghost-bar .btn[disabled]').count())
    E("SPEED_MS.fill(5); MSG_MS.fill(40)"); auto(pg, "UI.g.st.over", 120); time.sleep(1.5)
    log('result', pg.locator('.result tr').count(), pg.locator('#layer h2').all_inner_texts()[-1:]); pg.screenshot(path='shots/d3_result.png')
    # 連線：加入者被淘汰後丟東西
    c2=b.new_context(viewport={'width':1120,'height':630}); H=c2.new_page(); G=c2.new_page(); watch(H,'host'); watch(G,'guest')
    H.goto(U+'?local=1'); H.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'fool',full:true}))"); H.reload(); H.evaluate(FAST)
    H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結')
    H.click('.room-set .btn:has-text("生存模式")'); link=H.input_value('.invite .txt-in')
    G.goto(link); G.evaluate(FAST); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok')
    H.wait_for_function("Lobby.room.members.length===2", polling=500); H.click('text=開始遊戲')
    for x in (H,G): x.click('.king-pick .pc >> nth=1'); x.click('.dlg .btn.primary:has-text("準備")')
    H.wait_for_function("!Object.keys(Online.picks).length", polling=500)
    seat=H.evaluate("Lobby.room.members[1].seat"); H.evaluate("Online.g.setAI(UI.me,'fool')")
    H.evaluate(f"(()=>{{const g=Online.g, p=g.P({seat}); p.pieces=p.pieces.map(()=>null); try{{ g.survEnd([p]); }}catch(e){{}} Online.flush();}})()")
    G.wait_for_selector('.ghost-bar', timeout=10000); log('guest ghost bar', G.locator('.ghost-bar').count(), 'mode', G.evaluate('UI.v.mode'))
    G.locator('.ghost-bar .btn', has_text='搗蛋').click(); time.sleep(0.2); G.click('.seat-o.hot >> nth=0'); G.locator('.opt-list .btn', has_text='大便').click(); time.sleep(1)
    log('host saw', [e['text'] for e in H.evaluate('Online.g.st.log') if '丟了' in e['text']])
    H.wait_for_function("Online.g.st.over", polling=1000, timeout=90000); time.sleep(2)
    log('guest result', G.locator('.result').count())
log('errors', errs[:5])

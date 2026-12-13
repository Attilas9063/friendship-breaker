import time
from playwright.sync_api import sync_playwright
U='http://localhost:8765/index.html?local=1'
errs=[]
FAST="C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5);"
def log(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':720})
    H=ctx.new_page(); G=ctx.new_page()
    for pg,n in ((H,'host'),(G,'guest')):
        pg.set_default_timeout(15000)
        pg.on('pageerror', lambda e,n=n: errs.append(n+': '+str(e))); pg.on('console', lambda m,n=n: m.type=='error' and errs.append(n+': '+m.text))
    H.goto(U); H.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'normal',full:false}))"); H.reload(); H.evaluate(FAST)
    H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok')
    H.wait_for_selector('text=複製邀請連結'); H.click('.room-set .btn:has-text("完整牌組")')
    link=H.input_value('.invite .txt-in'); log('link', link)
    G.goto(link); G.evaluate(FAST); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok')
    time.sleep(3); G.screenshot(path='shots/g0.png'); log('guest role', G.evaluate('Lobby.role'), G.evaluate('JSON.stringify(Lobby.info)'), 'host members', H.evaluate('Lobby.room.members.length'), errs)
    H.wait_for_function("Lobby.room.members.length===2", polling=500)
    assert H.evaluate("Lobby.room.settings.full")
    H.click('text=開始遊戲')
    for pg in (H,G): pg.click('.king-pick .pc >> nth=1'); pg.click('.dlg .btn.primary:has-text("準備")')
    time.sleep(3); log('picks left', H.evaluate('Object.keys(Online.picks)'), 'ready', H.evaluate('JSON.stringify(Online.ready)'), 'guest dlg', G.evaluate("[...document.querySelectorAll('#layer h2')].map(e=>e.textContent)"), 'host dlg', H.evaluate("[...document.querySelectorAll('#layer h2')].map(e=>e.textContent)"))
    H.wait_for_function("!Object.keys(Online.picks).length", polling=500)
    H.evaluate("Online.g.setAI(UI.me,'normal')"); log('started, full=', H.evaluate('Online.g.st.full'))
    seat=H.evaluate("Lobby.room.members[1].seat")
    E=G.evaluate
    def free(t=60):
        end=time.time()+t
        while time.time()<end:
            if E('UI.free()'): time.sleep(0.3); return
            n=G.locator('#layer .mask .btn.no')
            if n.count(): n.last.click()
            elif G.locator('#layer .mask .card').count(): G.locator('#layer .mask .card').first.click()
            time.sleep(0.3)
        raise Exception('guest not free')
    free(90); log('guest turn')
    H.evaluate(f"""(()=>{{const me=Online.g.P({seat}); me.coins=30; me.hand=[]; ['bounty','replace','truce','peek','intel','decoy','rob','disarm','taunt','spy'].forEach(id=>me.hand.push(S.newCard(id))); Online.flush();}})()""")
    time.sleep(0.5)
    def use(id): log('use', id); E(f"void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='{id}'))"); time.sleep(0.4)
    use('bounty'); G.click('.opp.target-p .nm >> nth=0'); G.fill('input[type=number]','4'); G.click('.dlg .btn.ok'); free(20)
    use('replace'); G.locator('.dlg .card', has_text='停戰').first.click(); G.locator('.dlg .card', has_text='窺探').first.click(); G.click('text=替換 2 張'); free(20)
    use('intel'); G.click('text=確定順序'); free(20)
    use('decoy'); G.click('.my-pieces .pc.target >> nth=0'); free(20)
    for id in ['rob','disarm','spy']: use(id); G.click('.opp.target-p .nm >> nth=1'); free(20)
    use('taunt'); free(20)
    time.sleep(1); G.screenshot(path='shots/6guest.png')
    log('host state: bounties', H.evaluate('Online.g.st.bounties'), 'taunts', H.evaluate('Online.g.st.taunts'), 'decoy', H.evaluate(f"Online.g.P({seat}).pieces.map(x=>x&&x.decoy?1:0)"), 'hand', H.evaluate(f"Online.g.P({seat}).hand.length"))
    log('guest sees status', E("Online.v.players.map(p=>JSON.stringify(p.fx)).join(' ')"), 'taunts', E('Online.v.taunts'), 'my decoys', E('Online.v.players[UI.me].decoys'))
    leak=E("Online.v.players.filter(p=>p.id!==UI.me).some(p=>p.hand||p.coins!==null||p.decoys||p.skill||p.pieces.some(x=>x==='king'||x==='guard'))")
    log('leak', leak)
    H.evaluate(f"Online.g.setAI({seat},'normal')")
    end=time.time()+120
    while time.time()<end and not H.evaluate('Online.g.st.over'):
        n=G.locator('#layer .mask .btn.no')
        if n.count(): n.last.click()
        time.sleep(0.5)
    G.wait_for_function('Online.v && Online.v.over', timeout=20000, polling=500)
    log('over host', H.evaluate('Online.g.st.over'), 'turns', H.evaluate('Online.g.st.turnCount'), 'guest over', E('Online.v.over'))
    time.sleep(2); G.screenshot(path='shots/7guestend.png')
    log('errors', errs[:6])
    b.close()

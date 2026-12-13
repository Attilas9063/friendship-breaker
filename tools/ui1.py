import time
from playwright.sync_api import sync_playwright
U='http://localhost:8765/index.html'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':720}); pg.set_default_timeout(15000)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    pg.goto(U); pg.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'normal',full:false}))"); pg.reload()
    pg.evaluate('C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5);'); pg.click('text=單機遊玩'); pg.locator('.opt-list .btn', has_text='一般：').click(); pg.click('text=完整牌組')
    pg.click('.king-pick .pc >> nth=2')
    E=pg.evaluate
    assert E('UI.g.st.full'), 'full deck'
    def until_free(t=60):
        end=time.time()+t
        while time.time()<end:
            if E('UI.free()'): time.sleep(0.2); return
            n=pg.locator('#layer .mask .btn.no')
            if n.count(): n.last.click()
            elif pg.locator('#layer .mask .card').count(): pg.locator('#layer .mask .card').first.click()  # 大風吹
            time.sleep(0.3)
        raise Exception('not free')
    until_free()
    E("""(()=>{const me=UI.g.P(UI.me); me.coins=30; me.hand=[]; ['bounty','replace','intel','decoy','spy','taunt','tax','rob','disarm','silence','limit','investigate','shuffle','sabotage','virus','divide','truce','peek'].forEach(id=>me.hand.push(S.newCard(id))); UI.g.st.alliances=[{a:(UI.me+1)%4,b:(UI.me+2)%4,color:'#e0a030'}]; UI.refresh();})()""")
    time.sleep(0.5); pg.screenshot(path='shots/1hand.png')
    card=lambda id: E(f"UI.g.P(UI.me).hand.find(c=>c.id==='{id}')||null")
    def use(id): print('use', id, flush=True); E(f"void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='{id}'))"); time.sleep(0.3)
    def wait_free(): until_free(20)
    use('bounty'); pg.click('.opp.target-p >> nth=0'); pg.fill('input[type=number]', '4'); pg.click('.dlg .btn.ok'); wait_free()
    print('bounty', E('UI.g.st.bounties'))
    use('replace'); pg.screenshot(path='shots/r0.png'); print('dlg cards', pg.locator('.dlg .card').count()); pg.locator('.dlg .card', has_text='停戰').first.click(); pg.locator('.dlg .card', has_text='窺探').first.click(); pg.click('text=替換 2 張'); wait_free()
    print('hand after replace', E('UI.g.P(UI.me).hand.length'))
    use('intel'); pg.wait_for_selector('text=確定順序'); pg.locator('.ord .btn', has_text='▶').first.click(); pg.screenshot(path='shots/2intel.png'); pg.click('text=確定順序'); wait_free()
    use('decoy'); pg.click('.my-pieces .pc.target >> nth=0'); wait_free()
    print('decoys', E('UI.v.players[UI.me].decoys'))
    for id in ['spy','disarm','silence','limit','investigate','shuffle','rob','sabotage','virus']:
        if card(id) is None: print('gone', id); continue
        use(id)
        if pg.locator('.opp.target-p').count()==0: print('no target', id); pg.keyboard.press('Escape'); continue
        pg.click('.opp.target-p >> nth=1'); wait_free()
    for id in ['taunt','tax']:
        if card(id): use(id); wait_free()
    if card('divide'): use('divide'); pg.click('.opp.target-p >> nth=0'); wait_free()
    print('alliances', E('UI.g.st.alliances.length'), 'taunts', E('UI.g.st.taunts'), 'fx', E('UI.g.st.players.map(p=>JSON.stringify(p.fx))'))
    time.sleep(1); pg.screenshot(path='shots/3status.png')
    E("UI.g.setAI(UI.me,'normal')")
    pg.wait_for_function('UI.g && UI.g.st.over', timeout=600000)
    time.sleep(2); pg.screenshot(path='shots/4end.png')
    print('turns', E('UI.g.st.turnCount'))
    pg.set_viewport_size({'width':844,'height':390}); time.sleep(0.5); pg.screenshot(path='shots/5mobile.png')
    print('errors', errs[:5])
    b.close()

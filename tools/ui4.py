# v0.5.2 實測：商店金幣不足變暗、不能行動的原因、資訊面板提示、破壞選牌視窗、卡牌編號
import time
from playwright.sync_api import sync_playwright
U='http://localhost:8765/index.html'
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':720}); pg.set_default_timeout(15000)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    pg.goto(U); pg.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'normal',full:false}))"); pg.reload()
    E=pg.evaluate
    E('C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5);'); pg.click('text=單機遊玩'); pg.locator('.opt-list .btn', has_text='一般：').click(); pg.locator('.opt-list .btn', has_text='3 個 AI').click(); pg.click('text=完整牌組'); pg.locator('.opt-list .btn', has_text='淘汰模式').click(); pg.click('.opt-list .btn >> text=不限時')
    pg.click('.king-pick .pc >> nth=2')
    end=time.time()+60
    while not E('UI.free()') and time.time()<end:
        n=pg.locator('#layer .mask .btn.no')
        if n.count(): n.last.click()
        elif pg.locator('#layer .mask .card').count(): pg.locator('#layer .mask .card').first.click()
        time.sleep(0.3)
    # 商店：金幣 3
    E('UI.g.P(UI.me).coins=3; UI.refresh()')
    E('void Dlg.shop()'); time.sleep(0.4); pg.screenshot(path='shots/4shop.png')
    pg.locator('.shop-grid .card', has_text='破壞').click(); time.sleep(0.3); pg.screenshot(path='shots/4poor.png')
    print('poor dialog', pg.locator('text=金幣不足，無法購買').count())
    pg.click('#layer .btn >> text=關閉'); pg.keyboard.press('Escape'); time.sleep(0.2)
    E("document.querySelectorAll('#layer .mask').forEach(m=>m.remove())")
    # 不能攻擊的原因：嘲諷
    o=E('(UI.me+1)%4'); t=E('(UI.me+2)%4')
    E(f'UI.g.st.taunts=[{{by:{t}}}]; void Dlg.pieceMenu({o}, UI.g.P({o}).pieces.findIndex(x=>x))')
    time.sleep(0.3); pg.screenshot(path='shots/4why.png')
    print('why text', pg.locator('.opt-list').inner_text())
    E("document.querySelectorAll('#layer .mask').forEach(m=>m.remove())")
    # 資訊面板提示
    E('void Dlg.info()'); time.sleep(0.2); print('info hint', pg.locator('text=資訊在打開面板時更新').count())
    E("document.querySelectorAll('#layer .mask').forEach(m=>m.remove())")
    # 破壞選牌視窗
    E("(()=>{const me=UI.g.P(UI.me); me.hand=[]; ['shield','truce','wind','coin'].forEach(id=>me.hand.push(S.newCard(id))); UI.refresh(); window._sb=Dlg.ask({kind:'sabotage',by:(UI.me+1)%4});})()")
    time.sleep(0.4); pg.screenshot(path='shots/4sab.png')
    pg.locator('#layer .card', has_text='停戰').click(); pg.locator('#layer .card', has_text='大風吹').click(); pg.click('text=棄掉 2／2 張')
    print('sab picks', E('window._sb.then(x=>x.length)'))
    print('card no', pg.locator('.hand .card .no').first.inner_text() if pg.locator('.hand .card .no').count() else 'none')
    b.close()
print('errors', errs)

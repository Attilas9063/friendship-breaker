import time
from playwright.sync_api import sync_playwright
# D2 介面：升級、盜賊、替身、黑幕、通緝、策反、決鬥、國王技能（狡詐、戰鬥爽、坦克、魅惑）、抵抗與決鬥的回應視窗
U='http://localhost:8765/index.html'
errs=[]
def log(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':720}); pg.set_default_timeout(10000)
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    pg.goto(U); pg.evaluate("localStorage.setItem('fb-cfg', JSON.stringify({speed:5,level:'fool'}))"); pg.reload()
    pg.evaluate('C.TURN_TIME=99999; MSG_MS.fill(40); SPEED_MS.fill(5);'); pg.click('text=單機遊玩'); pg.locator('.opt-list .btn', has_text='傻子').click(); pg.locator('.opt-list .btn', has_text='3 個 AI').click(); pg.click('text=完整牌組'); pg.locator('.opt-list .btn', has_text='淘汰模式').click(); pg.click('.opt-list .btn >> text=不限時')
    pg.click('.king-pick .pc >> nth=0')
    E=pg.evaluate
    def free(t=30):
        end=time.time()+t
        while time.time()<end:
            if E('UI.free()'): time.sleep(0.2); return
            n=pg.locator('#layer .mask .btn.no')
            if n.count(): n.last.click()
            elif pg.locator('#layer .mask .card').count(): pg.locator('#layer .mask .card').first.click()
            time.sleep(0.3)
        pg.screenshot(path='shots/notfree.png'); print('notfree', E('[UI.g.st.turn, UI.me, UI.g.busy, UI.g.paused, !!UI.g._endTurn, UI.g.st.over]'), pg.locator('#layer .dlg').all_inner_texts()[:2]); raise Exception('not free')
    free()
    # 讓對手不會亂回應：清掉手牌、技能
    E("""(()=>{const g=UI.g, me=g.P(UI.me); me.coins=60; me.skill=null; me.hand=[]; me.pieces=[0,1,2,3,4].map(i=>({king:i===0})); ['wanted','convert','duel','rob','double','curtain','coin'].forEach(id=>me.hand.push(S.newCard(id)));
      g.st.players.forEach(p=>{ if(p.id!==UI.me){ p.hand=[S.newCard('swap')]; p.skill=null; p.pieces=[0,1,2,3,4].map(i=>({king:i===0})); } }); UI.refresh();})()""")
    opp=E('(UI.me+1)%4')
    # 升級：點自己的護衛
    E('UI.g.st.round=2; UI.g.P(UI.me).attacksLeft=2; UI.refresh()'); pg.click(f'#pc-{E("UI.me")}-1'); time.sleep(0.2)
    log('own menu', [t[:12] for t in pg.locator('.opt-list .btn').all_inner_texts()])
    pg.locator('.opt-list .btn', has_text='升級成盜賊').click(); free()
    pg.click(f'#pc-{E("UI.me")}-2'); pg.locator('.opt-list .btn', has_text='升級成盾兵').click(); free()
    log('jobs', E('UI.v.players[UI.me].jobs'), 'coins', E('UI.g.P(UI.me).coins'), 'jb badges', pg.locator('.my-pieces .jb').count())
    # 盜賊：把金幣牌標免費再打出
    E("void Dlg.cardView(UI.g.P(UI.me).hand.find(c=>c.id==='coin'))"); time.sleep(0.2); pg.click('text=盜賊：標成免費'); free()
    log('free tag', pg.locator('.hand .card .free').count())
    E("void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='coin'))"); free(); log('coin back in hand', E("UI.g.P(UI.me).hand.some(c=>c.id==='coin')"))
    # 替身（自己的護衛）、黑幕
    pg.click(f'#pc-{E("UI.me")}-3'); pg.locator('.opt-list .btn', has_text='替身').click(); free()
    log('stand', E('UI.v.players[UI.me].stands'))
    E("void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='curtain'))"); free(); log('curtain', E('UI.v.players[UI.me].curtain'))
    # 通緝：點小卡選人
    E("void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='wanted'))"); time.sleep(0.2); pg.click(f'.seat-o.hot[data-pid="{opp}"]'); free()
    log('wanted', E('UI.g.st.taunts'), 'tag', pg.locator('.st-tag').count())
    # 策反、決鬥：從放大面板點棋子
    E(f"UI.focus={opp}; UI.refresh()"); time.sleep(0.3)
    pg.click(f'#pc-{opp}-2'); log('piece menu', [t[:10] for t in pg.locator('.opt-list .btn').all_inner_texts()])
    pg.locator('.opt-list .btn', has_text='策反').click(); free(); log('alive me', E('S.alive(UI.g.P(UI.me))'), 'opp', E(f'S.alive(UI.g.P({opp}))'))
    E(f"UI.focus={opp}; UI.refresh()"); time.sleep(0.2)
    pg.click(f'#pc-{opp}-3'); pg.locator('.opt-list .btn', has_text='決鬥').click(); time.sleep(0.3)
    pg.screenshot(path='shots/d2_duel_bet.png'); pg.locator('.dlg .card', has_text='搶劫').first.click(); free()
    log('duel log', [e['text'] for e in E('UI.g.st.log.slice(-6)') if '決鬥' in e['text']])
    # 國王技能：狡詐
    E("(()=>{const me=UI.g.P(UI.me); me.skill='trick'; me.used={}; UI.refresh();})()"); time.sleep(0.2)
    pg.click('.skill-btn'); pg.click('.dlg .btn.ok'); time.sleep(0.3); pg.screenshot(path='shots/d2_trick.png')
    pg.locator('.opt-list .btn', has_text='繳械').click(); time.sleep(0.2); pg.click('.seat-o.hot >> nth=0'); free()
    log('trick disarm', [p['fx'] for p in E('UI.v.players')])
    # 戰鬥爽
    E("(()=>{const me=UI.g.P(UI.me); me.skill='berserk'; me.hand.push(S.newCard('reveal')); me.attacksLeft=0; UI.refresh();})()"); time.sleep(0.2)
    pg.click('.skill-btn'); pg.click('.dlg .btn.ok'); time.sleep(0.2); pg.locator('.opt-list .btn', has_text='揭露').click(); free()
    log('berserk attacks', E('UI.g.P(UI.me).attacksLeft'))
    # 坦克
    E("(()=>{const me=UI.g.P(UI.me); me.skill='tank'; UI.refresh();})()"); time.sleep(0.2)
    pg.click('.skill-btn'); pg.click('.dlg .btn.ok'); free(); log('tank', E('UI.v.players[UI.me].tank'))
    # 回應：抵抗、決鬥選牌（由對手對我出牌）
    E("(()=>{const me=UI.g.P(UI.me); me.hand.push(S.newCard('resist')); UI.refresh();})()")
    E(f"void UI.g.resolve({opp}, 'silence', {{target: UI.me}})"); time.sleep(0.4); pg.screenshot(path='shots/d2_resist.png')
    log('resist dlg', pg.locator('.opt-list .btn').all_inner_texts()[:1]); pg.locator('.opt-list .btn', has_text='抵抗').click(); time.sleep(0.4)
    log('silenced?', E('!!UI.g.P(UI.me).fx.silence'))
    E(f"(()=>{{const o=UI.g.P({opp}); o.hand.push(S.newCard('coin')); }})()")
    E(f"void UI.g.duel({opp}, UI.me, 1, UI.g.P({opp}).hand.find(c=>c.id==='coin').uid)"); time.sleep(0.4)
    log('duel pick dlg', pg.locator('#layer .dlg .card').count()); pg.locator('#layer .dlg .card').first.click(); time.sleep(0.8)
    pg.click('.top-btns .btn[title^="資訊"]'); time.sleep(0.3); pg.screenshot(path='shots/d2_info.png'); pg.click('.dlg .btn:has-text("關閉")')
    pg.click('.top-btns .btn[title="選單"]'); pg.click('text=圖鑑'); pg.click('.tabs .btn >> nth=3'); time.sleep(0.3); pg.screenshot(path='shots/d2_codex.png')
log('errors', errs[:5])

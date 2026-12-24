import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={'width':1280,'height':720}); er=[]
    H=c.new_page(); G=c.new_page()
    for x in (H,G): x.set_default_timeout(12000); x.on('pageerror',lambda e:er.append(str(e)))
    F="C.TURN_TIME=99999;MSG_MS.fill(40);SPEED_MS.fill(120);"
    H.goto('http://localhost:8765/index.html?local=1'); H.evaluate(F); H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結'); l=H.input_value('.invite .txt-in')
    G.goto(l); G.evaluate(F); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok'); H.wait_for_function("Lobby.room.members.length===2",polling=300); H.click('text=開始遊戲')
    for x in (H,G): x.click('.king-pick .pc >> nth=0'); x.click('.dlg .btn.primary:has-text("準備")')
    seat=H.evaluate("Lobby.room.members[1].seat"); hid=H.evaluate("UI.me")
    H.wait_for_function("!Object.keys(Online.picks).length",polling=200); H.evaluate("Online.g.setAI(UI.me,'normal')")
    for i in range(200):
        if G.evaluate("UI.g && UI.free()"): break
        n=G.locator('#layer .mask .btn.no'); n.count() and n.last.click(); time.sleep(.2)
    X="Online.g.P(%d)"%seat
    # 朋友的回合：手上兩張黑牌；房主改回真人；固定點數
    H.evaluate("(()=>{const g=Online.g,m=%s,h=g.P(UI.me);g.setHuman(UI.me);g.st.round=3;g.st.alliances=[];g.st.truces=[];g.st.taunts=[];g.st.players.forEach(p=>{p.pieces=[0,1,2,3,4].map(i=>({king:i===0}));p.kills=0});h.pieces[2].job='mage';m.now={};m.attacksLeft=2;m.hand=['duel','roulette'].map(x=>S.newCard(x));window.seq=[];const r=Math.random;const o=g.roll.bind(g);g.roll=async(ids,t,s)=>{const k=window.fix.shift();if(!k)return o(ids,t,s);Math.random=()=>0;const n=Object.fromEntries(ids.map(i=>[i,k[i]]));Math.random=r;await Promise.all(ids.map(i=>g.ask(i,{kind:'dice',n:n[i],title:t,sub:s})));return n};window.fix=[{%d:4,%d:4},{%d:5,%d:2},Object.assign({0:1,1:6,2:3,3:4},{%d:5,%d:2})];Online.flush();Table.render()})()"%(X,seat,hid,seat,hid,seat,hid)); time.sleep(.5)
    G.evaluate("void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='duel'))"); time.sleep(.3); G.locator('.seat-o[data-pid="%d"] .nm-sq'%hid).click()
    def roll(x,shot=None):
        x.locator('.dlg .btn.primary',has_text='骰骰子').click(); 
        if shot: time.sleep(.45); x.screenshot(path='shots/%s_roll.png'%shot)
        x.wait_for_selector('.dlg .btn.primary:has-text("送出"):enabled')
        time.sleep(.2)
        if shot: x.screenshot(path='shots/%s_done.png'%shot)
        t=x.inner_text('.dice-txt'); x.locator('.dlg .btn.primary',has_text='送出').click(); return t
    print('朋友',roll(G,'g')); time.sleep(.2); print('先送出的人看到',G.locator('.dice-wait').inner_text(),'| 已公布?',G.locator('.dice-show').count())
    print('房主',roll(H)); time.sleep(.25); print('公布',H.inner_text('.dice-show').replace('\n',' '),'|',G.inner_text('.dice-show').replace('\n',' '))
    print('重骰',roll(H)); 
    print('重骰',roll(G)); time.sleep(.35); G.screenshot(path='shots/duel_show.png'); print(G.inner_text('.dice-show').replace('\n',' '))
    H.wait_for_selector('.lose-cell'); H.locator('.lose-cell .pc').nth(1).click(); H.locator(".lose-cell .pc").nth(3).click(); H.locator(".lose-cell .pc").nth(4).click(); H.screenshot(path='shots/lose.png'); H.locator('.dlg .btn.primary').click(); time.sleep(1.2)
    print('決鬥後 房主棋子',H.evaluate("Online.g.P(UI.me).pieces.map(p=>p?1:0).join('')"),'朋友擊殺',H.evaluate(X+".kills"),'剩攻擊',H.evaluate(X+".attacksLeft"))
    G.wait_for_function("UI.free()"); G.evaluate("void Dlg.useCard(UI.g.P(UI.me).hand.find(c=>c.id==='roulette'))"); time.sleep(.5); roll(H); roll(G); time.sleep(.35); G.screenshot(path='shots/roul.png'); print(G.inner_text('.dice-show').replace('\n',' '))
    H.wait_for_selector('.lose-cell'); H.locator('.lose-cell .pc').nth(0).click(); H.locator('.dlg .btn.primary').click(); time.sleep(1.5)
    print('輪盤後',H.evaluate("Online.g.st.players.map(S.alive).join()"),'朋友擊殺',H.evaluate(X+".kills"),'剩下視窗',H.locator('.dice-wait').count(),G.locator('.dice-wait').count())
    G.evaluate("Screens.codex()"); time.sleep(.3); print('圖鑑',G.locator('.tabs .btn').all_inner_texts()); G.locator('.tabs .btn',has_text='黑色').click(); G.screenshot(path='shots/codex.png'); G.evaluate("Dlg.closeAll()")
    H.evaluate("Online.g.setAI(UI.me,'normal');Online.g.setAI(%d,'normal');SPEED_MS.fill(5)"%seat); t=time.time()+45
    while time.time()<t and not H.evaluate("Online.g.st.over"): time.sleep(.5)
    time.sleep(.6); print('打完',H.evaluate("Online.g.st.over"),G.evaluate("Online.v.over"),'errors',er[:3]); b.close()

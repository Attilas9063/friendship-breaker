# v2.17～v2.18：手雷、自殺客、限購、對局紀錄（電腦＋手機橫拿）、連線看得到手雷；截圖放 /tmp/shots
import time
from playwright.sync_api import sync_playwright
U='http://localhost:8765/index.html?local=1'; F="App.cfg.speed=5;C.TURN_TIME=99999;MSG_MS.fill(40);SPEED_MS.fill(5);try{localStorage.setItem('fblite-tut','1')}catch(e){};0"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); er=[]
    for name,vp in (('pc',{'width':1280,'height':720}),('m',{'width':844,'height':390})):
        c=b.new_context(viewport=vp,has_touch=name=='m'); H=c.new_page(); H.set_default_timeout(9000); H.on('pageerror',lambda e:er.append(str(e)))
        H.goto(U); H.evaluate(F); time.sleep(.4); H.evaluate("Dlg.closeAll()"); H.screenshot(path=f'/tmp/shots/{name}_menu.png')
        H.evaluate("App.cfg.size=4;App.cfg.mode='surv';App.cfg.turnTime=0;App.start('dumb');0"); H.wait_for_selector('.king-pick .pc'); H.click('.king-pick .pc >> nth=0')
        H.wait_for_function("UI.g&&UI.free()",timeout=60000)
        H.evaluate("(()=>{const g=UI.g,m=g.P(UI.me);g.aiTurn=async()=>true;g.st.round=2;m.pieces=[0,1,2,3,4].map(i=>({king:i===0}));m.attacksLeft=2;m.coins=60;m.hand=['grenade','bomber'].map(x=>S.newCard(x));g.st.players.forEach(x=>{if(x!==m){x.pieces=[0,1,2,3,4].map(i=>({king:i===0}));x.hand=[]}});Table.render()})()")
        H.evaluate("Dlg.shop()"); time.sleep(.3); H.screenshot(path=f'/tmp/shots/{name}_shop.png'); print(name,'商店黑牌',H.evaluate("[...document.querySelectorAll('.shop-grid .no')].map(x=>x.textContent).join(' ')"))
        H.evaluate("Dlg.closeAll()"); H.evaluate("UI.act({type:'play',uid:UI.g.P(UI.me).hand[0].uid})"); H.wait_for_function("UI.free()"); time.sleep(.3)
        H.screenshot(path=f'/tmp/shots/{name}_bomb.png'); print('手雷',H.evaluate("[UI.g.st.grenades.length,UI.g.P(UI.me).attacksLeft]"),H.locator('.bomb-tag').inner_text())
        H.evaluate("Dlg.useCard(UI.g.P(UI.me).hand[0])"); time.sleep(.2); H.locator(f'.my-pieces .pc >> nth=2').click(); time.sleep(.2); H.screenshot(path=f'/tmp/shots/{name}_pick.png'); print('提示',H.locator('.banner').inner_text())
        H.evaluate("(()=>{const o=S.others(UI.g.st,UI.me)[0].id;window.O=o;Table.clickPiece(o,1)})()"); time.sleep(.7); H.screenshot(path=f'/tmp/shots/{name}_boom.png'); H.wait_for_function("UI.free()",timeout=15000)
        print('自殺客：自己、對手、擊殺、金幣',H.evaluate("[S.alive(UI.g.P(UI.me)),S.alive(UI.g.P(O)),UI.g.P(UI.me).kills,UI.g.P(UI.me).coins]"))
        H.evaluate("window.L=[];const g=UI.g,m=g.P(UI.me),d=g.destroy.bind(g);g.destroy=async(...a)=>{L.push(['爆',m.coins]);return d(...a)};UI.act({type:'end'});0"); H.wait_for_function("L.length&&UI.free()",timeout=40000); print('爆前金幣→現在',H.evaluate("[L[0][1],UI.g.P(UI.me).coins,UI.g.st.grenades.length]"))
        H.evaluate("(()=>{const m=UI.g.P(UI.me),o=S.others(UI.g.st,UI.me);m.pieces=m.pieces.map((x,i)=>i===1?{king:false}:null);m.attacksLeft=2;m.hand=[S.newCard('bomber')];Table.render();Dlg.useCard(m.hand[0])})()"); time.sleep(.2)
        H.evaluate("Table.clickPiece(UI.me,1)"); time.sleep(.2); H.evaluate("Table.clickPiece(O,S.pieceSlots(UI.g.P(O))[0])"); time.sleep(.3); H.screenshot(path=f'/tmp/shots/{name}_last.png'); print('最後一顆確認',H.locator('.dlg').last.inner_text()[:40].replace('\n',' ')); H.evaluate("Dlg.closeAll()")
        # 對局紀錄：打完一局自動記、最多 10 場
        H.evaluate("(()=>{const g=UI.g;g.st.players.forEach(x=>{if(x.id!==UI.me)x.pieces=[]});try{g.checkEnd()}catch(e){}})()"); H.wait_for_selector('text=📊 本局統計'); print('紀錄',H.evaluate("Records.load().length"))
        H.evaluate("(()=>{const r=Records.load()[0].r;for(let i=0;i<13;i++){r.stats.round=i+5;Records.add(r,0)}})()"); print('上限',H.evaluate("[Records.load().length,Records.load()[0].r.stats.round]"))
        H.evaluate("Dlg.closeAll();Screens.menu()"); H.click('text=📜 對局紀錄'); time.sleep(.3); H.screenshot(path=f'/tmp/shots/{name}_hist.png'); H.click('.hist-row >> nth=0'); H.wait_for_selector('text=📋 複製統計'); c.close()
    c=b.new_context(viewport={'width':1280,'height':720}); H=c.new_page(); G=c.new_page()
    for x in (H,G): x.set_default_timeout(12000); x.on('pageerror',lambda e:er.append(str(e)))
    H.goto(U); H.evaluate(F); H.evaluate("Dlg.closeAll()"); H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結'); l=H.input_value('.invite .txt-in')
    G.goto(l); G.evaluate(F); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok'); H.wait_for_function("Lobby.room.members.length===2",polling=300); H.click('text=開始遊戲')
    for x in (H,G): x.click('.king-pick .pc >> nth=0'); x.click('.dlg .btn.primary:has-text("準備")')
    time.sleep(1); H.evaluate("Online.g.st.grenades.push({by:UI.me});Online.flush()"); time.sleep(.5); print('連線朋友看到',G.locator('.bomb-tag').inner_text()); G.screenshot(path='/tmp/shots/net.png')
    H.evaluate("Online.g.setAI(UI.me,'normal');Online.g.setAI(Lobby.room.members[1].seat,'normal')"); H.wait_for_function("Online.g.st.over",timeout=90000,polling=300)
    for x in (H,G): x.wait_for_selector('text=📊 本局統計'); 
    print('連線雙方紀錄',G.evaluate("Records.load().length")); print('errors',er); b.close()

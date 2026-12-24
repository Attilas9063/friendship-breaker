# 表情、對話、貼圖：連線雙方都看得到、頻率限制、亂傳無效、幽靈也能傳、可隱藏
import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); er=[]; c=b.new_context(viewport={'width':1280,'height':720}); H=c.new_page(); G=c.new_page()
    for x in (H,G): x.set_default_timeout(10000); x.on('pageerror',lambda e:er.append(str(e)))
    F="C.TURN_TIME=99999;MSG_MS.fill(40);SPEED_MS.fill(300);"
    H.goto('http://localhost:8765/index.html?local=1'); H.evaluate(F); H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結'); l=H.input_value('.invite .txt-in')
    G.goto(l); G.evaluate(F); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok'); H.wait_for_function("Lobby.room.members.length===2",polling=300); H.click('.seg .btn:has-text("8 人")'); H.click('text=開始遊戲')
    for x in (H,G): x.click('.king-pick .pc >> nth=0'); x.click('.dlg .btn.primary:has-text("準備")')
    seat=H.evaluate("Lobby.room.members[1].seat"); hid=H.evaluate("UI.me"); time.sleep(.6)
    see=lambda x:x.evaluate("[...document.querySelectorAll('.say')].map(e=>e.dataset.pid+e.innerText)")
    G.click('.say-btn'); time.sleep(.2); G.screenshot(path='shots/say0.png'); G.click('.say-pop .btn:has-text("就是你！")'); time.sleep(.4); print('朋友傳 → 房主看到',see(H),'朋友',see(G),'座位',seat); 
    G.click('.say-btn'); G.click('.say-pop .btn:has-text("😂")'); print('太快',G.inner_text('#toast')); G.evaluate("Lobby.conn.send({t:'say',k:'E',i:0});Lobby.conn.send({t:'say',k:'X',i:0});Lobby.conn.send({t:'say',k:'W',i:99})"); time.sleep(.3); print('硬塞無效',see(H))
    H.evaluate("Online.g.st.players.forEach((q,i)=>{Say.last={};Say.relay(i,'EWS'[i%3],i%8)})"); time.sleep(.5); H.screenshot(path='shots/say1.png'); G.screenshot(path='shots/say2.png'); print('8 人同時',len(see(H)),len(see(G)))
    time.sleep(3.2); print('自動消失',see(H)); H.evaluate("App.cfg.say=false;Say.last={};Say.relay(0,'E',0)"); time.sleep(.3); print('隱藏後',see(H),'別人照常',len(see(G))); H.evaluate("App.cfg.say=true")
    H.evaluate("(()=>{const q=Online.g.P(UI.me);q.out=true;q.place=8;UI.refresh()})()"); time.sleep(.3); H.click('.say-btn'); time.sleep(.2); H.screenshot(path='shots/say3.png'); H.mouse.click(700,300); print('點外面關掉',H.locator('.say-pop').count()==0,'errors',er); b.close()

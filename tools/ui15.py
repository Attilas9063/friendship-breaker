# 連線：朋友看得到 AI 嗆聲、結算觀察寫到兩位真人
import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); er=[]; c=b.new_context(viewport={'width':1280,'height':720}); H=c.new_page(); G=c.new_page()
    for x in (H,G): x.set_default_timeout(10000); x.on('pageerror',lambda e:er.append(str(e)))
    F="C.TURN_TIME=99999;MSG_MS.fill(5);SPEED_MS.fill(8);0"
    H.goto('http://localhost:8765/index.html?local=1'); H.evaluate(F); H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結'); l=H.input_value('.invite .txt-in')
    G.goto(l); G.evaluate(F); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok'); H.wait_for_function("Lobby.room.members.length===2",polling=300); H.click('.seg .btn:has-text("有點屌")'); H.click('text=開始遊戲')
    for x in (H,G): x.click('.king-pick .pc >> nth=0'); x.click('.dlg .btn.primary:has-text("準備")')
    time.sleep(.5); H.evaluate("(()=>{const g=Online.g,a=g.st.players.find(q=>!q.human).id;g.io.fx({kind:'say',pid:a,k:'A',i:0})})()"); time.sleep(.3)
    for x in (H,G): print('看到嗆聲',x.evaluate("[...document.querySelectorAll('.say')].map(e=>e.innerText)"))
    H.evaluate("(()=>{const g=Online.g,P=g.st.players,a=P.find(q=>!q.human).id;P.filter(q=>q.human).forEach(h=>{for(let i=0;i<3;i++){Read.observe(g,a,{type:'atk',by:a,target:h.id,slot:1,hand:3});Read.observe(g,a,{type:'blocked',by:a,target:h.id,slot:1});Read.observe(g,a,{type:'killed',target:h.id,slot:1,king:false})}});const v=P.find(q=>!q.human);P.filter(q=>q!==v).forEach(()=>0);window.R=Read.report(g)})()"); print('報告',H.evaluate("JSON.stringify(R)")[:400]); print('errors',er); b.close()

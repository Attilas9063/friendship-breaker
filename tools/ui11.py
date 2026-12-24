# 演出、音效、本局統計：畫面截圖、聲音音量、連線雙方都看得到統計、國王倒下只有當事人看到
import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); er=[]
    c=b.new_context(viewport={'width':1280,'height':720}); c.grant_permissions(['clipboard-read','clipboard-write'],origin='http://localhost:8765'); H=c.new_page(); G=c.new_page()
    for x in (H,G): x.set_default_timeout(12000); x.on('pageerror',lambda e:er.append(str(e)))
    H.goto('http://localhost:8765/index.html?local=1')
    print('音量峰值',H.evaluate("""async()=>{const r={};const keep=[Sfx.ctx,Sfx.out,Sfx.mus];const run=async(d,f)=>{const c=new OfflineAudioContext(1,44100*d,44100);Sfx.setup(c);f(c);const b=(await c.startRendering()).getChannelData(0);let m=0,s=0;for(const v of b){m=Math.max(m,Math.abs(v));s+=v*v}return m.toFixed(2)+'/'+Math.sqrt(s/b.length).toFixed(3)};
      App.cfg.vol=100;App.cfg.bgm=100;for(const k in Sfx.S)r[k]=await run(3,()=>Sfx.S[k](Sfx.tone,Sfx.noise));r['音樂']=await run(18,()=>{for(let i=0;i<64;i++)Sfx.beat(i,.05+i*.278)});App.cfg.vol=50;App.cfg.bgm=30;[Sfx.ctx,Sfx.out,Sfx.mus]=keep;return r}"""))
    H.click('text=設定'); time.sleep(.2); H.screenshot(path='shots/set.png'); H.evaluate("Dlg.closeAll()")
    F="C.TURN_TIME=99999;MSG_MS.fill(40);SPEED_MS.fill(5);"
    H.evaluate(F); H.click('text=創建房間'); H.fill('.txt-in','房主'); H.click('.dlg .btn.ok'); H.wait_for_selector('text=複製邀請連結'); l=H.input_value('.invite .txt-in')
    G.goto(l); G.evaluate(F); G.fill('.txt-in','朋友'); G.click('.dlg .btn.ok'); H.wait_for_function("Lobby.room.members.length===2",polling=300); H.click('text=開始遊戲')
    for x in (H,G): x.click('.king-pick .pc >> nth=0'); x.click('.dlg .btn.primary:has-text("準備")')
    seat=H.evaluate("Lobby.room.members[1].seat"); hid=H.evaluate("UI.me"); time.sleep(.5)
    print('音效啟動',H.evaluate("Sfx.ctx&&Sfx.ctx.state"),'按鈕',H.locator('.top-btns .btn').all_inner_texts())
    for t,a in (('break',"{a:'小美',b:'房主'}"),('ally',"{a:'小美',b:'房主'}"),('duel',"{a:'小美',b:'房主'}"),('roulette',"{a:'小美'}"),('wind','{}'),('kingdown',"{b:'小美',victim:99}"),('out',"{a:'小美'}")):
        H.evaluate("(t=>{Fx.stop();Fx.busy=false;Fx.play({type:t,...%s})})('%s')"%(a,t)); time.sleep(.6 if t=='wind' else .75); H.screenshot(path=f'shots/fx_{t}.png'); time.sleep(.85)
    H.evaluate("window.K=[];const o=Fx.play;Fx.play=e=>{K.push(e.type);o(e)};0"); G.evaluate("window.K=[];const o=Fx.play;Fx.play=e=>{K.push(e.type);o(e)};0")
    H.evaluate("Online.g.show('kingdown',{b:'x',victim:%d,to:[%d]});Online.g.show('kingdown',{b:'y',victim:77,to:[77]});Online.g.show('wind')"%(seat,seat)); time.sleep(.4); print('國王倒下：房主',H.evaluate("K"),'朋友',G.evaluate("K"))
    H.evaluate("Online.g.setAI(UI.me,'normal');Online.g.setAI(%d,'normal')"%seat); H.wait_for_function("Online.g.st.over",timeout=60000,polling=300)
    for x,n in ((H,'host'),(G,'guest')): x.wait_for_selector('text=📊 本局統計'); time.sleep(.3); x.screenshot(path=f'shots/res_{n}.png')
    G.click('text=📊 本局統計'); time.sleep(.2); G.screenshot(path='shots/st1.png'); G.click('.stats .tabs .btn >> nth=1'); G.screenshot(path='shots/st2.png'); G.click('.stats .tabs .btn >> nth=2'); G.screenshot(path='shots/st3.png'); G.click('text=📋 複製統計'); time.sleep(.3)
    print(G.evaluate("navigator.clipboard.readText()")); print('兩邊一樣',G.evaluate("JSON.stringify(Online.v.result?.stats?.vs||0)")==H.evaluate("JSON.stringify(Online.g.st.result.stats.vs)")); print('errors',er); b.close()

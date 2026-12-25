# 讀習慣：結算觀察、再來一局記得、回主選單忘記、AI 嗆聲
import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); er=[]; x=b.new_context(viewport={'width':1280,'height':720}).new_page(); x.set_default_timeout(60000); x.on('pageerror',lambda e:er.append(str(e)+(e.stack or '')[:600])); x.goto('http://localhost:8765/index.html'); x.click('text=不用，我很強'); x.click('text=單機遊玩')
    for t in ('4 人','生存模式','有點屌'): x.click(f'.seg .btn:has-text("{t}")')
    x.evaluate("window.A=[];const o=Say.show;Say.show=e=>{if(e.k==='A')A.push(AI_LINES[e.i]);o(e)};MSG_MS.fill(5);SPEED_MS.fill(8);0"); x.click('text=開始遊戲')
    for k in range(2):
        x.click('.king-pick .pc >> nth=0'); print('第',k+1,'局開始時的記憶',x.evaluate("Object.keys(Read.book).length"))
        x.evaluate("(()=>{const g=UI.g,me=UI.me,f=g.ask.bind(g);g.ai[me]||=AI.init('normal');g.ask=(p,q)=>{if(p!==me)return f(p,q);if(q.kind==='defend'){const c=q.cards.find(c=>c.id==='shield');return Promise.resolve(c&&!g.P(me).pieces[q.slot]?.king?{uid:c.uid}:null)}return Promise.resolve(AI.decide(g,p,q))};const h=g.humanTurn.bind(g);g.humanTurn=()=>new Promise(async r=>{g._endTurn=r;g.ai[me]||=AI.init('normal');for(let i=0;i<30;i++){const a=AI.nextAction(g,me);if(!a||a.type==='end'||g.st.over)break;if(!(await g.humanAct(a,me)))break}g.endHumanTurn()});if(g._endTurn&&g.st.turn===me)g.endHumanTurn()})();0")
        t=time.time()+40
        while time.time()<t and not x.locator('text=📊 本局統計').count(): time.sleep(.5)
        if not x.locator('text=📊 本局統計').count(): print('還沒結束', x.evaluate("[UI.g.st.round,UI.g.st.turnCount,UI.g.name(UI.g.st.turn),UI.g.busy,!!UI.g._endTurn,document.querySelector('#layer .mask')?.innerText?.slice(0,80)].join('|')")); time.sleep(3); print(x.evaluate('UI.g.st.turnCount'), er); b.close(); raise SystemExit
        x.click('text=📊 本局統計'); time.sleep(.3); print([t.replace('\n',' ') for t in x.locator('.award.wide').all_inner_texts()]); x.screenshot(path=f'shots/read{k}.png'); x.click('#layer .btn.close >> nth=-1')
        if k==0: x.click('text=再來一局')
    x.click('text=回主選單'); print('回主選單後記憶',x.evaluate("Object.keys(Read.book).length"),'嗆聲',x.evaluate("A"),'errors',er); b.close()

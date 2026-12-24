# 新手教學：照發亮的地方一路點到畢業（電腦與手機觸控），順便檢查說明框不蓋住目標
import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); er=[]
    for nm,o in (('pc',dict(viewport={'width':1280,'height':720})),('ph',dict(viewport={'width':844,'height':390},has_touch=True,is_mobile=True))):
        x=b.new_context(**o).new_page(); x.set_default_timeout(8000); x.on('pageerror',lambda e:er.append(str(e)))
        x.goto('http://localhost:8765/index.html'); x.wait_for_selector('text=要玩新手教學嗎'); x.click('text=不用，我很強'); x.reload(); time.sleep(.5); print(nm,'拒絕後不再問',x.locator('text=要玩新手教學嗎').count()==0)
        x.evaluate("localStorage.removeItem('fblite-tut')"); x.goto('http://localhost:8765/index.html?room=ZZZZZ'); time.sleep(.5); print('邀請連結不問',x.locator('text=要玩新手教學嗎').count()==0); x.goto('http://localhost:8765/index.html')
        t0=time.time(); x.click('text=好，教我'); last='';n=0; bad=0
        tap=(lambda a,c:x.touchscreen.tap(a,c)) if nm=='ph' else (lambda a,c:x.mouse.click(a,c))
        while time.time()-t0<100:
            s=x.evaluate("""()=>{if(document.querySelector('.tut-end'))return{end:1};const T=Tutorial,s=T.step;if(!s)return{};const e=T.els()[0],B=T.box.getBoundingClientRect(),r=e&&(e.matches('.king-pick')?e.querySelector('.pc'):e).getBoundingClientRect(),n=T.box.querySelector('.btn');
              return{t:T.box.innerText,next:!!n,n:n&&(q=>[q.left+q.width/2,q.top+q.height/2])(n.getBoundingClientRect()),p:r&&[r.left+Math.min(r.width/2,14),r.top+r.height/2],cover:!!r&&B.left<r.right-2&&B.right>r.left+2&&B.top<r.bottom-2&&B.bottom>r.top+2}}""")
            if s.get('end'): break
            if s.get('cover'): bad+=1; print('蓋到',s['t'][:14])
            if s.get('t') and s['t']!=last:
                last=s['t']; n+=1; time.sleep(.12); x.screenshot(path=f'shots/tut_{nm}_{n:02d}.png')
                if n==3: tap(20*o['viewport']['width']/1280+400,300); print('亂點會擋住',x.evaluate("!!Tutorial.step&&document.querySelectorAll('#layer .dlg').length===0"))
            if s.get('next'): tap(*s['n'])
            elif s.get('p'): tap(*s['p'])
            time.sleep(.15)
        x.wait_for_selector('.tut-end'); x.screenshot(path=f'shots/tut_{nm}_end.png'); print(nm,'畢業',round(time.time()-t0),'秒',n,'步 蓋到',bad,'贏家',x.evaluate("UI.g.st.result.winners.map(i=>UI.g.name(i)).join()")); x.click('text=來一局真的'); print('接到單機',x.locator('text=單機遊玩').count(), '教學層清掉',x.locator('#tut').count()==0)
        x.click('text=返回'); x.click('text=新手教學'); time.sleep(.4); x.click('text=跳過教學'); print('跳過回主選單',x.locator('.main-btns').count()==1 and x.locator('#tut').count()==0)
    print('errors',er); b.close()

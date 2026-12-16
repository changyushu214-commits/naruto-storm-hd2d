import json,sys,pathlib
from playwright.sync_api import sync_playwright
p=pathlib.Path(__file__).resolve().parents[1]/'preview.html'
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);pg=b.new_page()
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
    pg.goto('file://'+str(p))
    pg.click('button:has-text("charge→release")'); pg.click('#stress'); pg.wait_for_timeout(500)
    r=pg.evaluate('runOffline()')
    print(json.dumps(r['voice'])); print('stress peak',r['stress'],'fails',r['fail'],'errs',errs)
    bad=[(k,v) for k,v in r['sfx'].items() if not v or v['peak']>0.99 or v['peak']<0.05]
    print('sfx peaks',{k:v['peak'] for k,v in r['sfx'].items() if v}); print('BAD',bad)
    b.close()

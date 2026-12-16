from playwright.sync_api import sync_playwright
import pathlib,sys
p=pathlib.Path(__file__).parent
with sync_playwright() as pw:
    b=pw.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':1000})
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
    for pgn in range(4):
        pg.goto('file://'+str(p/'preview.html')+'?page=%d'%pgn)
        pg.wait_for_function('window.__previewFrame()>30'); pg.screenshot(path=str(p/('shot_p%d.png'%pgn)))
        print(pg.inner_text('#info'))
    print(pg.inner_text('#info'),errs); b.close()

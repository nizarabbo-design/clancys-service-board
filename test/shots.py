import subprocess, time, json
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(["python3","-m","http.server","8805","-b","127.0.0.1","-d","dist"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,w,h,view in (("p",390,844,"list"),("d",1100,800,"floors")):
        cx=b.new_context(viewport={"width":w,"height":h},timezone_id="Europe/Dublin",locale="en-IE",service_workers="block"); pg=cx.new_page(); pg.clock.set_fixed_time("2026-12-03T18:05:00Z"); pg.goto("http://127.0.0.1:8805/")
        rows=[("Sample Group A",4,"18:00","middle","64",True),("Sample Group B",12,"18:30","whiskey","3, 4",False),("Sample Group C",2,"19:00","middle","67",False),("Sample Party D",45,"19:30","sky","201",False)]
        d={"bookings":[{"id":f"s{i}","date":"2026-12-03","n":n,"c":c,"s":s,"a":a,"t":t,"done":x,"e":""} for i,(n,c,s,a,t,x) in enumerate(rows)],"notes":{"2026-12-03":["Busy from 19:30."]}}
        pg.click("#menu"); pg.set_input_files("#file",files=[{"name":"s.json","mimeType":"application/json","buffer":json.dumps(d).encode()}]); pg.click("#ok"); pg.click(f".tab[data-v={view}]"); pg.wait_for_timeout(4000)
        pg.screenshot(path=f"test/{name}.png"); cx.close()
    b.close()
srv.kill()

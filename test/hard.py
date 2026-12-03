import subprocess, time, shutil, re, sys, json
from playwright.sync_api import sync_playwright, expect
shutil.rmtree("/tmp/site",ignore_errors=True); shutil.copytree("dist","/tmp/site")
srv=subprocess.Popen(["python3","-m","http.server","8803","-b","127.0.0.1","-d","/tmp/site"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
U="http://127.0.0.1:8803/"; errors=[]; failed=[]
def run(name,fn,b,**kw):
    cx=b.new_context(viewport={"width":390,"height":800},timezone_id="Europe/Dublin",**kw); pg=cx.new_page()
    pg.on("pageerror",lambda e:errors.append(f"{name}: {e}"))
    try: fn(cx,pg); print("ok -",name)
    except Exception as e: failed.append(name); print("FAIL -",name,"|",str(e).split("\n")[0])
    cx.close()
def form(pg,**v):
    pg.click("#add")
    for k,x in v.items(): pg.fill(f"[name={k}]",x)
def double(cx,pg):
    pg.goto(U); form(pg,n="Twice"); pg.dblclick("button[type=submit]"); expect(pg.locator(".card")).to_have_count(1)
def bad_input(cx,pg):
    pg.goto(U)
    for v,msg in (({"c":"0"},"Covers"),({"c":"-3"},"Covers"),({"c":"two"},"Covers"),({"s":""},"arrival"),({"s":"20:00","e":"19:00"},"after")):
        form(pg,n="X",**v); pg.click("button[type=submit]"); expect(pg.locator("#err")).to_contain_text(msg); pg.keyboard.press("Escape")
    expect(pg.locator(".card")).to_have_count(0)
def move(cx,pg):
    pg.goto(U); form(pg,n="Mover"); pg.click("button[type=submit]"); today=pg.input_value("#dpick")
    pg.click(".card"); pg.click("#ed"); pg.fill("[name=date]","2027-01-15"); pg.click("button[type=submit]")
    expect(pg.locator("#dpick")).to_have_value("2027-01-15"); expect(pg.locator(".card")).to_have_count(1)
    pg.click("#todayb"); expect(pg.locator("#dpick")).to_have_value(today); expect(pg.locator(".card")).to_have_count(0)
def many(cx,pg):
    pg.goto(U)
    data={"bookings":[{"id":f"m{i}","date":pg.input_value("#dpick"),"n":f"Guest {i}","c":2,"s":f"{12+i%11:02d}:{(i%4)*15:02d}","e":"","a":["sky","middle","long","arthurs","whiskey"][i%5]} for i in range(300)]}
    pg.click("#menu"); pg.set_input_files("#file",files=[{"name":"m.json","mimeType":"application/json","buffer":json.dumps(data).encode()}])
    t=time.time(); pg.click("#ok"); expect(pg.locator(".card")).to_have_count(300); assert time.time()-t<4
    pg.click(".tab[data-v=floors]"); expect(pg.locator(".blk")).to_have_count(300)
def tabs(cx,pg):
    pg.goto(U); q=cx.new_page(); q.goto(U); form(pg,n="Other tab"); pg.click("button[type=submit]"); expect(q.locator(".card")).to_contain_text("Other tab")
def checked(cx,pg):
    pg.goto(U); form(pg,n="Gone",s="23:30"); pg.click("button[type=submit]"); pg.click(".card"); pg.click("#ck")
    expect(pg.locator(".ncard")).to_have_count(0); expect(pg.locator("#nexth")).to_contain_text("No more")
def reopen(cx,pg):
    pg.goto(U); form(pg,n="Fast"); pg.click("button[type=submit]")
    for _ in range(15):
        pg.evaluate("()=>{document.querySelector('.card').click(); document.querySelector('#sheet').close(); document.querySelector('.card').click()}")
        expect(pg.locator("#ck")).to_be_visible(); pg.keyboard.press("Escape")
def comments(cx,pg):
    pg.goto(U); form(pg,n="Chatty",note="Line one\nLine two <b>not bold</b>"); pg.click("button[type=submit]")
    expect(pg.locator(".card .has")).to_be_visible(); pg.click(".card"); expect(pg.locator(".comments")).to_contain_text("<b>not bold</b>")
    assert "\n" in pg.locator(".comments").inner_text()
def badlink(cx,pg):
    pg.goto(U+"#team=abc"); expect(pg.locator("#toast")).to_contain_text("not complete"); expect(pg.locator("#sync")).to_contain_text("This phone only"); assert "team=" not in pg.url
def update(cx,pg):
    pg.goto(U); pg.evaluate("navigator.serviceWorker.ready"); form(pg,n="Keep me"); pg.click("button[type=submit]"); pg.wait_for_timeout(500)
    p="/tmp/site/index.html"; s=open(p).read(); open(p,"w").write(s.replace("Clancy's Cork · Service board","NEW VERSION"))
    w="/tmp/site/sw.js"; s=open(w).read(); open(w,"w").write(re.sub(r"clancys-[0-9a-f]{10}","clancys-ffffffffff",s))
    pg.reload(); expect(pg.locator(".brand small")).to_have_text("NEW VERSION"); expect(pg.locator(".card")).to_contain_text("Keep me")
try:
    with sync_playwright() as p:
        b=p.chromium.launch()
        for n,f in (("double tap saves once",double),("bad input is refused",bad_input),("moving a booking to another date",move),("300 bookings in one day",many),
                    ("two open tabs stay together",tabs),("checked guests leave next arrivals",checked),("broken team link is refused",badlink),("comments show on the booking",comments),("pop-up closed and reopened quickly",reopen),("an update arrives and keeps bookings",update)):
            run(n,f,b)
        b.close()
finally: srv.kill()
print("failed:",failed or "none","| page errors:",errors or "none"); sys.exit(1 if failed or errors else 0)

# Random everyday use for a long stretch, checking the screen always matches what is saved.
import subprocess, time, random, sys, json
from playwright.sync_api import sync_playwright, expect
srv=subprocess.Popen(["python3","-m","http.server","8804","-b","127.0.0.1","-d","dist"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
U="http://127.0.0.1:8804/"; errors=[]; random.seed(7)
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); cx=b.new_context(viewport={"width":360,"height":740},timezone_id="Europe/Dublin"); pg=cx.new_page()
    pg.on("pageerror",lambda e:errors.append(str(e))); pg.goto(U); pg.evaluate("navigator.serviceWorker.ready"); pg.wait_for_timeout(800)
    SAVED="()=>Object.values((JSON.parse(localStorage.getItem('clancys-v1'))||{}).bookings||{}).filter(b=>b.date===document.querySelector('#dpick').value).length"
    for i in range(300):
        op=random.choice(["add","add","tick","edit","delete","day","view","reload","offline"])
        cards=pg.locator(".card:visible, .blk:visible"); n=cards.count()
        if op=="add" or (op in("tick","edit","delete") and not n):
            pg.click("#add"); pg.fill("[name=n]",f"Guest {i}"); pg.fill("[name=s]",f"{random.randint(12,23):02d}:{random.choice([0,15,30,45]):02d}"); pg.select_option("[name=a]",random.choice(["sky","middle","long","arthurs","whiskey"])); pg.click("button[type=submit]")
        elif op in("tick","edit","delete"):
            k=random.randrange(n); cards.nth(k).dispatch_event("click")
            if op=="tick": pg.click("#ck")
            else:
                pg.click("#ed")
                if op=="delete": pg.click("#del")
                else: pg.fill("[name=c]",str(random.randint(1,60))); pg.click("button[type=submit]")
        elif op=="day": pg.click(random.choice(["#prev","#nextd","#todayb"]))
        elif op=="view" and n: pg.click(f".tab[data-v={random.choice(['list','floors'])}]")
        elif op=="reload": pg.reload()
        elif op=="offline": cx.set_offline(random.random()<.5)
        shown=pg.locator(".card").count(); saved=pg.evaluate(SAVED)
        assert shown==saved, f"step {i} {op}: screen {shown}, saved {saved}"
    print("ok - 300 random actions, screen always matched saved data")
    cx.set_offline(True); srv.kill(); t=time.time(); pg.reload(); expect(pg.locator("#add")).to_be_visible(); print(f"ok - reopens offline in {time.time()-t:.1f}s")
    cx.set_offline(False)
    # readability
    pg.click("#todayb")
    if not pg.locator(".card").count():
        pg.click("#add"); pg.fill("[name=n]","Mary O'Sullivan"); pg.click("button[type=submit]")
    small=pg.evaluate("""()=>[...document.querySelectorAll('body *')].filter(e=>e.checkVisibility()&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<11).map(e=>e.className+':'+e.textContent.slice(0,20))""")
    assert not small, small; print("ok - no tiny text")
    b.close()
  print("page errors:",errors or "none"); sys.exit(1 if errors else 0)
finally: srv.kill()

import json, subprocess, time, os, re, sys
from playwright.sync_api import sync_playwright, expect
srv=[subprocess.Popen(["python3","-m","http.server",str(p),"-b","127.0.0.1","-d",d],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL) for p,d in ((8801,"dist"),(8802,"test/dist"))]
time.sleep(1); R="http://127.0.0.1:8801/"; F="http://127.0.0.1:8802/"
errors=[]; passed=[]
def watch(pg):
    pg.on("pageerror",lambda e:errors.append(str(e)))
    pg.on("console",lambda m: m.type=="error" and errors.append(m.text))
def ok(n): passed.append(n); print("ok -",n)
def add(pg,name,c="4",s="19:00",e="",a="middle",t="5",close=False):
    pg.click("#add"); pg.fill("[name=n]",name); pg.fill("[name=c]",c); pg.fill("[name=s]",s)
    if e: pg.fill("[name=e]",e)
    if close: pg.check("[name=close]")
    pg.select_option("[name=a]",a); pg.fill("[name=t]",t); pg.click("button[type=submit]")
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    for label,vp in (("phone",{"width":360,"height":740}),("desktop",{"width":1200,"height":850})):
        cx=b.new_context(viewport=vp,timezone_id="Europe/Dublin",accept_downloads=True); pg=cx.new_page(); watch(pg); pg.goto(R)
        expect(pg.locator("#empty")).to_be_visible(); expect(pg.locator("#sync")).to_contain_text("This phone only")
        add(pg,"Anna Test"); add(pg,"Late Group","30","22:00","00:30","sky"); add(pg,"Till Close","8","20:00",a="long",close=True)
        expect(pg.locator("#kpis .kpi").nth(1)).to_contain_text("42"); ok(label+" add bookings and totals")
        pg.reload(); expect(pg.locator("#kpis .kpi").nth(0)).to_contain_text("3"); ok(label+" survives reload")
        for v in ("list","floors"):
            pg.click(f".tab[data-v={v}]"); expect(pg.locator("#"+v)).to_contain_text("Anna Test")
            assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), "page scrolls sideways"
            pg.screenshot(path=f"test/{label}-{v}.png",full_page=True)
        ok(label+" both views, no sideways page scroll")
        tops=pg.eval_on_selector_all(".datebar > button, .datebar > input","e=>e.map(x=>x.offsetTop)"); assert len(set(tops))==1,tops
        assert pg.locator(".blk:has-text('Anna')").evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.left<innerWidth}"); ok(label+" toolbar on one line, chart opens where the bookings are")
        pg.click(".tab[data-v=list]"); pg.click(".card:has-text('Anna')"); pg.click("#ck"); expect(pg.locator(".card.done")).to_have_count(1)
        pg.click(".card:has-text('Anna')"); pg.click("#ed"); pg.fill("[name=n]","Anna Edited"); pg.click("button[type=submit]")
        expect(pg.locator(".card.done")).to_contain_text("Anna Edited"); ok(label+" tick and edit keep each other")
        pg.click(".card:has-text('Anna')"); pg.click("#ed"); pg.click("#del"); expect(pg.locator(".card")).to_have_count(2)
        pg.click("#toast button"); expect(pg.locator(".card")).to_have_count(3); ok(label+" delete then undo")
        pg.click("#add"); pg.click("button[type=submit]"); expect(pg.locator("#err")).to_have_text("Add a name")
        pg.mouse.click(5,5); expect(pg.locator("#sheet")).to_be_visible(); pg.keyboard.press("Escape"); expect(pg.locator("#sheet")).to_be_hidden(); ok(label+" validation; stray tap keeps form")
        add(pg,"<img src=x onerror=window.pwned=1>"); assert pg.evaluate("!window.pwned"); expect(pg.locator(".card")).to_have_count(4); ok(label+" names cannot inject code")
        add(pg,"A"*80,t="B"*80); assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"); ok(label+" very long text fits")
        pg.click("#editflags"); pg.fill("#fl","Busy at 8.\n\nCake for table 5"); pg.click("#sv"); expect(pg.locator(".flag")).to_have_count(2)
        pg.click("#nextd"); expect(pg.locator("#empty")).to_be_visible(); expect(pg.locator(".flag")).to_have_text("Nothing flagged for this day.")
        pg.click("#todayb"); expect(pg.locator(".card")).to_have_count(5); ok(label+" notes and days stay separate")
        pg.click("#menu")
        with pg.expect_download() as d: pg.click("#exp")
        path=f"test/{label}-backup.json"; d.value.save_as(path)
        c2=b.new_context(viewport=vp,timezone_id="Europe/Dublin"); q=c2.new_page(); watch(q); q.goto(R); q.click("#menu"); q.set_input_files("#file",path); q.click("#ok")
        expect(q.locator("#kpis .kpi").nth(0)).to_contain_text("5"); expect(q.locator(".flag")).to_have_count(2); ok(label+" backup restores on another phone")
        q.click("#menu"); q.set_input_files("#file",files=[{"name":"x.json","mimeType":"application/json","buffer":b"junk"}]); expect(q.locator("#toast")).to_contain_text("can't be read"); assert q.evaluate("document.querySelector('#sheet').contains(document.querySelector('#toast'))"); ok(label+" bad file message shows above sheet")
        c2.close(); cx.close()
    # offline
    cx=b.new_context(); pg=cx.new_page(); watch(pg); pg.goto(R); pg.evaluate("navigator.serviceWorker.ready"); pg.wait_for_timeout(1000)
    srv[0].kill(); cx.set_offline(True); pg.reload(); expect(pg.locator("#add")).to_be_visible(); add(pg,"Offline Guest"); expect(pg.locator("#list, #floors").locator("visible=true")).to_contain_text("Offline Guest")
    assert pg.evaluate("document.fonts.check('600 14px Inter')"); ok("opens and saves with no internet and server gone"); cx.close()
    # midnight rollover
    cx=b.new_context(timezone_id="Europe/Dublin",service_workers="block"); pg=cx.new_page(); watch(pg); pg.clock.install(time="2026-12-04T04:59:30Z"); pg.goto(F)
    expect(pg.locator("#dpick")).to_have_value("2026-12-03"); pg.clock.run_for(61000); expect(pg.locator("#dpick")).to_have_value("2026-12-04"); ok("moves to the new day by itself"); cx.close()
    # two phones, team (stand-in for Firebase; same browser so they share it)
    cx=b.new_context(viewport={"width":390,"height":800},service_workers="block"); one=cx.new_page(); watch(one); one.goto(F)
    one.click("#menu"); one.click("#start"); expect(one.locator("#sync")).to_contain_text("up to date")
    one.click("#menu"); link=one.input_value("#tl"); one.click("text=Close"); assert re.search(r"#team=[a-z0-9]{24}$",link)
    two=cx.new_page(); watch(two); two.goto(link); expect(two.locator("#sync")).to_contain_text("up to date"); assert "team=" not in two.url
    add(one,"Shared Guest"); expect(two.locator(".card")).to_contain_text("Shared Guest"); ok("team: new booking reaches the other phone")
    two.click(".card"); two.click("#ed"); one.click(".card"); one.click("#ck")
    two.fill("[name=t]","99"); two.click("button[type=submit]"); expect(one.locator(".card.done")).to_contain_text("Table 99"); ok("team: simultaneous tick and edit both kept")
    two.click(".card"); two.click("#ed"); one.click(".card"); one.click("#ed"); one.click("#del"); two.fill("[name=t]","1"); two.click("button[type=submit]")
    expect(two.locator("#toast")).to_contain_text("deleted"); expect(two.locator(".card")).to_have_count(0); ok("team: editing a deleted booking does not revive it")
    one.evaluate("localStorage.setItem('fake-fail','1')"); one.reload(); expect(one.locator("#sync")).to_contain_text("not connected")
    one.click("#add"); expect(one.locator("#sheet")).to_be_hidden(); one.click("#menu"); expect(one.locator("#leave")).to_be_visible(); ok("team: failed connection is shown, no hidden local edits, can leave")
    b.close()
  real=[e for e in errors if not re.search("Failed to load resource|ERR_INTERNET",e)]
  print(len(passed),"checks passed; page errors:",real or "none"); sys.exit(1 if real else 0)
finally:
  [s.kill() for s in srv]

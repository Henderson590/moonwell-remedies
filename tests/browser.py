# Phone-sized tour: travel to every region through the real map and loading screen.
import json, subprocess, time, signal, os
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['npx','vite','--port','5199','--strictPort'], stdout=subprocess.DEVNULL, start_new_session=True)
time.sleep(3)
crops = ['green','red','gold','blue','violet','orange','pink','frost','star']
unlocked = ['cashier'] + [f'{k}:{c}' for c in crops for k in ('field','hand','harv','porter')]
all9 = lambda n: {c: n for c in crops}
save = {'v':2,'coins':2e12,'unlocked':unlocked,'levels':{'speed':8,'cut':8,'carry':8,'brew':8,'profit':8,'buyers':8,'grow':8,'pspeed':8,'pload':8},'px':-2,'pz':1}
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    errs=[]
    c = b.new_context(viewport={'width':390,'height':844}, device_scale_factor=1, has_touch=True, is_mobile=True)
    c.add_init_script(f"if(!sessionStorage.x){{localStorage.setItem('moonwell-save',{json.dumps(json.dumps(save))});sessionStorage.x=1}}")
    pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000); pg.screenshot(path='/tmp/r_meadow.png')
    pg.tap('#mapBtn'); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/map.png')
    for i, rid in enumerate(['desert','tropics','ocean','ember','sky','crystal','moon']):
      if not pg.is_visible('#map'): pg.tap('#mapBtn')
      pg.locator('.place').nth(i+1).tap()
      if i == 0: pg.wait_for_timeout(500); pg.screenshot(path='/tmp/loading.png')
      pg.wait_for_selector('#loading', state='hidden', timeout=30000)
      pg.evaluate("""()=>{const s=game; for(const k of ['red','gold']) s.unlocked.push('field:'+k); s.unlocked.push('hand:green','harv:green','porter:green'); s.out.green=18; s.out.red=9; s.crates.green=14; s.player.x=-2; s.player.z=1.5}""")
      pg.wait_for_timeout(3500); pg.screenshot(path=f'/tmp/r_{rid}.png')
    # walking into the portal opens the map; going home restores the meadow
    pg.evaluate("()=>{game.player.x=-7.6; game.player.z=7}"); pg.wait_for_timeout(800)
    print('portal opens map:', pg.is_visible('#map'))
    pg.screenshot(path='/tmp/map2.png')
    pg.locator('.place').nth(0).scroll_into_view_if_needed(); pg.locator('.place').nth(0).tap(); pg.wait_for_selector('#loading', state='hidden', timeout=30000); pg.wait_for_timeout(1000)
    print('home again:', pg.evaluate("[game.region, game.unlocked.length, Object.keys(game.porters).length, game.owned.length]"))
    pg.reload(); pg.wait_for_timeout(3000)
    print('after reload:', pg.evaluate("[game.region, game.owned.length, Object.keys(game.away).length]"))
    print('errors', errs)
finally: os.killpg(srv.pid, signal.SIGTERM)

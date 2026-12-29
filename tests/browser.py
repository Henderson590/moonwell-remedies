import json, sys, subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['npx','vite','--port','5199','--strictPort'], stdout=subprocess.DEVNULL)
time.sleep(3)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    pg.goto('http://localhost:5199/'); pg.wait_for_timeout(3000)
    pg.screenshot(path='/tmp/s1.png')
    # drag up: walk into the herb field
    pg.mouse.move(200,600); pg.mouse.down(); pg.mouse.move(200,540); pg.wait_for_timeout(2500); pg.screenshot(path='/tmp/s2.png'); pg.mouse.up()
    print('after drag', pg.evaluate('[game.player.z, game.rack.green, game.out.green]'))
    # late game scene
    pg.evaluate("""()=>{const s=game; s.unlocked.push('hand','harvester','pepper','garlic','porter'); s.coins=740; s.carry.green=12; s.carry.red=4; s.tray=90; s.out.red=20; s.rack.red=180; s.rack.gold=80; s.out.gold=9;
      s.porter={x:-2,z:2,dx:0,dz:1,moving:false,load:{green:0,red:0,gold:0},job:'fetch',crop:'green',t:0};
      s.hand={x:-4,z:-7,dx:1,dz:0,moving:false,t:0}; s.harvester={x:-3,z:-13,dx:1,dz:0,moving:true,dir:1}; s.player.x=0.5; s.player.z=1.4;}""")
    pg.wait_for_timeout(5000); pg.screenshot(path='/tmp/s3.png')
    pg.evaluate("()=>{game.player.x=-9;game.player.z=-5}"); pg.wait_for_timeout(2500); pg.screenshot(path='/tmp/s4.png')
    pg.click('#menuBtn'); pg.screenshot(path='/tmp/s5.png'); pg.click('#closeBtn')
    print('errors', errs)
finally: srv.terminate()

# Screenshots at phone size: new game, a mid game loaded from an old save, and a late game.
import json, subprocess, time
from playwright.sync_api import sync_playwright
srv = subprocess.Popen(['npx','vite','--port','5199','--strictPort'], stdout=subprocess.DEVNULL)
time.sleep(3)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    errs=[]
    def page(save=None):
      c = b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, has_touch=True, is_mobile=True)
      if save: c.add_init_script(f"if(!sessionStorage.x){{localStorage.setItem('moonwell-save',{json.dumps(json.dumps(save))});sessionStorage.x=1}}")
      pg = c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
      pg.goto('http://localhost:5199/'); pg.wait_for_timeout(4000); return pg
    pg = page(); pg.screenshot(path='/tmp/a.png')
    pg = page({'v':1,'coins':430,'tray':90,'unlocked':['hand','harvester','pepper'],'levels':{'speed':0,'cut':0,'carry':0,'brew':0},'out':{'green':20,'red':9},'rack':{'green':120},'crates':{'green':14,'red':5},'px':-1,'pz':2})
    pg.screenshot(path='/tmp/b.png')
    pg.evaluate("""()=>{const s=game; s.unlocked=['cashier'];
      for(const c of ['green','red','gold','blue','violet','orange','pink','frost','star']){ if(c!=='green') s.unlocked.push('field:'+c); s.unlocked.push('hand:'+c,'harv:'+c,'porter:'+c); s.rack[c]=150; s.out[c]=15; s.crates[c]=12; }
      s.coins=123456; s.carry.blue=8; s.carry.star=6; s.player.x=0; s.player.z=-18.5; s.timers.pad=0;
      for(const c in s.plants){} }""")
    pg.keyboard.press('Shift')
    pg.evaluate("""()=>{ for (const c of ['green','red','gold','blue','violet','orange','pink','frost','star']) { const f=game.plants[c][0]; game.hands[c] ??= {x:f.x,z:f.z,dx:1,dz:0,moving:false,t:0,target:null}; game.harvesters[c] ??= {x:f.x+1,z:f.z+1,dx:1,dz:0,moving:true,dir:1}; game.porters[c] ??= {x:0,z:3.7,dx:0,dz:-1,moving:false,load:{green:0,red:0,gold:0,blue:0,violet:0,orange:0,pink:0,frost:0,star:0},job:'bring',crop:c,t:0,path:[]}; } }""")
    pg.wait_for_timeout(6000); pg.screenshot(path='/tmp/c.png')
    pg.evaluate("()=>{game.player.x=9;game.player.z=-37}"); pg.wait_for_timeout(4000); pg.screenshot(path='/tmp/d.png')
    print('draw calls / triangles:', pg.evaluate("[view.info().calls, view.info().triangles]"))
    print('errors', errs)
finally: srv.terminate()

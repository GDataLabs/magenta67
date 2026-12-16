// Optional local Chrome test. Run with Node and Playwright, never in the
// player's page. The isolated browser context gets a disposable save.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const touch = process.argv.includes('--touch');
const rain = process.argv.includes('--rain');
const lite = process.argv.includes('--lite');
const browser = await chromium.launch({ channel:'chrome', args:['--mute-audio'] });
try {
  const page = await browser.newPage({
    viewport: touch ? { width:844, height:390 } : { width:1534, height:796 },
    deviceScaleFactor: touch ? 3 : 2, isMobile:touch, hasTouch:touch, serviceWorkers:'block'
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (/shader.*(fail|error|did not build)|simple shading: kept|frame error|WebGL: INVALID|CONTEXT_LOST/i.test(m.text())) {
      errors.push(m.text());
    }
  });
  await page.route('**/api/shop*', route => route.fulfill({json:{ enabled:false }}));
  await page.addInitScript(({ touch, lite }) => {
    const cast = ['Aqua','Ty','Mo','Dev','Dot Brennan','Lou Castellano','Vic Haddad','June Okafor',
      'Rex Delgado','Pearl Whitaker','Sal Moreno','Ivy Lindqvist'];
    const prefs = { gfx:touch ? 'balanced' : 'high', ups:'auto', lite:lite ? 8 : 0,
      tod2:'golden', wx2:'clear', roam:'few', 'roam-cast':JSON.stringify(cast) };
    for (const [k,v] of Object.entries(prefs)) localStorage.setItem('sunset-coast:m67-'+k,v);
    localStorage.setItem('m67-gfx','original-save-sentinel');
    Object.defineProperty(navigator,'getGamepads',{ value:() => [] });
  },{ touch, lite });
  await page.goto('http://127.0.0.1:6767/coast/',{ timeout:90000 });
  await page.waitForSelector('#loading.ready',{ timeout:120000 });
  const tests = await page.evaluate(async () => {
    const { checkHandling } = await import('/coast/check-handling.js');
    return checkHandling().length;
  });
  assert.equal(tests,36);
  await page.keyboard.press('Enter');
  await page.waitForSelector('body.driving');
  await page.waitForSelector('#loading',{ state:'hidden' });
  const result = await page.evaluate(async rain => {
    const g = window.__game, p = g.player, r = g.renderer;
    const gl = r.getContext(), gpu = gl.getExtension('WEBGL_debug_renderer_info');
    const routes = [
      ['Bayview','main',.94,.34], ['Coastal road','coast',.003,.059],
      ['Windmill Farm','farm',.15,.71], ['Dune Coast','coast',.155,.232]
    ];
    const update = g.update, end = Hitch.end;
    if (rain) { g.setWeather('rain'); g.setLighting('night'); }
    const frames = 340, warm = 20, rows = [];
    g.forceInput = { throttle:.4, steer:0, brake:0 };
    try {
      for (const [place,id,start,finish] of routes) {
        const samples = World.roads.find(road => road.id === id).samples;
        const direction = Math.sign(finish-start);
        const times = [];
        let i = 0, last = performance.now(), triangles = 0;
        // Every build gets the same sequence of road positions, regardless
        // of refresh rate. Leave cameras, weather, traffic and rendering on.
        g.update = function () {
          const t = Math.max(0,i-warm)/frames;
          const f = (start+(finish-start)*t)*(samples.length-1);
          const j = Math.floor(f), a = samples[j], b = samples[j+1];
          const x = a.x+(b.x-a.x)*(f-j), z = a.z+(b.z-a.z)*(f-j);
          const h = Math.atan2(direction*(b.x-a.x),direction*(b.z-a.z));
          if (!i) { p.reset(x,z,h); g.snapCam = true; g.camYaw = h; }
          p.pos.set(x,a.y+(b.y-a.y)*(f-j),z);
          p.heading = h;
          p.vx = Math.sin(h)*22; p.vz = Math.cos(h)*22; p.vy = 0;
          update.call(g,1/60);
        };
        await new Promise((resolve,reject) => {
          const timeout = setTimeout(() => reject(Error('No progress at '+place)),60000);
          Hitch.end = function () {
            const now = performance.now();
            if (i >= warm) {
              times.push(now-last);
              triangles += r.info.render.triangles;
            }
            last = now;
            end.call(this);
            if (++i === frames+warm) { clearTimeout(timeout); resolve(); }
          };
        });
        times.sort((a,b) => a-b);
        const percentile = q => +times[Math.floor(times.length*q)].toFixed(2);
        rows.push({ place, median:percentile(.5), p99:percentile(.99), worst:+times.at(-1).toFixed(2),
          over45:times.filter(n => n >= 45).length, triangles:Math.round(triangles/frames),
          scale:Res.scale, lite:Lite.level });
      }
    } finally {
      g.update = update;
      Hitch.end = end;
      g.forceInput = null;
    }
    return { rows, gpu:gl.getParameter(gpu ? gpu.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      gl:gl.getError(), frameErrors:g.frameErrs || 0, painted:!!g.env.sky.material.uniforms.cirrus,
      shaded:!!__dbg.Post.mat.uniforms.printLight, programs:__dbg.SimpleShade.bad.length };
  },rain);
  console.log(result.gpu, rain ? 'Night rain' : 'Golden hour', 'Frame times in ms');
  console.table(result.rows);
  assert.deepEqual(errors,[]);
  assert.ok(result.painted && result.shaded);
  assert.equal(result.frameErrors + result.gl + result.programs,0);
  const saved = await page.context().storageState();
  assert.equal(saved.origins[0].localStorage.find(k => k.name === 'm67-gfx')?.value,'original-save-sentinel');
} finally {
  await browser.close();
}

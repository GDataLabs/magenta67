// Optional local Chrome test. Run with Node and Playwright, never in the
// player's page. The isolated browser context gets a disposable save.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const recover = process.argv.includes('--recover');
const iphone = recover || process.argv.includes('--iphone');
const touch = iphone || process.argv.includes('--touch');
const rain = process.argv.includes('--rain');
const lite = process.argv.includes('--lite');
const wildlife = process.argv.includes('--wildlife');
const handheld = !touch && process.argv.includes('--handheld');
const browser = await chromium.launch({
  ...(process.env.BROWSER_PATH ? { executablePath:process.env.BROWSER_PATH } : { channel:'chrome' }),
  args:['--mute-audio']
});
try {
  const page = await browser.newPage({
    viewport: handheld ? {width:1920,height:1200} : iphone ? {width:852,height:393} : touch ? { width:844, height:390 } : { width:1534, height:796 },
    ...(iphone ? { userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Mobile/15E148 Safari/604.1' } : {}),
    deviceScaleFactor: handheld ? 1 : touch ? 3 : 2, isMobile:touch, hasTouch:touch, serviceWorkers:'block'
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (/shader.*(fail|error|did not build)|simple shading: kept|frame error|WebGL: INVALID|CONTEXT_LOST/i.test(m.text())) {
      errors.push(m.text());
    }
  });
  await page.route('**/api/shop*', route => route.fulfill({json:{ enabled:false }}));
  await page.addInitScript(({ touch, lite, iphone }) => {
    const cast = ['Aqua','Ty','Mo','Dev','Dot Brennan','Lou Castellano','Vic Haddad','June Okafor',
      'Rex Delgado','Pearl Whitaker','Sal Moreno','Ivy Lindqvist'];
    const prefs = { gfx:touch ? 'balanced' : 'high', ups:'auto', lite:lite ? 8 : 0,
      tod2:'golden', wx2:'clear', roam:'few', 'roam-cast':JSON.stringify(cast) };
    if (iphone) { delete prefs.gfx; delete prefs.ups; delete prefs.lite; }
    for (const [k,v] of Object.entries(prefs)) localStorage.setItem('sunset-coast:m67-'+k,v);
    localStorage.setItem('m67-gfx','original-save-sentinel');
    Object.defineProperty(navigator,'getGamepads',{ value:() => [] });
  },{ touch, lite, iphone });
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
  if (iphone) {
    const initial = await page.evaluate(() => {
      const {gfx,ups,lite,coastCache} = Hitch.settings();
      return [gfx,ups,lite,coastCache.losses,__game.renderer.getContext().getContextAttributes().antialias];
    });
    assert.deepEqual(initial,['low','off',8,0,false]);
  }
  if (recover) {
    const state = await page.evaluate(async () => {
      const g=__game, r=g.renderer, canvas=r.domElement;
      const lost=r.getContext().getExtension('WEBGL_lose_context');
      if (!lost) throw Error('The test browser does not allow forced context loss');
      const start=Hitch.s.id, sky=g.scene.environment, pos=g.player.pos.clone();
      const event=name=>new Promise(resolve=>canvas.addEventListener(name,resolve,{once:true}));
      const interrupted=event('webglcontextlost'), restored=event('webglcontextrestored');
      lost.loseContext();
      await interrupted;
      const t=g.t;
      await new Promise(resolve=>setTimeout(resolve,750));
      if (t!==g.t) throw Error('Car kept moving while the view was unavailable');
      lost.restoreContext();
      await restored;
      g.forceInput={throttle:1,steer:0,brake:0};
      try {
        const wait=performance.now();
        while (g.t<t+1.5 && performance.now()-wait<20000) await new Promise(requestAnimationFrame);
        return [Hitch.s.id===start,sky!==g.scene.environment,Hitch.settings().coastCache.losses,
          !g.ctxLost,g.player.pos.distanceTo(pos)>1,r.info.render.calls>0,r.getContext().getError()];
      } finally { g.forceInput=null; }
    });
    assert.deepEqual(state,[true,true,1,true,true,true,0]);
  }
  const result = await page.evaluate(async ({rain,wildlife}) => {
    const g = window.__game, p = g.player, r = g.renderer;
    const gl = r.getContext(), gpu = gl.getExtension('WEBGL_debug_renderer_info');
    const bodies = [];
    for (const species of CRITTERS.species) {
      for (const rig of Object.values(species.parts)) {
        for (const set of rig.sets) {
          for (const part of CRITTERS.meshes(set)) bodies.push(part);
        }
      }
    }
    for (const part of Object.values(Gators.parts).flat()) bodies.push(part.im || part);
    bodies.push(SheepDog.mesh);
    const coats = bodies.every(mesh => {
      const {position,color,coastPrint} = mesh.geometry.attributes;
      return mesh.material.name==='Coast wildlife' && mesh.instanceColor &&
        position.count===color.count && coastPrint?.count===position.count &&
        position.array.every(Number.isFinite) && color.array.every(Number.isFinite);
    });
    const birds = Crows.body.material.name==='Coast birds';
    const marine = Atlantis.fish.material.customProgramCacheKey().endsWith('|coast-marine-fish') &&
      Atlantis.jelly.material.customProgramCacheKey().endsWith('|coast-jellies');
    const routes = wildlife ? [
      ['Meadow horses','horse',-177,8,.16], ['Farm horses','horse',-477,-46,-1.9],
      ['Deer','deer',203,-322,1.68], ['Bighorns','bighorn',296,1,2.2], ['Bears','polar',126,-1259,2],
      ['Iguanas','iguana',66,1205,2.65], ['Possums','possum',-1071,154,1.4], ['Alligators','gator',-1282,-187,2.97]
    ] : [
      ['Bayview','main',.94,.34], ['Coastal road','coast',.003,.059],
      ['Windmill Farm','farm',.15,.71], ['Dune Coast','coast',.155,.232]
    ];
    const update = g.update, end = Hitch.end;
    if (rain) { g.setWeather('rain'); g.setLighting('night'); }
    else if (wildlife) g.setLighting('day');
    const frames = 340, warm = 20, rows = [];
    g.forceInput = { throttle:.4, steer:0, brake:0 };
    try {
      for (const [place,id,a,b,angle] of routes) {
        // Tree density changes the clearings where animals spawn. Aim at
        // the closest member of the requested species on this island.
        const herd = wildlife && (id==='gator' ? Gators.list : CRITTERS.species.find(sp=>sp.id===id)?.list);
        if (wildlife && !herd?.length) throw Error('No wildlife for '+place);
        const distance = v => (v.x-a)**2+(v.z-b)**2;
        const target = wildlife && herd.reduce((x,y) => distance(x)<distance(y) ? x : y);
        const samples = wildlife ? Array.from({length:241},(_,i) => {
          const d=.42*i-67, x=target.x+Math.sin(angle)*d, z=target.z+Math.cos(angle)*d;
          return {x, z, y:window.__moon.groundHeight(x,z)};
        }) : World.roads.find(road => road.id === id).samples;
        const [start,finish] = wildlife ? [0,1] : [a,b];
        const direction = Math.sign(finish-start);
        const times = [];
        let i = 0, last = performance.now(), triangles = 0, near = 0;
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
              if (wildlife && herd.some(a => (a.x-p.pos.x)**2+(a.z-p.pos.z)**2 < 45**2)) near++;
            }
            last = now;
            end.call(this);
            if (++i === frames+warm) { clearTimeout(timeout); resolve(); }
          };
        });
        times.sort((a,b) => a-b);
        const percentile = q => +times[Math.floor(times.length*q)].toFixed(2);
        rows.push({ place, ...(wildlife ? {near} : {}), median:percentile(.5), p99:percentile(.99), worst:+times.at(-1).toFixed(2),
          over45:times.filter(n => n >= 45).length, triangles:Math.round(triangles/frames),
          scale:Res.scale, lite:Lite.level });
      }
    } finally {
      g.update = update;
      Hitch.end = end;
      g.forceInput = null;
    }
    return { rows, coats, birds, marine, gpu:gl.getParameter(gpu ? gpu.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      gl:gl.getError(), frameErrors:g.frameErrs || 0, painted:!!g.env.sky.material.uniforms.cirrus,
      shaded:!!__dbg.Post.mat.uniforms.printLight, programs:__dbg.SimpleShade.bad.length,
      cache:Hitch.settings().coastCache };
  },{rain,wildlife});
  console.log(result.gpu, rain ? 'Night rain' : wildlife ? 'Day' : 'Golden hour', 'Frame times in ms');
  console.table(result.rows);
  if (handheld) {
    const visual = await page.evaluate(() => {
      // Both maps use this image underneath the GPS, labels and live icons.
      const map = World.minimapImage;
      const pixels = map.getContext('2d').getImageData(0,0,map.width,map.height).data;
      let green = 0;
      for (let i=0; i<pixels.length; i+=4) {
        if (pixels[i+1] > Math.max(pixels[i],pixels[i+2])+25) green++;
      }
      const g = __game, p = g.player, cam = g.camera, gl = g.renderer.getContext();
      g.debugHold = true;
      g.setWeather('clear');
      g.setLighting('sunset');
      g.snapCam = true;
      for (let i=0; i<24; i++) {
        p.pos.set(-407,3060,-368);
        p.onGround = false;
        g.update(1/60);
      }
      cam.position.set(-407,3065,-368);
      cam.fov = 58;
      cam.updateProjectionMatrix();
      const stars = g.env.sky.material.uniforms.stars;
      const width = 1200, height = 720, patch = 12;
      const read = () => {
        g.render();
        const data = new Uint8Array(width*height*4);
        const x = (gl.drawingBufferWidth-width)/2, y = (gl.drawingBufferHeight-height)/2;
        gl.readPixels(x,y,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return data;
      };
      // Count small patches with a bright star, independent of its size.
      // Subtract the same frame with the stars off to exclude clouds.
      const patches = (scale,yaw) => {
        Res.set(scale);
        cam.rotation.set(.75,yaw,0,'YXZ');
        const level = stars.value, on = read();
        stars.value = 0;
        const off = read();
        stars.value = level;
        const lit = new Set();
        for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
          const i = 4*(y*width+x);
          if (on[i+1]-off[i+1] > 100) lit.add(Math.floor(y/patch)*(width/patch) + Math.floor(x/patch));
        }
        return lit.size;
      };
      __dbg.Upscale.set('auto');
      return {green:green/(map.width*map.height), full:patches(1,0),
        scaled:[0,.0005,.001].map(yaw=>patches(.55,yaw)), gl:gl.getError()};
    });
    console.log('Handheld map and orbit',visual);
    assert.ok(visual.green > .04,'Meadows missing from the island map');
    assert.ok(visual.full > 100 && Math.min(...visual.scaled) >= .8*visual.full,'Stars lost at reduced resolution');
    assert.equal(visual.gl,0);
  }
  assert.deepEqual(errors,[]);
  assert.ok(result.painted && result.shaded);
  assert.ok(result.coats && result.birds && result.marine, 'Wildlife artwork missing');
  if (wildlife) assert.ok(result.rows.every(row => row.near>0), 'A route missed the animals');
  if (iphone) {
    assert.ok(result.cache.released>0,'Offscreen resources stayed allocated');
    assert.equal(result.cache.losses,Number(recover));
    console.log('Coast GPU cache', result.cache);
  }
  assert.equal(result.frameErrors + result.gl + result.programs,0);
  const saved = await page.context().storageState();
  assert.equal(saved.origins[0].localStorage.find(k => k.name === 'm67-gfx')?.value,'original-save-sentinel');
} finally {
  await browser.close();
}

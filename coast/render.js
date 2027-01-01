// Both views use the same scene. Keep high detail on the road, and reuse
// the game's distance models for the narrow view in the rear-view mirror.
export function tuneReflections(game, { HighSky }, view) {
  const { World, InstLod, Lod, Mirror, ImpMirror } = window;
  const proxies = new Map();
  const meadow = [];
  game.scene.traverse(o => {
    if (o.isInstancedMesh && o.material?.customProgramCacheKey?.().endsWith('|brushmeadow')) meadow.push(o);
  });
  const clouds = [], birds = [];
  game.scene.traverse(o => { if (o.isInstancedMesh && o.material?.name === 'Coast birds') birds.push(o); });
  for (const set of InstLod.sets) {
    const { hi, lo } = set;
    if (hi.material === World.cloudMat) {
      // Preserve detailed billows on the sky track and when flying.
      set.d2 = Math.min(set.d2, (set.n > 100 ? 115 : 380) ** 2);
      set.nHi = -1;
      clouds.push(hi,lo);
    }
    if (hi.geometry !== lo.geometry) proxies.set(hi, lo.geometry);
  }
  for (const tile of Lod.list) {
    if (tile.box) proxies.set(tile.mesh,tile.lo);
  }
  InstLod.cx = 1e9;
  const models = Array.from(proxies, ([mesh,lo]) => ({ mesh,lo,previous:null }));
  const hidden = [];
  function hide(objects) {
    for (const o of objects) {
      if (o.visible) { hidden.push(o); o.visible = false; }
    }
  }

  // The cliffs along Sunset Canyon can hide the entire flat. Sample
  // the rounded rim (the island's fourth-power superellipse) once.
  // Any clear sight line keeps the reflection.
  const probe = new window.THREE.Vector3();
  const { IMP } = window;
  const rim = Array.from({ length: 240 }, (_,i) => {
    const a = i*Math.PI/120;
    const dx = Math.cos(a), dz = Math.sin(a);
    const k = (dx**4+dz**4)**(-.25);
    return new window.THREE.Vector3(IMP.cx+IMP.a*k*dx,IMP.y+.1,IMP.cz+IMP.b*k*dz);
  });
  const { groundHeight } = window.__moon;
  function behindCliffs(camera, distance) {
    const p = camera.position;
    if (distance < 180 || distance > 740 || p.y > 82 || p.y < IMP.y+.1) return false;
    camera.updateMatrixWorld();
    const reach = Math.min(320,distance-10);
    let checked = false;
    for (const point of rim) {
      probe.copy(point).project(camera);
      if (Math.abs(probe.x)>1.1 || Math.abs(probe.y)>1.1 || Math.abs(probe.z)>1) continue;
      checked = true;
      const dx = point.x-p.x, dz = point.z-p.z, len = Math.hypot(dx,dz);
      let blocked = false;
      for (let r=12; r<reach; r+=8) {
        const t = r/len;
        // Keep four metres of clearance for coarser terrain levels.
        if (groundHeight(p.x+dx*t,p.z+dz*t) > p.y+(point.y-p.y)*t+4) { blocked = true; break; }
      }
      if (!blocked) return false;
    }
    return checked;
  }

  // The salt flat gets a second full view of its island. At grazing
  // angles the entire sheet can be just a few pixels tall. Use its
  // built-in sky fallback there, even on a long, clear coastal straight.
  const reflect = ImpMirror.render;
  ImpMirror.render = function (g) {
    const { boxT:box, u } = this;
    const { camera } = g;
    const p = camera.position;
    if (box && u && !window.VR.on && !window.Split.on) {
      const dx = Math.max(0,box.min.x-p.x,p.x-box.max.x);
      const dz = Math.max(0,box.min.z-p.z,p.z-box.max.z);
      const d = Math.hypot(dx,dz);
      const span = box.max.x-box.min.x;
      const elevation = p.y-box.min.y;
      const focal = .5*camera.projectionMatrix.elements[5];
      // Below 2% of the view, the distant sheet uses its sky colour.
      // Hysteresis prevents it flickering on the crest of a hill.
      const threshold = this.drawn ? .016 : .02;
      if ((d > 320 && elevation*span*focal < threshold*d*(d+span)) || behindCliffs(camera,d)) {
        this.drawn = false;
        u.uT.value = g.t;
        u.uSky.value.copy(g.scene.fog.color);
        u.uOn.value = 0;
        return;
      }
    }
    reflect.call(this,g);
  };

  // A consistent cost on successive frames is important when driving.
  // Only reuse parked frames. Keep the normal cockpit / headset schedule.
  const shoot = Mirror.shoot;
  let last = -Infinity, target, mode, pose;
  Mirror.shoot = function (g, wide) {
    if (this.cam.far > 155) {
      this.cam.far = 155;
      this.cam.updateProjectionMatrix();
    }
    // Small signs and posts drop out sooner. At this size they're specks.
    if (!this.sq) this.sq = .28;
    const now = performance.now();
    const p = g.player;
    if (!wide && !window.Race.online && p.speed < .15 && target === this.rt &&
        mode === g.camMode && now-last < 62 && p.pos.distanceToSquared(pose) < .01) return;
    target = wide ? null : this.rt;
    mode = g.camMode;
    last = now;
    (pose ||= p.pos.clone()).copy(p.pos);
    hide(meadow);
    if (p.pos.y < 65) hide(clouds);
    // The mirror stands behind the car, looking back. The driver's own
    // wheels skip the engine's visibility test, and a gull would be
    // smaller than a pixel.
    hide(p.mesh.getObjectsByProperty('name','wheelBatch'));
    hide(birds);
    for (const model of models) {
      model.previous = model.mesh.geometry;
      model.mesh.geometry = model.lo;
    }
    // The camera moves, but the main view just updated every world matrix.
    // VR takes its mirror shot first, so that path must update as usual.
    const auto = g.scene.matrixWorldAutoUpdate;
    const away = view.scope && window.VR.on ? view.scope.reveal() : null;
    const whole = view.scope ? view.scope.mirror() : null;
    if (!window.VR.on) g.scene.matrixWorldAutoUpdate = false;
    try {
      shoot.call(this,g,wide);
    } finally {
      whole?.();
      away?.();
      g.scene.matrixWorldAutoUpdate = auto;
      for (const model of models) model.mesh.geometry = model.previous;
      for (const o of hidden) o.visible = true;
      hidden.length = 0;
    }
  };

  return function updateVisibility() {
    // The upper cloud layer starts transparent while the engine warms it.
    // Once the camera climbs, HighSky takes over the visibility and fade.
    if (HighSky.seaMat?.opacity === 0 && HighSky.seaG) HighSky.seaG.visible = false;
  };
}

// New objects can first appear while driving. In particular the planes
// start out translucent and become opaque as they approach the island.
// Prepare both states against the loaded scene's lights and shadow map.
export function warmEffects(game, { Upscale, Post, SimpleShade, Cockpit }, direct, wildlife, stars) {
  const T = window.THREE;
  const { renderer, scene, camera } = game;
  const previous = renderer.getRenderTarget();
  const geometry = new T.PlaneGeometry();
  geometry.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12),3));
  const group = new T.Group();
  // Entering the cabin swaps the windshield material on the original
  // mesh. The engine warms the added dashboard parts but misses this swap.
  group.add(new T.Mesh(geometry,Cockpit.mats().glass));
  // The lightest adaptive mode can start directly on the screen. The
  // cockpit mirror still needs the linear-light versions of the island.
  // Stand-ins preserve the live parent, instance flags and attribute layout.
  const staged = new Set(), batches = [];
  function stage(o) {
    if (!o?.material) return;
    const key = o.material.id*3 + (o.instanceColor ? 2 : o.isInstancedMesh ? 1 : 0);
    if (staged.has(key)) return;
    staged.add(key);
    let proxy;
    if (o.isInstancedMesh) {
      proxy = new T.InstancedMesh(o.geometry,o.material,1);
      if (o.instanceColor) proxy.setColorAt(0,new T.Color());
      batches.push(proxy);
    } else if (o.isLineSegments) proxy = new T.LineSegments(o.geometry,o.material);
    else if (o.isPoints) proxy = new T.Points(o.geometry,o.material);
    else proxy = new T.Mesh(o.geometry,o.material);
    group.add(proxy);
  }
  for (const mesh of wildlife.warm) stage(mesh);
  // The spark lines normally appear on the first driving tick.
  if (window.Scrape && !window.Scrape.ready) window.Scrape.init(game);
  scene.traverse(o => {
    const mat = o.material;
    if (!mat) return;
    if (o.isLineSegments && mat.vertexColors) stage(o);
    // Dust, spray, sparks and flames stay hidden until the car moves off.
    // Those Coast repaints lose the build the engine made for them.
    else if (mat.isShaderMaterial && (o.isPoints || o.isMesh)) stage(o);
    else if (o.isMesh && /\|coast-(meadow|leaves|palm|sea|wildlife|headlands|body|lava|crust|crust-hall|verge|silt-verge|rock|town|prop|liveoak|moss|puddle|deep-[a-z]+)$/.test(mat.customProgramCacheKey?.())) stage(o);
  });
  for (const transparent of [false,true]) {
    group.add(new T.Mesh(geometry,new T.MeshLambertMaterial({ vertexColors:true,transparent })));
  }
  const { World } = window;
  const banks = new T.InstancedMesh(geometry,World.cloudMat,1);
  group.add(banks,new T.Mesh(geometry,World.cloudMat));
  group.add(new T.Points(geometry,window.CarGlints.mat));
  group.add(new T.Points(stars.geometry,stars.material));
  group.add(new T.Mesh(game.env.sky.geometry,game.env.sky.material));
  const map = new T.Texture();
  // Name tags on drivers are fixed in screen space, unlike world sprites.
  group.add(new T.Sprite(new T.SpriteMaterial({
    map, transparent:true, depthWrite:false, depthTest:false, sizeAttenuation:false
  })));

  const target = new T.WebGLRenderTarget(4,4,{ type:T.HalfFloatType });
  const jobs = [];
  const parallel = renderer.compileAsync && renderer.extensions.has('KHR_parallel_shader_compile');
  function prepare(obj, cam, lights) {
    if (parallel) jobs.push(renderer.compileAsync(obj,cam,lights));
    else renderer.compile(obj,cam,lights);
  }
  const screen = new T.Scene();
  const quad = new T.Mesh(Post.quad.geometry,Post.mat);
  screen.add(quad);
  // Going into the Inner Moon wraps the scene in a cube of stars. The engine
  // builds that shader only on the first such frame, a full second's stop in
  // the middle of a race, so draw one here on a stand-in.
  const inside=new T.Scene(), stars6=new T.WebGLCubeRenderTarget(4);
  inside.background=stars6.texture;
  try {
    for (const output of [target,null]) {
      renderer.setRenderTarget(output);
      prepare(group,camera,scene);
      const { Mirror } = window;
      if (!output && Mirror.on && !Mirror.liteOff) prepare(Mirror.q,Mirror.qc,Mirror.q);
      const passes = output ? [Upscale.gradePlain,Upscale.gradeFull,Upscale.easu]
        : [Post.mat,Upscale.rcas,direct];
      for (const mat of passes) {
        if (!mat) continue;
        quad.material = mat;
        prepare(screen,Post.qCam,screen);
      }
    }
    renderer.setRenderTarget(target);
    renderer.render(inside,camera);
  } finally {
    stars6.dispose();
    renderer.setRenderTarget(previous);
    target.dispose();
    for (const batch of batches) batch.dispose();
    banks.dispose();
    geometry.dispose();
  }
  // The original game's warmup also resolves its attribute and uniform
  // tables. Do this only after background compilation has completed.
  Promise.all(jobs).then(() => {
    for (const program of renderer.info.programs) {
      if (program.__warm || !program.isReady()) continue;
      program.getUniforms();
      program.getAttributes();
      program.__warm = true;
    }
  }).catch(error => console.warn('Coast shader warmup',error));
}

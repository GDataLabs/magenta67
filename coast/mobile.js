import { indexScenery } from './land.js?v=18';

// Match the engine's iOS test across browsers, including iPads that
// request the desktop site.
export const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Low also keeps the engine from gradually enabling the full-world shadow
// pass. Direct output still has dynamic resolution and Coast's ink pass.
export const phoneDefaults = appleMobile ? { 'm67-gfx':'low', 'm67-ups':'off' } : {};

// Leave vertex positions at full precision. These are the island builder's
// static, merged meshes and its terrain tiles. Keep animated buffers, cars,
// instances, marks, custom vertex layouts and subranges out of this pass.
function compactScenery(game) {
  const T = window.THREE;
  const seen = new Set();
  function compact(o,g=o.geometry) {
    if (!g || seen.has(g) || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh ||
        o.userData.dynamic || g.attributes.position?.count<1024 ||
        g.drawRange.count!==Infinity || g.groups.length || Object.keys(g.morphAttributes).length) return;
    seen.add(g);
    const a = g.attributes;
    const terrain = a.aMatA && a.aMatB;
    if (!a.position || !a.normal || !a.color || a.color.itemSize!==3 ||
        (!terrain && Object.keys(a).some(k => !['position','normal','color','uv'].includes(k)))) return;
    for (const attr of [a.position,a.normal,a.color,a.uv]) {
      if (attr && (attr.isInterleavedBufferAttribute || attr.usage!==T.StaticDrawUsage ||
          !(attr.array instanceof Float32Array) || attr.count!==a.position.count)) return;
    }
    if (a.position.itemSize!==3 || a.normal.itemSize!==3 || (a.uv && a.uv.itemSize!==2)) return;
    if (!terrain && !g.index) indexScenery(g,true);

    // Quantize only attributes within their normalized ranges. Preserve
    // HDR colours and repeating UVs, including coordinates below zero.
    g.dispose();
    for (const key of ['normal','color','uv']) {
      const attr = a[key];
      if (!attr) continue;
      const signed = key==='normal', min = signed ? -1.00001 : 0;
      const src = attr.array;
      if (src.some(x => !(x>=min && x<=1))) continue;
      const dst = signed ? new Int8Array(src.length) : new Uint16Array(src.length);
      const scale = signed ? 127 : 65535;
      for (let i=0;i<src.length;i++) dst[i]=Math.round(src[i]*scale);
      g.setAttribute(key,new T.BufferAttribute(dst,attr.itemSize,true));
    }
  }
  game.scene.traverse(o => compact(o));
  for (const {mesh,hi,lo} of window.Lod.list) {
    if (!mesh) continue;
    if (hi?.isBufferGeometry) compact(mesh,hi);
    if (lo?.isBufferGeometry) compact(mesh,lo);
  }
}

// Three retains a GPU copy of every geometry and texture until dispose().
// Track what was actually drawn, including mirrors and shadow cameras. The
// scene keeps its CPU data, so revisiting a district re-uploads it normally.
// Never evict render targets, the sky, framebuffers or shader uniforms.
export function trackDraws(renderer) {
  const meshes = new Map(), maps = new Map(), slots = new WeakMap();
  let lastTick = performance.now(), now = 0, next = 0, released = 0;
  // A restored WebGL context has a new set of buffer handles. Dispose
  // the old targets while Three still has their original context.
  const targets = new Set();
  function forget({ target }) {
    targets.delete(target);
    target.removeEventListener('dispose',forget);
  }
  const setTarget = renderer.setRenderTarget;
  renderer.setRenderTarget = function (target,...args) {
    if (target && !targets.has(target)) {
      targets.add(target);
      target.addEventListener('dispose',forget);
    }
    return setTarget.call(this,target,...args);
  };
  const init = renderer.initTexture;
  renderer.initTexture = function (texture) {
    if (!texture.isRenderTargetTexture) maps.set(texture,now);
    return init.call(this,texture);
  };
  const draw = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (camera,scene,g,m,o,group) {
    meshes.set(g,now);
    let keys = slots.get(m);
    if (!keys) {
      keys = Object.keys(m).filter(k => k==='map' || (k.endsWith('Map') && k!=='envMap'));
      slots.set(m,keys);
    }
    for (const key of keys) {
      const t = m[key];
      if (t?.isTexture && !t.isRenderTargetTexture && !t.isFramebufferTexture && !t.isVideoTexture) maps.set(t,now);
    }
    return draw.call(this,camera,scene,g,m,o,group);
  };
  function expire(resources,timeout,budget) {
    for (const [item,last] of resources) {
      if (now-last<timeout) continue;
      resources.delete(item);
      item.dispose();
      released++;
      if (!--budget) break;
    }
    return budget;
  }
  return {
    tick() {
      // A suspended tab or a long initial load shouldn't evict everything
      // needed for the very next picture.
      const time = performance.now();
      now += Math.min(time-lastTick,250);
      lastTick = time;
      if (now<next) return;
      const g = expire(meshes,3000,24);
      const t = expire(maps,6500,10);
      next = now+(g && t ? 250 : 0);
    },
    clear() {
      for (const item of meshes.keys()) item.dispose();
      for (const item of maps.keys()) item.dispose();
      for (const item of targets) item.dispose();
      meshes.clear();
      maps.clear();
    },
    report() { return { geometries:meshes.size, maps:maps.size, released }; }
  };
}

export function fitPhone(game) {
  if (!appleMobile) return;
  compactScenery(game);
  const { renderer } = game;
  const { coastCache } = renderer;
  const { Hitch, Lite, SkyClock } = window;
  const { Upscale } = window.__dbg;
  const { InnerMoon } = window.__moon;

  // Low hides the sun's shadow camera but still allocates a full-size
  // shadow map. Keep a valid empty map so the same shaders remain usable.
  function sizeShadow() {
    const shadow = game.env.sun.shadow;
    const side = Lite.shOff ? 4 : 1024;
    if (shadow.mapSize.x===side) return;
    shadow.mapSize.set(side,side);
    shadow.map?.dispose();
    shadow.map=null;
    renderer.shadowMap.needsUpdate=true;
  }
  const shadows = Lite.shadows;
  Lite.shadows = function (on) {
    shadows.call(this,on);
    sizeShadow();
  };
  sizeShadow();

  // Avoid advancing the car without a picture, and give a restored
  // context a fresh set of render targets and timer queries. The engine's
  // existing four-second reload fallback still covers a permanent loss.
  let losses=0;
  const frame = game.frame;
  game.frame = function () {
    if (game.ctxLost) return;
    coastCache.tick();
    return frame.call(this);
  };
  const settings = Hitch.settings;
  Hitch.settings = function () {
    const s = settings.call(this);
    if (s) s.coastCache = { ...coastCache.report(), losses };
    return s;
  };
  Hitch.settings();

  renderer.domElement.addEventListener('webglcontextlost', () => {
    losses++;
    Hitch.note('3D view lost');
    Hitch.dirty=true;
    Hitch.save();
    coastCache.clear();
    game.quality='low';
    try {
      localStorage.setItem('m67-gfx','low');
      localStorage.setItem('m67-lite','8');
      localStorage.setItem('m67-ups','off');
    } catch { /* Continue with the in-memory settings. */ }
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    renderer.capabilities.maxTextureSize=Math.min(renderer.capabilities.maxTextureSize,1024);
    Hitch.gqs.length=Hitch.gqPool.length=0;
    Hitch.gqOpen=null;
    Hitch.gpuInit();
    Upscale.set('off');
    game.setQuality('low');
    sizeShadow();
    game.env.envCache={};
    SkyClock.apply(game,true);
    InnerMoon.skyTex=null;
    InnerMoon.buildSky(game);
    window.ImpMirror.drawn=false;
    game.last=performance.now();
    Hitch.away=true;
    Hitch.note('3D view restored');
    game.ui?.flash('View restored · Low graphics',2);
  });
}

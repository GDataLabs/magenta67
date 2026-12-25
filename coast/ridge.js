// Leave out what the hills hide. From the mountain pass the engine was
// drawing the reef, the caves and the whole race circuit through a ridge.
//
// Each time the camera has moved a little, walk the terrain outwards in
// every direction and keep the steepest slope met so far. An object is out
// of sight when that slope, nearer than the object, rises above its top in
// every direction it covers. Heights are rounded down and the camera is
// taken as standing taller than it is, so a doubtful case is always drawn.
const RAYS = 360, RINGS = 56, FIRST = 18, LAST = 2200;
const GROW = Math.pow(LAST/FIRST,1/(RINGS-1));
const NEAR = 170;       // Shadows and the mirror reach about this far.
const TALLER = 2.5, SUNK = 1.2, SPARE = 2;

export function ridgeLine(game,{ sets }) {
  const T = window.THREE, { World } = window;
  const n = Math.round(Math.sqrt(World.H.length)), half = 1500, cell = 2*half/(n-1);
  const slope = new Float32Array(RAYS*RINGS), rings = new Float32Array(RINGS);
  const sin = new Float32Array(RAYS), cos = new Float32Array(RAYS);
  for (let k=0;k<RINGS;k++) rings[k]=FIRST*Math.pow(GROW,k);
  for (let a=0;a<RAYS;a++) { sin[a]=Math.sin(a/RAYS*Math.PI*2); cos[a]=Math.cos(a/RAYS*Math.PI*2); }
  // The lowest corner of each square of the terrain.
  const low = new Float32Array(n*n);
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const a=j*n+i, b=i<n-1?1:0, c=j<n-1?n:0;
    low[a]=Math.min(World.H[a],World.H[a+b],World.H[a+c],World.H[a+b+c]);
  }
  const floor = (x,z) => {
    const i=(x+half)/cell, j=(z+half)/cell;
    return i<0 || j<0 || i>=n-1 || j>=n-1 ? -1e4 : low[(j|0)*n+(i|0)];
  };

  let items = null, wait = 60, queue = null, on = false, cx=1e9, cy=1e9, cz=1e9;
  const report = window.__ridge = { items:0, hidden:0, on:false, off:false, list:() => items };

  // The horizon is drawn afresh after a metre, and at speed at most every
  // fourth frame; each verdict is kept until then.
  let stamp = 0, age = 0;
  const look = new T.Vector3();
  function walk(p) {
    const moved=(p.x-cx)**2+(p.y-cy)**2+(p.z-cz)**2;
    if ((age+=1)<4 && moved<64 || moved<1) return;
    age=0; stamp+=1; cx=p.x; cy=p.y; cz=p.z;
    const eye=cy+TALLER;
    // Inside a tunnel or a cave the hill is overhead, and hides nothing.
    on = cy>floor(cx,cz)+.3 && cy<420;
    if (!on) return;
    for (let a=0;a<RAYS;a++) {
      let best=-1e4;
      for (let k=0;k<RINGS;k++) {
        const r=rings[k], h=floor(cx+sin[a]*r,cz+cos[a]*r)-SUNK;
        const s=(h-eye)/r;
        if (s>best) best=s;
        slope[a*RINGS+k]=best;
      }
    }
  }

  // Is everything in this box (min x, z, max x, z, top) behind a hill?
  function behind(x0,z0,x1,z1,top) {
    const dx=Math.max(x0-cx,0,cx-x1), dz=Math.max(z0-cz,0,cz-z1);
    const near=Math.hypot(dx,dz);
    if (near<NEAR) return false;
    const ring=Math.min(RINGS-1,Math.floor(Math.log(near/FIRST)/Math.log(GROW)));
    const up=top+SPARE-cy;
    const far=Math.hypot(Math.max(Math.abs(x0-cx),Math.abs(x1-cx)),Math.max(Math.abs(z0-cz),Math.abs(z1-cz)));
    const line=up/(up>0 ? near : far);
    const mid=Math.atan2((x0+x1)/2-cx,(z0+z1)/2-cz);
    let wide=0;
    for (const x of [x0,x1]) for (const z of [z0,z1]) {
      let d=Math.abs(Math.atan2(x-cx,z-cz)-mid);
      if (d>Math.PI) d=2*Math.PI-d;
      if (d>wide) wide=d;
    }
    const step=2*Math.PI/RAYS, from=Math.floor((mid-wide)/step)-1, to=Math.ceil((mid+wide)/step)+1;
    for (let a=from;a<=to;a++) if (slope[((a%RAYS)+RAYS)%RAYS*RINGS+ring]<=line) return false;
    return true;
  }

  const box = new T.Box3();
  function candidates() {
    queue=[];
    const packed=new Set();
    for (const [hi,set] of sets) { packed.add(hi); if (set.lo) packed.add(set.lo); queue.push([hi,set]); }
    game.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || o.isBatchedMesh || o.isSkinnedMesh || packed.has(o) || o.children.length || !o.frustumCulled) return;
      if (o.isInstancedMesh && o.instanceMatrix.usage!==T.StaticDrawUsage) return;
      // Hand-written shaders can move their vertices anywhere.
      if ([].concat(o.material).some(m => m.isShaderMaterial || !m.depthTest)) return;
      for (let p=o;p;p=p.parent) if (p.userData.noCull || p===game.player.mesh) return;
      if (Object.values(o.geometry.attributes).some(a => a.isInstancedBufferAttribute)) return;
      queue.push([o,null]);
    });
    items=[];
  }
  function measure(o,set) {
    if (set) {
      const s=set.spheres; box.makeEmpty();
      let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9,y1=-1e9;
      for (let i=0;i<set.n;i++) {
        const r=s[i*4+3];
        x0=Math.min(x0,s[i*4]-r); x1=Math.max(x1,s[i*4]+r);
        z0=Math.min(z0,s[i*4+2]-r); z1=Math.max(z1,s[i*4+2]+r);
        y1=Math.max(y1,s[i*4+1]+r);
      }
      return [x0,z0,x1,z1,y1];
    }
    o.updateWorldMatrix(true,false);
    if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); box.copy(o.boundingBox); }
    else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
    if (box.isEmpty()) return null;
    box.applyMatrix4(o.matrixWorld);
    return [box.min.x,box.min.z,box.max.x,box.max.z,box.max.y];
  }
  function gather() {
    if (!queue) { if ((wait-=1)>0) return; candidates(); }
    for (let k=0;k<40 && queue.length;k++) {
      const [o,set]=queue.pop();
      if (!o.parent || !o.geometry?.attributes.position) continue;
      const b=measure(o,set);
      // Something this wide is never wholly behind one hill.
      if (!b || !b.every(Number.isFinite) || Math.max(b[2]-b[0],b[3]-b[1])>1300) continue;
      const e=o.matrixWorld.elements;
      items.push({ o,set,b,x:e[12],y:e[13],z:e[14],a:e[0],version:o.isInstancedMesh ? o.instanceMatrix.version : 0, shape:o.geometry.attributes.position.version });
    }
    report.items=items.length;
  }

  return {
    report,
    hides: (x,y,z,r) => on && behind(x-r,z-r,x+r,z+r,y+r),
    before(camera,hide) {
      report.hidden=0; report.on=false;
      gather();
      if (!items || report.off || window.ImpMirror?.drawn) return;
      walk(camera.position);
      if (!on) return;
      report.on=true;
      camera.getWorldDirection(look);
      const px=camera.position.x, pz=camera.position.z, py=camera.position.y;
      for (let k=items.length-1;k>=0;k--) {
        const it=items[k], { o,set,b }=it;
        const e=o.matrixWorld.elements;
        if (!o.geometry || !o.parent) { items[k]=items[items.length-1]; items.pop(); continue; }
        // Anything that turns out to move is left to the engine.
        if (e[12]!==it.x || e[13]!==it.y || e[14]!==it.z || e[0]!==it.a ||
            it.shape!==o.geometry.attributes.position.version ||
            (!set && o.isInstancedMesh && o.instanceMatrix.version!==it.version)) { items[k]=items[items.length-1]; items.pop(); continue; }
        if (it.stamp!==stamp) {
          // Behind the camera the engine drops it anyway: no need to ask.
          const mx=(b[0]+b[2])/2, mz=(b[1]+b[3])/2;
          if ((mx-px)*look.x+(mz-pz)*look.z<-Math.hypot(b[2]-b[0],b[3]-b[1])/2-(Math.abs(b[4]-py)+400)*Math.abs(look.y)) continue;
          it.stamp=stamp; it.behind=behind(b[0],b[1],b[2],b[3],b[4]);
        }
        if (!it.behind) continue;
        if (o.visible) { hide(o); report.hidden++; }
        if (set?.lo?.visible) { hide(set.lo); report.hidden++; }
      }
    }
  };
}

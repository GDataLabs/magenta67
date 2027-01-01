// Draw only what the driver can see. The engine splits each forest into
// near and far models but hands every tree on the island to the GPU, in
// front of the car or behind it. Keep the instances inside a padded cone
// around the view, plus everything close by for shadows and the mirror.
//
// A set is repacked when the view turns or moves past the padding, before
// the frame is drawn, so nothing appears late at the edge of the screen.
import { ridgeLine } from './ridge.js?v=23';

const NEAR = 172;            // The mirror sees 155 m from just behind the car.
const TURN = Math.cos(.075); // Repack after turning 4.3 degrees...
const MOVE = 5;              // ...or five metres.
const PAD = .075+.035;       // Turning allowance, plus parallax at NEAR.

// All 24 gators share one rig. Culling the rig as a whole meant drawing
// every jaw, leg and tail into both cameras and the sun's shadow map.
// The scene hook runs after each camera is aimed, before the draw list.
function gatorView(game) {
  const { THREE:T, Gators, Mirror, Split, VR }=window;
  if (!Gators?.parts) return ()=>{};
  const { scene }=game, { body, head, jaw, legs, tail }=Gators.parts;
  const n=body.count, order=new Uint16Array(n);
  const parts=[body,head,jaw,legs,...tail.map(seg=>seg.im)].map(mesh=>({
    mesh, stride:mesh===legs?4:1,
    source:mesh.instanceMatrix.array, packed:new Float32Array(mesh.instanceMatrix.array.length)
  }));
  const frustum=new T.Frustum(), matrix=new T.Matrix4(), sphere=new T.Sphere();
  let active=false;
  function restore() {
    if (!active) return;
    for (const {mesh,stride,source} of parts) {
      mesh.instanceMatrix.array=source;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.count=n*stride;
    }
    active=false;
  }
  const before=scene.onBeforeRender, after=scene.onAfterRender;
  scene.onBeforeRender=function(renderer,world,camera) {
    before.apply(this,arguments);
    if (!body.visible || !n || Split.on || VR.on || (camera!==game.camera && camera!==Mirror.cam)) return;
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    let count=0;
    for (let i=0;i<n;i++) {
      sphere.center.fromArray(parts[0].source,i*16+12);
      // Include the tip of a swinging tail and offscreen shadow casters.
      sphere.radius=camera===game.camera && sphere.center.distanceToSquared(camera.position)<160*160 ? 18 : 6;
      if (frustum.intersectsSphere(sphere)) order[count++]=i;
    }
    if (count===n) return;
    active=true;
    for (const {mesh,stride,source,packed} of parts) {
      const size=stride*16;
      mesh.count=count*stride;
      for (let i=0;i<count;i++) {
        const src=order[i]*size, dest=i*size;
        for (let j=0;j<size;j++) packed[dest+j]=source[src+j];
      }
      mesh.instanceMatrix.array=packed;
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
  scene.onAfterRender=function() {
    restore();
    after.apply(this,arguments);
  };
  return restore;
}

function readInstances(mesh, mats, n) {
  const T = window.THREE;
  const g = mesh.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const reach = g.boundingSphere.center.length()+g.boundingSphere.radius;
  const spheres = new Float32Array(n*4);
  const m = new T.Matrix4();
  mesh.updateWorldMatrix(true,false);
  for (let i=0;i<n;i++) {
    m.fromArray(mats,i*16).premultiply(mesh.matrixWorld);
    const e = m.elements;
    spheres[i*4]=e[12]; spheres[i*4+1]=e[13]; spheres[i*4+2]=e[14];
    // The breeze and a passing car can bend the tips by under a metre.
    spheres[i*4+3]=reach*m.getMaxScaleOnAxis()+1;
  }
  return spheres;
}

export function scopeView(game) {
  const T = window.THREE;
  const { InstLod, World, Mirror, Split, VR } = window;
  const sets = new Map();
  const views = [0,1,2].map(() => ({ x:0,y:0,z:0, fx:0,fy:0,fz:0, sin:0,cos:1 }));
  let live = 0, dirty = true, all = true, sea = false;
  const dir = new T.Vector3();

  function adopt(hi,lo,mats,cols,n,d2) {
    const spheres = readInstances(hi,mats,n);
    const set = { hi,lo,mats,cols,n,d2,spheres,flags:new Uint8Array(n),order:new Uint32Array(n),near:[0,0] };
    for (const mesh of [hi,lo]) {
      if (!mesh) continue;
      // The packed set is already inside the view. Skip the bounding
      // sphere over hundreds of trees that this would need each time.
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    sets.set(hi,set);
    dirty = true;
    return set;
  }

  function write(set,mesh,wanted,close,slot) {
    const { order,flags,spheres,mats,cols } = set;
    const to = mesh.instanceMatrix.array, tint = mesh.instanceColor?.array;
    for (let k=0;k<wanted;k++) {
      const i = order[k];
      if ((flags[i]&1)!==slot) continue;
      const a = i*16, b = close*16;
      for (let j=0;j<16;j++) to[b+j]=mats[a+j];
      if (cols && tint) for (let j=0;j<3;j++) tint[close*3+j]=cols[i*3+j];
      close++;
    }
    return close;
  }

  function pack(set) {
    const { hi,lo,n,d2,flags,spheres,order } = set;
    const v = views[0], two = live>1 ? views[1] : null;
    // Close instances go first. The mirror draws just that part of the
    // buffer, so both views share one upload.
    let close = 0, wide = n;
    const limit = set.limit || Infinity;
    for (let i=0;i<n;i++) {
      const x=spheres[i*4], y=spheres[i*4+1], z=spheres[i*4+2], r=spheres[i*4+3];
      let dx=x-v.x, dy=y-v.y, dz=z-v.z, dist=dx*dx+dy*dy+dz*dz, seen=dist;
      if (window.Split.on && two) {
        dx=x-two.x; dy=y-two.y; dz=z-two.z;
        dist=Math.min(dist,dx*dx+dy*dy+dz*dz);
      }
      // Same distances and hysteresis as the engine's own split.
      const detail = lo && dist<d2*((flags[i]&1)===0 && set.ready ? 1.0816 : 1) ? 0 : lo ? 1 : 0;
      flags[i]=detail;
      const reach = (set.close || NEAR)+r;
      if (dist<reach*reach) { order[close++]=i; continue; }
      if (dist>limit) continue;
      let visible = all;
      for (let k=0;k<live && !visible;k++) {
        const c=views[k];
        dx=x-c.x; dy=y-c.y; dz=z-c.z;
        const along=dx*c.fx+dy*c.fy+dz*c.fz;
        const across=Math.sqrt(Math.max(0,dx*dx+dy*dy+dz*dz-along*along));
        visible = across*c.cos-along*c.sin<r;
      }
      if (visible) order[--wide]=i;
    }
    const far = n-wide;
    for (let k=0;k<far;k++) order[close+k]=order[wide+k];
    for (const [slot,mesh] of [hi,lo].entries()) {
      if (!mesh) continue;
      const nearby = write(set,mesh,close,0,slot);
      let count = nearby;
      for (let k=close;k<close+far;k++) {
        const i=order[k];
        if (flags[i]!==slot) continue;
        const a=i*16, b=count*16, to=mesh.instanceMatrix.array;
        for (let j=0;j<16;j++) to[b+j]=set.mats[a+j];
        if (set.cols && mesh.instanceColor) for (let j=0;j<3;j++) mesh.instanceColor.array[count*3+j]=set.cols[i*3+j];
        count++;
      }
      set.near[slot]=nearby;
      mesh.count=count;
      if (set.shown!==false) mesh.visible=count>0;
      if (!count) continue;
      for (const [attr,size] of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]]) {
        if (!attr) continue;
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,count*size);
        attr.needsUpdate=true;
      }
    }
    set.ready=true;
    set.version=hi.instanceMatrix.version;
  }

  // In a headset each eye sees further to its own side. The game's camera
  // stands at the head, so give it a view wide enough for both eyes, and
  // for how far a head can turn before the next frame.
  const head = new T.PerspectiveCamera(), HEAD = .14;
  let eyeKey = '';
  function headset() {
    const { camera } = game;
    let x=1.5, y=1.4;
    const eyes = game.renderer.xr.getCamera().cameras;
    if (eyes.length && eyes[0].projectionMatrix.elements[0]!==1) {
      x=y=0;
      for (const { projectionMatrix:{ elements:e } } of eyes) {
        x=Math.max(x,(1+Math.abs(e[8]))/e[0]);
        y=Math.max(y,(1+Math.abs(e[9]))/e[5]);
      }
    }
    x=Math.tan(Math.min(1.45,Math.atan(x)+HEAD));
    y=Math.tan(Math.min(1.45,Math.atan(y)+HEAD));
    const key=x.toFixed(3)+y.toFixed(3)+camera.far;
    if (key!==eyeKey) {
      eyeKey=key;
      head.fov=Math.atan(y)*360/Math.PI;
      head.aspect=x/y;
      head.near=camera.near; head.far=camera.far;
      head.updateProjectionMatrix();
    }
    head.position.copy(camera.position);
    head.quaternion.copy(camera.quaternion);
    head.updateMatrixWorld(true);
    return head;
  }

  function look(i,camera,aspect,flip) {
    const v=views[i], p=camera.position;
    camera.getWorldDirection(dir);
    if (flip) dir.y*=-1;
    // Half the diagonal field of view, so a banked road can roll the
    // camera without revealing an empty corner.
    const up=Math.tan(camera.fov*Math.PI/360)/camera.zoom;
    const half=Math.min(1.45,Math.atan(up*Math.hypot(1,aspect))+PAD);
    const sin=Math.sin(half), cos=Math.cos(half);
    if ((p.x-v.x)**2+(p.y-v.y)**2+(p.z-v.z)**2>MOVE*MOVE ||
        dir.x*v.fx+dir.y*v.fy+dir.z*v.fz<TURN || sin>v.sin+.004 || sin<v.sin-.09) {
      v.x=p.x; v.y=p.y; v.z=p.z;
      v.fx=dir.x; v.fy=dir.y; v.fz=dir.z;
      v.sin=sin; v.cos=cos;
      dirty=true;
    }
  }

  const original = InstLod.split;
  InstLod.split = function (S,...args) { original.call(this,S,...args); dirty=true; };
  InstLod.update = function () {
    if (this.cx===1e9 || this.sets.some(S => S.nHi<0)) {
      for (const S of this.sets) S.nHi=0;
      this.cx=0;
      dirty=true;
    }
    for (const S of this.sets) if (!sets.has(S.hi)) adopt(S.hi,S.lo,S.mats,S.cols,S.n,S.d2);
    let count = 1;
    game.camera.updateMatrixWorld();
    const camera = VR.on ? headset() : game.camera;
    look(0,camera,camera.aspect);
    if (Split.on && Split.cam2) {
      Split.cam2.updateMatrixWorld();
      look(1,Split.cam2,Split.cam2.aspect);
      count=2;
    } else if (window.ImpMirror?.drawn) {
      // The salt flat reflects the same view with its pitch reversed.
      look(1,camera,camera.aspect,true);
      count=2;
    }
    if (all || count!==live) { all=false; live=count; dirty=true; }
    const under = !!window.Atlantis?.g?.visible;
    if (under!==sea) { sea=under; dirty=true; }
    if (!dirty) return;
    dirty=false;
    for (const S of this.sets) {
      const set=sets.get(S.hi);
      set.d2=S.d2;
      // Small groves the engine already knows to be far off.
      pack(set);
      S.nHi=set.hi.count;
    }
    for (const set of sets.values()) {
      if (!set.fixed || (set.close && !sea)) continue;
      if (set.version!==undefined && set.hi.instanceMatrix.version!==set.version) release(set);
      else pack(set);
    }
  };

  // Streetlamps, meadow grass and other fixed batches that span the island.
  // Writes made through the instancing API go to the full copy. Hand a
  // batch back untouched if anything edits its buffer another way.
  function release(set) {
    const { hi,mats,cols,n } = set;
    delete hi.setMatrixAt; delete hi.getMatrixAt; delete hi.setColorAt;
    hi.instanceMatrix.array.set(mats);
    if (cols) hi.instanceColor.array.set(cols);
    for (const attr of [hi.instanceMatrix,hi.instanceColor]) {
      if (!attr) continue;
      attr.clearUpdateRanges();
      attr.needsUpdate=true;
    }
    hi.count=n;
    hi.frustumCulled=true;
    hi.computeBoundingSphere();
    sets.delete(hi);
  }
  const taken = new Set(InstLod.sets.flatMap(S => [S.hi,S.lo]));
  const fixed = [];
  game.scene.traverse(o => {
    if (!o.isInstancedMesh || taken.has(o) || !o.visible || o.morphTexture ||
        o.instanceMatrix.usage!==T.StaticDrawUsage || o.count<60 || o.count!==o.instanceMatrix.count) return;
    const g=o.geometry, faces=(g.index || g.attributes.position)?.count/3;
    if (faces*o.count<7000 || g.drawRange.count!==Infinity) return;
    if (Object.values(g.attributes).some(a => a.isInstancedBufferAttribute)) return;
    // Leave anything that belongs to a moving or hidden group alone. The
    // city under the sea is only switched off while you're far from it.
    for (let p=o; p && p!==game.scene; p=p.parent) if (!p.visible && p!==window.Atlantis?.g) return;
    if (!o.boundingSphere) o.computeBoundingSphere();
    if (o.boundingSphere.radius<130) return;
    fixed.push([o,o.instanceMatrix.version]);
  });
  // Watch them through the opening moments before taking over.
  let settle = 20;
  function adoptFixed() {
    if (!fixed.length || (settle-=1)>0) return;
    for (const [o,version] of fixed.splice(0)) {
      if (o.instanceMatrix.version!==version || !o.parent) continue;
      const n=o.count;
      const set=adopt(o,null,new Float32Array(o.instanceMatrix.array),
        o.instanceColor && new Float32Array(o.instanceColor.array),n,0);
      set.fixed=true;
      // The water hides everything past 240 m, and the mirror sees less.
      for (let p=o.parent; p; p=p.parent) if (p===window.Atlantis?.g) { set.close=70; set.limit=270*270; }
      // Meadow flowers are under three pixels tall from here.
      if (o.material.customProgramCacheKey?.().endsWith('|brushmeadow')) set.limit=300*300;
      o.setMatrixAt=(i,m) => { m.toArray(set.mats,i*16); dirty=true; };
      o.getMatrixAt=(i,m) => m.fromArray(set.mats,i*16);
      if (set.cols) o.setColorAt=(i,c) => { c.toArray(set.cols,i*3); dirty=true; };
      // The batch may be switched on and off as a whole by the game.
      set.shown=false;
    }
  }

  // Animals are posed with one matrix per bone. Test the bodies of each
  // herd and skip its other parts when none of them is in the picture.
  const herds=[];
  for (const species of window.CRITTERS?.species || []) {
    for (const parts of Object.values(species.parts)) {
      for (const set of parts.sets) herds.push([set.body,window.CRITTERS.meshes(set)]);
    }
  }
  const frustum=new T.Frustum(), matrix=new T.Matrix4(), sphere=new T.Sphere();
  // Tubes and tunnels on the sea bed can't be made out through the waves
  // from the shore. Keep the bed itself, which tints the shallows.
  const sunken=[], box=new T.Box3();
  game.scene.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes.position || o.geometry.attributes.aMatA || !o.visible) return;
    let tubes=false;
    for (let p=o.parent; p; p=p.parent) if (p.name==='atlTubes') tubes=true;
    if (!tubes) return;
    if (o.isInstancedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox); }
    else { o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
    o.updateWorldMatrix(true,false);
    box.applyMatrix4(o.matrixWorld);
    if (box.max.y<-1.2) sunken.push([o,box.getBoundingSphere(new T.Sphere())]);
  });

  const hidden=[];
  const restoreGators=gatorView(game);
  function hide(o) {
    if (o?.visible) { hidden.push(o); o.visible=false; }
  }
  function restore() {
    restoreGators();
    for (const o of hidden) o.visible=true;
    hidden.length=0;
  }
  function skipHerds(camera,mirror) {
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    for (const [body,parts] of herds) {
      if (!body.visible) continue;
      const a=body.instanceMatrix.array;
      let seen=false;
      for (let i=0;i<body.count && !seen;i++) {
        sphere.center.set(a[i*16+12],a[i*16+13],a[i*16+14]);
        sphere.radius=3.2;
        // In the mirror an animal at 90 m is a couple of pixels tall.
        seen=frustum.intersectsSphere(sphere) &&
          (!mirror || sphere.center.distanceToSquared(camera.position)<90*90) &&
          (mirror || !ridge.hides(sphere.center.x,sphere.center.y,sphere.center.z,3.2));
      }
      if (seen) continue;
      // A body outside the view can still cast its shadow into it.
      for (const part of parts) if (mirror || part!==body || !body.castShadow) hide(part);
    }
  }

  // Tunnels, the Inner Moon and spare garage cars stay in the scene while
  // hidden. Their matrices are only needed once they're shown, and any
  // code that moves one still refreshes it directly.
  const { scene } = game;
  scene.updateMatrixWorld = function (force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      this.matrixWorld.copy(this.matrix);
      this.matrixWorldNeedsUpdate = false;
      force = true;
    }
    const { children } = this;
    for (let i=0;i<children.length;i++) {
      const child = children[i];
      if (child.visible || force || !child.children.length) child.updateMatrixWorld(force);
    }
  };

  // The holes in the exhaust tips are 5 mm wide and take a draw call each.
  // Leave them out while they're under a pixel across.
  let car, details = [];
  function skipDetails(camera) {
    const { mesh } = game.player;
    if (car!==mesh) {
      car = mesh;
      details = [];
      mesh.traverse(o => {
        if (!o.isMesh || o.isBatchedMesh || o.children.length || o.userData.wbSrc) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const { radius } = o.geometry.boundingSphere;
        if (radius>0 && radius<.01) details.push(o);
      });
    }
    if (!details.length) return;
    const pixels = game.renderer.domElement.height*.5*camera.projectionMatrix.elements[5];
    const size = .01*pixels/Math.max(.1,camera.position.distanceTo(mesh.position));
    if (size<1.6) for (const o of details) hide(o);
  }

  // Rain, spray, embers and the like keep their buffers ready. One with
  // nothing in it still costs a change of shader, so leave it out.
  let idle=[], recount=0;
  function skipEmpty() {
    if ((recount-=1)<0) {
      recount=240; idle=[];
      scene.traverse(o => {
        if (o.isInstancedMesh ? o.instanceMatrix.usage!==T.StaticDrawUsage || o.count===0 : (o.isPoints || o.isLineSegments || o.material?.isShaderMaterial) && o.geometry) idle.push(o);
      });
    }
    for (const o of idle) {
      if (!o.visible || !o.geometry || o.children.length) continue;
      if (o.isInstancedMesh ? o.count===0 : o.geometry.drawRange.count===0 || o.geometry.instanceCount===0) hide(o);
    }
  }

  const { Crows } = window;
  const ridge = ridgeLine(game,{ sets });
  const report = { get sets() { return sets.size; }, ridge:ridge.report };
  return {
    report,
    before() {
      adoptFixed();
      const { gulls } = game;
      if (gulls) gulls.geometry = VR.on ? gulls.userData.far : gulls.userData.full;
      if (Split.on) return;
      game.camera.updateMatrixWorld();
      const camera = VR.on ? headset() : game.camera;
      ridge.before(camera,hide);
      skipHerds(camera,false);
      skipDetails(camera);
      skipEmpty();
      if (Crows?.ready && !Crows.flocks.some(f => f.on)) { hide(Crows.body); hide(Crows.wing); }
      const p=camera.position;
      if (p.y>.5) for (const [o,s] of sunken) {
        if (s.center.distanceTo(p)-s.radius>210) hide(o);
      }
    },
    after: restore,
    // A headset's mirrors are drawn before its view, when what is behind
    // you has already been put away. Bring it back for them.
    reveal() {
      const away=hidden.slice();
      for (const o of away) o.visible=true;
      return () => { for (const o of away) o.visible=false; };
    },
    // The rear-view mirror shares the packed buffers, cut to nearby items.
    mirror(camera) {
      const counts=[];
      for (const set of sets.values()) {
        for (const [i,mesh] of [set.hi,set.lo].entries()) {
          if (!mesh?.visible) continue;
          counts.push(mesh,mesh.count,mesh.visible);
          mesh.count=set.near[i];
          if (!mesh.count) mesh.visible=false;
        }
      }
      return () => {
        for (let i=0;i<counts.length;i+=3) { counts[i].count=counts[i+1]; counts[i].visible=counts[i+2]; }
      };
    },
    skipHerds
  };
}

// Standing grass round the car, where the ground is grass. One draw call.
//
// Every blade is shaded by the ground's own material as if it were the spot
// it grows from, so it follows the hour, the weather, the headlamps and the
// brushwork without a palette of its own. The vertex shader lays a fixed
// lattice over the land: blades stay where they are as the car goes by.
import { brush } from './brush.js?v=22';

const SIDE = 256, SPAN = 128;   // The map of covered ground: half a metre to a texel.
const STEP = 12;                // Redraw it after this many metres.
const REACH = 50;

// Blades in tufts: x, z from the tuft's root, how far up, which edge, a seed.
function tuft(blades, wide, simple) {
  const pos=[], bend=[], idx=[];
  let seed=67;
  const random=() => (seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
  for (let b=0;b<blades;b++) {
    const a=random()*Math.PI*2, r=.05+.30*random(), turn=random()*Math.PI, tall=.62+.38*random(), k=pos.length/3;
    for (const [edge,up,w] of simple ? [[-1,0,1],[1,0,1],[0,1,0]] : [[-1,0,1],[1,0,1],[-1,.52,.74],[1,.52,.74],[0,1,0]]) {
      pos.push(Math.cos(a)*r+Math.cos(turn)*edge*w*wide,up*tall,Math.sin(a)*r+Math.sin(turn)*edge*w*wide);
      bend.push(Math.cos(a),Math.sin(a),up,b);
    }
    for (const [x,y,z] of simple ? [[0,1,2]] : [[0,1,2],[2,1,3],[2,3,4]]) idx.push(k+x,k+y,k+z);
  }
  return { pos,bend,idx };
}

export function plantGrass(game, shared, warm) {
  const T=window.THREE, { World, Res }=window;
  const land=World.chunks[0]?.material, n=601;
  if (!land || !World.terrainColors || !World.terrainMats || game.quality==='low' || matchMedia('(pointer: coarse)').matches) return () => {};

  const rise=new T.DataTexture(new Float32Array(World.H),n,n,T.RedFormat,T.FloatType);
  rise.needsUpdate=true;
  // The ground's colour, and how much of it is meadow or woodland floor.
  const paint=new Uint8Array(n*n*4), c=World.terrainColors, m=World.terrainMats;
  for (let i=0;i<n*n;i++) {
    for (let k=0;k<3;k++) paint[i*4+k]=Math.round(255*Math.sqrt(Math.min(1,Math.max(0,c[i*3+k]))));
    paint[i*4+3]=Math.min(255,m[i*8]+.45*m[i*8+1]);
  }
  const tint=new T.DataTexture(paint,n,n,T.RGBAFormat);
  tint.magFilter=tint.minFilter=T.LinearFilter;
  tint.needsUpdate=true;

  // What stands on the ground: paths, porches, kerbs, the dirt beside the
  // road. Look straight down and keep whatever lies within knee height.
  const cover=new T.WebGLRenderTarget(SIDE,SIDE,{ depthBuffer:false,magFilter:T.LinearFilter,minFilter:T.LinearFilter });
  const above=new T.OrthographicCamera(-SPAN/2,SPAN/2,SPAN/2,-SPAN/2,1,900);
  above.rotation.x=-Math.PI/2;
  const flat=new T.Scene();
  flat.matrixWorldAutoUpdate=false;
  flat.overrideMaterial=new T.ShaderMaterial({
    side:T.DoubleSide, depthTest:false, depthWrite:false, uniforms:{ rise:{ value:rise } },
    vertexShader:`varying vec3 vAt;
      void main() {
        vec4 w=vec4(position,1.);
        #ifdef USE_INSTANCING
          w=instanceMatrix*w;
        #endif
        w=modelMatrix*w; vAt=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader:`precision highp float; uniform sampler2D rise; varying vec3 vAt;
      void main() {
        vec2 g=(vAt.xz+1500.)/5.; ivec2 i=ivec2(floor(g)); vec2 f=fract(g);
        float a=texelFetch(rise,i,0).r, b=texelFetch(rise,i+ivec2(1,0),0).r, c=texelFetch(rise,i+ivec2(0,1),0).r, d=texelFetch(rise,i+ivec2(1,1),0).r;
        float h=vAt.y-(f.x+f.y<=1. ? a+(b-a)*f.x+(c-a)*f.y : d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y));
        if (h<.012 || h>1.1) discard;
        gl_FragColor=vec4(1.);
      }`
  });
  const chunks=new Set(World.chunks), box=new T.Box3(), v=new T.Vector3();
  let queue=null;
  function gather() {
    const trees=new Set(window.InstLod.sets.flatMap(S => [S.hi,S.lo]));
    queue=[];
    game.scene.traverse(o => {
      if (!o.isMesh || !o.geometry || o.isBatchedMesh || o.isSkinnedMesh || o.children.length || chunks.has(o) || trees.has(o) || o===World.sea) return;
      if (o.isInstancedMesh && (o.instanceMatrix.usage!==T.StaticDrawUsage || Object.hasOwn(o,'setMatrixAt'))) return;
      if ([].concat(o.material).some(q => q.isShaderMaterial || !q.depthWrite || q.customProgramCacheKey?.().endsWith('|coast-verge'))) return;
      for (let p=o;p;p=p.parent) if (p===game.player.mesh || p.userData.noCull || p.userData.wheels) return;
      queue.push(o);
    });
  }
  function adopt() {
    for (let k=0;k<30 && queue.length;k++) {
      const o=queue.pop();
      if (!o.parent || !o.geometry) continue;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox);
      if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); box.copy(o.boundingBox); }
      if (box.isEmpty()) continue;
      box.applyMatrix4(o.matrixWorld);
      box.getSize(v);
      if (box.min.y>400 || box.max.y<0 || box.min.x>1600 || box.max.x<-1600 || box.min.z>1600 || box.max.z<-1600 || v.x+v.z<.8) continue;
      const twin=o.isInstancedMesh ? new T.InstancedMesh(o.geometry,o.material,0) : new T.Mesh(o.geometry,o.material);
      if (o.isInstancedMesh) { twin.instanceMatrix=o.instanceMatrix; twin.count=o.count; twin.boundingSphere=o.boundingSphere; }
      twin.matrixAutoUpdate=false; twin.matrixWorld.copy(o.matrixWorld);
      flat.add(twin);
    }
  }

  const at={ value:new T.Vector2(1e6,1e6) }, seen={ value:new T.Vector2(1e6,1e6) }, here={ value:new T.Vector2() },
    push={ value:new T.Vector4() }, time={ value:0 }, tall={ value:0 };
  const uniforms={ rise:{ value:rise }, tint:{ value:tint }, cover:{ value:cover.texture }, coverAt:at, grassAt:seen, grassEye:here, grassCar:push, grassTime:time, grassTall:tall };
  const mat=new T.MeshLambertMaterial({ vertexColors:true, side:T.DoubleSide });
  mat.onBeforeCompile=land.onBeforeCompile;
  mat.customProgramCacheKey=land.customProgramCacheKey;
  brush(mat,'grass',uniforms,sh => {
    sh.vertexShader=sh.vertexShader
      .replace('attribute vec4 aMatA; attribute vec4 aMatB;',`
        attribute vec4 blade; attribute vec3 plot;
        uniform sampler2D rise, tint, cover, roadCover;
        uniform vec4 roadFrame;
        uniform vec2 coverAt, grassAt, grassEye;
        uniform vec4 grassCar;
        uniform float grassTime, grassTall;
        varying float vTip;
        vec4 aMatA, aMatB;
        float lot(vec2 p) { p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }`)
      .replace('#include <color_vertex>',`
        // plot: which square of the lattice, and its width.
        vec2 cell=floor(grassAt/plot.z)+plot.xy, id=mod(cell,1024.);
        vec2 root=(cell+.5+.8*(vec2(lot(id),lot(id+17.))-.5))*plot.z;
        vec2 g=(root+1500.)/5.; ivec2 i=ivec2(floor(g)); vec2 f=fract(g);
        float ha=texelFetch(rise,i,0).r, hb=texelFetch(rise,i+ivec2(1,0),0).r, hc=texelFetch(rise,i+ivec2(0,1),0).r, hd=texelFetch(rise,i+ivec2(1,1),0).r;
        bool first=f.x+f.y<=1.;
        vec2 fall=first ? vec2(hb-ha,hc-ha) : vec2(hd-hc,hd-hb);
        float base=first ? ha+dot(fall,f) : hd-dot(fall,1.-f);
        vec4 soil=textureLod(tint,(g+.5)/601.,0.);
        aMatA=vec4(soil.a,0.,0.,0.); aMatB=vec4(0.);
        float away=distance(root,grassEye), wide=plot.z>.7 ? 1. : 0.;
        float bare=textureLod(cover,vec2(root.x-coverAt.x,coverAt.y-root.y)/${SPAN}.+.5,0.).r;
        float clump=.5+.5*sin(root.x*.21+1.7*sin(root.y*.13))*sin(root.y*.17+1.3*sin(root.x*.09));
        float grow=step(lot(id+5.)*.92+.05,soil.a*soil.a*(.62+.70*clump))*step(bare,.02)*step(.6,base);
        grow*=1.-smoothstep(.0,.10,textureLod(roadCover,(root-roadFrame.xy)*roadFrame.zw,0.).r);
        grow*=wide>.5 ? smoothstep(14.,19.,away)*(1.-smoothstep(${REACH-14}.,${REACH}.,away)) : 1.-smoothstep(16.,21.,away);
        grow*=1.-smoothstep(.55,.95,length(fall)/5.);
        vColor=vec3(soil.rgb*soil.rgb);`)
      .replace('#include <beginnormal_vertex>','vec3 objectNormal=normalize(vec3(-fall.x,5.,-fall.y));')
      .replace('#include <begin_vertex>',`
        float turn=6.283*lot(id+9.), cs=cos(turn), sn=sin(turn), up=position.y;
        vec2 lean=mat2(cs,sn,-sn,cs)*blade.xy, off=mat2(cs,sn,-sn,cs)*position.xz;
        float size=grow*grassTall*(.19+.21*lot(id+3.)+.13*clump)*(1.+.2*wide);
        float gust=sin(grassTime*1.7+root.x*.11+root.y*.07)*.5+sin(grassTime*3.9+root.x*.43-root.y*.31)*.25;
        vec2 blow=vec2(.83,.55)*(.10+.12*gust)*size*1.4;
        // The car presses it down and throws it aside.
        vec2 gap=root-grassCar.xy; float near=length(gap), press=(1.-smoothstep(1.1,2.9,near))*grassCar.w;
        blow+=gap/max(near,.2)*press*size*(.7+.02*grassCar.z);
        float t2=up*up;
        vec3 transformed=vec3(root.x+off.x*(.55+size*1.4)+(lean.x*.34*size+blow.x)*t2,base-.02+up*size*(1.-.62*press),root.y+off.y*(.55+size*1.4)+(lean.y*.34*size+blow.y)*t2);
        if (grow<.02) transformed=vec3(0.,-1e4,0.);
        vTip=up;`)
      // The land's shader reads the spot the blade grows from.
      .replace('vGWP = (modelMatrix * vec4(transformed, 1.0)).xyz;','vGWP = vec3(root.x+lean.x*.12,base,root.y+lean.y*.12);');
    sh.fragmentShader='varying float vTip;\n'+sh.fragmentShader
      .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal), nonPerturbedNormal=normal;')
      .replace('#include <opaque_fragment>','outgoingLight*=mix(.70,1.34,vTip*(.55+.45*vTip));\n#include <opaque_fragment>');
  });

  // A fine lattice at the wheels; further out a coarser one, of plain blades.
  function field(blades, wide, simple, w, near, far) {
  const { pos,bend,idx }=tuft(blades,wide,simple);
  const geometry=new T.InstancedBufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('blade',new T.Float32BufferAttribute(bend,4));
  geometry.setIndex(idx);
  const plots=[], k=Math.ceil(far/w)+1;
  for (let z=-k;z<=k;z++) for (let x=-k;x<=k;x++) {
    const d=Math.hypot(x,z)*w;
    if (d<far+1.5*w && d>near-1.5*w) plots.push(x,z,w);
  }
  geometry.setAttribute('plot',new T.InstancedBufferAttribute(new Float32Array(plots),3));
  geometry.instanceCount=plots.length/3;
  const grass=new T.Mesh(geometry,mat);
  grass.name='coastGrass';
  grass.frustumCulled=false;
  grass.receiveShadow=true;
  grass.userData.noCull=grass.userData.dynamic=true;
  grass.matrixAutoUpdate=false;
  // The main view only: there's nothing to see of it in the mirror.
  grass.layers.set(2);
  game.scene.add(grass);
  return grass;
  }
  const close=field(6,.045,false,.52,0,21), rest=field(6,.075,true,1.02,14,REACH);
  game.camera.layers.enable(2);
  warm.push(close);
  const show=on => { close.visible=on; rest.visible=on; };

  let wait=90, drawn=1e9, dz=1e9, clock=0;
  function chart(x,z) {
    const { renderer }=game, was=renderer.getRenderTarget(), clear=renderer.getClearAlpha(), auto=renderer.shadowMap.autoUpdate, xr=renderer.xr.enabled, info=renderer.info.autoReset;
    above.position.set(x,600,z);
    above.updateMatrixWorld();
    const old=renderer.getClearColor(new T.Color());
    renderer.shadowMap.autoUpdate=false; renderer.xr.enabled=false; renderer.info.autoReset=false;
    renderer.setRenderTarget(cover); renderer.setClearColor(0,1); renderer.clear(true,false,false);
    const keep=renderer.autoClear; renderer.autoClear=false;
    renderer.render(flat,above);
    renderer.autoClear=keep; renderer.setClearColor(old,clear);
    renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate=auto; renderer.xr.enabled=xr; renderer.info.autoReset=info;
    at.value.set(x,z); drawn=x; dz=z;
  }
  const state=window.__grass={ close,rest,flat,off:false,redrawn:0 };
  return function update() {
    if (!queue) { if ((wait-=1)<=0) gather(); show(false); return; }
    if (queue.length) { adopt(); show(false); return; }
    const { camera,player }=game, p=camera.position, dt=Math.min(.05,game.lastDt || .016);
    const floor=window.__moon.groundHeight(p.x,p.z);
    const speed=Math.hypot(player.vx,player.vz);
    // From the air, and in the blur of high speed, it isn't there to see.
    const want=!state.off && !window.Split.on && !window.VR.on && p.y-floor<26 && p.y-floor>-1 && speed<88 ? 1 : 0;
    tall.value+=(want-tall.value)*Math.min(1,dt*2.5);
    if (tall.value<.02) { if (!want) tall.value=0; if (!want) { show(false); return; } }
    if (Math.hypot(p.x-drawn,p.z-dz)>STEP) {
      // Look a little way ahead at speed.
      const lead=Math.min(1,speed/60)*8;
      chart(p.x+(speed>1 ? player.vx/speed*lead : 0),p.z+(speed>1 ? player.vz/speed*lead : 0));
      state.redrawn++;
    }
    clock+=dt;
    time.value=clock;
    seen.value.set(p.x,p.z); here.value.set(p.x,p.z);
    const low=player.pos.y-window.__moon.groundHeight(player.pos.x,player.pos.z);
    push.value.set(player.pos.x,player.pos.z,Math.min(30,speed),low<1.2 && low>-1 ? 1 : 0);
    show(true);
    // When the machine is struggling, keep only the grass at the wheels.
    if (Res && Res.scale<.8) rest.visible=false;
  };
}

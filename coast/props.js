import { brush, lightGLSL } from './brush.js?v=12';

// Boulders with chiselled faces and worn edges in place of the twelve- and
// twenty-sided stones, and posts for the signs that hung in the air.

function boulder(detail,seed,tall=1) {
  const T=window.THREE;
  let state=seed;
  const rand=()=>(state=(Math.imul(1664525,state)+1013904223)>>>0)/2**32;
  const ico=new T.IcosahedronGeometry(1,detail), from=ico.attributes.position;
  const cuts=Array.from({length:19},()=>{
    const y=rand()*2-1, a=rand()*Math.PI*2, r=Math.sqrt(1-y*y);
    return [new T.Vector3(r*Math.cos(a),y,r*Math.sin(a)),.62+.24*rand()];
  });
  const lumps=Array.from({length:5},()=>[rand()*6,rand()*6,rand()*6,2+3*rand()]);
  const keys=new Map(), pos=[], idx=[], v=new T.Vector3();
  for (let i=0;i<from.count;i++) {
    v.fromBufferAttribute(from,i);
    const key=v.toArray().map(n=>Math.round(n*2000)).join();
    let k=keys.get(key);
    if (k===undefined) {
      keys.set(key,k=pos.length/3);
      let bump=1;
      for (const [a,b,c,f] of lumps) bump+=.022*Math.sin(v.x*f+a)*Math.sin(v.y*f+b)*Math.sin(v.z*f+c)*3;
      v.multiplyScalar(1.10*bump);
      // Slice off the caps. What is left between the cuts stays rounded.
      for (const [n,d] of cuts) { const over=v.dot(n)-d; if (over>0) v.addScaledVector(n,-over); }
      v.y*=tall;
      pos.push(v.x*1.12,v.y*1.12,v.z*1.12);
    }
    idx.push(k);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(pos.length).fill(1),3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
  return geo;
}

const stone=`
  {
    vec3 at=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    // Flat faces, softened where two of them meet.
    vec3 face=normalize(cross(dFdx(at),dFdy(at)));
    N=normalize(mix(N,face*sign(dot(face,N)),.62));
    float day=printLight.x, night=printLight.y;
    // Layers run nearly level and are broken by dry strokes and a few cracks.
    float slow=texture2D(coastGrain,at.xz*.0031+at.y*.0023).r;
    vec2 bed=vec2(dot(at.xz,vec2(.7,.5)),at.y+.6*slow);
    float layer=texture2D(coastGrain,bed*vec2(.0026,.0315)).r;
    float brush=texture2D(coastGrain,bed*vec2(.011,.071)+.3).r;
    float crackA=abs(texture2D(coastGrain,(at.xz+at.yx*vec2(.8,1.3))*.0067).r-.5);
    float crack=(1.-smoothstep(.006,.030,crackA))*smoothstep(.42,.60,slow);
    float sun=dot(N,coastSun);
    float lit=smoothstep(.02,.24,.62*sun+.34*N.y+.42*(brush-.5));
    float crown=smoothstep(.50,.72,N.y+.45*(brush-.5));
    vec3 hue=diffuseColor.rgb*(.84+.30*smoothstep(.38,.60,layer));
    vec3 shade=hue*mix(vec3(.42,.29,.72),vec3(.36,.45,.70),day)+vec3(.006,.004,.018);
    vec3 warm=hue*mix(vec3(1.02,.76,.80),vec3(1.12,1.04,.92),day);
    vec3 c=mix(shade,warm,lit);
    c=mix(c,hue*mix(vec3(1.28,.94,.82),vec3(1.40,1.36,1.18),day),.60*crown*smoothstep(-.1,.3,sun+.3));
    c*=1.-.22*crack;
    c*=mix(.62,1.,smoothstep(-.65,.10,vStone.y));
    float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),4.);
    c+=edge*mix(vec3(.30,.10,.10),vec3(.10,.14,.16),day)*lit;
    c*=(.16+.92*coastLight)*mix(1.,.62,night);
    outgoingLight=c+outgoingLight*(.16+.45*night);
  }`;

export function paintRocks(game,{ SimpleShade },light,warm) {
  const T=window.THREE, { World, InstLod }=window, dressed=new Set();
  const near=[1967,428,77].map((s,i)=>boulder(3,s,[1,.86,1.12][i])), far=[1967,428,77].map((s,i)=>boulder(1,s,[1,.86,1.12][i]));
  const mid=[1967,428,77].map((s,i)=>boulder(2,s,[1,.86,1.12][i]));
  function skin(mat) {
    const full=SimpleShade.full(mat);
    for (const m of new Set([full,mat,SimpleShade.simOf.get(full)])) {
      if (!m || dressed.has(m)) continue;
      dressed.add(m);
      m.flatShading=false;
      brush(m,'rock',light,sh=>{
        sh.vertexShader='varying vec3 vStone;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vStone=position;');
        sh.fragmentShader=lightGLSL+'varying vec3 vStone;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',stone+'\n#include <opaque_fragment>');
      });
    }
  }
  function reshape(mesh,geo) {
    // Keep what the engine worked out from the old shape's outline.
    const { userData }=mesh.geometry;
    mesh.geometry=geo;
    geo.userData={ ...userData, ...geo.userData };
    mesh.boundingSphere=mesh.boundingBox=null;
    mesh.castShadow=true;
  }
  let i=0;
  const props=new Set([].concat(World.props.rock||[]));
  for (const S of InstLod.sets) {
    if (!props.has(S.hi)) continue;
    const k=i++%3;
    reshape(S.hi,near[k]);
    if (S.lo) reshape(S.lo,far[k]);
    skin(S.hi.material);
    if (S.lo) skin(S.lo.material);
  }
  if (i) warm.push(InstLod.sets.find(S=>props.has(S.hi)).hi);
  // Single batches of stones on the volcano, the Moon, Frostpeak and round
  // the tunnel mouths.
  game.scene.traverse(o=>{
    const g=o.geometry;
    if (!o.isInstancedMesh || g.type!=='DodecahedronGeometry' || o.material.userData.uGlow || !(o.material.isMeshLambertMaterial || o.material.isMeshStandardMaterial || o.material.isMeshPhongMaterial)) return;
    if (o.instanceMatrix.usage===T.DynamicDrawUsage) return;
    reshape(o,mid[i++%3]);
    skin(o.material);
  });
}

// ---- signs -----------------------------------------------------------

// The race boards bobbed eight metres up with nothing under them. Stand
// each one on a post. The board turns on it to face whoever drives up.
export function standSigns(game,race,light) {
  const T=window.THREE, { groundHeight,deckAt }=window.__moon;
  const pole=new T.CylinderGeometry(.15,.19,1,10).translate(0,.5,0);
  const foot=new T.CylinderGeometry(.62,.80,.55,8).translate(0,.2,0);
  const cap=new T.SphereGeometry(.30,12,8);
  const frame=new T.BoxGeometry(9.36,3.16,.22), face=new T.PlaneGeometry(9,2.8);
  const metal=new T.MeshLambertMaterial({ color:0x3a2a55 }), base=new T.MeshLambertMaterial({ color:0xb8a6b4 });
  const trim=new T.MeshLambertMaterial({ color:0xff3d8f, emissive:0xff3d8f, emissiveIntensity:.18 });
  const stands=[];
  for (const marker of race.markers) {
    const { sp }=marker.userData;
    if (!sp?.isSprite) continue;
    const top=6.2, group=new T.Group();
    // Beside the ring, so that the post is never in the middle of the road.
    const post=new T.Group(), board=new T.Group();
    const mast=new T.Mesh(pole,metal), block=new T.Mesh(foot,base), knob=new T.Mesh(cap,trim);
    mast.scale.y=top; knob.position.y=top+3.15;
    post.add(mast,block,knob);
    const back=new T.Mesh(frame,trim);
    const print=new T.MeshBasicMaterial({ map:sp.material.map, transparent:true, toneMapped:false });
    const front=new T.Mesh(face,print), rear=new T.Mesh(face,print);
    front.position.z=.14; rear.position.z=-.14; rear.rotation.y=Math.PI;
    board.add(back,front,rear);
    board.position.set(0,top+1.45,0);
    for (const o of [mast,block,back]) o.castShadow=true;
    group.add(post,board);
    group.userData.dynamic=true;
    const { x,z }=marker.position;
    let spot=null;
    for (const r of [7.4,9.4,11.5,14,17,21]) for (let k=0;k<16 && !spot;k++) {
      const a=k*Math.PI/8, px=x+r*Math.cos(a), pz=z+r*Math.sin(a), y=groundHeight(px,pz);
      // The circuit and the rallycross are decks, which the list of roads
      // leaves out.
      if ([[0,0],[1.7,0],[-1.7,0],[0,1.7],[0,-1.7]].some(([i,j])=>deckAt(px+i,pz+j,y+3,3))) continue;
      if (Math.abs(y-marker.position.y)<1.6 && !onRoad(px,pz)) { spot=[px,y,pz]; break; }
    }
    // Over water, on decks and up in the sky there is nowhere to dig a hole.
    if (!spot) { group.userData.air=true; post.visible=false; spot=[x,marker.position.y,z]; }
    group.position.set(spot[0]-x,spot[1]-marker.position.y,spot[2]-z);
    marker.add(group);
    sp.visible=false;
    stands.push({ marker,group,board });
  }
  const eye=new T.Vector3();
  return () => {
    const c=game.camera.position;
    for (const { marker,group,board } of stands) {
      if (!marker.visible) continue;
      group.getWorldPosition(eye);
      const dx=c.x-eye.x, dz=c.z-eye.z;
      if (dx*dx+dz*dz>900*900) continue;
      board.rotation.y=Math.atan2(dx,dz);
    }
  };
}

function onRoad(x,z) {
  for (const r of window.World.roads) {
    if (r.hidden) continue;
    const reach=(r.halfW||4.5)+1.6;
    for (let i=0;i<r.samples.length;i++) {
      const p=r.samples[i], dx=p.x-x, dz=p.z-z;
      if (dx*dx+dz*dz<reach*reach) return true;
    }
  }
  return false;
}

// Muddy water in the rallycross dip: brown where it is deep, a broken strip
// of sky across it, and a dark wet line round the edge.
export function paintPuddle(game,{ SimpleShade },light) {
  const w=game.scene.getObjectByName('splashPuddle');
  if (!w) return;
  const full=SimpleShade.full(w.material);
  for (const m of new Set([full,w.material,SimpleShade.simOf.get(full)])) if (m) brush(m,'puddle',light,sh=>{
    sh.fragmentShader=lightGLSL+sh.fragmentShader.replace('#include <opaque_fragment>',`{
      vec3 at=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      float a=texture2D(coastGrain,at.xz*vec2(.0061,.0017)).r, b=texture2D(coastGrain,at.zx*.0113+.4).r;
      float deep=diffuseColor.a/max(opacity,.01), day=printLight.x, night=printLight.y;
      float edge=deep+.55*(b-.5);
      vec3 mud=mix(vec3(.25,.125,.055),vec3(.115,.062,.040),smoothstep(.25,.9,edge));
      float facing=abs(normalize(at-cameraPosition).y);
      vec3 sky=mix(vec3(.80,.42,.48),vec3(.38,.60,.78),day);
      float sheen=smoothstep(.50,.62,a+.16*(b-.5))*(1.-smoothstep(.10,.70,facing));
      mud=mix(mud,sky,(.035+.40*sheen)*smoothstep(.3,.7,edge));
      mud+=vec3(.5,.46,.38)*smoothstep(.635,.66,a)*smoothstep(.5,.8,edge)*.16*day;
      outgoingLight=mud*(.18+.82*coastLight)*mix(1.,.45,night)+outgoingLight*.35*night;
      diffuseColor.a=smoothstep(.10,.26,edge)*.93;
    }
    #include <opaque_fragment>`);
  });
}

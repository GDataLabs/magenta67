import { brush } from './brush.js?v=8';

// Fire as cut paper: four flat inks with torn, licking edges. The engine
// still lights, times and moves every flame. Only the drawing changes.

// value() is smooth noise with one cell per unit, from the paper grain.
// The heat runs from 0 at the ragged edge to 1 in the heart.
const inks = `
  uniform sampler2D coastGrain;
  float value(vec2 p) { return smoothstep(.12,.88,texture2D(coastGrain,(p+.5)/256.,-8.).r); }
  float step2(float edge, float x) {
    float w = max(.018,fwidth(x)*.8);
    return smoothstep(edge-w,edge+w,x);
  }
  float lick(float u, float v, float seed, float t) {
    float a = value(vec2(u*1.6+seed*7.,v*2.6-t*3.1));
    float b = value(vec2(u*3.7+seed*13.,v*6.2-t*6.7));
    float wide = (.22+.78*smoothstep(0.,.22,v))*pow(max(0.,1.-v),.62);
    float x = abs(u+(a-.5)*1.15*v)/max(.03,wide);
    return 1.-x-.42*v+(.62*a+.38*b-.5)*(.45+1.15*v);
  }
  vec3 flameInk(float h, vec3 edge, vec3 body, vec3 hot, vec3 core) {
    vec3 c = mix(edge,body,step2(.17,h));
    c = mix(c,hot,step2(.42,h));
    return mix(c,core,step2(.70,h));
  }
`;
const wild = 'vec3(.72,.035,.22),vec3(1.25,.21,.055),vec3(1.45,.67,.10),vec3(1.5,1.28,.82)';

const quad = (T,rows=1) => {
  const g=new T.PlaneGeometry(1,1,1,rows);
  return g.translate(0,.5,0);
};

// An upright (or hanging) flame that turns to face the camera. Height and
// position come from the matrix that the engine animates.
function standing(T,light,time,{ width, colors=wild, reach=1, seed=0 }) {
  const strength={ value:1 };
  const mat=new T.ShaderMaterial({
    uniforms:{ coastGrain:light.coastGrain, time, seed:{ value:seed }, strength }, transparent:true, depthWrite:false, side:T.DoubleSide,
    vertexShader:`varying vec2 vU;
      void main(){
        vU=vec2(position.x*2.,position.y);
        vec3 at=modelMatrix[3].xyz, up=modelMatrix[1].xyz*${reach.toFixed(3)};
        vec3 side=normalize(cross(up,cameraPosition-at)+vec3(1e-4,0.,0.));
        gl_Position=projectionMatrix*viewMatrix*vec4(at+up*position.y+side*position.x*${width.toFixed(3)},1.);
      }`,
    fragmentShader:inks+`varying vec2 vU; uniform float time; uniform float seed; uniform float strength;
      void main(){
        float h=lick(vU.x,vU.y,seed,time);
        float a=step2(.0,h)*strength;
        if(a<.02) discard;
        gl_FragColor=vec4(flameInk(h,${colors}),a);
        #include <colorspace_fragment>
      }`
  });
  return { mat, strength };
}

// ---- nitrous: one flame per outlet, seen from behind or from the side ----
const looks = {
  blue:[[.13,.045,.62],[.035,.22,1.35],[.16,.98,1.5],[1.35,1.5,1.45]],
  gold:[[.72,.10,.05],[1.25,.36,.03],[1.5,.88,.13],[1.55,1.4,.95]],
  burn:[[.20,.05,.80],[1.15,.06,.58],[1.5,.42,.46],[1.6,1.38,1.05]]
};

function nitrous(T,NosFX,light,time,warm) {
  // Part 0 is a ribbon along the jet, part 1 a ragged disc across it.
  const geo=new T.BufferGeometry();
  const at=[], part=[];
  for (const k of [0,1]) for (const [x,y] of [[-1,0],[1,0],[-1,1],[1,1]]) { at.push(x,y,0); part.push(k); }
  geo.setAttribute('position',new T.Float32BufferAttribute(at,3));
  geo.setAttribute('part',new T.Float32BufferAttribute(part,1));
  geo.setIndex([0,1,2,1,3,2,4,5,6,5,7,6]);
  const base=new T.ShaderMaterial({
    uniforms:{ coastGrain:light.coastGrain, time, seed:{ value:0 }, reach:{ value:1 }, width:{ value:.2 }, power:{ value:0 },
      c0:{ value:new T.Vector3() }, c1:{ value:new T.Vector3() }, c2:{ value:new T.Vector3() }, c3:{ value:new T.Vector3() } },
    transparent:true, depthWrite:false, side:T.DoubleSide, fog:false, toneMapped:false,
    vertexShader:`attribute float part; uniform float reach; uniform float width; varying vec2 vU; varying float vPart; varying float vEnd;
      void main(){
        vPart=part;
        vec3 at=modelMatrix[3].xyz, back=-normalize(modelMatrix[2].xyz), eye=normalize(cameraPosition-at);
        float along=abs(dot(back,eye));
        vEnd=along;
        vec3 side=normalize(cross(back,eye)+vec3(0.,1e-4,0.)), p;
        if (part<.5) { vU=position.xy; p=at+back*reach*position.y+side*width*position.x; }
        else {
          vU=vec2(position.x,position.y*2.-1.);
          vec3 up=cross(eye,side);
          p=at+back*reach*.10+(side*vU.x+up*vU.y)*width*1.25;
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:inks+`varying vec2 vU; varying float vPart; varying float vEnd;
      uniform float time; uniform float seed; uniform float power; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3;
      void main(){
        float h, a;
        if (vPart<.5) {
          float v=vU.y, n=value(vec2(vU.x*1.4+seed,v*3.4-time*11.)), m=value(vec2(vU.x*3.+seed*3.,v*8.-time*21.));
          // Pinched beads down the jet: the shock pattern of a hot exhaust.
          float bead=.12*sin(v*19.-time*2.)*(1.-v);
          float wide=(.52+.48*smoothstep(0.,.16,v))*pow(1.-v,.80)+bead*.6;
          h=1.02-abs(vU.x+(n-.5)*.7*v)/max(.03,wide)-.30*v+(.6*n+.4*m-.5)*(.18+1.1*v);
          a=step2(0.,h)*(1.-smoothstep(.90,.985,vEnd));
        } else {
          float ang=atan(vU.y,vU.x), r=length(vU);
          float spike=value(vec2(ang*2.2+seed,time*9.))*.6+value(vec2(ang*4.9-seed,time*15.))*.4;
          h=.92-r*(1.28-.62*spike*r);
          h=h*1.15-.12;
          a=step2(0.,h)*smoothstep(.62,.90,vEnd);
        }
        a*=smoothstep(.02,.22,power);
        if(a<.02) discard;
        gl_FragColor=vec4(flameInk(h,c0,c1,c2,c3),a);
        #include <colorspace_fragment>
      }`
  });
  function dress(rig) {
    rig.ink=[];
    rig.flames.forEach((F,i)=>{
      const mat=i ? rig.ink[0].material : base.clone();
      if (!i) { mat.uniforms.coastGrain=light.coastGrain; mat.uniforms.time=time; mat.uniforms.seed.value=3.7*NosFX.rigs.indexOf(rig)+1; }
      const mesh=new T.Mesh(geo,mat);
      mesh.renderOrder=9;
      mesh.frustumCulled=false;
      mesh.userData.noCull=true;
      for (const s of F.parts) s.visible=false;
      F.g.add(mesh);
      rig.ink.push(mesh);
    });
  }
  const update=NosFX.updateRig;
  NosFX.updateRig=function(rig,game) {
    if (!rig.ink) dress(rig);
    update.call(this,rig,game);
    const V=rig.veh, f=V.nosFire||0;
    if (f<=.02 || !rig.ink.length) return;
    const thin=window.HighSky?.vacK?.(V)||0, b=rig.burn||0, u=rig.ink[0].material.uniforms;
    const flick=.92+.16*Math.sin(game.t*47)*Math.sin(game.t*31);
    u.power.value=f;
    u.reach.value=(1.15+.55*Math.min(1,V.speed/60))*flick*f*rig.scale*(1+2.5*b)*(1-.4*thin);
    u.width.value=(.235+.20*b)*(.6+.4*f)*rig.scale*(1+.5*thin);
    const look=looks[b>.35 ? 'burn' : rig.T===this.goldTex ? 'gold' : 'blue'];
    look.forEach((c,i)=>u['c'+i].value.fromArray(c));
    rig.mGlow.opacity=f*.42;
  };
  for (const rig of NosFX.rigs) dress(rig);
  if (NosFX.player?.ink[0]) warm.push(NosFX.player.ink[0]);
}

// ---- burning tyre tracks, embers and the re-entry shell ----
function trails(FireTrail,light) {
  const mat=FireTrail?.fm?.material;
  if (mat) {
    mat.uniforms.coastGrain=light.coastGrain;
    mat.blending=window.THREE.NormalBlending;
    mat.fragmentShader=inks+`uniform float t; uniform float uK; varying vec2 vU; varying float vSeed; varying float vK; varying float vNear;
      void main(){
        float v=vU.y/max(.25,.45+.55*vK);
        if(v>1.) discard;
        float h=lick(vU.x*2.-1.,v,vSeed,t)-.55*(1.-vK);
        float a=step2(0.,h)*min(1.,uK)*vNear*smoothstep(0.,.08,vU.y+.03);
        if(a<.02) discard;
        gl_FragColor=vec4(flameInk(h,${wild}),a);
        #include <colorspace_fragment>
      }`;
    mat.needsUpdate=true;
  }
  const embers=FireTrail?.fl?.points.material;
  if (embers?.fragmentShader.includes('smoothstep(0.5, 0.15, r)')) {
    embers.uniforms.coastGrain=light.coastGrain;
    embers.blending=window.THREE.NormalBlending;
    embers.fragmentShader='uniform sampler2D coastGrain;\n'+embers.fragmentShader
      .replace('float a = vA * smoothstep(0.5, 0.15, r);',`
        float tear=texture2D(coastGrain,gl_PointCoord*.017+vC.xy).r;
        float body=.5-r+.30*(tear-.5);
        float a=min(1.,vA*2.4)*smoothstep(.10,.13,body);
        float heart=smoothstep(.24,.27,body);`)
      .replace('vec4(vC * tint, a)','vec4(mix(vC*vec3(1.1,.62,.9),vec3(1.4,.86,.30),heart), a)');
    embers.needsUpdate=true;
  }
}

function reentry(shell,light) {
  const mat=shell?.material;
  const mark='vec3 c = mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.9, 0.7), hot) * (0.9 + 0.5 * n2) * (1.0 + 0.35 * uBurn * (1.0 - b));';
  if (!mat?.fragmentShader.includes(mark)) return;
  mat.uniforms.coastGrain=light.coastGrain;
  // The varying `value` noise replaces only the final colouring.
  mat.fragmentShader=inks+mat.fragmentShader.replace(mark,`
      float level=clamp(a*2.6+.40*hot*smoothstep(.0,.2,a)+.18*(n-.5),0.,1.);
      a=.10*a+.62*step2(.11,level)*k;
      vec3 c=flameInk(level,${wild});`);
  mat.needsUpdate=true;
}

// ---- molten rock ----
function lava(scene,SimpleShade,light) {
  const mats=new Set();
  scene.traverse(o=>{
    for (const m of [].concat(o.material||[])) {
      const full=SimpleShade.full(m);
      if (full?.userData.lava) { mats.add(full); mats.add(SimpleShade.simOf.get(full)||full); }
    }
  });
  for (const mat of mats) brush(mat,'lava',{ coastGrain:light.coastGrain },sh=>{
    const from=sh.fragmentShader.indexOf('vec3 c = h < 0.35'), to=sh.fragmentShader.indexOf('totalEmissiveRadiance = c');
    if (from<0 || to<0) return;
    sh.fragmentShader='uniform sampler2D coastGrain;\n'+sh.fragmentShader.slice(0,from)+`
      float paper=texture2D(coastGrain,vEmissiveMapUv*vec2(.11,.17)).r-.5;
      float q=h+.10*paper;
      vec3 c=mix(vec3(.045,.008,.085),vec3(.50,.018,.17),smoothstep(.15,.21,q));
      c=mix(c,vec3(1.,.155,.045),smoothstep(.33,.39,q));
      c=mix(c,vec3(1.,.52,.075),smoothstep(.54,.60,q));
      c=mix(c,vec3(1.,.87,.47),smoothstep(.77,.84,q));
      diffuseColor.rgb*=vec3(.86,.62,1.12);
      `+sh.fragmentShader.slice(to);
  });
}

// A flat, layered flame for the small sprites on torches.
function torch(T,colors) {
  const cv=document.createElement('canvas');
  cv.width=64; cv.height=96;
  const c=cv.getContext('2d');
  if (!c) return null;
  colors.forEach((ink,i)=>{
    const s=1-.25*i, x=v=>32+v*s, y=v=>92-v*s;
    c.fillStyle=ink;
    c.beginPath();
    c.moveTo(x(0),y(0));
    c.bezierCurveTo(x(-30),y(4),x(-27),y(38),x(-13),y(54));
    c.quadraticCurveTo(x(-12),y(42),x(-6),y(40));
    c.bezierCurveTo(x(-9),y(62),x(2),y(74),x(4),y(90));
    c.bezierCurveTo(x(17),y(72),x(10),y(58),x(15),y(48));
    c.quadraticCurveTo(x(19),y(54),x(19),y(62));
    c.bezierCurveTo(x(34),y(36),x(28),y(4),x(0),y(0));
    c.fill();
  });
  const tex=new T.CanvasTexture(cv);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

// The geysers were a tube with a stretched picture of falling water. Build
// the column from rolling puffs, thin at the sides and torn at the top.
function steam(mats,light,time) {
  for (const mat of mats) brush(mat,'steam',{ coastGrain:light.coastGrain, coastTime:time, printLight:light.printLight },sh=>{
    sh.vertexShader='varying vec3 vPlume; varying float vFace;\n'+sh.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vPlume=vec3(uv.x,position.y,length(modelMatrix[1].xyz));
      vFace=abs(dot(normalize((modelMatrix*vec4(position.x,0.,position.z,0.)).xz),normalize(cameraPosition.xz-(modelMatrix*vec4(position,1.)).xz)));`);
    sh.fragmentShader='uniform sampler2D coastGrain; uniform float coastTime; uniform vec3 printLight; varying vec3 vPlume; varying float vFace;\n'+
      sh.fragmentShader.replace('#include <map_fragment>',`
      {
        float up=vPlume.y, tall=up*vPlume.z, a=vPlume.x*6.2831853;
        vec2 p=vec2(vPlume.x*9.,tall*.20-coastTime*1.9)/256.;
        vec2 q=vec2(vPlume.x*21.,tall*.46-coastTime*3.3)/256.;
        float big=smoothstep(.1,.9,texture2D(coastGrain,p,-8.).r), small=smoothstep(.1,.9,texture2D(coastGrain,q,-8.).r);
        float body=vFace*1.02-.16-.62*up*up+(.62*big+.38*small-.5)*(.85+.75*up);
        float edge=max(.03,fwidth(body));
        vec3 shade=mix(vec3(.46,.34,.80),vec3(.52,.74,.92),printLight.x), lit=mix(vec3(1.,.74,.70),vec3(1.),printLight.x);
        vec3 c=mix(shade,lit,smoothstep(.52-edge,.60+edge,body));
        c=mix(c,vec3(1.,.96,.86),smoothstep(.98-edge,1.06+edge,body));
        diffuseColor.rgb=c*mix(1.,.34,printLight.y);
        diffuseColor.a*=smoothstep(.16-edge,.20+edge,body);
      }`);
  });
}

export function paintFire(game,{ SimpleShade, HighSky },light,warm) {
  const T=window.THREE, time={ value:0 };
  const { NosFX, FireTrail }=window;
  if (NosFX?.ready) nitrous(T,NosFX,light,time,warm);
  trails(FireTrail,light);
  reentry(HighSky?.reMesh,light);
  lava(game.scene,SimpleShade,light);

  // The derby's gas jets are three nested cones, the rocket's plumes one.
  const jets=[], plumes=[], torches=[], vents=[];
  game.scene.traverse(o=>{
    if (o.isMesh && o.geometry.type==='ConeGeometry' && o.material.blending===T.AdditiveBlending) {
      if (o.material.alphaMap) jets.push(o);
      else if (o.material.color.getHex()===0xffd07a) plumes.push(o);
    }
    if (o.isMesh && o.geometry.type==='CylinderGeometry' && o.geometry.parameters.radiusTop===2.2 && o.geometry.parameters.radiusBottom===3.4) vents.push(o);
    // The green torches at the cave mouths are the only tall sprites that glow.
    if (o.isSprite && o.material.blending===T.AdditiveBlending && o.scale.y>1.4*o.scale.x && o.scale.y<1.6*o.scale.x) torches.push(o);
  });
  const green=torches.length && torch(T,['#3b1688','#0b8c70','#59ea86','#f3ffd2']);
  if (green) for (const s of torches) {
    s.material.map=green;
    s.material.blending=T.NormalBlending;
    s.material.needsUpdate=true;
  }
  steam(new Set(vents.map(o=>o.material)),light,time);
  if (vents.length) warm.push(vents[0]);
  const upright=quad(T);
  jets.forEach((mesh,i)=>{
    if (i%3) { mesh.visible=false; return; }
    const { mat }=standing(T,light,time,{ width:4.7, seed:i*1.7 });
    mesh.geometry=upright;
    mesh.material=mat;
    mesh.frustumCulled=false;
    if (!i) warm.push(mesh);
  });
  if (plumes.length) {
    const old=plumes[0].material;
    const { mat, strength }=standing(T,light,time,{ width:5.2, reach:-21, seed:4 });
    for (const mesh of plumes) {
      mesh.geometry=upright;
      mesh.material=mat;
      mesh.frustumCulled=false;
      mesh.onBeforeRender=()=>{ strength.value=Math.min(1,1.8*old.opacity); };
    }
  }
  return { update() { time.value=(game.t||0)%3000; } };
}

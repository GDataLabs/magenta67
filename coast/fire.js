import { brush } from './brush.js?v=18';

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
  // Fire is thin gas. The outer licks let the world through and only the
  // heart is nearly solid.
  float flameVeil(float h) {
    float a=mix(.34,.52,step2(.17,h));
    a=mix(a,.68,step2(.42,h));
    return mix(a,.84,step2(.70,h))+.10*smoothstep(.0,.9,h);
  }
`;
const wild = 'vec3(.92,.085,.040),vec3(1.25,.21,.055),vec3(1.45,.67,.10),vec3(1.5,1.28,.82)';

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
        gl_FragColor=vec4(flameInk(h,${colors}),a*flameVeil(h));
        #include <colorspace_fragment>
      }`
  });
  return { mat, strength };
}

// ---- nitrous: one flame per outlet, seen from behind or from the side ----
const looks = {
  blue:[[.055,.095,.95],[.045,.36,1.40],[.20,1.02,1.5],[1.25,1.5,1.48]],
  gold:[[.86,.17,.04],[1.25,.42,.05],[1.5,.90,.18],[1.55,1.42,1.]],
  burn:[[.42,.06,.92],[1.05,.10,.72],[1.5,.46,.50],[1.6,1.38,1.08]]
};

function nitrous(T,NosFX,light,time,warm) {
  // One body from the pipe to the tip. The card lies flat to the eye over
  // the line the jet takes on the screen, and the flame is the space round
  // that line. Side on it is a long tapering jet. From straight behind the
  // line shrinks to a point and the same flame reads as a burning disc.
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([0,-1,0, 0,1,0, 1,-1,0, 1,1,0],3));
  geo.setIndex([0,2,1,1,2,3]);
  const base=new T.ShaderMaterial({
    uniforms:{ coastGrain:light.coastGrain, time, seed:{ value:0 }, reach:{ value:1 }, width:{ value:.2 }, power:{ value:0 },
      road:{ value:new T.Vector2(9,9) }, lift:{ value:0 },
      c0:{ value:new T.Vector3() }, c1:{ value:new T.Vector3() }, c2:{ value:new T.Vector3() }, c3:{ value:new T.Vector3() } },
    transparent:true, depthWrite:false, side:T.DoubleSide, fog:false, toneMapped:false,
    blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`uniform float reach; uniform float width; uniform float lift; varying vec2 vAt; varying float vLong; varying float vAlong; varying vec2 vUp;
      void main(){
        vec3 world=modelMatrix[3].xyz, back=-normalize(modelMatrix[2].xyz);
        vec3 a=(viewMatrix*vec4(world,1.)).xyz, b=(viewMatrix*vec4(world+back*reach+vec3(0.,lift,0.),1.)).xyz;
        // Where the tip appears, measured in the plane of the pipe.
        vec2 tip=b.xy*(a.z/min(b.z,-.35))-a.xy;
        float len=min(length(tip),reach*2.2);
        vec2 dir=len>.001 ? normalize(tip) : vec2(0.,-1.);
        dir=normalize(mix(vec2(0.,-1.),dir,smoothstep(0.,.05,len)));
        float pad=width*1.9;
        vAt=vec2(mix(-pad,len+pad,position.x),position.y*pad);
        vLong=len;
        vAlong=reach;
        vec2 p=a.xy+dir*vAt.x+vec2(-dir.y,dir.x)*vAt.y;
        // Which way is up, along and across the jet. The depth is the jet's own
        // at each end: from behind the car the tip is metres nearer than the
        // pipe, and at the pipe's depth the road under it covered the flame.
        // A little nearer the eye still, for the road's own thickness.
        vec2 up=viewMatrix[1].xy;
        vUp=vec2(dot(up,dir),dot(up,vec2(-dir.y,dir.x)));
        vec4 near=projectionMatrix*vec4(p,min(mix(a.z,b.z,position.x)+.45,-.32),1.), clip=projectionMatrix*vec4(p,a.z,1.);
        gl_Position=vec4(clip.xy,near.z/near.w*clip.w,clip.w);
      }`,
    fragmentShader:inks+`varying vec2 vAt; varying float vLong; varying float vAlong; varying vec2 vUp; uniform vec2 road; uniform float width;
      uniform float time; uniform float seed; uniform float power; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3;
      void main(){
        float len=max(vLong,.0001), v=clamp(vAt.x/len,0.,1.);
        float side=clamp(len/(width*3.),0.,1.);
        v*=side;
        vec2 off=vec2(vAt.x-clamp(vAt.x,0.,len),vAt.y);
        // Noise streams down the jet and turns with the disc.
        float around=atan(off.y,off.x), rush=v*vAlong*3.1-time*13.;
        float n=mix(value(vec2(around*1.6+seed,time*7.)),value(vec2(vAt.y/width*1.3+seed,rush)),side);
        float m=mix(value(vec2(around*3.7-seed,time*12.)),value(vec2(vAt.y/width*2.9-seed,rush*2.2)),side);
        float tear=.62*n+.38*m-.5;
        float bead=.13*sin(v*17.-time*2.5)*(1.-v)*side;
        float thick=width*((.80+.34*smoothstep(0.,.16,v))*pow(max(0.,1.-v),.72)+.05+bead);
        // Height over the road. The jet can't go below it: it flattens there,
        // spreads and burns along the surface in a ragged sheet.
        float along=clamp(vAt.x/len,0.,1.), high=mix(road.x,road.y,along)+dot(off,vUp);
        float hug=1.-smoothstep(.0,width*1.5,mix(road.x,road.y,along));
        thick*=1.+.75*hug*(.35+.65*along);
        off.y+=tear*width*.9*v;
        float h=1.-length(off)/max(.004,thick)+tear*(.30+1.15*v)-.16*v;
        h+=.20*hug*(1.-smoothstep(0.,width*.8,high));
        float body=smoothstep(.0,.15,h)*smoothstep(.02,.22,power)*smoothstep(-.03,.035,high+.05*tear);
        if(body<.01) discard;
        // Soft joins between the inks: hot gas, not cut paper.
        vec3 c=mix(c0,c1,smoothstep(.10,.27,h));
        c=mix(c,c2,smoothstep(.34,.50,h));
        c=mix(c,c3,smoothstep(.62,.78,h));
        float a=body*mix(.24,.86,smoothstep(.04,.80,h));
        gl_FragColor=vec4(c*a*1.08,a*.72);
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
    u.width.value=(.165+.13*b)*(.6+.4*f)*rig.scale*(1+.5*thin);
    // Where the road runs under the pipe and under the tip. On the walls and
    // loops the car's own floor is the road, so nothing gets in the way.
    const M=window.__moon, r=u.reach.value, w=u.width.value;
    let near=9, far=9, lift=0;
    if (M && !V.tw && !V.sph && V.pos.y<700) {
      const m=rig.ink[0].matrixWorld.elements, l=-1/Math.hypot(m[8],m[9],m[10]);
      const x=m[12]+m[8]*l*r, y=m[13]+m[9]*l*r, z=m[14]+m[10]*l*r;
      near=m[13]-M.surfaceHeight(m[12],m[14],m[13]+.3);
      const ground=M.surfaceHeight(x,z,Math.max(y,m[13])+.6);
      lift=Math.max(0,ground+w*.42-y);
      far=y+lift-ground;
    }
    u.road.value.set(Math.max(.02,near),far);
    u.lift.value=lift;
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
    const T=window.THREE;
    mat.uniforms.coastGrain=light.coastGrain;
    // Fire is light in thin gas: it adds a glow and only partly hides what
    // stands behind it.
    mat.blending=T.CustomBlending;
    mat.blendSrc=T.OneFactor;
    mat.blendDst=T.OneMinusSrcAlphaFactor;
    // Sheets on the ground are low and wide, so a track of them joins into
    // one ragged line. The ones on the tyres have a lean: they are drawn
    // out behind along the road instead of standing up in front of the car.
    mat.vertexShader=`attribute vec4 iP; attribute vec4 iD;
      varying vec2 vU; varying float vSeed; varying float vK; varying float vNear; varying float vDrag;
      void main(){
        vU=uv; vSeed=iD.x; vK=iD.y;
        vNear=smoothstep(1.6,5.2,length(cameraPosition-iP.xyz));
        float s=iP.w, h=position.y, drag=length(iD.zw);
        vDrag=smoothstep(.15,.8,drag);
        vec3 toC=cameraPosition-iP.xyz; toC.y=0.;
        vec3 side=normalize(vec3(toC.z,0.,-toC.x)+vec3(1e-4,0.,0.));
        vec3 back=vec3(iD.z,0.,iD.w);
        vec3 p=iP.xyz+side*position.x*s*mix(1.55,.50,vDrag);
        p+=vec3(0.,h*s*mix(.80,.46,vDrag)-.03,0.)+back*s*1.15*pow(h,1.25);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`;
    mat.fragmentShader=inks+`uniform float t; uniform float uK;
      varying vec2 vU; varying float vSeed; varying float vK; varying float vNear; varying float vDrag;
      void main(){
        float v=vU.y, u=vU.x*2.-1., s=vSeed*7.3;
        // Several licks across each sheet, every one with its own height.
        float cols=mix(3.4,1.3,vDrag);
        float sway=(value(vec2(vU.x*2.+s,v*1.8-t*2.4))-.5)*.55*v;
        float x=(vU.x+sway)*cols+s;
        float reach=mix(.18+.82*value(vec2(x*1.15,t*1.7+s)),.80,vDrag*.7);
        float tear=value(vec2(x*2.3,v*3.6-t*5.2))*.62+value(vec2(x*5.1,v*8.-t*9.))*.38;
        float sides=1.-smoothstep(.50,1.,abs(u)+.35*(tear-.5));
        float h=(1.-v/max(.12,reach*(.5+.5*vK)))*.9+(tear-.5)*(.35+.95*v);
        h*=sides;
        h-=.20*(1.-vK)+.8*(1.-vNear);
        float body=smoothstep(.02,.20,h);
        if (body<.01) discard;
        vec3 c=mix(vec3(.95,.095,.030),vec3(1.12,.30,.045),smoothstep(.16,.26,h));
        c=mix(c,vec3(1.30,.66,.13),smoothstep(.42,.52,h));
        c=mix(c,vec3(1.42,1.08,.52),smoothstep(.72,.84,h));
        float a=body*mix(.42,.82,smoothstep(.05,.70,h))*uK*smoothstep(.02,.26,v+.10*tear);
        gl_FragColor=vec4(c*a*1.15,a*.55);
        #include <colorspace_fragment>
      }`;
    mat.needsUpdate=true;
  }
  const embers=FireTrail?.fl?.points.material;
  if (embers?.fragmentShader.includes('smoothstep(0.5, 0.15, r)')) {
    // Sparks: small bright flecks, not puffs.
    embers.vertexShader=embers.vertexShader.replace('gl_PointSize = size','gl_PointSize = .24 * size');
    embers.fragmentShader=embers.fragmentShader
      .replace('float a = vA * smoothstep(0.5, 0.15, r);','float a = min(1.,vA*2.2)*smoothstep(.46,.20,r);')
      .replace('vec4(vC * tint, a)','vec4(mix(vC,vec3(1.4,.90,.38),.55), a)');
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

// The afterburner lights a shield round the whole car, and lava leaves the
// tyres, rims, brakes and exhaust tips glowing. All of them were smooth
// photographic glows.
function glows(root,light) {
  const T=window.THREE, seen=new Set();
  root.traverse(o=>{
    for (const mat of [].concat(o.material||[])) {
      const code=mat?.isShaderMaterial && mat.fragmentShader;
      if (!code || seen.has(mat) || code.includes('coastGrain')) continue;
      seen.add(mat);
      if (code.includes('uniform float uAge;') && code.includes('smoothstep(-0.25, 1.0, vAl)')) {
        mat.uniforms.coastGrain=light.coastGrain;
        mat.blending=T.NormalBlending;
        mat.fragmentShader=inks+`uniform float heat; uniform float t; uniform float uSeed; uniform float uAge;
          varying vec3 vN; varying vec3 vV; varying vec3 vP; varying float vAl; varying float vTg;
          void main(){
            float rim=pow(max(0.,1.-abs(dot(vN,vV))),1.35), front=smoothstep(-.25,1.,vAl), bk=max(0.,-vAl);
            float around=atan(vP.y,vP.x)*1.9;
            float a=value(vec2(around+uSeed,vAl*2.3+t*9.)), b=value(vec2(around*2.6-uSeed,vAl*6.+t*17.));
            float tail=1.-smoothstep(.45+.5*uAge*(.6+.4*vTg),1.05,bk+.55*(a-.5));
            float h=rim*(.62+.55*front)+(.62*a+.38*b-.5)*(.40+.95*bk)-.10;
            h*=tail;
            float c=step2(.20,h)*min(1.,heat*1.3);
            if(c<.02) discard;
            gl_FragColor=vec4(flameInk((h-.20)*1.35,${wild}),c*flameVeil((h-.20)*1.35));
          }`;
        mat.needsUpdate=true;
      } else if (code.includes('vec3 heatRamp(float h){')) {
        const from=code.indexOf('vec3 heatRamp(float h){'), end=code.indexOf('smoothstep(0.82, 0.96, h)); }',from);
        if (end<0) continue;
        mat.fragmentShader=code.slice(0,from)+`
          float inkStep(float e, float x) { float w=max(.025,fwidth(x)*.8); return smoothstep(e-w,e+w,x); }
          vec3 heatRamp(float h){
            vec3 c=mix(vec3(.16,.004,.045),vec3(.60,.018,.13),inkStep(.20,h));
            c=mix(c,vec3(1.,.13,.035),inkStep(.36,h));
            c=mix(c,vec3(1.,.44,.06),inkStep(.54,h));
            return mix(c,vec3(1.,.86,.46),inkStep(.74,h));
          }`+code.slice(end+'smoothstep(0.82, 0.96, h)); }'.length)
          // One strength per band, so each reads as a flat colour.
          .replace('pow(smoothstep(0.05, 0.9, h), 1.2) *','inkStep(.13,h) *');
        mat.needsUpdate=true;
      }
    }
  });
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

// The lava tunnel's roof and the chamber's walls: crust that has cooled to
// purple black. It wears the same Blender plates as the road, laid on from
// three sides so nothing stretches, with only the widest cracks still alight,
// more of them down by the troughs. What hangs from it (uv.x over 2) is black
// at the root and runs through magenta and orange to yellow at the tip.
function crust(tunnel,light,time) {
  const { wallMat, chamberMat, floorMat }=tunnel;
  if (!floorMat?.emissiveMap || !wallMat) return;
  for (const mat of [wallMat,chamberMat]) {
    const wall=mat===wallMat;
    mat.flatShading=false;
    brush(mat,wall ? 'crust' : 'crust-hall',{
      coastGrain:light.coastGrain, coastTime:time,
      crustHeat:{ value:floorMat.emissiveMap }, crustRise:{ value:floorMat.normalMap },
    },sh=>{
      sh.vertexShader='varying vec3 vCrust; varying vec3 vCrustN; varying vec2 vHang;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 crustAt=vec4(position,1.); vec3 crustN=normal;
        #ifdef USE_INSTANCING
          crustAt=instanceMatrix*crustAt; crustN=mat3(instanceMatrix)*crustN;
        #endif
        vCrust=(modelMatrix*crustAt).xyz; vCrustN=mat3(modelMatrix)*crustN; vHang=uv;`);
      sh.fragmentShader=`uniform sampler2D coastGrain; uniform sampler2D crustHeat; uniform sampler2D crustRise; uniform float coastTime;
        varying vec3 vCrust; varying vec3 vCrustN; varying vec2 vHang;
        `+sh.fragmentShader.replace('totalEmissiveRadiance += uGlowC * vGlow * uGlow;','').replace('#include <emissivemap_fragment>',`
        {
          vec3 n=normalize(vCrustN);
          ${wall ? 'if (dot(n,cameraPosition-vCrust)<0.) n=-n;' : 'n=dot(n,cameraPosition-vCrust)<0. ? -n : n;'}
          vec3 w=pow(abs(n),vec3(6.)); w/=w.x+w.y+w.z;
          float hang=step(1.5,vHang.x), down=clamp(vHang.x-2.,0.,1.);
          // the plates are drawn out along whatever hangs
          vec3 p=vCrust*mix(vec3(${wall ? '.155' : '.07'}),vec3(.42,.13,.42),hang);
          float heat=texture2D(crustHeat,p.zy).r*w.x+texture2D(crustHeat,p.xz+.37).r*w.y+texture2D(crustHeat,p.xy+.71).r*w.z;
          float rise=texture2D(crustRise,p.zy).r*w.x+texture2D(crustRise,p.xz+.37).r*w.y+texture2D(crustRise,p.xy+.71).r*w.z;
          float paper=texture2D(coastGrain,vCrust.xz*.05+vCrust.y*.031).r-.5;
          float low=${wall ? '(1.-hang)*(1.-smoothstep(.17,.36,min(vHang.x,1.-vHang.x)))' : 'smoothstep(.35,1.,vGlow)'};
          // light comes up off the lava, so undersides are lit and tops are not
          float lit=.5-.5*n.y;
          float tone=.62*lit+.55*(rise-.45)+.10*paper+.20*low;
          vec3 c=mix(vec3(.006,.003,.020),vec3(.017,.007,.042),smoothstep(.22,.27,tone));
          c=mix(c,vec3(.040,.011,.070),smoothstep(.44,.49,tone));
          c=mix(c,vec3(.105,.016,.085),smoothstep(.66,.71,tone));
          // cracks: thin and few overhead, wider and hotter down the sides
          float q=heat*mix(.36,1.0,low)*(1.-.75*hang)*(.92+.08*sin(coastTime*.9+vCrust.x*.2+vCrust.z*.17));
          // the molten end of what hangs, with lava running down to it in threads
          float run=texture2D(coastGrain,vec2(atan(n.z,n.x)*.16+floor(vCrust.x*.5)*.13,vCrust.y*.012+coastTime*.004)).r;
          float melt=smoothstep(.50,1.02,down+.30*(run-.5)+.10*paper);
          q=max(q,hang*max(melt,.40*smoothstep(.70,.86,run)*smoothstep(.12,.45,down)));
          c=mix(c,vec3(.50,.018,.17),smoothstep(.20,.26,q));
          c=mix(c,vec3(1.,.155,.045),smoothstep(.36,.42,q));
          c=mix(c,vec3(1.,.52,.075),smoothstep(.56,.62,q));
          c=mix(c,vec3(1.,.87,.47),smoothstep(.80,.87,q));
          diffuseColor.rgb=c*.35;
          totalEmissiveRadiance+=c*(.86+.14*uGlow)*(1.+.7*q*q);
        }`);
    });
  }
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
  if (window.LavaTube?.ready) crust(window.LavaTube,light,time);
  glows(game.scene,light);
  // Another car brings wheels and exhausts of its own.
  const dressed=new WeakSet([game.player.mesh]);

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
  return { update() {
    time.value=(game.t||0)%3000;
    const { mesh }=game.player;
    if (mesh && !dressed.has(mesh)) { dressed.add(mesh); glows(mesh,light); }
  } };
}

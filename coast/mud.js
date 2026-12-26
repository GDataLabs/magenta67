import { brush, lightGLSL } from './brush.js?v=21';
import { beamGLSL } from './night.js?v=21';
import { cinderGLSL } from './verge.js?v=21';

// The two trails and four race ribbons share a brush. Distance along the
// course and distance from its centre are both in metres. Keep the clay
// fixed in world space, even where two paths cross.
const water = lightGLSL + beamGLSL + `
  uniform sampler2D cirrus;
  uniform float coastTime;
  uniform float churn;

  // Pick up the same painted sky as the horizon. Small cuts across the
  // reflection catch the sun. No second camera, reflection pass or target.
  vec3 puddle(vec3 vClay, vec3 ray, float nearK, float beamK, float light, float grain) {
    float night=printLight.y, rain=printLight.z;
    vec2 p=vClay.xz;
    float stroke=textureLod(coastGrain,p*vec2(.006,.029)+coastTime*vec2(.0002,.0011),2.4*(1.-nearK)).r;
    vec2 gap=coastCar.xz-p;
    float back=dot(gap,coastHeading.xy);
    float side=abs(dot(gap,vec2(coastHeading.y,-coastHeading.x)));
    float contact=coastCar.w*(1.-smoothstep(.45,1.25,abs(vClay.y-coastCar.y)));
    // Two short fans of broken water behind the rear contact patches.
    float tail=clamp(back-1.3,0.,5.);
    float wave=abs(side-.76)-.22*tail;
    float wake=(1.-smoothstep(.04,.27,abs(wave+.15*(grain-.5))))*churn*contact
      *smoothstep(1.,1.6,back)*(1.-smoothstep(.25,4.8,tail));
    vec3 r=ray*vec3(1.,-1.,1.);
    r.y+=.045*(stroke-.5)+(.013+.4*wake)*(grain-.5);
    float up=clamp(r.y,0.,1.);
    vec2 uv=vec2(atan(r.z,r.x)*.63661977+.47,up*1.67);
    vec3 paint=textureLod(cirrus,uv,2.8-1.5*nearK).rgb;
    vec3 blue=mix(vec3(.77,.68,.53),vec3(.12,.45,.78),smoothstep(.03,.46,up));
    blue+=vec3(.55,.52,.45)*smoothstep(.04,.45,paint.g);
    vec3 sky=mix(paint*vec3(1.1,.94,1.24)+vec3(.14,.05,.07),blue,printLight.x);
    sky=mix(sky,vec3(.38,.42,.56)+.30*paint.g,.85*rain);
    sky=mix(sky,vec3(.034,.055,.19)+.10*paint.g,night);
    float s=dot(normalize(r),coastSun);
    float streak=smoothstep(.62,.73,stroke+.12*(grain-.5));
    sky+=vec3(1.,.63,.28)*(smoothstep(.92,1.,s)*(.3+streak)+smoothstep(.997,.999,s)*1.8)*(1.-rain)*(1.-night);
    float gloss=(.035+.45*(1.-smoothstep(.08,.54,up))+.135*streak)*light;
    vec3 silt=vec3(.115,.060,.034)*(.12+.88*coastLight);
    vec3 pool=mix(silt,sky*vec3(1.,.83,.71),gloss);
    float shade=contact*(1.-smoothstep(.69,1.14,side+.18*(stroke-.5)))*(1.-smoothstep(2.2,3.85,abs(back)));
    pool*=1.-.68*shade;
    float lamp=1.-smoothstep(.09,.33,abs(side-.68-.08*(grain-.5)));
    pool+=vec3(.7,.044,.017)*contact*lamp*coastHeading.z*smoothstep(1.9,2.6,back)
      *(1.-smoothstep(2.6,5.8,back))*(.16+streak);
    pool+=vec3(.8,.52,.24)*beamK*(.12+.42*streak);
    pool+=vec3(.56,.46,.32)*wake*(.14+.82*grain)*(.15+.85*light);
    // One expanding ring per rain cell. Subpixel crests dissolve instead
    // of flashing on and off as the camera pulls away.
    if (rain>.02 && nearK>.02) {
      vec2 cell=p*1.6;
      float phase=textureLod(coastGrain,(floor(cell)+.5)/256.,0.).r;
      vec2 centre=.50+.34*(fract(phase*vec2(7.,31.))-.5);
      float age=fract(phase+coastTime*1.55);
      float d=abs(length(fract(cell)-centre)-age*.34);
      float ring=(1.-smoothstep(.012,.052,d))*(1.-age);
      pool+=vec3(.22,.21,.18)*rain*nearK*ring*(light+.7*beamK);
    }
    return pool;
  }
`;

const road = `
  uniform vec3 clayRoad; // half width, metres per repeat, stadium
  varying vec2 vLane;
`;

// Press a pair of tyre channels into a bed of damp earth. The second
// line wanders on and off the racing line through the wider corners.
const clay = `
  {
    vec2 p=vClay.xz, lane=vLane;
    vec3 ray=vClay-cameraPosition;
    float distanceM=length(ray);
    ray/=max(distanceM,.001);
    float nearK=1.-smoothstep(8.,33.,distanceM);
    float rain=printLight.z, night=printLight.y;
    float field=texture2D(coastGrain,p*.00115).r;
    float clod=texture2D(coastGrain,p*.0062).r;
    float chip=texture2D(coastGrain,p*.023).r;
    float grain=texture2D(coastGrain,p*.069).r;
    float rake=texture2D(coastGrain,lane*vec2(.032,.0047)).r;
    float rough=.52*(clod-.5)+.29*(chip-.5)+.19*(grain-.5);
    // A trail that runs out onto a paved road stops in a ragged, trodden
    // edge there, not with the square end of its ribbon.
    float margin=clayRoad.x-abs(lane.x);
    #ifdef CLAY_TRAIL
      if (asphaltAt(p)>.30+.62*rough+.5*(field-.5)) discard;
    #endif
    float edge=1.-smoothstep(.08,.68,margin+1.08*(field-.5)+1.1*rough);
    float line=lane.x-.28*sin(lane.y*.19)-.08*sin(lane.y*.63)-.12*rough;
    float cut=abs(abs(line)-.76);
    float wander=sin(lane.y*.079+.56)*.66+1.52;
    float old=abs(abs(line-wander*sin(lane.y*.027+1.))-.76);
    float wheel=min(cut,old+.12+.22*field);
    float width=.17+.09*(rake-.5)+.11*rough;
    float blur=clamp(fwidth(lane.x)*.52,.024,.24);
    float groove=1.-smoothstep(width-blur,width+blur,wheel);
    float sink=1.-smoothstep(.07,.56,wheel);
    float lip=1.-smoothstep(.025,.105,abs(wheel-width-.068));
    float aa=1.-smoothstep(.025,.14,fwidth(lane.y));
    float tooth=abs(fract(lane.y*3.75-.31*cut/.16)-.5);
    float tread=(1.-smoothstep(.10,.22,tooth))*(1.-smoothstep(.10,.18,cut))*aa;
    float value=.48*field+.37*clod+.15*chip+.21*(rake-.5);
    vec3 loam=mix(vec3(.167,.078,.035),vec3(.275,.135,.062),smoothstep(.32,.64,value));
    loam+=vec3(.043,.027,.014)*smoothstep(.61,.73,value);
    float lump=smoothstep(.58,.77,chip+.4*rough);
    float glint=smoothstep(.74,.86,grain+.35*rough);
    loam*=.87+.22*grain+.10*lump;
    loam=mix(loam,vec3(.153,.087,.037),edge*.66);
    loam*=1.-.19*sink-.31*groove-.24*tread;
    // A thin, broken lip of turned clay on the outer side of each cut.
    float ridge=lip*smoothstep(.15,.59,chip+.16*rough);
    float lightSide=smoothstep(.68,.91,abs(line)+.25*(clod-.5));
    loam+=vec3(.19,.097,.047)*ridge*(.24+.76*lightSide);
    loam+=vec3(.195,.119,.058)*nearK*glint*(.35+.65*edge);
    // The trench coincides with the game's splash zone. Water spreads
    // onto the adjoining low spots in rain, leaving a dark saturated rim.
    float trench=clayRoad.z*smoothstep(271.,277.,lane.y)*(1.-smoothstep(297.,302.,lane.y));
    float hollow=field*.60+clod*.29+chip*.11+.085*groove+.052*sink;
    hollow+=trench*(.63-.031*line*line)+.15*rain-.087*clayRoad.z;
    hollow-=.35*(1.-smoothstep(.3,1.25,margin));
    float damp=smoothstep(.53,.78,hollow);
    float bankWidth=clamp(fwidth(hollow)*.6,.015,.075);
    float wet=smoothstep(.811-bankWidth,.811+bankWidth,hollow);
    loam*=1.-.32*damp-.18*rain;
    vec3 lit=outgoingLight;
    float sunlit=clamp(dot(lit,vec3(.28,.62,.1)),0.,1.);
    float beamK=headlamps(vClay,chip);
    outgoingLight=loam*(lit+vec3(1.1,.86,.58)*beamK);
    outgoingLight+=vec3(.010,.006,.014)*(.58+sink)*(.25+.75*coastLight);
    outgoingLight+=vec3(.074,.059,.042)*(damp+rain*.6)*nearK*(lump*.28+glint)*(.12+sunlit+beamK);
    outgoingLight*=1.-.34*smoothstep(.72,.79,hollow);
    if (wet>0.) {
      float light=.26+.74*sunlit;
      vec3 lake=puddle(vClay,ray,nearK,beamK,light,grain);
      float rim=(1.-smoothstep(.817,.846,hollow))*smoothstep(.53,.72,chip);
      outgoingLight=mix(outgoingLight,lake+vec3(.41,.25,.13)*rim*light,wet);
    }
  }
  #include <opaque_fragment>
`;

// The Splash has a separate water surface cut to ground height. Its vertex
// alpha is actual water depth, so preserve that shape and the spray trigger.
function splash(mesh,uniforms) {
  const mat=new window.THREE.MeshLambertMaterial({ vertexColors:true,transparent:true,depthWrite:false });
  brush(mat,'splash',uniforms,sh=>{
    sh.vertexShader='varying vec3 vClay;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vClay=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader=water+'varying vec3 vClay;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
      {
        vec3 ray=vClay-cameraPosition;
        float grain=texture2D(coastGrain,vClay.xz*.037).r;
        float wet=diffuseColor.a+.21*(grain-.5);
        float light=clamp(outgoingLight.r/max(diffuseColor.r,.001),.0,1.);
        vec3 pool=puddle(vClay,normalize(ray),1.-smoothstep(8.,33.,length(ray)),headlamps(vClay,grain),.26+.74*light,grain);
        outgoingLight=mix(.44*outgoingLight,pool,smoothstep(.17,.46,wet));
        diffuseColor.a=.96*smoothstep(.10,.24,wet);
      }
      #include <opaque_fragment>`);
  });
  mesh.material=mat;
}

function ribbon(mesh,route,uniforms) {
  const T=window.THREE, old=mesh.material;
  const mat=new T.MeshLambertMaterial({ polygonOffset:true,
    polygonOffsetFactor:old.polygonOffsetFactor, polygonOffsetUnits:old.polygonOffsetUnits });
  const clayRoad={ value:new T.Vector3(route.halfW,route.mud?14:16,route.id==='gatorbowl'?1:0) };
  mat.name='Clay · '+route.id;
  brush(mat,route.mud?'clay-trail':'clay',{ ...uniforms,clayRoad },sh=>{
    sh.vertexShader=road+'varying vec3 vClay;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vLane=vec2((uv.x*2.-1.)*clayRoad.x,uv.y*clayRoad.y);
      vClay=(modelMatrix*vec4(position,1.)).xyz;`);
    sh.fragmentShader=(route.mud?'#define CLAY_TRAIL\n':'')+water+(route.mud?cinderGLSL:'')+'varying vec3 vClay;\n'+road+sh.fragmentShader.replace('#include <opaque_fragment>',clay);
  });
  mesh.material=mat;
}

// The cave already has sculpted banks, a normal map and its own channels.
// Use the authored roughness for standing water, tapering the sky away at
// the two portals. The glow and the interior lighting stay with the cave.
function approach(mesh,full,shade,uniforms) {
  for (const mat of new Set([full,mesh.material,shade.simOf.get(full)])) if (mat) {
    brush(mat,'silt',uniforms,sh=>{
      sh.fragmentShader=water+sh.fragmentShader.replace('#include <opaque_fragment>',`
        if (vOut>.001 && vMudK>.01) {
          float rain=printLight.z;
          float grain=texture2D(coastGrain,vMWP.xz*.037).r;
          float clod=texture2D(coastGrain,vMWP.xz*.0062).r;
          float gloss=1.-smoothstep(.14,.32,mudT.a-rain*.22-.14*(clod-.5));
          float lamp=headlamps(vMWP,grain);
          vec3 silt=outgoingLight*vec3(1.86,1.68,1.52)+vec3(.021,.009,.008)*coastLight;
          silt+=vec3(.16,.075,.034)*lamp;
          if (gloss>.01) {
            vec3 ray=vMWP-cameraPosition;
            vec3 pool=puddle(vMWP,normalize(ray),1.-smoothstep(8.,33.,length(ray)),lamp,.25+.54*coastLight,grain);
            silt=mix(silt,pool,.88*gloss*smoothstep(.72,.95,vMudK));
          }
          outgoingLight=mix(outgoingLight,silt,vOut*vMudK);
        }
        #include <opaque_fragment>`);
    });
  }
}

// The specks keep their trajectories. Break up the large dark clods with
// flecks of sunlit clay and a finer, paler spray in the two water hazards.
function spatter(debris) {
  const colors=new Map([
    [0x3a2a1b,0x613e2e],[0x4b3722,0x895735],[0x2c2015,0x472732],
    [0x5a4630,0xb77c4f],[0x33261a,0x533029],
    [0x5a4a36,0xa87b5c],[0x6e5c45,0xdec4a0]
  ]);
  const emit=debris.emit;
  debris.emit=function(x,y,z,vx,vy,vz,color,size,life,floor) {
    const ink=colors.get(color);
    if (ink) size*=color===0x5a4a36 || color===0x6e5c45 ? .45 : .60;
    emit.call(this,x,y,z,vx,vy,vz,ink || color,size,life,floor);
  };
}

// TrackMarks already follows the actual wheel contacts. The trail mesh
// sits 7 cm above the terrain, higher than the stock 4 cm mark offset.
// Lift only the rendered mud marks and let them sink beneath deep water.
function wheelPrints(tracks,stadium,uniforms) {
  const T=window.THREE, {mat}=tracks, ends=new T.Vector4();
  if (stadium) {
    const a=stadium.samples.find(p=>p.s>=275), b=stadium.samples.find(p=>p.s>=299);
    ends.set(a.x,a.z,b.x-a.x,b.z-a.z);
  }
  mat.forceSinglePass=true;
  mat.uniforms.coastGrain=uniforms.coastGrain;
  mat.uniforms.printLight=uniforms.printLight;
  mat.uniforms.trenchLine={value:ends};
  mat.vertexShader='varying vec2 vTrack;\n'+mat.vertexShader
    .replace('vC = tcol;', 'vTrack=position.xz; vC = tcol;')
    .replace('vec4(position, 1.0)', 'vec4(position+vec3(0.,.04*step(abs(tcol.r-.44),.001),0.), 1.)');
  mat.fragmentShader='varying vec2 vTrack; uniform vec4 trenchLine;\n'+lightGLSL+
    mat.fragmentShader.replace('gl_FragColor = vec4(c, 1.0);',`
    if (abs(vC.r-.44)<.001) {
      float tooth=abs(fract(vU.y*3.75-.36*a)-.5);
      float detail=1.-smoothstep(.035,.14,fwidth(vU.y));
      float groove=1.-smoothstep(.62,.99,a);
      float press=.46+.38*detail*(1.-smoothstep(.12,.22,tooth));
      vec2 p=vTrack-trenchLine.xy, d=trenchLine.zw;
      float dist=length(p-d*clamp(dot(p,d)/max(dot(d,d),1.),0.,1.));
      float sink=.60*texture2D(coastGrain,vTrack*.00115).r+.29*texture2D(coastGrain,vTrack*.0062).r;
      sink+=.15*printLight.z+.60*(1.-smoothstep(2.,5.,dist));
      press*=1.-.91*smoothstep(.53,.76,sink);
      c=mix(vec3(1.),vec3(.43,.34,.30),groove*fade*press);
    }
    gl_FragColor = vec4(c, 1.0);`);
  mat.needsUpdate=true;
}

export function paintMud(game,{SimpleShade},shared,warm) {
  const {World,Decks}=window;
  const routes=[...World.roads.filter(r=>r.mud),...Decks.list.filter(d=>d.style==='mud')];
  const coastTime={value:0}, churn={value:0};
  const uniforms={ ...shared,coastTime,churn,cirrus:game.env.sky.material.uniforms.cirrus };
  const circles=[];
  let stadium;
  game.scene.traverse(mesh=>{
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const mat=SimpleShade.full(mesh.material);
    if (mat===window.Cave?.floorMat && mat.customProgramCacheKey()==='cavemud') {
      approach(mesh,mat,SimpleShade,uniforms);
      warm.push(mesh);
      return;
    }
    if (mesh.name==='splashPuddle') splash(mesh,uniforms);
    else if (mat.polygonOffset && mat.map?.image?.width===128 && mat.map.image.height===512) {
      // The engine batches the shoulders with their ribbon. Identify it by
      // the first cross-section, independent of mesh ID or scene order.
      const pos=mesh.geometry.attributes.position;
      const route=routes.find(({samples:[p],halfW})=>Math.hypot(p.x-pos.getX(0),p.z-pos.getZ(0))<halfW+.5);
      if (!route) return;
      ribbon(mesh,route,uniforms);
      if (route.id==='gatorbowl') stadium=route;
    } else {
      if (mat.polygonOffsetFactor===-3 && mat.transparent && mat.color?.getHex()===0x3b3124) circles.push(mesh);
      return;
    }
    SimpleShade.fullOf.delete(mesh);
    warm.push(mesh);
  });
  if (stadium) for (const mesh of circles) mesh.visible=false;
  if (game.tracks) wheelPrints(game.tracks,stadium,uniforms);
  if (game.debris) spatter(game.debris);
  return player=>{
    coastTime.value=game.t;
    churn.value=player.onGround ? Math.min(1,player.speed/10) : 0;
  };
}

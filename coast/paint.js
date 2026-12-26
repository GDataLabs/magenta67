import { brush, lightGLSL } from './brush.js?v=22';
import { beamGLSL } from './night.js?v=22';
import { spillGLSL, cinderGLSL } from './verge.js?v=22';

// The game picks points on chrome that reflect the sun into the lens.
// Keep that timing, occlusion and the glare toggle. Give each highlight
// the four tapered points of the flecks on the garage illustration.
function paintGlints({ mat }) {
  if (!mat) return;
  mat.fragmentShader = `
    uniform vec3 uCol;
    varying float vI;
    varying float vR;
    void main() {
      vec2 p = gl_PointCoord*2.-1.;
      float c = cos(vR), s = sin(vR);
      vec2 q = abs(mat2(c,s,-s,c)*p);
      float r2 = dot(p,p);
      float aa = max(.002,fwidth(q.x)*.68);
      float horizontal = .028*pow(max(0.,1.-q.x*1.16),3.);
      float vertical = .037*pow(max(0.,1.-q.y*1.9),3.);
      float star = max(1.-smoothstep(horizontal-aa,horizontal+aa,q.y),
                       1.-smoothstep(vertical-aa,vertical+aa,q.x));
      star *= 1.-smoothstep(.55,.87,max(q.x,1.68*q.y));
      float flash = 1.-smoothstep(.002,.015,r2);
      float halo = max(0.,1.-r2*3.1);
      float energy = (1.1*flash+.83*star+.30*halo*halo*halo)*vI;
      gl_FragColor = vec4(mix(uCol,vec3(1.,.98,.84),max(flash,star)),min(1.,energy));
    }`;
  mat.needsUpdate = true;
}

function paintMaterial(mat, name, code, uniforms, declarations = '') {
  brush(mat, name, uniforms, shader => {
    shader.fragmentShader = lightGLSL + declarations +
      shader.fragmentShader.replace('#include <opaque_fragment>', code + '\n#include <opaque_fragment>');
  });
}

const bodyPaint = `
  {
    vec3 V = normalize(vViewPosition);
    vec3 n = normalize(mix(normal,normalize(vNormal),.62));
    vec3 N = inverseTransformDirection(n,viewMatrix);
    vec3 R = inverseTransformDirection(reflect(-V,n),viewMatrix);
    float rim = 1.-max(0.,dot(V,n));
    float glow = smoothstep(-.36,.74,dot(N,coastSun));
    float reflection = R.y + .14 * R.x;
    // Follow the sheet metal, letting narrow highlights soften as they
    // approach a pixel so that they don't sparkle when steering.
    float width = .018+min(.13,fwidth(reflection)*.48);
    float belt = smoothstep(.063-width,.063+width,reflection) - smoothstep(.194-width,.194+width,reflection);
    float lip = smoothstep(.61-width,.61+width,reflection) - smoothstep(.693-width,.693+width,reflection);
    float light = .37 + .3*glow + .29*smoothstep(.12,.16,N.y) + .2*smoothstep(.8,.84,N.y);
    float signature = 1.-smoothstep(0.,.04,distance(uPaint,uPaintRef));
    vec3 lacquer = diffuseColor.rgb * light * mix(vec3(1.24),vec3(2.15,1.12,2.58),signature);
    lacquer += vec3(.014,.007,.029) + signature * (vec3(.029,.001,.015) + vec3(.29,.008,.086)*smoothstep(.60,.75,N.y));
    vec3 gleam = mix(vec3(1.,.50,.19),vec3(.71,.89,1.),printLight.x);
    vec3 skyTint = mix(gleam,vec3(.28,.45,.98),printLight.y);
    float edge = smoothstep(.72,.86,rim);
    float gloss = (.27+.67*glow) * (.92*belt+.7*lip) + edge*.82;
    vec3 color = lacquer*coastLight + skyTint*gloss*max(.23,coastLight);
    color += (.90-.65*coastLight)*outgoingLight;
    color += (.1*diffuseColor.rgb+vec3(.001,.004,.015))*printLight.y;
    outgoingLight = mix(outgoingLight,color,.91*pMask);
  }`;

// The other cars wear the same lacquer. Their own colours are lifted by how
// strong they are, so white stays white and orange glows like the magenta.
// Their bumpers and trim live in the baked picture: give the metal in it the
// bright sky, dark horizon and warm road of the Shelby's polished chrome.
const guestPaint = `
  float coastTop = max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
  float coastHue = (coastTop-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))/max(coastTop,.02);
  // White and silver would bleach out under the same lights. Shade their
  // sides cooler and keep silver a step below white.
  float coastPale = smoothstep(.2,.42,coastTop);
  vec3 coastSide = inverseTransformDirection(normalize(vNormal),viewMatrix);
  float coastLit = smoothstep(-.25,1.05,.62*coastSide.y+.55*dot(coastSide,coastSun));
  vec3 pale = mix(vec3(1.24),mix(.56,.86,smoothstep(.62,.84,coastTop))*mix(vec3(.72,.78,.98),vec3(1.04,1.03,1.),coastLit),coastPale);
  ` + bodyPaint
  .replace('float signature = 1.-smoothstep(0.,.04,distance(uPaint,uPaintRef));','float signature = 0.;')
  .replace('mix(vec3(1.24),vec3(2.15,1.12,2.58),signature)','mix(pale,vec3(1.85),smoothstep(.25,.8,coastHue))')
  .replace('edge*.82','edge*mix(.4,.82,smoothstep(.02,.2,coastTop))')
  .replace('outgoingLight = mix(outgoingLight,color,.91*pMask);',`
    float metal = (1.-pMask)*smoothstep(.45,.8,metalnessFactor)*(1.-smoothstep(.38,.62,roughnessFactor));
    float soft = .03+min(.2,fwidth(R.y)*.6);
    vec3 chrome = mix(vec3(.30,.20,.25),vec3(.055,.04,.10),smoothstep(-.42,-.06,R.y));
    chrome = mix(chrome,mix(vec3(.93,.92,.96),vec3(.50,.66,.92),smoothstep(.12,.85,R.y)),smoothstep(.02-soft,.02+soft,R.y));
    chrome *= mix(vec3(1.),gleam,.35)*(.35+.75*coastLight)*(.55+.45*smoothstep(.1,.6,coastTop));
    outgoingLight = mix(outgoingLight,mix(outgoingLight,chrome,.72),metal);
    outgoingLight = mix(outgoingLight,color,.91*pMask);`);

const roadUniforms = beamGLSL + `
  uniform vec4 coastLamps[3];
  uniform vec4 coastOtherLamps[3];

  vec2 chassis(vec4 car, vec4 heading, vec3 point, float grain, float grit) {
    vec3 delta = point-car.xyz;
    vec2 forward = heading.xy;
    float side = abs(dot(delta.xz,vec2(forward.y,-forward.x)));
    float rear = -dot(delta.xz,forward);
    float grounded = car.w * (1.-smoothstep(.52,1.7,abs(delta.y)));
    vec2 corner = max(vec2(0.),vec2(side,abs(rear)) - vec2(.61,1.74));
    float contact = 1.-smoothstep(.015,.54,dot(corner,corner));
    float smear = smoothstep(1.97,2.48,rear)*(1.-smoothstep(2.6,5.15,rear));
    float red = 1.-smoothstep(.04,.39+.5*grain,abs(side-.54+.12*(grit-.5)));
    return vec2(contact,heading.z * smear*red*red)*grounded;
  }
`;

const asphalt = `
  {
    vec2 sun = normalize(coastSun.xz + .0001);
    vec2 ray = vRWP.xz-cameraPosition.xz;
    vec2 view = normalize(ray+.0001);
    float beam = max(0.,dot(view,sun));
    // Keep the brushed asphalt continuous across intersections. An irregular
    // highlight catches the low sun, fading out before it can shimmer far away.
    vec2 p = vRWP.xz;
    float grain = texture2D(coastGrain,p/92.).r;
    float grit = texture2D(coastGrain,p*vec2(.007,.04) + grain*.0024).r;
    float ribbons = texture2D(coastGrain,p*vec2(.001,.057) + grain*.0011).r;
    float fleck = smoothstep(.53,.86,grit*.41+ribbons*.59);
    float twilight = 1.-smoothstep(.30,.64,coastSun.y);
    float fade = (1.-smoothstep(9.,38.,rdist)) * (.12+.88*twilight);
    float light = smoothstep(.014,.21,outgoingLight.r);
    vec3 violet = vec3(.012,.005,.026) + outgoingLight*vec3(.94,.83,1.07);
    vec3 streak = vec3(.18,.011,.047) * fleck;
    streak += vec3(.9,.13,.038)*pow(beam,26.)*(.038+.55*fleck);
    streak += vec3(.85,.44,.13)*pow(beam,135.)*fleck;
    vec3 pavement = violet + streak*fade*(.45+.55*light);
    vec3 markings = outgoingLight * 1.42 + vec3(.25,.12,.05);
    vec3 road = mix(outgoingLight,mix(pavement,markings,paint),coastLight*(1.-.63*uWet));
    road += paint*diffuseColor.rgb*printLight.y*.16;
    // After dark: cool moonlight along the brushed grain, then the warm
    // pools under the nearest lamps and the reach of the headlamps.
    if (printLight.y+coastHeading.w > .02) {
      float dry = 1.-.72*uWet, worn = .55+.9*grit;
      road += printLight.y*dry*(vec3(.0038,.0058,.022)*worn + vec3(.0066,.0125,.040)*fleck*(1.-smoothstep(16.,58.,rdist)));
      float pool = 0.;
      for (int i=0;i<3;i++) {
        vec4 lamp = coastLamps[i];
        float away = distance(p,lamp.xz);
        pool += lamp.w*lampPool(away,grain)*(1.-smoothstep(9.,15.,abs(lamp.y-vRWP.y)));
      }
      road += coastHeading.w*pool*dry*(vec3(.30,.105,.030)*worn+paint*vec3(.34,.20,.09));
      road += headlamps(vRWP,grain)*dry*(vec3(.235,.150,.074)*worn+paint*vec3(.62,.50,.33));
    }

    vec2 body = chassis(coastCar,coastHeading,vRWP,grain,grit);
    if (coastOther.w > .0) body = max(body,chassis(coastOther,coastOtherHeading,vRWP,grain,grit));
    // Twin stop lights and lamp glints broken up by the wet aggregate.
    // Use the actual lamp positions, projected onto the pavement between
    // the eye and the light. No reflection camera or extra scene pass.
    if (uWet > .001) {
      // Anchor both sets of strokes to the road. Blend across the bend
      // so the highlights stay broad across the lane on either axis.
      float water = mix(texture2D(coastGrain,p*vec2(.006,.066)).r,
                        texture2D(coastGrain,p*vec2(.066,.006)).r,smoothstep(.43,.84,abs(view.x)));
      float bristle = smoothstep(.13,.83,water*.64+grit*.36);
      float shine = (.11+.78*bristle+.24*aPud)*uWet*(1.-smoothstep(28.,46.,rdist));
      vec3 glow = vec3(.93,.012,.042)*body.y;
      float pools = 0.;
      bool second = coastOtherHeading.w > .0 && distance(cameraPosition,coastOther.xyz) < distance(cameraPosition,coastCar.xyz);
      for (int i=0;i<3;i++) {
        vec4 lamp = second ? coastOtherLamps[i] : coastLamps[i];
        vec2 axis = lamp.xz-cameraPosition.xz;
        float t = dot(ray,axis) / max(dot(axis,axis),.01);
        float eye = max(.1,cameraPosition.y-vRWP.y);
        float center = clamp(eye / (eye+max(.1,lamp.y-vRWP.y)),.08,.94);
        vec2 perp = ray-t*axis;
        float d = dot(perp,perp);
        float reach = smoothstep(.05,center,t)*(1.-smoothstep(center,.97,t));
        float glint = 1.-smoothstep(.0,.28+grain,d);
        pools += reach*reach*(glint*glint+.15*(1.-smoothstep(0.,4.,d)))*lamp.w;
      }
      glow += vec3(.9,.27,.062)*coastHeading.w*pools;
      road += shine*(glow+vec3(.019,.018,.057)*(.33+an2+aPud));
    }
    outgoingLight = mix(road,road*vec3(.15,.11,.26),body.x);
  }`;

// The game's shader warmup finishes before the Coast materials are installed.
// Prepare both kinds of asphalt for rain now, including the direct and
// offscreen paths the game switches between at different resolutions.
function warmRoads({ renderer, camera, scene }, materials) {
  if (!scene.environment || !materials.size) return;
  const T = window.THREE;
  const roads = new T.Group();
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
  const previous = renderer.getRenderTarget();
  const geometry = new T.PlaneGeometry();
  const saved = [];
  try {
    for (const mat of materials.values()) {
      saved.push([mat, mat.envMap, mat.combine]);
      mat.combine = T.MixOperation;
      roads.add(new T.Mesh(geometry, mat));
    }
    for (const env of [scene.environment, null]) {
      for (const mat of materials.values()) mat.envMap = env;
      for (const output of [target, null]) {
        renderer.setRenderTarget(output);
        renderer.compile(roads, camera, scene);
      }
    }
  } finally {
    for (const [mat, map, combine] of saved) {
      mat.envMap = map;
      mat.combine = combine;
      mat.needsUpdate = true;
    }
    renderer.setRenderTarget(previous);
    target.dispose();
    geometry.dispose();
  }
}

// Find the nearest lights for each driver. Fade the last one as its
// neighbour takes its place so the streak doesn't switch on all at once.
function roadLights() {
  const { THREE, World } = window;
  const lamps = Array.from({length:3}, () => new THREE.Vector4(0,0,0,0));
  const distances = new Float32Array(4);
  const last = new THREE.Vector3(1e6,0,0);
  function update(pos) {
    if (last.distanceToSquared(pos) < .5) return;
    last.copy(pos);
    distances.fill(Infinity);
    for (const lamp of World.streetGlows) {
      const d = (lamp[0]-pos.x)**2 + (lamp[2]-pos.z)**2;
      if (d >= distances[3]) continue;
      let i = 3;
      while (i > 0 && d < distances[i-1]) {
        if (i < 3) lamps[i].copy(lamps[i-1]);
        distances[i] = distances[i-1];
        i--;
      }
      distances[i] = d;
      if (i < 3) lamps[i].set(lamp[0],lamp[1],lamp[2],0);
    }
    const edge = Math.min(70,Math.sqrt(distances[3]));
    for (let i=0; i<3; i++) {
      lamps[i].w = THREE.MathUtils.smoothstep(edge-Math.sqrt(distances[i]),0,10);
    }
  }
  return { lamps, update };
}

export function paintWorld(game, light, shared) {
  const { THREE, World, Atmos } = window;
  paintGlints(window.CarGlints);
  const car = new THREE.Vector4(), heading = new THREE.Vector4();
  const other = new THREE.Vector4(), otherHeading = new THREE.Vector4();
  const first = roadLights(), second = roadLights();
  const uniforms = Object.assign(shared, {
    ...light, coastBeam:{ value:0 }, coastCar:{ value:car }, coastHeading:{ value:heading }, coastLamps:{ value:first.lamps },
    coastOther:{ value:other }, coastOtherHeading:{ value:otherHeading }, coastOtherLamps:{ value:second.lamps }
  });
  const samples = new Map();
  for (const mat of new Set(World.roadMats)) {
    const key = mat.customProgramCacheKey();
    if (!key.startsWith('ground-asphalt-v2')) continue;
    // Junctions are mapped by position. Their edge comes from the cover map.
    const bare=/-(junction|nr)$/.test(key);
    // Lined roads run from u = 0 to 1 and are close to nine metres wide.
    const seam=spillGLSL.replace('EDGE',bare ? '(asphaltAt(vRWP.xz)-.5)*4.6' : 'min(vMapUv.x,1.-vMapUv.x)*9.').replace('PATCHES',bare ? '.66' : '.86');
    paintMaterial(mat,bare ? 'asphalt-open' : 'asphalt-edge',seam+asphalt,uniforms,cinderGLSL+roadUniforms);
    samples.set(key, mat);
  }
  warmRoads(game, samples);
  // Every car body in the game, those already built and those to come.
  const coats = window.CarCoats;
  coats.paint = mat => {
    const own = mat.customProgramCacheKey().startsWith('hqbody3');
    paintMaterial(mat,'body',own ? bodyPaint : guestPaint,light);
  };
  coats.made.splice(0).forEach(coats.paint);
  function update(vehicle, body, dir, lights) {
    // On the Steel Cage, the twist roads and the Moon a car's own heading is
    // measured along the road, not on the map: the painted headlamps and the
    // tail glow pointed off to one side of the car there.
    const { pos } = vehicle, h = vehicle.worldHeading ? vehicle.worldHeading() : vehicle.heading;
    body.set(pos.x,pos.y,pos.z,vehicle.form === 'orb' ? 0 : 1);
    const stop = Math.max(vehicle.brake,vehicle.handbrake);
    dir.set(Math.sin(h),Math.cos(h),Atmos.tailBase*.76 + stop,Atmos.lamps);
    if (Atmos.wet > .001 || Atmos.lamps > .02) lights.update(pos);
  }
  return function updateCar(player) {
    uniforms.coastBeam.value = Atmos.headlights || 0;
    update(player,car,heading,first);
    if (window.Split.P2) update(window.Split.P2,other,otherHeading,second);
    else other.w = otherHeading.w = 0;
  };
}

// Mirrored azimuth gives a continuous 360 degree wrap, even though the
// painting itself is a flat strip. Keep the game's moving sun and weather.
export function paintSky(dome, light) {
  const T = window.THREE;
  // Let opaque land, cars and buildings fill depth first. Shade the painted
  // sky only in the gaps, still before glass, weather and other translucency.
  const sky=dome.material;
  dome.renderOrder=.5;
  sky.vertexShader=sky.vertexShader.replace('gl_Position.w * 0.99999','gl_Position.w');
  const texture = new T.TextureLoader().load('coast/cirrus.webp');
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.MirroredRepeatWrapping;
  sky.uniforms.cirrus = { value: texture };
  sky.uniforms.printLight = light.printLight;
  sky.uniforms.coastGrain = light.coastGrain;
  sky.fragmentShader = 'uniform sampler2D cirrus; uniform sampler2D coastGrain; uniform vec3 printLight; uniform vec3 meteorA; uniform vec3 meteorB; uniform float meteorK; uniform float starReach;\n' + sky.fragmentShader.replace('gl_FragColor = vec4(c, 1.0);', `
    float sunset = 1. - smoothstep(.3,.55,sunDir.y);
    float clearSky = (1.-moon)*(1.-limb)*min(disc*2.5,1.);
    float az = atan(d.z,d.x) * .63661977;
    // Avoid the atan branch cut forcing a coarse mip on a vertical seam.
    vec2 coord = vec2(az+.47,h*1.67);
    vec2 gx = dFdx(coord), gy = dFdy(coord);
    gx.x -= 4.*round(gx.x/4.);
    gy.x -= 4.*round(gy.x/4.);
    vec3 clouds = textureGrad(cirrus,coord,gx,gy).rgb;
    // Overlap a second part of the painting over each fold of the wrap.
    float seam = 1.-smoothstep(.035,.24,abs(fract(coord.x+.5)-.5));
    if (seam > .0) {
      vec3 turn = textureGrad(cirrus,coord+vec2(.37,-.015),gx,gy).rgb;
      clouds = mix(clouds,turn,seam);
    }
    // Overhead the strip gives way to the same painting laid flat, so the
    // strokes carry on across the top of the sky instead of stopping at a ring.
    float over = smoothstep(.40,.70,h);
    if (over > .0) {
      vec2 lid = d.xz/(1.+h), px = dFdx(lid), py = dFdy(lid);
      vec3 high = textureGrad(cirrus,vec2(lid.x*.92+.31,.60+lid.y*.34),px*vec2(.92,.34),py*vec2(.92,.34)).rgb;
      clouds = mix(clouds,high*.86,over);
    }
    float brush = smoothstep(.035,.41,clouds.g);
    vec3 daytime = c + vec3(.63,.41,.32)*brush;
    vec3 evening = clouds * vec3(.92,1.16,1.31) + vec3(.25,.092,.021)*pow(s,14.);
    float skyFade = smoothstep(-.02,.055,h)*(1.-.45*smoothstep(.72,1.,h));
    c = mix(c,mix(daytime,evening,sunset),clearSky*skyFade);
    // Echo the same strokes at night and through overcast weather.
    // Keep the horizon, moon, stars and the upper atmosphere visible.
    float cloudCover = max(printLight.z,moon*.52)*(1.-limb)*skyFade;
    vec3 storm = mix(vec3(.32,.335,.59),vec3(.105,.125,.44),moon);
    c = c*(1.-cloudCover*(.23-.18*brush))+storm*cloudCover*brush*.36;
    // The Milky Way over the island on a clear night, in the same dry brush:
    // a pale band, rosy at its heart, with dark lanes torn through it.
    float dark = min(stars,1.)*(1.-printLight.z)*(1.-.5*limb)*smoothstep(.12,.85,starReach);
    if (dark > .01) {
      vec3 pole = normalize(vec3(.62,.38,-.69));
      float across = dot(d,pole), run = atan(dot(d,vec3(.744,0.,.668)),dot(d,cross(pole,vec3(.744,0.,.668))));
      // It is torn along its length by the angle round the pole, which jumps from
      // one end to the other behind the island. The two ends fade into each other
      // there, so that no line shows, and the slopes leave the jump out.
      vec2 slope = vec2(dFdx(run),dFdy(run)), slant = vec2(dFdx(across),dFdy(across));
      slope -= 6.2831853*round(slope/6.2831853);
      float join = smoothstep(1.9,3.1415927,abs(run)), other = run-sign(run)*6.2831853;
      vec2 fine = vec2(.021,.055), broad = vec2(.052,.11);
      vec2 dx = vec2(slope.x,slant.x), dy = vec2(slope.y,slant.y);
      float torn = textureGrad(coastGrain,vec2(run,across)*fine,dx*fine,dy*fine).r*.6
        +textureGrad(coastGrain,vec2(run,across)*broad+vec2(.3,0.),dx*broad,dy*broad).r*.4;
      if (join > 0.) {
        float ends = textureGrad(coastGrain,vec2(other,across)*fine,dx*fine,dy*fine).r*.6
          +textureGrad(coastGrain,vec2(other,across)*broad+vec2(.3,0.),dx*broad,dy*broad).r*.4;
        torn = mix(torn,ends,join*.5);
      }
      float band = exp(-pow(across/(.17+.16*(torn-.5)),2.)), core = exp(-pow(across/.075,2.))*(.5+.5*cos(run-.7));
      float lane = smoothstep(.40,.56,torn)*exp(-pow((across+.02)/.05,2.));
      float milk = band*(.35+1.1*smoothstep(.38,.66,torn))*(1.-.75*lane)*smoothstep(.02,.32,h);
      c += dark*milk*(vec3(.050,.066,.135)+core*vec3(.150,.062,.090));
      if (meteorK >= 0.) {
        vec3 ab = meteorB-meteorA; float q = dot(d-meteorA,ab)/dot(ab,ab);
        float off = length(d-meteorA-ab*q), tail = smoothstep(meteorK-.42,meteorK,q)*step(q,meteorK);
        c += dark*vec3(.95,1.,1.15)*tail*tail*smoothstep(.0008+.0022*tail,.0,off)*(1.-smoothstep(1.,1.5,meteorK));
      }
    }
    vec3 gold = mix(vec3(1.25,.48,.13),vec3(1.8,1.52,.69),smoothstep(-.10,.09,h-sunDir.y));
    float discSize = mix(.9994,.9941,sunset);
    float halo = smoothstep(discSize-.021,discSize,s);
    c += clearSky*sunset*halo*halo*vec3(.33,.065,.012);
    float wisp = smoothstep(.057,.28,clouds.g)*(1.-smoothstep(-.089,.014,h-sunDir.y));
    gold = mix(gold,vec3(1.6,.266,.052),wisp*sunset*.47);
    c = mix(c,gold,clearSky*smoothstep(discSize,discSize+.00033,s));
    gl_FragColor = vec4(c, 1.0);`);
  sky.needsUpdate = true;
}

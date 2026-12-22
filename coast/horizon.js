import { brush, lightGLSL } from './brush.js?v=11';

// Height of the distant coastline at 15° intervals, starting due east.
// Leave room under both the golden-hour sun and the later sunset.
const headlands = [
  [.56,.94,.44,.32,.66,.38,.71,.28,.04,.00,.22,.07,.39,.66,.55,.77,.38,.62,.51,.24,.47,.14,.58,.41],
  [.31,.42,.73,.38,.52,.26,.57,.15,.00,.00,.11,.00,.17,.42,.66,.53,.17,.44,.32,.21,.26,.01,.21,.42],
  [.14,.34,.16,.32,.04,.41,.24,.02,.00,.00,.00,.00,.13,.42,.27,.18,.20,.26,.18,.06,.12,.00,.07,.24]
];

function sample(keys, phase) {
  const p = (phase-Math.floor(phase))*keys.length;
  const i = Math.floor(p);
  const t = p-i, k = t*t*(3-2*t);
  return keys[i]*(1-k) + keys[(i+1)%keys.length]*k;
}

function coastline() {
  const T = window.THREE;
  const pos = [], near = [], facet = [], idx = [];
  const steps = 960;
  let seed = 67;
  function roughness(n) {
    return Array.from({length:n}, () => {
      seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    });
  }

  for (const [i,profile] of headlands.entries()) {
    const radius = 2180 - i*267;
    const bumps = roughness(54+i*11), cracks = roughness(159+i*7), tips = roughness(377);
    function height(u) {
      const peak = sample(profile,u);
      const contour = .24*sample(bumps,u) + .063*sample(cracks,u) + .017*sample(tips,u);
      return 2 + (264-i*45)*Math.max(0,peak + Math.min(peak*3,1)*contour);
    }
    for (let j = 0; j <= steps; ++j) {
      const u = j/steps, h = height(u);
      const slope = (height(u+.002)-height(u-.002))*.022;
      const start = near.length;
      // Inclined faces taper towards the water, with a second break of
      // slope below each summit. The angular seam shares the same samples.
      for (let k = 0; k < 3; k++) {
        const a = Math.PI*2*u + (2-k)*.028;
        const r = radius + (2-k)*35;
        const y = k === 0 ? -40 : k === 1 ? h*(.58+.18*sample(bumps,u+.08)) : h;
        pos.push(r*Math.cos(a),y,r*Math.sin(a));
        near.push(i*.5);
        facet.push(slope,k*.5);
        if (j && k) {
          const b = start+k;
          idx.push(b-4,b-1,b-3,b-3,b-1,b);
        }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('nearR',new T.Float32BufferAttribute(near,1));
  g.setAttribute('facet',new T.Float32BufferAttribute(facet,2));
  g.setIndex(idx);
  return g;
}

// Draw the banks in long shapes against the painted cirrus, with a lit
// shoulder, a cool belly and a thin peach edge instead of hard contours.
// The banks return to their full height on the flight path. Keep the
// instanced cloud supports under the high road in their original shapes.
function cloudBanks(mat, light) {
  if (!mat?.userData.cloud) return;
  brush(mat,'clouds',light,sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifndef USE_INSTANCING
        float low = 1.-smoothstep(55.,175.,cameraPosition.y);
        transformed.xz *= 1.+.24*low;
        transformed.x += position.y*.38*low;
        transformed.y *= 1.-.52*low;
      #endif`);
    sh.fragmentShader = lightGLSL + sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 wn = inverseTransformDirection(normal,viewMatrix);
      float face = dot(wn,coastSun);
      float side = .53*vCao.y + .24*vCao.x + .21*face + .13*wn.y;
      float edge = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      float rim = smoothstep(.64,.91,edge) * smoothstep(-.28,.31,face+.23);
      vec3 base = mix(vec3(.345,.066,.273),vec3(.30,.50,.865),printLight.x);
      vec3 mid = mix(vec3(.88,.206,.31),vec3(.745,.815,1.06),printLight.x);
      vec3 sun = mix(vec3(1.33,.58,.19),vec3(1.25,1.12,.89),printLight.x);
      vec3 tones = mix(base,mid,smoothstep(.21,.295,side));
      tones = mix(tones,sun,smoothstep(.55,.643,side));
      tones += sun*rim*.48;
      outgoingLight = mix(outgoingLight,tones,.76*coastLight*(1.-.77*printLight.z));
      #include <opaque_fragment>`);
  });
}

export function paintHorizon({ backdrop, cloudMat }, light) {
  cloudBanks(cloudMat,light);
  const old = backdrop.geometry;
  backdrop.geometry = coastline();
  old.dispose();
  // Reuse the existing backdrop draw, weather visibility, flight fade,
  // horizon colours and short camera range on smaller devices.
  brush(backdrop.material,'headlands',light, sh => {
    sh.vertexShader = 'attribute vec2 facet; varying vec2 vFace;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFace = facet;');
    sh.fragmentShader = lightGLSL + 'varying vec2 vFace;\n' +
      sh.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 shade = mix(vec3(.285,.061,.246),vec3(.035,.017,.128),vNear);
        vec3 haze = mix(vec3(.70,.21,.271),vec3(.255,.09,.265),vNear);
        vec3 blue = mix(vec3(.215,.374,.648),vec3(.03,.125,.30),vNear);
        shade = mix(shade,blue,printLight.x);
        haze = mix(haze,blue+vec3(.235,.184,.125),printLight.x);
        vec3 hill = mix(shade,haze,.86-.76*smoothstep(-15.,160.-vNear*80.,vH));
        hill = mix(hill,diffuseColor.rgb,.22);
        float faces = smoothstep(.018,.125,vFace.x);
        vec3 sunlit = mix(vec3(.15,.049,.032),vec3(.077,.127,.14),printLight.x);
        hill += sunlit * faces * smoothstep(.05,.9,vFace.y) * (.88-.35*vNear);
        outgoingLight = mix(hill,diffuseColor.rgb*.81,printLight.y);
        #include <opaque_fragment>`);
  });
}

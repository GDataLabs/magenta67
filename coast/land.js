import { brush, lightGLSL } from './brush.js?v=5';

// The ground has authored weights for grass, woodland, sand, rock and
// snow. Work with those masks so the same marks follow the hillsides.
function fields(sh) {
  sh.fragmentShader = lightGLSL + sh.fragmentShader
    .replace('2.0 * gd * detK','1.22 * gd * detK')
    .replace('#include <opaque_fragment>', `
      {
        float grass = clamp(vMatA.x+vMatA.y,0.,1.);
        vec2 p = vGWP.xz;
        float tone = texture2D(coastGrain,p*vec2(.000105,.000171)).r;
        float tufts = texture2D(coastGrain,p*vec2(.0022,.0074)+tone*.004).r;
        float sun = smoothstep(.36,.56,tone+.16*(tufts-.5));
        float fleck = smoothstep(.71,.79,tufts*.8+tone*.2);
        vec3 light = outgoingLight;
        vec3 day = light*mix(vec3(.54,.84,1.57),vec3(.94,1.,1.2),sun);
        day += vec3(.002,.013,.025)*(1.-sun)+vec3(.126,.111,.018)*fleck;
        float l = dot(vec3(.28,.6,.12),light);
        vec3 late = light*vec3(.85,.62,1.1) + vec3(.014,.006,.032);
        late += l * mix(vec3(.02,.19,.73),vec3(.56,.18,.42),sun);
        late += vec3(.122,.033,.025)*fleck;
        vec3 pasture = mix(late,day,printLight.x);
        float sunlit = max(l*.4,coastLight);
        outgoingLight = mix(light,pasture,grass * clamp(sunlit,0.,1.));
        outgoingLight += vec3(.036,.027,.052) * vMatA.w * coastLight;
      }
      #include <opaque_fragment>`);
}

// The tree crowns are rounded in the source art. Follow their normals
// for broad planes of colour, with broken sunlit tips at the boundary.
function leaves(sh) {
  sh.vertexShader = 'varying vec3 localLeaf;\n' + sh.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n localLeaf = position;');
  sh.fragmentShader = lightGLSL + 'varying vec3 localLeaf;\n' +
    sh.fragmentShader.replace('#include <opaque_fragment>', `
      {
        vec3 n = inverseTransformDirection(normal,viewMatrix);
        vec2 p = vec2(localLeaf.x+localLeaf.z,localLeaf.y+.24*localLeaf.z);
        float mark = texture2D(coastGrain,p*vec2(.011,.027)).r;
        float crown = smoothstep(.0,.034,diffuseColor.g-.9*diffuseColor.r);
        float plane = .61*dot(n,coastSun)+.39*n.y + .26*(mark-.5);
        float sun = smoothstep(.095,.225,plane);
        float tip = smoothstep(.59,.73,plane);
        vec3 dawn = vec3(.019,.009,.052) + diffuseColor.rgb*vec3(.43,.12,.83);
        vec3 noon = vec3(.004,.029,.039) + diffuseColor.rgb*vec3(.42,.41,.53);
        vec3 canopy = mix(dawn,noon,printLight.x);
        canopy += mix(vec3(.078,.023,.049),vec3(.019,.10,.027),printLight.x)*sun;
        canopy += mix(vec3(.22,.073,.025),vec3(.102,.132,.023),printLight.x)*tip;
        canopy += outgoingLight*(.55+.15*sun);
        outgoingLight = mix(outgoingLight,canopy,crown*coastLight);
      }
      #include <opaque_fragment>`);
}

export function paintLand(scene, props, light) {
  const terrain = new Set();
  scene.traverse(o => {
    if (o.geometry?.attributes?.aMatA && o.material?.customProgramCacheKey?.().startsWith('ground-terrain-v3')) {
      terrain.add(o.material);
    }
  });
  for (const mat of terrain) brush(mat,'meadow',light,fields);
  for (const kind of ['pine','oak','bush']) {
    for (const mat of new Set(props[kind].map(o => o.material))) brush(mat,'leaves',light,leaves);
  }
}

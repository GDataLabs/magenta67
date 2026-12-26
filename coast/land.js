import { brush, lightGLSL } from './brush.js?v=22';
import { beamGLSL } from './night.js?v=22';
import { deepGLSL } from './deep.js?v=22';
import { cinderGLSL } from './verge.js?v=22';

// The ground has authored weights for grass, woodland, sand, rock and
// snow. Work with those masks so the same marks follow the hillsides.
function fields(sh) {
  sh.fragmentShader = lightGLSL + beamGLSL + deepGLSL + cinderGLSL + sh.fragmentShader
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
        // Low sun rakes across the grass: gold and olive where it lands,
        // violet in the hollows, with apricot tips along the boundary.
        vec3 late = light*mix(vec3(.80,.60,1.12),vec3(1.12,.86,.52),sun) + vec3(.014,.006,.030);
        late += l * mix(vec3(.05,.10,.62),vec3(.98,.47,.06),sun);
        late += vec3(.215,.082,.018)*fleck*(.45+.55*sun);
        vec3 pasture = mix(late,day,printLight.x);
        float sunlit = max(l*.4,coastLight);
        outgoingLight = mix(light,pasture,grass * clamp(sunlit,0.,1.));
        outgoingLight += vec3(.036,.027,.052) * vMatA.w * coastLight;
        // Follow the terrain's mud weight down to the tidal flats. Higher
        // banks are dry ochre, with a broken band of wet silt at the water.
        if (vMatB.z>.48 && vGWP.y>-.6) {
          float soil=texture2D(coastGrain,p*.00115).r;
          float clod=texture2D(coastGrain,p*.0062).r;
          float chip=texture2D(coastGrain,p*.023).r;
          float soilMix=.47*soil+.37*clod+.16*chip;
          float wet=1.-smoothstep(.21,1.28,vGWP.y+.67*(soilMix-.5)-.27*printLight.z);
          float band=smoothstep(.34,.64,soilMix+.13*(tufts-.5));
          vec3 clay=mix(vec3(.12,.060,.034),vec3(.257,.142,.062),band);
          clay+=vec3(.096,.062,.029)*smoothstep(.71,.8,chip+.21*(soil-.5));
          vec3 lit=min(light/max(diffuseColor.rgb,vec3(.028)),vec3(1.45));
          clay*=lit*(1.-.58*wet-.14*printLight.z);
          vec3 sky=mix(vec3(.23,.067,.12),vec3(.080,.135,.21),printLight.x);
          clay+=sky*wet*coastLight*smoothstep(.56,.68,tufts+.26*(clod-.5));
          outgoingLight=mix(outgoingLight,clay,.79*smoothstep(.48,.93,vMatB.z)*smoothstep(-.6,.06,vGWP.y));
        }
        // Trodden dirt round the junctions, where the engine lays no verge.
        float beside = asphaltAt(p);
        if (beside > .02) {
          float clump = texture2D(coastGrain,p*.0061).r;
          float stone = texture2D(coastGrain,p*.031).r;
          float dirt = smoothstep(.10,.30,beside+.30*(clump-.5)+.10*(stone-.5));
          vec3 lit = light/max(diffuseColor.rgb,vec3(.04));
          vec3 dust = mix(vec3(.330,.235,.120),vec3(.105,.090,.105),cinder(p));
          outgoingLight = mix(outgoingLight,min(lit,vec3(1.2))*dust*(.78+.45*stone),.88*dirt);
        }
        // The volcano's flanks: ash in long slides, darker in the folds.
        float ash = cinder(p);
        if (ash > .01) {
          float slide = texture2D(coastGrain,vec2(atan(p.x+105.,p.y-1142.)*1.9,vGWP.y*.0034)).r;
          float fold = texture2D(coastGrain,vec2(atan(p.x+105.,p.y-1142.)*.55,vGWP.y*.0011)+.4).r;
          float ridge = smoothstep(.40,.60,.55*slide+.45*fold);
          vec3 cool = mix(vec3(.46,.38,.74),vec3(.56,.60,.86),printLight.x), warm = mix(vec3(1.55,1.02,.98),vec3(1.42,1.30,1.24),printLight.x);
          outgoingLight *= mix(vec3(1.),mix(cool,warm,ridge),ash*(1.-.8*smoothstep(.1,.3,beside)));
        }
        if (printLight.y > .02 || coastBeam > .02) {
          float dry = 1.-.6*printLight.z;
          vec3 moon = mix(vec3(.004,.007,.026),vec3(.013,.030,.058),sun)+vec3(.018,.036,.062)*fleck;
          outgoingLight += printLight.y*dry*moon*(.5+.5*grass);
          vec3 lamp = diffuseColor.rgb*vec3(.95,.72,.42)+vec3(.030,.018,.008);
          outgoingLight += headlamps(vGWP,tone)*dry*lamp*smoothstep(-9.,-2.,vGWP.y);
        }
        // The deep sea bed: violet hollows and dusky rose sand, combed by
        // the current, under a haze of the last light.
        float sunk = smoothstep(-3.,-9.,vGWP.y);
        if (sunk > 0.) {
          vec2 q = vec2(.83*p.x+.55*p.y,.83*p.y-.55*p.x);
          float dune = texture2D(coastGrain,q*vec2(.00035,.0011)).r;
          float comb = texture2D(coastGrain,q*vec2(.0024,.0125)+dune*.014).r;
          float spot = texture2D(coastGrain,p*vec2(.013,.017)).r;
          vec3 up = normalize(cross(dFdx(vGWP),dFdy(vGWP)));
          float slope = 1.-abs(up.y);
          float rise = smoothstep(.36,.62,dune+.08*(comb-.5)-.5*slope);
          vec3 low = mix(vec3(.060,.075,.275),vec3(.020,.185,.300),printLight.x);
          vec3 sand = mix(vec3(.330,.185,.390),vec3(.330,.520,.440),printLight.x);
          vec3 crest = mix(vec3(.700,.330,.340),vec3(.640,.760,.560),printLight.x);
          vec3 bed = mix(low,sand,rise);
          bed = mix(bed,crest,.38*smoothstep(.55,.70,comb)*rise);
          bed = mix(bed,low*.8,.30*smoothstep(.74,.80,spot));
          bed = mix(bed,vec3(.150,.085,.270),smoothstep(.12,.45,slope));
          bed *= .22+.72*coastLight+.05*printLight.y;
          vec3 pool = headlamps(vGWP,tone)*mix(vec3(.12,.26,.34),bed*2.2,.5);
          outgoingLight = mix(outgoingLight,bed+pool+min(light,vec3(.9))*vec3(.10,.17,.21),sunk);
        }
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

// The large live-oak groves arrive as triangle soup. The town alone can
// upload 23.7 MB when it comes into range. Index the repeated vertices
// once, preserving the exact normals and baked colours at every seam.
// Keep texture seams as well for the phone's other static scenery batches.
export function indexScenery(geometry, keepUV) {
  const T=window.THREE;
  const {position,normal,color,uv}=geometry.attributes;
  if (geometry.index || !normal || color?.itemSize!==3) return;
  const u=keepUV && uv?.array;
  const p=position.array, n=normal.array, c=color.array, count=position.count;
  const bits=new Uint32Array(p.buffer,p.byteOffset,p.length);
  const slots=new Uint32Array(2**Math.ceil(Math.log2(count*1.3)));
  const mask=slots.length-1;
  const index=new Uint32Array(count);
  let size=0;
  for (let i=0;i<count;i++) {
    const k=i*3;
    let slot=(Math.imul(bits[k],73856093)^Math.imul(bits[k+1],19349663)^Math.imul(bits[k+2],83492791))&mask;
    while (slots[slot]) {
      const other=slots[slot]-1, j=other*3;
      if (p[j]===p[k] && p[j+1]===p[k+1] && p[j+2]===p[k+2] &&
          n[j]===n[k] && n[j+1]===n[k+1] && n[j+2]===n[k+2] &&
          c[j]===c[k] && c[j+1]===c[k+1] && c[j+2]===c[k+2] &&
          (!u || (u[other*2]===u[i*2] && u[other*2+1]===u[i*2+1]))) break;
      slot=(slot+1)&mask;
    }
    if (!slots[slot]) {
      slots[slot]=i+1;
      index[i]=size++;
    } else index[i]=index[slots[slot]-1];
  }
  if (keepUV && size>count*.84) return;
  geometry.dispose();
  if (!u) geometry.deleteAttribute('uv');
  for (const key of u ? ['position','normal','color','uv'] : ['position','normal','color']) {
    const stride=key==='uv' ? 2 : 3;
    const src=geometry.attributes[key].array, packed=new Float32Array(size*stride);
    let next=0;
    for (let i=0; i<count; i++) {
      if (index[i]!==next) continue;
      const j=stride*next++, k=stride*i;
      packed[j]=src[k]; packed[j+1]=src[k+1];
      if (stride===3) packed[j+2]=src[k+2];
    }
    geometry.setAttribute(key,new T.BufferAttribute(packed,stride));
  }
  geometry.setIndex(new T.BufferAttribute(size<65535 ? new Uint16Array(index) : index,1));
}

export function paintLand(scene, props, light, shared) {
  for (const {hi,mesh,box} of window.Lod.list) {
    // These untextured trees never sample the placeholder UVs.
    if (box && !mesh.material.map && mesh.material.customProgramCacheKey?.().endsWith('/oakSee')) indexScenery(hi,false);
  }
  const terrain = new Set();
  scene.traverse(o => {
    if (o.geometry?.attributes?.aMatA && o.material?.customProgramCacheKey?.().startsWith('ground-terrain-v3')) {
      terrain.add(o.material);
    }
  });
  for (const mat of terrain) brush(mat,'meadow',shared,fields);
  for (const kind of ['pine','oak','bush']) {
    for (const mat of new Set(props[kind].map(o => o.material))) brush(mat,'leaves',light,leaves);
  }
}

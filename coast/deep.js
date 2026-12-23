import { assemble, color, oval } from './animal-models.js?v=15';
import { brush, lightGLSL } from './brush.js?v=15';

// Atlantis, painted. The engine places every coral, crystal and ribbon of
// kelp, moves the water and keeps the collisions. This file replaces the
// shapes and lets the coast's evening light down through the surface.

// Rounded cells with thick, soft walls. Two moving copies of it make the
// pools of light on the sand and the ripples overhead.
function net() {
  const T = window.THREE, side = 128, cells = [];
  let seed = 67;
  const next = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
  for (let y=0;y<4;y++) for (let x=0;x<4;x++) cells.push([(x+.15+.7*next())*side/4,(y+.15+.7*next())*side/4]);
  const bytes = new Uint8Array(side*side);
  for (let y=0;y<side;y++) for (let x=0;x<side;x++) {
    let a=1e9, b=1e9;
    for (const [px,py] of cells) {
      let dx=Math.abs(x-px), dy=Math.abs(y-py);
      dx=Math.min(dx,side-dx); dy=Math.min(dy,side-dy);
      const d=Math.hypot(dx,dy);
      if (d<a) { b=a; a=d; } else if (d<b) b=d;
    }
    bytes[y*side+x]=255*Math.max(0,1-(b-a)/17);
  }
  const tex = new T.DataTexture(bytes,side,side,T.RedFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

// Shared by the sea bed (land.js) and everything standing on it.
export const deepGLSL = `
  uniform sampler2D deepNet;
  uniform float deepTime;
  float dapple(vec2 p) {
    vec2 bend = vec2(sin(p.y*.21+deepTime*.6),cos(p.x*.19-deepTime*.5));
    float a = texture2D(deepNet,(p+1.7*bend)*.031+deepTime*vec2(.009,.006)).r;
    float b = texture2D(deepNet,(p.yx-1.3*bend)*.043+deepTime*vec2(-.008,.010)).r;
    float light = a*b;
    return .45*smoothstep(.20,.36,light)+.55*smoothstep(.40,.52,light);
  }
  vec3 deepSun() {
    vec3 c = mix(vec3(1.05,.50,.42),vec3(.62,1.02,.86),printLight.x);
    return mix(c,vec3(.14,.24,.52),printLight.y);
  }
`;

// What the open water looks like in each direction.
const hazeGLSL = `
  uniform vec3 deepFog;
  vec3 haze(vec3 d) {
    float day = printLight.x, night = printLight.y;
    float up = clamp(d.y,0.,1.);
    vec3 above = mix(vec3(.040,.265,.52),vec3(.04,.62,.74),day);
    vec3 below = mix(vec3(.030,.018,.150),vec3(.004,.075,.21),day);
    above = mix(above,vec3(.030,.045,.19),night);
    vec3 c = mix(deepFog,above,smoothstep(.03,.62,up));
    c = mix(c,below,smoothstep(.0,.30,-d.y));
    float side = max(0.,dot(normalize(d.xz+1e-4),normalize(coastSun.xz+1e-4)));
    float low = 1.-smoothstep(.30,.75,coastSun.y);
    float glow = pow(side,7.)*smoothstep(-.06,.22,d.y)*(1.-smoothstep(.30,.95,up));
    c += glow*low*(1.-night)*vec3(.40,.085,.185);
    c += pow(side,30.)*smoothstep(.0,.30,d.y)*low*(1.-night)*vec3(.50,.17,.05);
    return c;
  }
`;

const worldGLSL = 'vec3 seaP = cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;';

// Broad violet shade below, warm light from above, and moving pools of
// light over both. Each kind adds its own marks first.
const wetLight = `
  {
    ${worldGLSL}
    vec3 seaN = inverseTransformDirection(normal,viewMatrix);
    float grain = texture2D(coastGrain,(seaP.xz+seaP.y*vec2(.71,.43))*vec2(.0061,.0173)).r;
    float lift = smoothstep(-.08,.30,seaN.y*.8+.45*dot(seaN,coastSun)+.55*(grain-.5));
    vec3 hue = diffuseColor.rgb;
    float glow = 0.;
    MARKS
    vec3 shade = hue*mix(vec3(.34,.21,.86),vec3(.16,.42,.72),printLight.x)+vec3(.010,.008,.050);
    vec3 lit = hue*mix(vec3(1.05,.72,.92),vec3(.84,1.06,.98),printLight.x)+vec3(.025,.018,.045);
    vec3 painted = mix(shade,lit,lift)*(.30+.80*coastLight);
    painted += hue*deepSun()*dapple(seaP.xz+.45*seaP.y)*max(0.,.25+.75*seaN.y)*(.25+.85*coastLight);
    float rim = pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
    painted += rim*mix(vec3(.17,.10,.42),vec3(.03,.27,.36),printLight.x)*(.35+.65*smoothstep(-.4,.5,seaN.y));
    painted += hue*glow;
    vec3 near = min(outgoingLight,vec3(1.1));
    outgoingLight = mix(outgoingLight,painted+near*vec3(.16,.24,.28),smoothstep(-.5,-3.,seaP.y));
  }`;

const marks = {
  coral:`
    float speck = texture2D(coastGrain,vDeep.xy*vec2(.11,.17)+vDeep.z*.09).r;
    hue *= .86+.28*smoothstep(.52,.62,speck);
    glow = .22*smoothstep(1.05,1.5,vColor.r/max(.05,vTint));`,
  brain:`
    // Meandering ridges: contour lines of the smooth cell field.
    vec2 q = vDeep.xz*(1.+.5*vDeep.y)*.27+vec2(vTint*3.1);
    q += .035*vec2(sin(vDeep.z*9.),cos(vDeep.x*8.));
    float field = texture2D(deepNet,q).r+.6*texture2D(deepNet,q.yx*1.7+.3).r;
    float groove = abs(fract(field*3.2)-.5)*2.;
    hue = mix(hue*vec3(.62,.46,.82),hue*1.12,smoothstep(.18,.50,groove));`,
  anemone:`glow = .30+.85*smoothstep(.45,1.,vDeep.y);`,
  kelp:`
    float tall = vDeep.y;
    hue = mix(vec3(.022,.150,.200),vec3(.110,.385,.150),smoothstep(.05,.60,tall));
    hue = mix(hue,vec3(.62,.58,.10),.85*smoothstep(.62,1.05,tall+.4*(grain-.5)));
    hue *= vColor*1.25;
    // Light from behind shows through the blades.
    lift = max(lift*.8,smoothstep(.1,.8,tall)*(.45+.55*abs(seaN.y)));
    glow = (.16+.26*smoothstep(.4,1.,tall))*(1.-.7*printLight.y);`,
  rock:`
    float moss = smoothstep(.38,.60,seaN.y+.7*(grain-.5));
    float dots = smoothstep(.70,.75,texture2D(coastGrain,(seaP.xz+seaP.yy)*vec2(.031,.027)).r);
    hue = mix(vec3(.17,.125,.30),vec3(.49,.13,.27),moss);
    hue = mix(hue,vec3(.86,.62,.44),.75*dots*(1.-moss));`,
  stone:`
    float stain = smoothstep(.40,.66,texture2D(coastGrain,(seaP.xz+seaP.y*vec2(.6,.5))*.0021).r+.10*(grain-.5));
    float run = smoothstep(.55,.66,texture2D(coastGrain,vec2(seaP.x+seaP.z,seaP.y*.13)*vec2(.019,.07)).r);
    hue = mix(hue*vec3(1.,.90,.93),hue*vec3(.40,.70,.66),.50*stain);
    hue *= 1.-.13*run;
    lift = mix(lift,smoothstep(-.1,.32,seaN.y*.8+.45*dot(seaN,coastSun)),.75);`
};

// Glassy facets: a hot aqua core, violet turned away from the light and
// a pale edge. The engine still pulses the glow.
const crystal = `
  {
    ${worldGLSL}
    vec3 seaN = inverseTransformDirection(normal,viewMatrix);
    float facet = .5+.5*dot(seaN,normalize(vec3(.42,.36,-.62)+.6*coastSun));
    float streak = texture2D(coastGrain,vec2(dot(seaP.xz,vec2(.8,.6)),seaP.y*.31)*vec2(.09,.05)).r;
    float cut = facet+.20*(streak-.5);
    vec3 gem = mix(vec3(.080,.045,.46),vec3(.025,.39,.72),smoothstep(.22,.40,cut));
    gem = mix(gem,vec3(.16,.88,.86),smoothstep(.52,.66,cut));
    gem = mix(gem,vec3(.95,.99,.90),smoothstep(.83,.95,cut));
    float edge = pow(1.-abs(dot(normal,normalize(vViewPosition))),2.4);
    gem += edge*vec3(.62,.16,.50);
    outgoingLight = gem*(.55+.45*totalEmissiveRadiance.b/.9)+outgoingLight*.08;
  }`;

// ---- shapes ----------------------------------------------------------

// A tapered tube through some points, closed at the tip. The colour runs
// from `low` at the root to `high` at the tip and tints the instance.
function tube(points,radii,sides,low,high) {
  const T = window.THREE;
  const curve = points.length>2 ? new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))) : null;
  const n = radii.length, pos=[], nor=[], col=[], idx=[];
  const a=new T.Vector3(...points[0]), b=new T.Vector3(...points.at(-1));
  const dir=new T.Vector3(), u=new T.Vector3(), v=new T.Vector3(), p=new T.Vector3();
  for (let i=0;i<n;i++) {
    const t=i/(n-1);
    if (curve) { curve.getPoint(t,p); curve.getTangent(t,dir); }
    else { p.lerpVectors(a,b,t); dir.subVectors(b,a).normalize(); }
    u.set(0,0,1);
    if (Math.abs(dir.z)>.9) u.set(1,0,0);
    v.crossVectors(dir,u).normalize();
    u.crossVectors(v,dir);
    for (let k=0;k<sides;k++) {
      const c=Math.cos(2*Math.PI*k/sides), s=Math.sin(2*Math.PI*k/sides);
      const nx=u.x*c+v.x*s, ny=u.y*c+v.y*s, nz=u.z*c+v.z*s;
      pos.push(p.x+radii[i]*nx,p.y+radii[i]*ny,p.z+radii[i]*nz);
      const cap=i===n-1 ? 1.6 : 0;
      const l=Math.hypot(nx+cap*dir.x,ny+cap*dir.y,nz+cap*dir.z);
      nor.push((nx+cap*dir.x)/l,(ny+cap*dir.y)/l,(nz+cap*dir.z)/l);
      for (let j=0;j<3;j++) col.push(low[j]+(high[j]-low[j])*t);
      if (i) {
        const q=(i-1)*sides, r=(k+1)%sides;
        idx.push(q+k,q+r,q+sides+k, q+r,q+sides+r,q+sides+k);
      }
    }
  }
  for (let k=1;k<sides-1;k++) idx.push((n-1)*sides,(n-1)*sides+k,(n-1)*sides+k+1);
  const geo=new T.BufferGeometry();
  for (const [name,data] of [['position',pos],['normal',nor],['color',col]]) geo.setAttribute(name,new T.Float32BufferAttribute(data,3));
  return geo.setIndex(idx);
}

const root=[.42,.26,.72], middle=[.92,.80,1.], tip=[1.55,1.42,1.38];
const shadeAt = t => root.map((r,i)=>t<.5 ? r+(middle[i]-r)*2*t : middle[i]+(tip[i]-middle[i])*(2*t-1));

function branching(rand,flat) {
  const parts=[], levels=flat ? 4 : 3;
  function grow(p,yaw,lean,len,r,level) {
    const dx=Math.sin(lean)*Math.cos(yaw), dy=Math.cos(lean), dz=flat ? .10*Math.sin(yaw*3.) : Math.sin(lean)*Math.sin(yaw);
    const end=[p[0]+dx*len,p[1]+dy*len,p[2]+dz*len];
    const mid=[(p[0]+end[0])/2+dx*len*.13,(p[1]+end[1])/2-len*.05,(p[2]+end[2])/2+dz*len*.13];
    const last=level===levels, w=r*(last ? .72 : .78);
    parts.push(tube([p,mid,end],last ? [r,.9*w,1.06*w,.72*w] : [r,.88*r,w],flat ? 4 : 6,
      shadeAt((level-1)/levels),shadeAt(level/levels)));
    if (last) return;
    const forks=flat ? 2 : level===1 ? 4 : 3;
    for (let i=0;i<forks;i++) {
      if (flat) {
        const s=i*2-1;
        const sideways=Math.cos(yaw)*lean+s*(.27+.15*rand());
        grow(end,sideways<0 ? Math.PI : 0,Math.abs(sideways),len*(.78+.16*rand()),w,level+1);
      } else grow(end,yaw+(level===1 ? 0 : -.9)+i*(level===1 ? Math.PI/2 : .9)+.5*(rand()-.5),
        Math.min(1.05,lean*.45+.34+.28*rand()),len*(.70+.22*rand()),w,level+1);
    }
  }
  if (flat) for (const s of [-1,0,1]) grow([.07*s,-.12,0],s<0 ? Math.PI : 0,Math.abs(s)*.62+.05,.47,.062,1);
  else grow([0,-.12,0],0,.06,.50,.17,1);
  return assemble(parts);
}

// Fluted vases with a pale lip and a dark throat.
function sponge(rand) {
  const T=window.THREE, parts=[];
  for (let i=0;i<6;i++) {
    const a=i*2.4, far=i ? .30+.13*rand() : 0, h=(i ? .62 : 1.25)+.55*rand(), r=.13+.055*rand();
    const outline=[[.72,-.1],[.70,.2],[.92,.62],[1.13,.90],[1.22,1.],[1.05,1.03],[.86,.96],[.74,.66]]
      .map(([x,y])=>new T.Vector2(x*r,y*h));
    const geo=color(new T.LatheGeometry(outline,9),0xffffff), {position:p,color:c}=geo.attributes;
    for (let k=0;k<p.count;k++) {
      const j=k%outline.length, t=Math.max(0,p.getY(k)/h);
      const tone=j===4||j===5 ? tip : j>5 ? [.12,.05,.26] : shadeAt(.62*t);
      c.setXYZ(k,...tone);
      p.setX(k,p.getX(k)+Math.cos(a)*far*(1+.65*t*t));
      p.setZ(k,p.getZ(k)+Math.sin(a)*far*(1+.65*t*t));
    }
    geo.computeVertexNormals();
    parts.push(geo);
  }
  return assemble(parts);
}

function anemone(rand) {
  const parts=[color(new window.THREE.CylinderGeometry(.36,.27,.36,10,1).translate(0,.10,0),0x7550a0)];
  for (let i=0;i<20;i++) {
    const inner=i<7, a=i*2.39996, r=inner ? .12 : .29, h=(inner ? .92 : .70)+.2*rand(), out=inner ? .16 : .42;
    const c=Math.cos(a), s=Math.sin(a);
    parts.push(tube([[r*c,.24,r*s],[(r+.55*out)*c,.24+.5*h,(r+.55*out)*s],[(r+out)*c,.24+h*(inner ? 1 : .80),(r+out)*s]],
      [.056,.050,.040,.056,.030],4,[.38,.24,.62],[1.25,1.2,1.15]));
  }
  return assemble(parts);
}

function rock(rand) {
  const T=window.THREE, geo=new T.SphereGeometry(1,14,9), p=geo.attributes.position, v=new T.Vector3();
  const bumps=Array.from({length:9},()=>new T.Vector3(rand()-.5,rand()*.8-.3,rand()-.5).normalize());
  for (let i=0;i<p.count;i++) {
    v.fromBufferAttribute(p,i);
    let r=.80;
    for (const b of bumps) r=Math.max(r,.80+.30*Math.max(0,v.dot(b)-.72)/.28);
    p.setXYZ(i,v.x*r,v.y*r,v.z*r);
  }
  geo.computeVertexNormals();
  return geo;
}

// A stalk with floating blades, one unit tall. Heights are fractions of
// the plant, widths are metres, as in the engine's flat ribbon.
function kelp(rand) {
  const T=window.THREE, pos=[], nor=[], idx=[];
  const put=(x,y,z,n)=>{ pos.push(x,y,z); nor.push(...n); return pos.length/3-1; };
  const weave=t=>[.34*t*Math.sin(5.2*t),.30*t*Math.sin(4.1*t+1.)];
  const rows=10;
  for (let i=0;i<=rows;i++) {
    const t=i/rows, r=.062*(1-.7*t);
    for (let k=0;k<3;k++) {
      const a=k*Math.PI*2/3, q=put(r*Math.cos(a)+weave(t)[0],t*.97,r*Math.sin(a)+weave(t)[1],[Math.cos(a),.2,Math.sin(a)]);
      if (i) { const s=q-k+(k+1)%3; idx.push(q-3,s-3,q, s-3,s,q); }
    }
  }
  // Ribbons stream to one side in the current, each from a small float.
  const blades=19;
  for (let i=0;i<blades;i++) {
    const t=.07+.88*i/(blades-1), a=(i%2 ? 1 : -1)*(.25+.75*rand()), len=(1.0+1.15*Math.sin(Math.PI*t))*(.8+.4*rand());
    const c=Math.cos(a), s=Math.sin(a), rise=.030+.030*rand(), sag=.055+.045*rand(), wide=.0145+.006*rand();
    const [wx,wz]=weave(t), phase=6.28*rand();
    let before;
    for (let j=0;j<=6;j++) {
      const f=j/6, w=wide*Math.sin(Math.PI*Math.min(.985,.10+.93*f**.8));
      const y=t+rise*Math.sin(1.9*f)-sag*f*f+.011*Math.sin(7.*f+phase)*f;
      const curl=.17*Math.sin(5.5*f+phase)*f;
      const x=wx+len*f*c-curl*s, z=wz+len*f*s+curl*c, n=[-.35*c,.70,-.35*s];
      const row=[put(x-.09*s*f,y+w,z+.09*c*f,[n[0]-.4*s,n[1],n[2]+.4*c]),put(x,y,z,n),
        put(x+.05*s*f,y-w,z-.05*c*f,[n[0]+.4*s,n[1]-.4,n[2]-.4*c])];
      if (before) for (const k of [0,1]) idx.push(before[k],before[k+1],row[k],before[k+1],row[k+1],row[k]);
      before=row;
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
  return geo.setIndex(idx);
}

function gem() {
  const T=window.THREE;
  const rings=[[0,.70],[.16,.94],[.98,.80],[1.60,0]], pos=[];
  const at=(i,k)=>{
    const a=k*Math.PI/3+.2, wide=k%2 ? 1 : .82, y=rings[i][0]+(i===2 ? .13*Math.cos(a) : 0);
    return [Math.cos(a)*rings[i][1]*wide+(i===3 ? .17 : 0),y,Math.sin(a)*rings[i][1]*wide];
  };
  for (let i=0;i<3;i++) for (let k=0;k<6;k++) {
    const a=at(i,k), b=at(i,k+1), c=at(i+1,k), d=at(i+1,k+1);
    pos.push(...a,...c,...b);
    if (i<2) pos.push(...b,...c,...d);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.computeVertexNormals();
  return geo;
}

// ---- installation ----------------------------------------------------

export function paintDeep(game,{ SimpleShade },light,warm) {
  const T=window.THREE, { Atlantis:A, Atmos }=window;
  const deep={ deepNet:{ value:net() }, deepTime:{ value:0 } };
  if (!A?.caustMat || !A.kelpMat) return { uniforms:deep, update() {} };
  let seed=1967;
  const rand=()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32;
  const uniforms={ ...light, ...deep };

  function coat(material,kind,{ sway=0, body=wetLight.replace('MARKS',marks[kind]||'') }={}) {
    const full=SimpleShade.full(material);
    for (const mat of new Set([full,material,SimpleShade.simOf.get(full)])) {
      if (!mat) continue;
      brush(mat,'deep-'+kind,uniforms,sh=>{
        sh.vertexShader='varying vec3 vDeep; varying float vTint;\nuniform float deepTime;\n'+
          sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
          vDeep=position; vTint=1.;
          #ifdef USE_INSTANCING_COLOR
            vTint=instanceColor.r;
          #endif
          ${sway ? `
          float swing=deepTime*1.1+position.x*1.7;
          #ifdef USE_INSTANCING
            swing+=instanceMatrix[3].x*.31+instanceMatrix[3].z*.23;
          #endif
          float loose=${sway.toFixed(3)}*position.y*max(0.,position.y);
          transformed.xz+=loose*vec2(sin(swing),cos(swing*.83));` : ''}`);
        sh.fragmentShader='varying vec3 vDeep; varying float vTint;\n'+lightGLSL+deepGLSL+
          sh.fragmentShader.replace('#include <opaque_fragment>',body+'\n#include <opaque_fragment>');
      });
    }
  }

  const sets=[];
  A.g.traverse(o=>{ if (o.isInstancedMesh) sets.push(o); });
  const find=test=>sets.find(test);
  const kelpSet=find(o=>o.material===A.kelpMat);
  const at=sets.indexOf(kelpSet);
  // buildLife adds these five in order: kelp, branches, domes, anemones, rocks.
  const [branches,domes,flowers,rocks]=sets.slice(at+1,at+5);

  // Three kinds of coral from the one set of positions. The colliders and
  // the colours stay with their place.
  if (branches?.instanceColor) {
    const { count, parent }=branches;
    const skin=new T.MeshLambertMaterial({ vertexColors:true });
    coat(skin,'coral',{ sway:.022 });
    const kinds=[branching(rand,false),branching(rand,true),sponge(rand)];
    const m=new T.Matrix4(), c=new T.Color();
    const groups=kinds.map(()=>[]);
    for (let i=0;i<count;i++) groups[[0,1,0,2,1][i%5]].push(i);
    groups.forEach((list,k)=>{
      const mesh=new T.InstancedMesh(kinds[k],skin,list.length);
      list.forEach((i,j)=>{
        branches.getMatrixAt(i,m); mesh.setMatrixAt(j,m);
        branches.getColorAt(i,c); mesh.setColorAt(j,c);
      });
      mesh.computeBoundingSphere();
      parent.add(mesh);
      if (!k) warm.push(mesh);
    });
    parent.remove(branches);
    branches.dispose();
  }
  if (domes?.instanceColor) {
    domes.geometry=new T.SphereGeometry(.84,18,8,0,Math.PI*2,0,Math.PI*.56);
    domes.material=new T.MeshLambertMaterial();
    coat(domes.material,'brain');
    warm.push(domes);
  }
  if (flowers?.instanceColor) {
    flowers.geometry=anemone(rand);
    flowers.material=new T.MeshLambertMaterial({ vertexColors:true });
    coat(flowers.material,'anemone',{ sway:.16 });
    flowers.computeBoundingSphere();
    warm.push(flowers);
  }
  if (rocks) {
    rocks.geometry=rock(rand);
    rocks.material=new T.MeshLambertMaterial();
    coat(rocks.material,'rock');
    warm.push(rocks);
  }
  kelpSet.geometry=kelp(rand);
  coat(A.kelpMat,'kelp');
  warm.push(kelpSet);

  const prism=gem(), stones=new Set();
  for (const set of sets) {
    if (SimpleShade.full(set.material)!==A.crystalMat || set.geometry.type!=='BufferGeometry') continue;
    set.geometry=prism;
    set.computeBoundingSphere();
    warm.push(set);
  }
  coat(A.crystalMat,'crystal',{ body:crystal });
  A.g.traverse(o=>{
    const mat=o.isMesh && SimpleShade.full(o.material);
    if (mat && (mat===A.marble || mat===A.marbleD || mat===A.bronze ||
        (mat.isMeshLambertMaterial && !mat.onBeforeCompile.length && !mat.map && !mat.transparent))) {
      if (!stones.has(mat)) warm.push(o);
      stones.add(mat);
    }
  });
  for (const mat of stones) coat(mat,'stone');

  // ---- water ----
  const water={ ...uniforms, deepFog:{ value:new T.Color() } };
  const place='varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';

  const backdrop=new T.Mesh(new T.SphereGeometry(200,32,20),new T.ShaderMaterial({
    uniforms:water, side:T.BackSide, depthWrite:false, depthTest:false, fog:false, vertexShader:place,
    fragmentShader:lightGLSL+hazeGLSL+`varying vec3 vW;
      void main(){
        vec3 d=normalize(vW-cameraPosition);
        vec2 q=vec2(atan(d.z,d.x)*.159,d.y);
        float wash=texture2D(coastGrain,q*vec2(.031,.047)).r-.5;
        gl_FragColor=vec4(haze(normalize(d+vec3(0.,.16*wash,0.)))*(1.+.22*wash),1.);
      }` }));
  backdrop.renderOrder=-1000;
  backdrop.frustumCulled=false;
  backdrop.userData.dynamic=true;
  backdrop.visible=false;
  game.scene.add(backdrop);
  warm.push(backdrop);

  A.surface.material=new T.ShaderMaterial({
    uniforms:{ ...water, deepFar:{ value:200 } }, transparent:true, vertexShader:place,
    fragmentShader:lightGLSL+deepGLSL+hazeGLSL+`varying vec3 vW; uniform float deepFar;
      void main(){
        vec3 to=vW-cameraPosition, d=normalize(to);
        float dist=length(to.xz), day=printLight.x, night=printLight.y;
        vec2 p=vW.xz;
        vec2 bend=3.1*vec2(sin(p.y*.071+deepTime*.45),cos(p.x*.063-deepTime*.38));
        float swell=texture2D(coastGrain,(p+bend)*vec2(.0009,.0021)+deepTime*vec2(.0004,.0002)).r;
        float a=texture2D(deepNet,(p+bend)*vec2(.0105,.0165)+deepTime*vec2(.004,.002)).r;
        float b=texture2D(deepNet,(p.yx-bend)*vec2(.021,.013)-deepTime*vec2(.003,.004)).r;
        float ripple=a*.62+b*.38+.42*(swell-.5);
        float open=smoothstep(.12,.80,d.y);
        vec3 dark=mix(vec3(.030,.115,.40),vec3(.010,.32,.52),day);
        vec3 mid=mix(vec3(.060,.36,.60),vec3(.035,.60,.70),day);
        vec3 hot=mix(vec3(.98,.47,.44),vec3(.55,1.05,.92),day);
        dark=mix(dark,vec3(.014,.020,.105),night);
        mid=mix(mid,vec3(.035,.060,.24),night);
        hot=mix(hot,vec3(.15,.24,.58),night);
        vec3 c=mix(dark,mid,smoothstep(.32,.46,ripple));
        c=mix(c,hot,(.35+.65*open)*(.40*smoothstep(.52,.60,ripple)+.60*smoothstep(.68,.76,ripple)));
        // The sun through the surface, broken by the same ripples.
        vec3 s=normalize(vec3(coastSun.x*.72,max(.42,coastSun.y),coastSun.z*.72));
        float disc=max(0.,dot(d,s))+.055*(ripple-.45);
        c+=(1.-night)*mix(vec3(1.25,.52,.16),vec3(.85,.96,.70),day)*(.42*smoothstep(.86,.97,disc)+.75*smoothstep(.965,.985,disc));
        c=mix(c,haze(d),smoothstep(12.,deepFar,dist));
        gl_FragColor=vec4(c,1.);
      }` });
  warm.push(A.surface);

  A.caustMat.fragmentShader=lightGLSL+deepGLSL+`
    uniform float uK; uniform float fogNear; uniform float fogFar;
    varying vec2 vUv; varying float vY; varying float vDepth;
    void main(){
      float fade=1.-smoothstep(fogNear,fogFar*.8,vDepth);
      float shallow=mix(1.,.55,smoothstep(-5.,-40.,vY));
      gl_FragColor=vec4(deepSun()*dapple(vUv*22.)*shallow*uK*fade*.34*(.2+coastLight),1.);
    }`;
  Object.assign(A.caustMat.uniforms,uniforms);
  A.caustMat.needsUpdate=true;
  if (A.caust) warm.push(A.caust);

  // Light shafts with no visible sides.
  const shaft=new T.ShaderMaterial({
    uniforms:water, transparent:true, depthWrite:false, blending:T.AdditiveBlending, side:T.DoubleSide,
    vertexShader:`varying vec3 vW; varying vec3 vN; varying float vH;
      void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vH=uv.y; vN=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:lightGLSL+deepGLSL+`varying vec3 vW; varying vec3 vN; varying float vH;
      void main(){
        vec3 to=cameraPosition-vW;
        float face=abs(dot(normalize(vN.xz+1e-4),normalize(to.xz+1e-4)));
        float streak=texture2D(coastGrain,vec2(dot(vW.xz,vec2(.8,.6))*.021+deepTime*.0011,.5)).r;
        float a=pow(face,3.)*smoothstep(.02,.95,vH)*(.35+.9*smoothstep(.42,.62,streak));
        a*=smoothstep(3.,16.,length(to))*(1.-smoothstep(70.,190.,length(to)))*(1.-.85*printLight.y);
        gl_FragColor=vec4(deepSun()*a*.20,1.);
      }` });
  A.shaftMat=shaft;
  for (const m of A.shafts.children) m.material=shaft;
  warm.push(A.shafts.children[0]);

  // ---- fog, headlights ----
  const fog=new T.Color(), near=new T.Color(), far=new T.Color(), tone=new T.Color();
  const lamp=Atmos.heads?.map(h=>h.color.clone())||[], cool=new T.Color(.17,.33,.40);
  const original=A.light;
  A.light=function(g) {
    original.call(this,g);
    const L=g.env.L;
    if (!L || (this.k<=0 && !this.wasIn)) return;
    const day=light.printLight.value.x, night=Atmos.night;
    near.setHex(0x5a4fc0).lerp(tone.setHex(0x2bb5c9),day).lerp(tone.setHex(0x17205e),night);
    far.setHex(0x31248c).lerp(tone.setHex(0x125f9f),day).lerp(tone.setHex(0x0d0f3a),night);
    fog.copy(near).lerp(far,this.depth);
    const f=g.env.scene.fog;
    f.color.lerp(fog,this.k);
    if (this._bgc && this.k>.5) this._bgc.copy(f.color);
  };

  return {
    uniforms:deep,
    update(camera) {
      const k=A.k||0;
      backdrop.visible=k>.5;
      Atmos.heads?.forEach((h,i)=>h.color.copy(lamp[i]).lerp(cool,k));
      // The beam in the water is a soft wash here, not a white wall.
      const beam=window.HeadBeams;
      if (beam?.coneU && k>0) beam.coneU.uI.value=beam.beamI*1.1*(1-.80*k);
      if (k<=0) return;
      deep.deepTime.value=A.caustMat.uniforms.uT.value%6000;
      backdrop.position.copy(camera.position);
      const f=game.env.scene.fog;
      water.deepFog.value.copy(f.color);
      A.surface.material.uniforms.deepFar.value=Math.min(230,.85*f.far);
    }
  };
}

import { assemble, color, lock, oval } from './animal-models.js?v=15';
import { brush, lightGLSL } from './brush.js?v=15';

const ink=0x171739, foam=0xfff3cf, turquoise=0x2abab7, signs=[-1,1];

function paint(geo,swatch) {
  const T=window.THREE, c=new T.Color();
  const {position:p,normal:n,color:old}=geo.attributes;
  const rgb=new T.BufferAttribute(new Float32Array(p.count*3),3);
  for(let i=0; i<p.count; i++) {
    c.setHex(swatch(Math.abs(p.getX(i)),p.getY(i),p.getZ(i),n.getY(i),old?.getX(i)));
    rgb.setXYZ(i,c.r,c.g,c.b);
  }
  return geo.setAttribute('color',rgb);
}

function eyePair(parts,x,y,z,r) {
  for (const s of signs) {
    parts.push(oval([s*x,y,z],[.73*r,r,1.1*r],ink,0,8));
    parts.push(oval([s*(x+.52*r),y+.28*r,z+.43*r],[.25*r,.27*r,.25*r],foam,0,5));
  }
}

// Curve the individual shell plates around the dome above a gold rim.
function seaTurtle() {
  const T=window.THREE;
  const parts=[
    oval([0,0,0],[.777,.227,.914],0xffb341,0,16),
    oval([0,-.056,0],[.729,.208,.889],foam,0,12),
    oval([0,.053,0],[.746,.268,.887],0x135464,0,16),
    oval([0,0,.915],[.183,.129,.37],0x36b890),
    oval([0,.044,1.134],[.248,.208,.267],0x5ada9c),
    oval([0,-.047,1.17],[.211,.124,.245],0xfceda0)
  ];
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
    const x=i*(j ? .381 : .423), z=j*(i ? .39 : .457);
    const piece = new T.CylinderGeometry(.182,.211,.071,6).rotateY(Math.PI/6);
    const p=piece.attributes.position;
    for(let k=0;k<p.count;k++) {
      const px=x+p.getX(k), pz=z+p.getZ(k)*1.09;
      const h=.053+.268*Math.sqrt(Math.max(0,1-(px/.746)**2-(pz/.887)**2));
      p.setXYZ(k,px,h+p.getY(k)-.007,pz);
    }
    piece.computeVertexNormals();
    parts.push(color(piece,i===0 && j===0?0x54d69e:i*j?0x199283:0x21b6a1));
  }
  for(const s of signs) {
    parts.push(oval([0,0,0],[.536,.061,.184],0x21ab98)
      .rotateY(-s*.51).translate(s*.827,-.033,.422));
    parts.push(oval([0,0,0],[.271,.055,.149],0x20838c)
      .rotateY(s*.65).translate(s*.551,-.05,-.61));
  }
  eyePair(parts,.195,.094,1.25,.063);
  return assemble(parts);
}

// The reef rays hinge at the shoulder. In Atlantis one vertex shader rolls
// a wave from the shoulders out to the tips.
//
// Seen from above, x is the span (0 at the spine, 1 at the tip). The front
// edge sweeps back in one long curve, the rear edge is hollow.
const SPAN=3.35;
const front=s=>1.34-.42*s**1.3-1.92*s**2.7;
const rear=s=>-1.18+1.62*s-1.44*s*s;

function manta() {
  const T=window.THREE;
  const across=15, along=9, pos=[], idx=[];
  for (const side of [1,-1]) {
    const base=pos.length/3;
    for (let i=0;i<=across;i++) {
      const s=(i/across)**.9, a=front(s), b=rear(s);
      // The tips rest curled up and back.
      const lift=.10*s-.30*s*s+.62*s**4;
      for (let j=0;j<=along;j++) {
        const f=j/along;
        const thick=(.27*(1-s)**1.7+.055*(1-s**3))*Math.sin(Math.PI*f**.62)**.8;
        pos.push(SPAN*s,lift+(side>0 ? thick : -.62*thick),a+(b-a)*f);
        if (i && j) {
          const q=base+i*(along+1)+j, l=q-1, k=q-along-1, n=k-1;
          if (side>0) idx.push(n,l,k,k,l,q); else idx.push(n,k,l,k,q,l);
        }
      }
    }
  }
  const fin=new T.BufferGeometry();
  fin.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  fin.setIndex(idx);
  fin.computeVertexNormals();

  const back=0x2b3f9e, belly=0xf4f3e6;
  const parts=[];
  const hull=new T.SphereGeometry(1,16,12), p=hull.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    // A broad, blunt head tapering into the root of the tail.
    const w=.60*(1-.52*Math.max(0,-z)**1.5), h=(y>0 ? .345 : .235)*(1-.55*Math.max(0,-z));
    p.setXYZ(i,x*w,y*h,(z>0 ? 1.36 : 1.62)*Math.sign(z)*Math.abs(z)**.92+.05);
  }
  hull.computeVertexNormals();
  parts.push(paint(hull,(x,y,z,ny)=>ny<-.25 ? belly : back));
  // A whip of a tail and the small fin at its root.
  const tail=new T.CylinderGeometry(.016,.075,3.5,6,6).rotateX(-Math.PI/2).translate(0,.02,-3.15);
  const q=tail.attributes.position;
  for (let i=0;i<q.count;i++) q.setY(i,q.getY(i)+.035*(q.getZ(i)+1.4)**2*.5);
  parts.push(color(tail,ink));
  parts.push(lock([0,.12,-1.02],[0,.36,-1.62],.10,back,back,[0,.05,.03],.28));
  // The two lobes that roll forward from the corners of the mouth.
  for (const s of signs) {
    const lobe=new T.SphereGeometry(1,8,10), l=lobe.attributes.position;
    for (let i=0;i<l.count;i++) {
      const t=(1-l.getY(i))/2, w=.17*(1-.45*t)+.02;
      l.setXYZ(i,s*(.50+.10*Math.sin(Math.PI*t)-.17*t*t+l.getX(i)*.055),
        .02-.27*t*t+l.getZ(i)*w,1.06+1.02*t);
    }
    if (s>0) lobe.computeVertexNormals();
    else { lobe.setIndex([...lobe.index.array].reverse()); lobe.computeVertexNormals(); }
    parts.push(color(lobe,0x223283));
    parts.push(oval([s*.575,.075,1.02],[.065,.085,.10],ink,0,8));
    parts.push(oval([s*.622,.108,1.055],[.022,.026,.026],foam,0,5));
  }
  return [assemble(parts),paint(fin,(x,y,z,ny)=>ny<0 ? belly : back)];
}

function whale() {
  const parts=[];
  const hull=oval([0,0,0],[3.22,3.15,13],0x243d74,0,28);
  const p=hull.attributes.position;
  for(let i=0;i<p.count;i++) {
    const z=p.getZ(i), t=z/13;
    const scale=t<0 ? 1+.68*t : 1+.55*t;
    p.setXYZ(i,p.getX(i)*scale,p.getY(i)*scale,z);
  }
  hull.computeVertexNormals();
  paint(hull,(x,y,z,ny)=>ny<-.34 ? (ny<-.54?0xddf7f1:0x54bac8) : ny>.55?0x324a9b:0x202450);
  parts.push(hull);
  for(const s of signs) {
    parts.push(lock([s*2.62,-1.5,6],[s*7.1,-1.17,.65],1.06,0x252155,0x5584ce,[s*1.16,-.56,.02],.35));
    parts.push(lock([0,0,-11.8],[s*5,.02,-15.31],1.17,0x244484,0x71baca,[s*.57,.13,-.71],.18));
  }
  eyePair(parts,3.151,.149,9.33,.33);
  return assemble(parts);
}

function cetacean(geo,kind) {
  const pink=kind==='pink', orca=kind.startsWith('orca'), large=orca||kind==='relay';
  const parts=[paint(geo,(x,y,z,ny,value)=>{
    if (orca) return value>.14 && value<.65 ? 0x708ec7 : ny>.5 ? 0x29306a : ink;
    if (value>.72 && ny<-.19) return foam;
    if (ny>.37 || y>.32*(large?2.6:1)) return pink ? 0xd93886 : 0x254796;
    if (ny>-.03) return pink ? 0xff6b96 : 0x348bbe;
    return pink ? 0xff9a96 : 0x44c9ce;
  })];
  if(large)eyePair(parts,.514,-.032,2.788,.095);
  else eyePair(parts,.2,.003,.856,.046);
  return assemble(parts);
}

// Follow each animal's existing bend shader. The marks use its resting
// coordinates, before the tail beat is applied.
const seaLight = `
  {
    vec3 N = inverseTransformDirection(normal,viewMatrix);
    float sun = smoothstep(SUN,dot(N,coastSun));
    float rim = 1.-smoothstep(.05,.44,abs(dot(normal,normalize(vViewPosition))));
    vec3 base = diffuseColor.rgb*mix(vec3(.27,.35,.69),vec3(.92,.83,.73),sun);
    base += vec3(.012,.027,.053)+rim*vec3(.061,.22,.33)*smoothstep(.1,.5,N.y);
    outgoingLight = outgoingLight*.56+base*(.24+.63*coastLight);
  }`;

const markings = {
  manta:`
    float reach=abs(vFish.x)/3.35;
    float under=smoothstep(.05,-.30,vFishN.y);
    vec3 top=mix(vec3(.030,.040,.215),vec3(.060,.200,.520),smoothstep(.02,.75,reach));
    // Pale shoulder flashes, hooked back over the wing roots.
    float sweep=vFish.z-.66+.62*(abs(vFish.x)-.40)-.42*(abs(vFish.x)-.95)*(abs(vFish.x)-.95);
    float hook=(1.-smoothstep(.055,.15,abs(sweep)/(1.35-.72*min(1.7,abs(vFish.x)))))
      *smoothstep(.34,.50,abs(vFish.x))*(1.-smoothstep(1.15,1.75,abs(vFish.x)));
    top=mix(top,vec3(.22,.52,.80),.7*hook);
    vec2 cell=fract(vFish.xz*2.35+vec2(0.,.5*floor(vFish.x*2.35)))-.5;
    float spots=1.-smoothstep(.085,.125,length(cell));
    top=mix(top,vec3(.13,.62,.70),.8*spots*smoothstep(.20,.32,reach)*(1.-smoothstep(.72,.9,reach)));
    vec3 low=mix(vec3(.93,.90,.80),vec3(.48,.62,.78),smoothstep(.35,.95,reach));
    // Five gill slits on each side of the chest.
    float gill=abs(fract((vFish.z+.30*abs(vFish.x))*4.6)-.5);
    low=mix(low,vec3(.05,.045,.17),(1.-smoothstep(.09,.15,gill))*step(.17,abs(vFish.x))*step(abs(vFish.x),.43)
      *step(-.38,vFish.z)*step(vFish.z,.70));
    low=mix(low,vec3(.10,.12,.34),smoothstep(.80,.93,reach));
    if (vFish.z>-1.5 && vFish.z<1.2) diffuseColor.rgb=mix(top,low,under);
    else if (vFish.z<-1.5) diffuseColor.rgb=vec3(.022,.024,.10);`,

  fish:`
    float band=abs(vFish.z+.079-.14*vFish.y);
    vec3 body=diffuseColor.rgb*1.43;
    if (vFish.z<-.45 || vFish.y>.24) body=mix(body,vec3(.99,.39,.026),.64);
    if (band<.085 || abs(vFish.z+.284+.2*vFish.y)<.036) body=vec3(.97,.89,.65);
    if (abs(band-.09)<.017 || vFish.z<-.864) body=vec3(.024,.016,.12);
    vec2 eye=(vFish.zy-vec2(.30,.052))*vec2(1.,1.12);
    if (dot(eye,eye)<.0062) body=vec3(.016,.011,.052);
    if (length(eye-.023)<.019) body=vec3(1.);
    diffuseColor.rgb=body;`,
  orca:`
    vec2 patchUV=(vFish.zy-vec2(2.37,.218))*vec2(2.15,6.63);
    patchUV.y+=.31*patchUV.x;
    float patchInk=1.-smoothstep(.92,1.,length(patchUV));
    float hip = 1.-smoothstep(.58,1.2,abs(vFish.z+1.66));
    float belly = -.31+.61*hip+.05*vFish.z;
    float whiteMark = max(patchInk,(1.-smoothstep(belly-.015,belly+.015,vFish.y))
      *smoothstep(-2.7,-2.2,vFish.z)*(1.-smoothstep(.82,1.0,abs(vFish.x))));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.89,.71),whiteMark);`,
  dolphin:`
    float stripe=abs(vFish.y-.042-.11*sin(2.65*vFish.z)-vFish.z*.038);
    float taper = smoothstep(-1.1,-.56,vFish.z)*(1.-smoothstep(.33,.81,vFish.z));
    diffuseColor.rgb+=vec3(.126,.29,.33)*(1.-smoothstep(.016,.044,stripe+.045*(1.-taper)));`,
  whale:`
    float throat = vFish.y+.52-.021*vFish.z;
    float cuts = abs(fract((vFish.x*.77+.15*sin(vFish.z*.4))*1.61)-.5);
    vec3 cream = mix(vec3(.24,.54,.73),vec3(.73,.88,.84),smoothstep(.06,.12,cuts));
    float bib=(1.-smoothstep(-.11,.06,throat))*smoothstep(-7.,1.,vFish.z)
      *(1.-smoothstep(3.34,3.66,abs(vFish.x)));
    diffuseColor.rgb=mix(diffuseColor.rgb,cream,bib);
    float stripe = vFish.y-.66*sin(vFish.z*.28);
    if (abs(stripe-.35)<.16 && abs(vFish.z)<8.)
      diffuseColor.rgb+=vec3(.052,.24,.36)*(1.-smoothstep(3.,8.,abs(vFish.z)));`,
  sail:`
    if (vFish.y>.36) {
      float rib=fract(9.*atan(vFish.y,vFish.z-.59));
      diffuseColor.rgb+=vec3(.06,.22,.27)*smoothstep(.71,.82,rib);
    }`
};

export function paintMarine({SimpleShade},light,warm) {
  const {Atlantis:A,Pod,PodRace:E,ReefLife:reef,RideBreach} = window;
  if (!A?.fish) return;
  const seen=new Set();
  function wet(mesh,kind,stage=true) {
    if (!mesh) return;
    const full=SimpleShade.full(mesh.material);
    for(const mat of [full,mesh.material,SimpleShade.simOf.get(full)]) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      brush(mat,'marine-'+kind,light,shader=>{
        shader.vertexShader='varying vec3 vFish; varying vec3 vFishN;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vFish = position; vFishN = normal;')
          .replace('transformed.y += sin(uT * 1.6 + ip.x * 0.05) * 0.55 * abs(position.x);',`
            float span=abs(position.x)/4.05, beat=uT*1.45+ip.x*.05;
            transformed.y+=sin(beat-1.35*span+.22*position.z)*1.55*pow(span,1.45);
            transformed.x*=1.-.10*span*span*(1.+sin(beat-1.35*span));`);
        shader.fragmentShader=lightGLSL+'varying vec3 vFish; varying vec3 vFishN;\n'+shader.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+(markings[kind]||''))
          .replace('#include <opaque_fragment>',seaLight.replace('SUN',kind==='manta' ? '-.25,.55' : '.11,.22')+'\n#include <opaque_fragment>');
      });
    }
    if(stage) warm.push(mesh);
  }
  const T=window.THREE;
  A.fish.geometry=assemble([
    oval([0,0,0],[.16,.273,.52],foam,0,13),
    lock([0,.12,.14],[0,.403,-.221],.05,foam,foam,[0,.043,.088],2.8),
    ...signs.map(s=>lock([0,0,-.391],[0,s*.282,-.889],.053,foam,foam,[0,-s*.021,-.05],2.6))
  ]);
  wet(A.fish,'fish');
  // Scalloped bells, light pooling at the rim, and trailing ribbons in
  // phase with the original current. All 28 still use one draw.
  const bell=new T.SphereGeometry(1,18,9,0,Math.PI*2,0,Math.PI*.55);
  const tentacles=[];
  for(let i=0;i<7;i++) {
    const a=2*Math.PI*i/7,h=2.06+.49*Math.cos(a*3);
    const strand=new T.CylinderGeometry(.073,.014,h,4,9,true);
    strand.translate(.52*Math.cos(a),.186-h*.5,.52*Math.sin(a));
    tentacles.push(strand);
  }
  A.jelly.geometry=assemble([bell,...tentacles]);
  brush(A.jelly.material,'jellies',{current:A.fishMat.userData.t},shader=>{
    shader.vertexShader='uniform float current; varying float glow;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float ph=current*1.61+float(gl_InstanceID);
        float tail=max(0.,.23-position.y);
        transformed.x+=sin(ph+3.1*position.y)*.125*tail;
        transformed.z+=cos(ph+2.3*position.y)*.073*tail;
        float wave = cos(6.*atan(position.x,position.z));
        transformed.y+=.083*wave*(1.-smoothstep(.02,.48,abs(position.y)));
        glow=.61+.26*wave+1.2*(1.-smoothstep(.0,.19,abs(position.y+.12)));
        glow+=.43*smoothstep(.68,1.,position.y);`);
    shader.fragmentShader='varying float glow;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb*=glow;');
  });
  warm.push(A.jelly);

  const [spine,wing]=manta();
  const other=wing.clone().scale(-1,1,1);
  other.setIndex([...other.index.array].reverse());
  const open=assemble([spine,wing,other]).scale(1.21,1,1.12);
  A.rays.geometry=open;
  A.rayMat.color.setHex(0xffffff);
  A.rayMat.vertexColors=true;
  wet(A.rays,'manta');
  if (E?.mantaMesh) E.mantaMesh.geometry=open;

  const cetaceans=new Map();
  function swim(mesh,kind) {
    if (!mesh) return;
    if (!cetaceans.has(mesh.geometry)) cetaceans.set(mesh.geometry,cetacean(mesh.geometry,kind));
    mesh.geometry=cetaceans.get(mesh.geometry);
    wet(mesh,kind==='grey'||kind==='pink'?'dolphin':'orca');
  }
  for(const [kind,mesh] of Object.entries(Pod?.meshes || {})) swim(mesh,kind);
  for(const mesh of A.orcaMeshes||[]) swim(mesh,'orca');
  swim(E?.orcaMesh,'orca');
  swim(E?.dolMesh,'relay');
  if(E?.sailMesh) {
    const sail=paint(E.sailMesh.geometry,(x,y,z,ny)=>y>1.55 ? 0xffbd48 : y>.47 ? 0x1db7bb : ny<-.35 ? foam : 0x194ea0);
    const parts=[sail];
    eyePair(parts,.203,.064,1.41,.075);
    E.sailMesh.geometry=assemble(parts);
    wet(E.sailMesh,'sail');
  }

  // These pieces share the world's general vertex-colour material.
  // Replace only their shapes. No scenery inherits the sea palette.
  const turtle=seaTurtle(), breach=whale();
  for(const {m} of reef?.turtles||[]) m.geometry=turtle;
  const whaleSkin=new T.MeshLambertMaterial({vertexColors:true});
  function dressWhale(m) {
    m.geometry=breach;
    m.material=whaleSkin;
    wet(m,'whale');
  }
  for(const {m} of reef?.whales||[]) dressWhale(m);
  if(RideBreach?.whale) dressWhale(RideBreach.whale);
  const raySkin=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  if(reef?.rays?.length) wet({material:raySkin},'manta',false);
  for(const {g,w1,w2} of reef?.rays||[]) {
    g.children[0].geometry=spine;
    w1.geometry=w2.geometry=wing;
    for(const m of [g.children[0],w1,w2]) m.material=raySkin;
    if(g===reef.rays[0].g) warm.push(w1);
  }
}

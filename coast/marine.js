import { assemble, color, lock, oval } from './animal-models.js?v=7';
import { brush, lightGLSL } from './brush.js?v=7';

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

// The reef rays hinge at the shoulder. In Atlantis the original vertex
// shader bends both fins using the distance to the spine instead.
function manta() {
  const T=window.THREE;
  const body=[
    oval([0,.035,.05],[.648,.239,1.524],0x244696,0,14),
    oval([0,-.024,.174],[.564,.188,1.377],0xe2ffef,0,12),
    color(new T.ConeGeometry(.089,3.46,7).rotateX(-Math.PI/2).translate(0,.001,-2.525),ink)
  ];
  for(const s of signs) {
    body.push(lock([s*.361,.001,.946],[s*.736,.138,1.775],.162,0x224187,turquoise,[s*.07,-.07,.069]));
  }
  eyePair(body,.402,.125,1.032,.092);
  const surface = new T.SphereGeometry(1,16,16);
  const p=surface.attributes.position,uv=surface.attributes.uv;
  for(let i=0;i<p.count;i++) {
    const u=uv.getY(i), a=uv.getX(i)*2*Math.PI;
    const span=(1-u)*(1.26-.5*u);
    p.setXYZ(i,2.79*u,.145*(1-u)*Math.sin(a),.16-.77*u+span*Math.cos(a));
  }
  surface.computeVertexNormals();
  paint(surface,(x,y,z,ny)=>ny>.4 ? 0xbeeee8 : x>2.2 ? ink : z>.52-.3*x ? turquoise : 0x203b91);
  const fin=[surface];
  for(let i=0;i<6;i++) {
    const x=.64+i*.256;
    fin.push(oval([x,.142*(1-x/2.79),.16-x*.276],[.079,.017,.053],0x8ef9db,0,6));
  }
  return [assemble(body),assemble(fin)];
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
    float sun = smoothstep(.11,.22,dot(N,coastSun));
    float rim = 1.-smoothstep(.05,.44,abs(dot(normal,normalize(vViewPosition))));
    vec3 base = diffuseColor.rgb*mix(vec3(.27,.35,.69),vec3(.92,.83,.73),sun);
    base += vec3(.012,.027,.053)+rim*vec3(.061,.22,.33)*smoothstep(.1,.5,N.y);
    outgoingLight = outgoingLight*.56+base*(.24+.63*coastLight);
  }`;

const markings = {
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
  function wet(mesh,kind) {
    if (!mesh) return;
    const full=SimpleShade.full(mesh.material);
    for(const mat of [full,mesh.material,SimpleShade.simOf.get(full)]) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      brush(mat,'marine-'+kind,light,shader=>{
        shader.vertexShader='varying vec3 vFish;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\n vFish = position;');
        shader.fragmentShader=lightGLSL+'varying vec3 vFish;\n'+shader.fragmentShader
          .replace('#include <color_fragment>','#include <color_fragment>\n'+(markings[kind]||''))
          .replace('#include <opaque_fragment>',seaLight+'\n#include <opaque_fragment>');
      });
    }
    warm.push(mesh);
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
  const open=assemble([spine,wing,wing.clone().scale(-1,1,1)]).scale(1.21,1,1.12);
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
  for(const {g,w1,w2} of reef?.rays||[]) {
    g.children[0].geometry=spine;
    w1.geometry=w2.geometry=wing;
  }
}

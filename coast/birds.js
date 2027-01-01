import { assemble, color, oval, lock } from './animal-models.js?v=24';

const ink=0x251936, white=0xfff5dd, gold=0xffa82e;

// A wing hinged at the origin. Its tapered primaries travel with the old
// flight animation, including the crows folding their wings on the verge.
function wing(span,shoulder,tip,sweep=0) {
  const T=window.THREE;
  const xyz=[],rgb=[];
  function panel(a,b,c,d,pigment) {
    const col=new T.Color(pigment);
    for(const [x,z] of [a,b,c,a,c,d]) {
      xyz.push(x*span,(Math.sin(x*Math.PI)*.075+sweep*x)*span,z*span);
      rgb.push(col.r,col.g,col.b);
    }
  }
  const front=[0,.17], back=[0,-.2], elbow=[.46,.19], end=[.46,-.19];
  panel(front,back,end,elbow,shoulder);
  panel(elbow,end,[.69,-.18],[.69,.12],shoulder);
  for (let i=0;i<5;i++) {
    const x=1.08-.046*i, z=.024-.068*i;
    const a=[.68,.124-.061*i], b=[.68,.05-.061*i];
    const m=[x-.12,z+.056], n=[x-.14,z-.023];
    panel(a,b,n,m,i===0 ? shoulder : tip);
    panel(m,n,[x-.055,z-.026],[x,z],tip);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  return geo;
}

// `far`: a third of the shapes' facets and no eyes, for a headset, which
// draws every gull on the island to each eye.
function gullBody(far) {
  const T=window.THREE;
  const parts=[
    oval([0,.018,0],[.129,.122,.369],white,0,far?5:8),
    oval([0,.089,.269],[.11,.109,.128],white,0,far?4:8),
    color(new T.ConeGeometry(.053,.19,far?3:6).rotateX(Math.PI/2).translate(0,.07,.445),gold),
    lock([0,.025,-.221],[0,.1,-.54],.136,0xc8c5e5,white,[0,0,0],.29)
  ];
  if(!far) for(const s of [-1,1]) parts.push(oval([s*.089,.11,.318],[.022,.023,.022],ink,0,6));
  return assemble(parts);
}

function crowBody(body) {
  const T=window.THREE;
  const p=body.attributes.position;
  const col=new T.Color();
  color(body,ink);
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i),z=p.getZ(i);
    col.setHex(z>.226 ? 0xe48c3d : y<.12 || z<-.14 ? ink : y<.178 ? 0x4d4079 : 0x28224d);
    body.attributes.color.setXYZ(i,col.r,col.g,col.b);
  }
  const parts=[body,oval([0,.216,.159],[.061,.065,.077],0x27204a,0,8)];
  for(const s of [-1,1]) {
    parts.push(oval([s*.046,.224,.206],[.013,.016,.016],gold,0,6));
    parts.push(oval([s*.053,.225,.21],[.009,.01,.01],ink,0,6));
  }
  return assemble(parts);
}

function bats(bat) {
  const T=window.THREE;
  const points=[];
  for(const s of [-1,1]) {
    const a=[s*.28,.039,.07];
    const edge=[[0,0,.16],[s*.28,.038,.145],[s*.66,.066,-.096],[s*.48,0,-.09],[s*.379,0,-.216],
      [s*.25,.012,-.117],[s*.151,0,-.229],[0,0,-.12],[0,0,.16]];
    for(let i=1;i<edge.length;i++) points.push(...a,...edge[i-1],...edge[i]);
  }
  const web=new T.BufferGeometry();
  web.setAttribute('position',new T.Float32BufferAttribute(points,3));
  web.computeVertexNormals();
  color(web,0x6b357b);
  for(let i=0;i<points.length/3;i+=3) web.attributes.color.setXYZ(i,.022,.009,.049);
  const parts=[web,oval([0,0,0],[.092,.084,.165],ink,0,7)];
  for(const s of [-1,1]) {
    parts.push(color(new T.ConeGeometry(.04,.12,5).translate(s*.047,.09,.067),ink));
    parts.push(oval([s*.04,.021,.134],[.013,.019,.017],gold,0,5));
  }
  bat.geometry=assemble(parts);
  bat.material.color.setHex(0xffffff);
  bat.material.vertexColors=true;
  bat.material.needsUpdate=true;
}

function wader(pelican) {
  const T=window.THREE, s=pelican?1.4:1;
  const parts=[
    oval([0,0,0],[.43,.158,.167],pelican ? 0x9f7661 : white,0,10),
    oval([-.037,-.052,0],[.36,.129,.154],0xf0d9c9),
    lock([-.22,0,0],[-.62,-.02,0],.113,ink,0x575581),
    oval([.274,.083,0],[.268,.082,.088],white,.43),
    oval([.493,.196,0],[.142,.111,.112],white),
    color(new T.ConeGeometry(pelican ? .062 : .024,pelican ? .638 : .413,6)
      .rotateZ(-Math.PI/2).translate(pelican ? .86 : .766,.166,0),gold)
  ];
  if(pelican) parts.push(oval([.796,.096,0],[.291,.087,.068],0xe97238,.23));
  for (const side of [-1,1]) {
    parts.push(oval([.542,.212,.095*side],[.026,.03,.025],ink,0,7));
    if (!pelican) parts.push(lock([-.26,-.03,.057*side],[-.865,-.116,.06*side],.019,ink,0x574663));
  }
  return assemble(parts).scale(s,s,s);
}

export function paintBirds(game,warm) {
  const {THREE:T,Crows,Lowcountry,EvKit} = window;
  const {scene}=game;
  const feathers=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  feathers.name='Coast birds';
  // Usually deferred until the first driving tick.
  if (Crows && !Crows.ready) Crows.init(game);
  if (Crows?.body) {
    Crows.body.geometry=crowBody(Crows.body.geometry);
    Crows.wing.geometry=wing(.45,0x4c488d,0x241838);
    Crows.body.material=Crows.wing.material=feathers;
    warm.push(Crows.body);
  }
  const left=wing(1.12,0xf0efd9,0x262247,.34);
  const wings=assemble([left,left.clone().scale(-1,1,1)]);
  const body=gullBody();
  // These two batches are captured inside World.anim. Identify the exact
  // pair by their source shapes, paint, instance palette and wing count.
  let bodies,flight;
  scene.traverse(o=>{
    if(!o.isInstancedMesh || !o.instanceColor || o.material?.side!==T.DoubleSide) return;
    const hex=o.material.color?.getHex();
    if(hex===0xf4f4f0 && o.geometry.type==='ConeGeometry') bodies=o;
    if(hex===0xf8f8f6 && o.geometry.attributes.position.count===6) flight=o;
  });
  if (bodies && flight && bodies.count===flight.count) {
    const c=new T.Color();
    for(let i=0;i<bodies.count;i++) {
      bodies.getColorAt(i,c);
      // Hawks share this rig and bank over Sunset Canyon.
      if(c.r<.5) {
        bodies.setColorAt(i,c.setHex(0xb85840));
        flight.setColorAt(i,c.setHex(0xde8b55));
      }
    }
    flight.instanceColor.needsUpdate=bodies.instanceColor.needsUpdate=true;
    bodies.geometry=body;
    bodies.userData.far=gullBody(true);
    bodies.userData.full=body;
    game.gulls=bodies;
    flight.geometry=wings;
    bodies.material=flight.material=feathers;
    warm.push(bodies);
  }
  const pier=Object.values(EvKit?.defs || {}).find(e=>e.id==='pier')?.gulls;
  if (pier) {
    pier.geometry=assemble([body,wings]);
    pier.material=feathers;
  }
  const flocks=new Map();
  for(const bird of Lowcountry?.birds||[]) {
    const pelican=bird.kind==='pelican';
    if (!flocks.has(bird.kind)) {
      const plume=wing(pelican?1.62:1.09,pelican?0x9e7668:white,0x312649);
      plume.rotateY(-Math.PI/2).scale(-1,1,1);
      flocks.set(bird.kind,{plume,body:wader(pelican)});
    }
    const shapes=flocks.get(bird.kind);
    bird.g.children[0].geometry=shapes.body;
    bird.w1.geometry=bird.w2.geometry=shapes.plume;
  }
  const cave=window.Cave || window.__dbg.Cave;
  if (cave?.batMesh) {
    bats(cave.batMesh);
    warm.push(cave.batMesh);
  }
}

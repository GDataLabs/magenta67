// Add details to a moving bone, never a second scene object per animal.
// All the geometry is made at setup. The game's instanced poses still
// handle galloping, grazing, head turns, swimming and the sheep event.
const plum = 0x261939, cream = 0xffefcc;
const signs = [-1,1];

export function color(geometry,hex) {
  const T = window.THREE;
  const n = geometry.attributes.position.count;
  const col = new T.Color(hex);
  const attr = new T.BufferAttribute(new Float32Array(3*n),3);
  for (let i=0; i<n; i++) attr.setXYZ(i,col.r,col.g,col.b);
  return geometry.setAttribute('color',attr);
}

export function oval(at,radii,ink,angle=0,n=10) {
  const T = window.THREE;
  const shape = new T.SphereGeometry(1,n,Math.ceil(n*.6));
  return color(shape.scale(...radii).rotateZ(angle).translate(...at),ink);
}

// Draw the iris on a domed surface. Tilt the pair slightly toward the nose
// so both the frontal and profile views catch the light.
function eyes(parts,at,r,iris,angle=.52,width=1.14) {
  const T = window.THREE;
  for (const side of signs) {
    const shape = new T.SphereGeometry(1,14,10);
    const p = shape.attributes.position;
    const uv = new T.BufferAttribute(new Float32Array(3*p.count),3);
    for (let i=0; i<p.count; i++) {
      uv.setXYZ(i,(128+256*iris+116*p.getZ(i))/1024,(896-115*p.getY(i))/1024,0);
    }
    shape.setAttribute('coastPrint',uv);
    shape.scale(.73*r,r,width*r).rotateY(-side*angle);
    shape.translate(side*at[0],at[1],at[2]);
    parts.push(color(shape,plum));
  }
}

// A tapered lock of hair, with a curved ridge and a lighter edge.
export function lock(from,to,width,ink,gloss,bend=[0,0,0],depth=.62) {
  const T = window.THREE;
  const d = new T.Vector3(...to).sub(new T.Vector3(...from));
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0,-1,0),d.clone().normalize());
  const geo = color(new T.SphereGeometry(1,7,6),ink);
  const {position:p,color:c} = geo.attributes;
  const v = new T.Vector3(), highlight = new T.Color(gloss);
  for (let i=0; i<p.count; i++) {
    const t = (1-p.getY(i))*.5, w = width*(1.45-1.24*t), u = 4*t*(1-t);
    v.set(p.getX(i)*w,0,p.getZ(i)*depth*w).applyQuaternion(q);
    if (Math.abs(p.getX(i))>.65 && t<.85) c.setXYZ(i,highlight.r,highlight.g,highlight.b);
    p.setXYZ(i,from[0]+t*d.x+v.x+u*bend[0],from[1]+t*d.y+v.y+u*bend[1],from[2]+t*d.z+v.z+u*bend[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

export function assemble(pieces) {
  if (pieces.length === 1) return pieces[0];
  const T = window.THREE;
  let vertices = 0, indices = 0;
  for (const geo of pieces) {
    vertices += geo.attributes.position.count;
    indices += geo.index?.count ?? geo.attributes.position.count;
  }
  const model = new T.BufferGeometry();
  for (const name of ['position','normal','color','coastPrint']) {
    if (name==='coastPrint' && !pieces.some(g=>g.attributes.coastPrint)) continue;
    const a = new Float32Array(3*vertices);
    let offset = 0;
    for (const geo of pieces) {
      const source = geo.attributes[name];
      if (source) a.set(source.array,offset);
      offset += 3*geo.attributes.position.count;
    }
    model.setAttribute(name,new T.BufferAttribute(a,3));
  }
  const index = new (vertices>65535 ? Uint32Array : Uint16Array)(indices);
  let j=0, base=0;
  for (const geo of pieces) {
    const n = geo.attributes.position.count;
    if (geo.index) for (const k of geo.index.array) index[j++] = base+k;
    else for (let k=0; k<n; k++) index[j++] = base+k;
    base += n;
  }
  return model.setIndex(new T.BufferAttribute(index,1));
}

const eyeSizes = {
  horse:[.035,0,.52], deer:[.024,0,.56], bighorn:[.022,0,.5],
  polar:[.038,1,.91], possum:[.017,3,.64]
};

// The eye reflection in the headlights also reads these local points.
export function adjustFace(id,rig) {
  if (id==='polar') rig.eyes=signs.map(s=>[s*.142,.02,.211]);
  if (id==='possum') rig.eyes=signs.map(s=>[s*.047,-.045,.029]);
}

// The rig merges individual shapes without sharing vertices. A shape ends
// when none of the vertices seen so far occur in the remaining triangles.
function surfaces(geo) {
  const index=geo.index.array;
  const remaining = new Uint16Array(geo.attributes.position.count);
  for (const i of index) remaining[i]++;
  const pieces=[];
  let start=0, open=0;
  const used = new Uint8Array(remaining.length);
  for (let i=0; i<index.length; i++) {
    const k=index[i];
    if (!used[k]) { used[k]=1; open++; }
    if (!--remaining[k]) open--;
    if (!open && i%3===2) {
      pieces.push(index.subarray(start,i+1));
      start=i+1;
    }
  }
  return pieces;
}

// Keep the continuous head surface and the rack. Replace the small features
// together, so the old lids and ears cannot poke through the artwork.
export function faceSurface(geo,id,variant) {
  const pieces=surfaces(geo);
  const keep=[...pieces[0]];
  if (id==='bighorn') {
    for (const horn of pieces.slice(-2)) keep.push(...horn);
  }
  if (id==='deer' && variant==='buck') {
    for (const antler of pieces.slice(1)) {
      if (antler.some(k=>geo.attributes.position.getY(k)>.14)) keep.push(...antler);
    }
  }
  geo.setIndex(keep);
}

// Splay the toes from the heel in the same direction as their claws.
export function iguanaFoot(geo) {
  const T=window.THREE;
  const [shin,foot]=surfaces(geo);
  geo.setIndex([...shin,...foot]);
  const pieces=[geo];
  for (let i=-2;i<=2;i++) {
    const angle=.32*i, dx=Math.sin(angle), dz=Math.cos(angle);
    for (const [start,end,r,ink] of [[.032,.175,.017,0x138260],[.151,.207,.008,plum]]) {
      const t=(start+end)*.5;
      const spike=new T.ConeGeometry(r,end-start,5).rotateX(Math.PI/2+.065).rotateY(angle);
      spike.translate(t*dx,.025-.065*t,.29+t*dz);
      pieces.push(color(spike,ink));
    }
  }
  return assemble(pieces);
}

// One continuous, curved crest. The locks sweep back along the neck on
// both sides. Keep just the crest and its silhouette in the distant herd.
function mane(pieces,close) {
  const T = window.THREE;
  const crest = new T.SphereGeometry(1,12,10);
  crest.scale(.096,.425,.094).rotateX(.846).translate(0,.621,.151);
  pieces.push(color(crest,0x271936));
  if (!close) return;
  for (const s of signs) {
    for (let i=0; i<7; i++) {
      const f = i/6, y = .404+.467*f, z = -.119+.548*f;
      const len = .21+.078*Math.sin(f*2.72)+.038*(i%2);
      const fan = .17-.074*f;
      pieces.push(lock([0,y,z],[s*fan,y-len,z-.053-.034*(i%2)],.049,
        i%2 ? 0x281938 : 0x311c43,0x54315d,[s*(.078-.014*f),.032,-.082],2.21));
      if (i%2) pieces.push(lock([s*.029,y-.036,z-.011],[s*(fan+.006),y-len-.021,z+.005],
        .022,0x482650,0x8c4d75,[s*.067,.042,-.068],1.43));
    }
  }
}

export function details(id,part,rig,close) {
  const pieces = [];
  if (part === 'head' && rig?.eyes) {
    const [x,y,z] = rig.eyes[1];
    const [r,iris,angle] = eyeSizes[id];
    if (close) eyes(pieces,[x+.18*r,y,z+.09*r],r,iris,angle);
    else for (const s of signs) pieces.push(oval([s*x,y,z],[r,r,r],plum,0,6));
    if (id === 'horse') {
      // A forelock swept across the blaze and two alert, pointed ears.
      pieces.push(lock([-.03,.09,.028],[.054,-.11,.178],.052,plum,0x714367,[.012,.029,.036]));
      pieces.push(lock([.014,.08,.046],[.085,-.042,.121],.036,plum,0x583969,[.016,.026,.021]));
      pieces.push(oval([0,-.505,.298],[.077,.062,.072],0x75364a));
      pieces.push(oval([0,-.54,.29],[.062,.034,.061],0x4b273e));
      for(const s of signs) {
        pieces.push(lock([s*.043,.043,.01],[s*.088,.229,.046],.046,0x602738,0xc36142,[0,0,-.019]));
        if(close) {
          pieces.push(lock([s*.05,.069,.036],[s*.084,.207,.048],.026,0xec8769,0xffb47b,[0,0,-.012]));
          pieces.push(oval([s*.048,-.482,.347],[.017,.023,.013],plum,-s*.44));
          pieces.push(lock([s*.092,-.087,.092],[s*.099,-.118,.036],.009,plum,0x612439,[s*.012,.006,0]));
        }
      }
    }
    if (id === 'deer') {
      for (const s of signs) {
        pieces.push(lock([s*.034,.013,.006],[s*.186,.126,-.025],.05,0xb64f2d,0x69273c,[s*.009,.012,-.009],.52));
        if (close) pieces.push(lock([s*.049,.021,.029],[s*.174,.118,-.016],.038,0xffb197,0xffe4b0,[s*.009,.012,-.008],.37));
      }
      pieces.push(oval([0,-.197,.211],[.035,.033,.045],cream));
      pieces.push(oval([0,-.201,.239],[.031,.021,.023],plum));
      if (close) {
        pieces.push(lock([0,.043,.058],[-.018,.087,.015],.02,0xd3642a,0xfb9d46));
        for (const s of signs) {
          pieces.push(lock([s*.05,-.039,.087],[s*.055,-.057,.049],.006,plum,0x7b3139,[s*.009,.003,0]));
        }
      }
    }
    if (id === 'bighorn') {
      pieces.push(oval([0,-.212,.143],[.038,.033,.037],cream));
      for(const s of signs) {
        pieces.push(oval([s*.016,-.211,.173],[.009,.008,.008],plum));
        pieces.push(lock([s*.037,-.032,.01],[s*.146,.024,.053],.026,0xe09765,cream));
      }
    }
    if (id === 'polar') {
      pieces.push(oval([0,.001,.061],[.195,.181,.197],0xfff2d9,0,16));
      pieces.push(oval([0,-.101,.293],[.107,.091,.111],0xebe0db));
      for (const s of signs) {
        pieces.push(oval([s*.131,.144,.041],[.074,.078,.052],cream,-s*.3));
        if (close) {
          pieces.push(oval([s*.137,.151,.075],[.048,.048,.026],0x865675,-s*.3));
          pieces.push(lock([s*.156,-.014,.108],[s*.186,-.116,.024],.046,cream,0xddd2e7));
        }
        pieces.push(oval([s*.091,-.054,.128],[.105,.114,.12],cream));
        pieces.push(oval([s*.042,-.088,.327],[.076,.074,.083],0xffe9cb,0,12));
      }
      pieces.push(oval([0,-.059,.401],[.067,.044,.044],plum,0,12));
      if (close) pieces.push(oval([-.019,-.033,.432],[.019,.006,.006],0xb894af));
    }
    if (id === 'possum') {
      pieces.push(oval([0,-.016,.002],[.064,.055,.055],cream));
      for (const s of signs) {
        pieces.push(oval([s*.051,.017,.009],[.031,.042,.016],plum,-s*.45));
        pieces.push(oval([s*.035,-.041,.021],[.022,.035,.021],0x49274e,-s*.35));
        if (close) {
          pieces.push(oval([s*.056,.021,.021],[.018,.026,.008],0xff8e94,-s*.45));
          for (let i=0; i<3; i++) pieces.push(lock([s*.012,-.124+i*.011,.044],
            [s*(.088-.006*i),-.146+i*.022,.073],.0014,cream,cream,[s*.004,.006,.003]));
        }
      }
      pieces.push(oval([0,-.169,.032],[.02,.015,.016],0xff5883));
    }
  }
  if (part==='neck' && id==='possum') {
    pieces.push(oval([0,-.016,.018],[.081,.073,.107],0x84649a));
    for (const s of signs) {
      pieces.push(lock([s*.045,-.014,.063],[s*.084,-.073,-.028],.033,0xeedcda,cream));
    }
  }
  if (part==='neck' && id==='polar') {
    for (const s of signs) {
      pieces.push(lock([s*.159,.151,.15],[s*.214,-.194,.016],.105,cream,0xfff6dc,[s*.021,0,.055]));
    }
  }
  if (id==='polar' && (part==='legFL' || part==='legHL')) {
    const front=part==='legFL';
    pieces.push(oval([0,front ? -.312 : -.362,front ? .088 : .118],[.127,.072,.133],0xeee1de));
  }
  if (part === 'neck' && id === 'horse') mane(pieces,close);
  if (part === 'tail' && id === 'horse') {
    for (const i of close ? [-1,0,1] : [0]) {
      pieces.push(lock([.02*i,.02,0],[.056*i,-.92+.14*i,-.38+.095*i],.092,0x211533,0x563053,[.03*i,0,-.092],.95));
      if (i) pieces.push(lock([0,-.04,-.097],[.084*i,-.823-.073*i,-.331+.069*i],
        .038,0x482650,0x925175,[.087*i,0,-.074],1.4));
    }
  }
  if (part === 'neck' && id === 'bighorn') {
    for(const i of [-1,0,1]) pieces.push(lock([.07*i,.23,.29],[.11*i,-.12,.27],.064,0x7e3633,0xaf5236,[0,.02,.055]));
  }
  if(part === 'body' && id === 'seal') {
    eyes(pieces,[.119,.428,.796],.045,1,.82,1.02);
    for(const s of signs) {
      pieces.push(oval([.216*s,.172,.37],[.09,.106,.121],0x426794,-s*.75));
      pieces.push(oval([.045*s,.351,.902],[.053,.045,.041],0xffedd5));
      for (let j=0;j<3;j++) {
        const y=.34+j*.014;
        pieces.push(lock([s*.05,y,.938],[s*(.217-j*.01),y-.038+j*.021,.98],.003,cream,cream,[0,.012,.005]));
      }
    }
    pieces.push(oval([0,.385,.939],[.038,.024,.02],plum));
  }
  if(part==='legs' && id==='seal') {
    pieces.push(oval([.057,.015,-.021],[.119,.036,.081],0x2f446f,-.15));
  }
  if(part==='legs' && (id==='iguana' || id==='gator')) {
    pieces.push(oval([0,.124,-.061],[.105,.093,.151],id==='iguana' ? 0x2cbb5d : 0x21735a));
  }
  if (part === 'head' && id === 'iguana') {
    eyes(pieces,[.176,.172,.088],.042,2,.44,1.04);
    for (const s of signs) {
      pieces.push(oval([.168*s,.093,.006],[.021,.051,.051],0x075762));
      pieces.push(oval([.18*s,.093,.006],[.012,.036,.036],0xffd34a));
    }
    pieces.push(lock([0,.01,.114],[0,-.158,-.055],.058,0xed5c35,0xffad3d,[0,-.036,0],1.17));
  }
  if (part === 'head' && id === 'gator') {
    for (const s of signs) {
      pieces.push(oval([.109*s,.157,.095],[.062,.067,.097],0x0c675f));
      pieces.push(lock([s*.11,.211,.168],[s*.09,.204,-.036],.023,0x218d77,0x56d6a1,[0,.022,.012]));
      pieces.push(oval([s*.028,.104,.741],[.014,.01,.022],plum));
    }
    eyes(pieces,[.15,.187,.139],.043,2,.68,1.18);
  }
  if (part === 'body' && id === 'gator') {
    // Two ridges of keeled scutes that catch the sun even when swimming.
    for (let i=0;i<10;i++) for (const s of signs) {
      const z=-.88+i*.126, y=.423-.12*(z+.4)**2;
      pieces.push(lock([s*.095,y-.021,z+.047],[s*.093,y+.063,z-.075],.055,0x105760,0x67c283,[0,.022,.009],.85));
    }
  }
  return pieces;
}

export function flock() {
  // The event supplies its own matrices for each of the twelve sheep.
  // Keep the heads, bell and tufts in the same single instanced batch.
  const p = [oval([0,.95,0],[.608,.532,.837],cream,0,14)];
  for (let row=0;row<3;row++) {
    const a = (row-1)*.74;
    for(let i=0;i<9;i++) {
      const b=(i+.36*row)*Math.PI*2/9;
      const x=.42*Math.cos(a)*Math.cos(b), z=.62*Math.cos(a)*Math.sin(b);
      p.push(oval([x,.97+.44*Math.sin(a),z],[.237,.233,.269],row===0?0xe7ced4:0xffefd6,0,8));
    }
  }
  p.push(oval([0,1.373,0],[.392,.193,.568],0xfff1d9));
  p.push(oval([0,1.1,-.845],[.151,.132,.164],0xfff2db));
  p.push(oval([0,1.1,.772],[.286,.27,.173],0xc73765));
  p.push(oval([0,.894,.898],[.083,.089,.081],0xffb634));
  p.push(oval([0,1.227,.908],[.246,.277,.214],0x382449,0,14));
  p.push(oval([0,1.077,1.039],[.178,.139,.135],0x563356));
  for (const s of signs) {
    p.push(oval([.05*s,1.095,1.161],[.028,.016,.021],plum,s*.3));
    p.push(oval([.313*s,1.304,.895],[.201,.076,.074],plum,-s*.32));
    p.push(oval([.334*s,1.316,.931],[.135,.049,.045],0xf29283,-s*.32));
    for (const k of signs) {
      p.push(oval([s*.292,.326,.462*k],[.082,.338,.091],0x392542));
      p.push(oval([s*.292,.083,.462*k+.02],[.089,.097,.113],plum));
      p.push(oval([s*.292,.499,.462*k],[.15,.16,.175],0xf7dcd7));
    }
  }
  eyes(p,[.151,1.247,1.07],.063,0,1,1.02);
  for(let k=-1;k<=1;k++) {
    p.push(oval([.157*k,1.447-.04*k*k,.941],[.14,.128,.153],0xfff2da));
  }
  return assemble(p);
}

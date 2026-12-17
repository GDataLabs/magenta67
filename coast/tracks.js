// Ground the herds with one soft print under nearby animals. A single
// dynamic mesh follows the actual terrain triangles, even across a ridge.
// Read the final bone matrices so a turn or a jump cannot leave it behind.
const sizes = {
  horse:[.57,1.36,.09], deer:[.38,.91,.04], bighorn:[.41,.92,.04],
  polar:[.59,1.39,.07], possum:[.19,.4,0], seal:[.47,1.06,.04],
  iguana:[.57,1.31,-.45], gator:[.69,1.85,-.54], sheep:[.8,1.07,.02]
};

// Each entry gives the bone, slot and local point touching the ground.
// Reuse the lower leg transforms so the smaller marks lift with each foot.
function contacts(id,set,rig) {
  const feet=[];
  if (set.legFL) {
    const width={horse:.141,deer:.075,bighorn:.088,polar:.21,possum:.041}[id];
    rig.legs.forEach(({at,kn,hind},i)=>{
      feet.push([hind ? set.legHL : set.legFL,2,i%2,0,-at[1]-kn[0],width*.47,width]);
    });
  } else if (id==='iguana' || id==='gator') {
    for(let j=0;j<4;j++) feet.push([set.legs,4,j,0,.021,.373,.117]);
  } else if (id==='sheep') {
    for (const x of [-.292,.292]) for (const z of [-.462,.462]) feet.push([set.body,1,0,x,0,z,.158]);
  }
  return feet;
}

export function contactShadows(scene) {
  const { THREE:T, CRITTERS, Gators, SheepDog, __moon:{groundHeight} } = window;
  const herds=[];
  function add(id,set,rig) {
    herds.push([set.body,sizes[id],contacts(id,set,rig)]);
  }
  for (const sp of CRITTERS.species) {
    for (const parts of Object.values(sp.parts)) {
      add(sp.id,parts.sets[0],parts.G);
    }
  }
  if (Gators?.parts) add('gator',Gators.parts);
  if (SheepDog?.mesh) add('sheep',{body:SheepDog.mesh});
  const slices=10, capacity=herds.reduce((sum,[mesh,,feet])=>sum+mesh.instanceMatrix.count*(1+feet.length),0);
  const shape = [[0,0,1]];
  for (const radius of [.48,1]) {
    for(let k=0; k<slices; k++) {
      const a = Math.PI*2*k/slices;
      shape.push([Math.cos(a)*radius,Math.sin(a)*radius,radius===1 ? 0 : .71]);
    }
  }
  const geo = new T.BufferGeometry(), indices=[];
  const positions = new T.BufferAttribute(new Float32Array(shape.length*capacity*3),3);
  const colors = new T.BufferAttribute(new Float32Array(shape.length*capacity*4),4);
  for (let i=0; i<capacity; i++) {
    for (let k=0; k<slices; k++) {
      const a=i*shape.length, j=a+1+k, l=a+1+(k+1)%slices;
      indices.push(a,l,j,j,l,l+slices,j,l+slices,j+slices);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute('position',positions.setUsage(T.DynamicDrawUsage));
  geo.setAttribute('color',colors.setUsage(T.DynamicDrawUsage));
  const mat = new T.MeshBasicMaterial({
    transparent:true, depthWrite:false, vertexColors:true,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1
  });
  const shadows = new T.Mesh(geo,mat);
  shadows.visible = shadows.frustumCulled = false;
  shadows.name = 'Wildlife shadows';
  shadows.userData.dynamic = true;
  scene.add(shadows);
  let vertex=0;
  function mark(x,z,xx,xz,zx,zz,opacity) {
    for (const [u,v,falloff] of shape) {
      const px=x+u*xx+v*zx, pz=z+u*xz+v*zz;
      positions.setXYZ(vertex,px,groundHeight(px,pz)+.014,pz);
      colors.setXYZW(vertex,.016,.008,.043,opacity*falloff);
      vertex++;
    }
  }
  function update(camera) {
    vertex=0;
    const p=camera.position;
    for (const [body,[w,l,offset],feet] of herds) {
      if (!body.visible) continue;
      const a = body.instanceMatrix.array;
      for(let i=0; i<body.count*16; i+=16) {
        const x=a[i+12]+a[i+8]*offset, z=a[i+14]+a[i+10]*offset;
        const d2=(x-p.x)**2+(z-p.z)**2+(a[i+13]-p.y)**2;
        if (d2>=1600) continue;
        const h=groundHeight(x,z);
        if(h<-.04) continue;
        const lift=Math.abs(h-a[i+13]);
        const opacity=.61*Math.min(1,(1600-d2)/900)*Math.max(0,1-lift*.92);
        if (opacity<.02) continue;
        mark(x,z,w*a[i],w*a[i+2],l*a[i+8],l*a[i+10],opacity);
        if (d2>=576) continue;
        for (const [bone,per,slot,dx,dy,dz,r] of feet) {
          const b=bone.instanceMatrix.array, j=i*per+16*slot;
          const fx=b[j+12]+dx*b[j]+dy*b[j+4]+dz*b[j+8];
          const fy=b[j+13]+dx*b[j+1]+dy*b[j+5]+dz*b[j+9];
          const fz=b[j+14]+dx*b[j+2]+dy*b[j+6]+dz*b[j+10];
          const contact=1-Math.max(0,fy-groundHeight(fx,fz))/r;
          if (contact>0) mark(fx,fz,r*a[i],r*a[i+2],r*a[i+8],r*a[i+10],
            .84*contact*Math.min(1,(576-d2)/320));
        }
      }
    }
    shadows.visible = vertex>0;
    if (!vertex) return;
    for (const attr of [positions,colors]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,vertex*attr.itemSize);
      attr.needsUpdate=true;
    }
    geo.setDrawRange(0,vertex/shape.length*slices*9);
  }
  return { update, shadows };
}

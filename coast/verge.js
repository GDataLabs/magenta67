import { brush, lightGLSL } from './brush.js?v=22';

// Where the road meets the land. The engine lays one flat strip of dirt
// under each road, cut dead straight on both sides. Lay it again as a band
// that follows the ground, spills past the old edge and frays into the
// grass: a torn painted boundary with loose stones beyond it.
const OLD = 1.3; // How far the engine's strip shows beside the road.
const columns = [-.28,.25,.85,1.55,2.45]; // Metres out from the asphalt.

function relay(geometry) {
  const T = window.THREE, { groundHeight } = window.__moon;
  const from = geometry.attributes.position, order = geometry.index?.array;
  const total = order ? order.length : from.count, id = i => order ? order[i] : i;
  const at = i => [from.getX(i),from.getY(i),from.getZ(i)];
  const rows = new Map(), pos = [], verge = [], idx = [];

  function row(l,r) {
    const key = l[0].toFixed(2)+','+l[2].toFixed(2)+','+r[0].toFixed(2)+','+r[2].toFixed(2);
    let made = rows.get(key);
    if (made) { made.uses++; return made; }
    made = { base:pos.length/3, uses:1 };
    rows.set(key,made);
    for (const [edge,other] of [[l,r],[r,l]]) {
      const dx=edge[0]-other[0], dz=edge[2]-other[2], len=Math.hypot(dx,dz)||1;
      const road=groundHeight(edge[0]-dx/len*OLD,edge[2]-dz/len*OLD);
      for (const out of columns) {
        const x=edge[0]+dx/len*(out-OLD), z=edge[2]+dz/len*(out-OLD);
        const h=groundHeight(x,z);
        pos.push(x,(out<.6 ? Math.min(h,road) : h)+.035,z);
        verge.push(out,1);
      }
    }
    return made;
  }

  const n=columns.length;
  for (let i=0;i<total;i+=6) {
    const k=[0,1,2,3,4,5].map(j=>id(i+j)), p=k.map(at);
    const same=p[3][0]===p[1][0] && p[3][2]===p[1][2];
    const A=row(p[0],same ? p[1] : p[2]), B=row(same ? p[2] : p[1],same ? p[4] : p[5]);
    for (let side=0;side<2;side++) for (let c=0;c<n-1;c++) {
      const a=A.base+side*n+c, b=B.base+side*n+c;
      idx.push(a,b,a+1, a+1,b,b+1);
    }
  }
  // Every face up, whichever way its road was drawn.
  const p=i=>i*3;
  for (let i=0;i<idx.length;i+=3) {
    const [a,b,c]=[p(idx[i]),p(idx[i+1]),p(idx[i+2])];
    const up=(pos[b+2]-pos[a+2])*(pos[c]-pos[a])-(pos[b]-pos[a])*(pos[c+2]-pos[a+2]);
    if (up<0) [idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];
  }
  // A strip that stops at a junction thins out over its last stretch.
  for (const { base,uses } of rows.values()) if (uses<2) for (let i=0;i<2*n;i++) verge[(base+i)*2+1]=0;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('verge',new T.Float32BufferAttribute(verge,2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Coverage of the asphalt seen from above, a metre to a texel, blurred so
// that it doubles as a distance to the edge. Junctions have no other way
// to know where they stop.
export function roadCover({ scene },World) {
  const T=window.THREE, { groundHeight }=window.__moon;
  const mats=new Set(World.roadMats), bounds=new T.Box3(), meshes=[];
  scene.traverse(o=>{
    if (!o.isMesh || o.isInstancedMesh || !mats.has(o.material)) return;
    if (!o.material.customProgramCacheKey().startsWith('ground-asphalt-v2')) return;
    o.geometry.computeBoundingBox();
    meshes.push(o);
    bounds.union(o.geometry.boundingBox);
  });
  const x0=Math.floor(bounds.min.x)-8, z0=Math.floor(bounds.min.z)-8;
  const w=Math.min(4096,Math.ceil((bounds.max.x-x0+8)/4)*4), d=Math.min(4096,Math.ceil(bounds.max.z-z0+8));
  let map=new Uint8Array(w*d);
  for (const { geometry:g } of meshes) {
    const p=g.attributes.position.array, idx=g.index?.array, n=idx ? idx.length : p.length/3;
    for (let i=0;i<n;i+=3) {
      const a=(idx?idx[i]:i)*3, b=(idx?idx[i+1]:i+1)*3, c=(idx?idx[i+2]:i+2)*3;
      const ax=p[a]-x0, az=p[a+2]-z0, bx=p[b]-x0, bz=p[b+2]-z0, cx=p[c]-x0, cz=p[c+2]-z0;
      const area=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
      // Only roads that lie on the land: no bridges, sky roads or stretched seams.
      if (Math.abs(area)<1e-5 || p[a+1]>200 || p[a+1]>groundHeight(p[a],p[a+2])+2.5) continue;
      const j1=Math.min(d-1,Math.floor(Math.max(az,bz,cz))), k1=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
      for (let j=Math.max(0,Math.ceil(Math.min(az,bz,cz)));j<=j1;j++) for (let k=Math.max(0,Math.ceil(Math.min(ax,bx,cx)));k<=k1;k++) {
        const u=((bz-cz)*(k-cx)+(cx-bx)*(j-cz))/area, v=((cz-az)*(k-cx)+(ax-cx)*(j-cz))/area;
        if (u>=-.001 && v>=-.001 && u+v<=1.001) map[j*w+k]=255;
      }
    }
  }
  // Two passes of a five-texel box each way. Most of the island is empty.
  for (const step of [1,w,1,w]) {
    const next=new Uint8Array(map.length);
    for (let i=2*step;i<map.length-2*step;i++) {
      const sum=map[i-2*step]+map[i-step]+map[i]+map[i+step]+map[i+2*step];
      if (sum) next[i]=sum/5;
    }
    map=next;
  }
  const tex=new T.DataTexture(map,w,d,T.RedFormat);
  tex.unpackAlignment=1;
  tex.magFilter=tex.minFilter=T.LinearFilter;
  tex.needsUpdate=true;
  return { roadCover:{ value:tex }, roadFrame:{ value:new T.Vector4(x0-.5,z0-.5,1/w,1/d) } };
}

// Cinder Isle, where the ash settles and the cracks still glow.
export const cinderGLSL = `
  uniform sampler2D roadCover;
  uniform vec4 roadFrame;
  float asphaltAt(vec2 p) { return texture2D(roadCover,(p-roadFrame.xy)*roadFrame.zw).r; }
  float cinder(vec2 p) { return 1.-smoothstep(285.,345.,distance(p,vec2(-105.,1142.))); }
`;

// The strips for the whole island were one mesh, drawn in full from anywhere.
// Share its points between tiles, so that only those in view are drawn.
function tiles(mesh) {
  const T=window.THREE, g=mesh.geometry, p=g.attributes.position.array, order=g.index.array, lots=new Map(), side=340, made=[];
  for (let i=0;i<order.length;i+=3) {
    const a=order[i]*3, key=Math.floor(p[a]/side)+','+Math.floor(p[a+2]/side);
    let lot=lots.get(key);
    if (!lot) lots.set(key,lot=[]);
    lot.push(order[i],order[i+1],order[i+2]);
  }
  const box=new T.Box3(), v=new T.Vector3();
  for (const lot of lots.values()) {
    const part=new T.BufferGeometry();
    for (const name in g.attributes) part.setAttribute(name,g.attributes[name]);
    part.setIndex(lot);
    box.makeEmpty();
    for (const i of lot) box.expandByPoint(v.fromArray(p,i*3));
    part.boundingBox=box.clone();
    part.boundingSphere=box.getBoundingSphere(new T.Sphere());
    const tile=new T.Mesh(part,mesh.material);
    tile.renderOrder=mesh.renderOrder; tile.receiveShadow=mesh.receiveShadow;
    tile.matrixAutoUpdate=false; tile.matrix.copy(mesh.matrix);
    mesh.parent.add(tile);
    made.push(tile);
  }
  mesh.removeFromParent();
  return made;
}

export function paintVerges({ scene },World,light) {
  const mats=new Set(World.shoulderMats.filter(Boolean)), strips=[], all=[];
  scene.traverse(o=>{ if (o.isMesh && mats.has(o.material)) strips.push(o); });
  for (const mesh of strips) {
    const old=mesh.geometry;
    mesh.geometry=relay(old);
    old.dispose();
    mesh.renderOrder=-2; // Under the tyre marks and shadows drawn on the ground.
    all.push(...tiles(mesh));
  }
  for (const mat of mats) {
    mat.transparent=true;
    mat.depthWrite=false;
    const mud=mat===World.shoulderMats[1];
    brush(mat,mud?'silt-verge':'verge',light,sh=>{
      sh.vertexShader='attribute vec2 verge; varying vec2 vVerge;\n'+
        sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vVerge=verge;');
      sh.fragmentShader='varying vec2 vVerge;\n'+lightGLSL+cinderGLSL+sh.fragmentShader
        .replace('1.0 + 2.0 * fd','1.0 + 1.05 * fd')
        .replace('#include <opaque_fragment>',`
        {
          vec2 p=vFWP.xz;
          float broad=texture2D(coastGrain,p*.0013).r;
          float clump=texture2D(coastGrain,p*.0061).r;
          float stone=texture2D(coastGrain,p*.031).r;
          float reach=1.12+1.15*(broad-.5)+1.0*(clump-.5)+.34*(stone-.5);
          float d=vVerge.x;
          float body=1.-smoothstep(reach-.26,reach+.24,d);
          float loose=.75*smoothstep(.70,.77,stone)*(1.-smoothstep(reach+.1,reach+1.0,d));
          diffuseColor.a=max(body,loose)*smoothstep(.12,.62,vVerge.y+.55*(clump-.5))
            *(1.-smoothstep(2.05,2.42,d))
            // A strip that runs on across the mouth of another road stops at its asphalt.
            *(1.-smoothstep(.60,.80,asphaltAt(p)));
          outgoingLight*=mix(vec3(1.),vec3(.30,.32,.52),cinder(p));
          // Dust near the asphalt, earth where the grass takes over.
          outgoingLight*=mix(vec3(1.),vec3(.76,.80,.70),smoothstep(-.55,.10,d-reach));
          ${mud?`
          // Carry the wheel path's clay out onto the soft shoulder.
          float wash=1.-smoothstep(.20,1.44,d+.9*(broad-.5)+.77*(clump-.5));
          vec3 sunlit=min(outgoingLight/max(diffuseColor.rgb,vec3(.03)),vec3(1.4));
          vec3 silt=mix(vec3(.138,.073,.036),vec3(.207,.114,.049),smoothstep(.3,.7,clump));
          silt+=vec3(.12,.08,.04)*smoothstep(.68,.80,stone);
          outgoingLight=mix(outgoingLight,silt*sunlit*(1.-.34*printLight.z),wash);
          `:''}
        }
        #include <opaque_fragment>`);
    });
  }
  // A couple of metres of dirt can't be made out from 600 m away.
  let turn=0;
  return ({ position:c })=>{
    if (turn++%12) return;
    for (const tile of all) { const { center:o,radius }=tile.geometry.boundingSphere; tile.visible=Math.hypot(o.x-c.x,o.y-c.y,o.z-c.z)<radius+600; }
  };
}

// The other half of the seam: grit over the last hand's width of asphalt.
// Roads are close to nine metres wide, with u running from edge to edge.
export const spillGLSL = `
  {
    float edge=EDGE;
    vec2 p=vRWP.xz;
    float broad=texture2D(coastGrain,p*.0013).r;
    float clump=texture2D(coastGrain,p*.0073).r;
    float stone=texture2D(coastGrain,p*.031).r;
    float hot=cinder(p), near=1.-smoothstep(45.,130.,rdist);
    // Old repairs: broad washes, squared-off patches and tarred seams.
    float wash=texture2D(coastGrain,p*vec2(.00031,.00037)+.2).r;
    outgoingLight*=mix(.80,1.22,smoothstep(.36,.64,wash+.20*(clump-.5)));
    vec2 q=vec2(.86*p.x+.51*p.y,.86*p.y-.51*p.x)/vec2(5.5,8.5), id=floor(q), f=abs(fract(q)-.5);
    float pick=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453);
    vec2 size=vec2(.26,.31)+.15*fract(pick*vec2(7.3,13.1));
    vec2 reach2=size-f;
    float patchIn=smoothstep(.0,.012,min(reach2.x*1.,reach2.y))*step(PATCHES,pick);
    float rim=patchIn*(1.-smoothstep(.006,.022,min(reach2.x*.65,reach2.y)));
    outgoingLight*=1.-near*(.24*patchIn+.34*rim);
    // Cracks wander along the contours of slow noise.
    float field=texture2D(coastGrain,p*.00165+.5).r+.17*texture2D(coastGrain,p*.0068).r;
    float line=abs(fract(field*1.7+.05*texture2D(coastGrain,p*.017).r)-.5);
    float wide=fwidth(field*1.7);
    float crack=(1.-smoothstep(.002+.3*wide,.007+wide,line))*smoothstep(mix(.52,.42,hot),mix(.66,.56,hot),texture2D(coastGrain,p*.0031+.7).r)*near;
    outgoingLight*=1.-(.42+.35*hot)*crack;
    float ember=hot*crack*smoothstep(.46,.66,texture2D(coastGrain,p*.0042+.13).r);
    outgoingLight+=ember*vec3(.95,.17,.035)*(.55+.9*printLight.y);
    // Grit, or ash on the volcano, over the last hand's width.
    float reach=.12+.20*(clump-.5)+.20*(broad-.5)+.20*(stone-.5)+.34*hot*smoothstep(.45,.7,clump);
    float spill=1.-smoothstep(reach-.10,reach+.13+.12*hot,edge);
    spill=max(spill,.7*smoothstep(.72,.78,stone)*(1.-smoothstep(.1,.55,edge)));
    vec3 lit=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)/max(diffuseColor.rgb,vec3(.02));
    vec3 grit=mix(vec3(.474,.347,.188),vec3(.115,.098,.108),hot);
    outgoingLight=mix(outgoingLight,lit*grit*(.72+.5*stone),spill*(1.-.5*uWet));
  }`;

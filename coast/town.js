import { brush, lightGLSL } from './brush.js?v=22';

// The town, drawn from scratch. The scanned models had their grime and
// shadows baked in, and their windows and railings had melted. These have
// straight walls and flat paint, and take the light like everything else.
//
// All of it shares one material. Each face carries its size in metres and
// what it is made of, and the shader paints the boards, bricks or shingles.
// Every building keeps the footprint of the one it replaces, because the
// car still collides with the outline the engine worked out from that.

export const PLAIN=0, SIDING=1, BRICK=2, SHINGLE=3, STUCCO=4, GLASS=5, SEAM=6, LOG=7, STONE=8, GLOW=9, STRIPE=10, SLAB=11, STEEL=12, SHOP=13;

export const WHITE=0xfff3df, CREAM=0xf6dfae, TEAL=0x17a3a6, MAGENTA=0xd61f78, RED=0xd43a2f, INK=0x2c2347, STONEWARE=0xa79bb0,
  ORANGE=0xf0692e, NAVY=0x5b6079, SILVER=0xc3cbe4, WOOD=0xc2702c, PINE=0x1f7a5c, GOLD=0xffc24a, BODY=0xffffff;

export class Kit {
  constructor(fine) {
    this.fine=fine;
    this.pos=[]; this.nor=[]; this.col=[]; this.tile=[]; this.kind=[]; this.idx=[];
    this.m=new window.THREE.Matrix4(); this.stack=[]; this.n=0;
    this.a=new window.THREE.Vector3(); this.b=new window.THREE.Vector3(); this.c=new window.THREE.Vector3();
  }
  // Work in another frame: x to the right, y up, z out of the wall.
  at(x,y,z,yaw,draw) {
    const T=window.THREE, old=this.m;
    this.m=old.clone().multiply(new T.Matrix4().makeTranslation(x,y,z)).multiply(new T.Matrix4().makeRotationY(yaw));
    draw();
    this.m=old;
  }
  // Points run anticlockwise seen from outside. `size` is the face's width
  // and height, for the worn edges. Leave it out where the shape is not a
  // rectangle. `uv` gives metres along the face.
  face(points,color,kind=PLAIN,uv,size) {
    const { a,b,c }=this, k=this.pos.length/3, seed=(++this.n*.61803)%1;
    const P=points.map(p=>a.fromArray(p).applyMatrix4(this.m).toArray());
    a.fromArray(P[1]).sub(b.fromArray(P[0]));
    c.fromArray(P[P.length-1]).sub(b);
    a.cross(c).normalize();
    const paint=new window.THREE.Color(color), body=color===BODY?2:0;
    P.forEach((p,i)=>{
      this.pos.push(...p); this.nor.push(a.x,a.y,a.z); this.col.push(paint.r,paint.g,paint.b);
      const t=uv?uv[i]:[0,0];
      this.tile.push(t[0],t[1],size?size[0]:0,size?size[1]:0);
      this.kind.push(kind+(body?32:0),seed);
    });
    for (let i=2;i<P.length;i++) this.idx.push(k,k+i-1,k+i);
  }
  quad(p,q,r,s,color,kind) {
    const w=Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]), h=Math.hypot(s[0]-p[0],s[1]-p[1],s[2]-p[2]);
    const slant=((s[0]-p[0])*(q[0]-p[0])+(s[1]-p[1])*(q[1]-p[1])+(s[2]-p[2])*(q[2]-p[2]))/w;
    const w2=Math.hypot(r[0]-s[0],r[1]-s[1],r[2]-s[2]);
    const rect=Math.abs(w-w2)<.01 && Math.abs(slant)<.01;
    this.face([p,q,r,s],color,kind,[[0,0],[w,0],[slant+w2,h],[slant,h]],rect?[w,h]:null);
  }
  // `skip` lists the sides that nobody sees: x X y Y z Z.
  box(x0,x1,y0,y1,z0,z1,color,kind=PLAIN,skip='y',top=color,topKind=kind===SLAB?SLAB:PLAIN) {
    const s=c=>skip.includes(c);
    if (!s('Z')) this.quad([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],color,kind);
    if (!s('z')) this.quad([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],color,kind);
    if (!s('X')) this.quad([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],color,kind);
    if (!s('x')) this.quad([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],color,kind);
    if (!s('Y')) this.quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],top,topKind);
    if (!s('y')) this.quad([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],color,PLAIN);
  }
  // A closed outline in x and y, pushed through from z0 to z1.
  prism(outline,z0,z1,color,kind=PLAIN,sides=color,sideKind=PLAIN) {
    const uv=outline.map(p=>[p[0]+20,p[1]]);
    this.face(outline.map(p=>[p[0],p[1],z1]),color,kind,uv);
    this.face([...outline].reverse().map(p=>[p[0],p[1],z0]),color,kind,[...uv].reverse());
    if (sides!==null) outline.forEach((p,i)=>{
      const q=outline[(i+1)%outline.length];
      this.quad([q[0],q[1],z1],[p[0],p[1],z1],[p[0],p[1],z0],[q[0],q[1],z0],sides,sideKind);
    });
  }
  // A sloping sheet of roof with a board round its edge. The first two
  // points lie on the eave.
  slope(p,q,r,s,color,kind,trim=WHITE,thick=.16) {
    this.quad(p,q,r,s,color,kind);
    const low=v=>[v[0],v[1]-thick,v[2]], pts=[p,q,r,s];
    this.quad(low(s),low(r),low(q),low(p),trim,PLAIN);
    pts.forEach((v,i)=>{ const w=pts[(i+1)%4]; if (Math.hypot(v[0]-w[0],v[2]-w[2])>.05) this.quad(low(v),low(w),w,v,trim,PLAIN); });
  }
  gable(x0,x1,z0,z1,y,ridge,color,kind,trim) {
    const zm=(z0+z1)/2;
    this.slope([x0,y,z1],[x1,y,z1],[x1,ridge,zm],[x0,ridge,zm],color,kind,trim);
    this.slope([x1,y,z0],[x0,y,z0],[x0,ridge,zm],[x1,ridge,zm],color,kind,trim);
  }
  // Straight-sided or tapering, with smooth sides.
  drum(x,z,rings,sides,colors,kind=PLAIN,turn=0) {
    for (let i=0;i<rings.length-1;i++) {
      const [r0,y0]=rings[i], [r1,y1]=rings[i+1], color=Array.isArray(colors)?colors[i]:colors;
      const paint=new window.THREE.Color(color), k=this.pos.length/3, tilt=Math.atan2(r0-r1,y1-y0), v=this.a;
      const seed=(++this.n*.61803)%1, len=Math.hypot(r1-r0,y1-y0);
      const y2=rings[0][1];
      for (let j=0;j<=sides;j++) {
        const t=turn+j/sides*Math.PI*2, c=Math.sin(t), s=Math.cos(t);
        for (const [r,y,d] of [[r0,y0,y0-y2],[r1,y1,y0-y2+len]]) {
          v.set(x+c*r,y,z+s*r).applyMatrix4(this.m); this.pos.push(v.x,v.y,v.z);
          v.set(c*Math.cos(tilt),Math.sin(tilt),s*Math.cos(tilt)).transformDirection(this.m); this.nor.push(v.x,v.y,v.z);
          this.col.push(paint.r,paint.g,paint.b);
          this.tile.push(j/sides*Math.PI*2*Math.max(r0,r1),d,0,0);
          this.kind.push(kind+(color===BODY?32:0),seed);
        }
        if (j<sides) { const q=k+j*2; this.idx.push(q,q+2,q+3,q,q+3,q+1); }
      }
    }
  }
  pole(x,z,y0,y1,r,color,sides=this.fine?10:5) { this.drum(x,z,[[r,y0],[r,y1]],sides,color); }
  // A square bar between two points.
  bar(p,q,w,d,color,kind=PLAIN) {
    const T=window.THREE, a=new T.Vector3(...p), b=new T.Vector3(...q), len=a.distanceTo(b);
    const y=b.clone().sub(a).normalize(), out=Math.abs(y.z)>.9?new T.Vector3(1,0,0):new T.Vector3(0,0,1);
    const x=new T.Vector3().crossVectors(y,out).normalize(), z=new T.Vector3().crossVectors(x,y);
    const old=this.m;
    this.m=old.clone().multiply(new T.Matrix4().makeBasis(x,y,z).setPosition(a));
    this.box(-w/2,w/2,0,len,-d/2,d/2,color,kind,'');
    this.m=old;
  }

  // ---- joinery, in the frame of a wall --------------------------------
  // x and y are the middle of the sill.
  window(x,y,w,h,{ trim=WHITE, bars=[1,1], sill=true, head=true, shutters, arch=0, kind=GLASS, glass=0x2f6f9e, frame=.13 }={}) {
    const l=x-w/2, r=x+w/2, t=y+h;
    if (arch) {
      const n=this.fine?5:3, outline=[[l,y],[r,y]], out=[[l-frame,y-frame],[r+frame,y-frame]];
      // A pointed or a round head, as two arcs that meet over the middle.
      const curve=[];
      for (let i=0;i<=n;i++) { const a=i/n; curve.push([w/2*Math.cos(a*Math.PI/2)**(arch>1?.8:1),(h-w*.5*arch)+w*.5*arch*Math.sin(a*Math.PI/2)]); }
      for (const [dx,dy] of curve) { outline.push([x+dx,y+dy]); out.push([x+dx*(1+2*frame/w),y+dy+frame*(dy/h)]); }
      for (const [dx,dy] of curve.slice(0,-1).reverse()) { outline.push([x-dx,y+dy]); out.push([x-dx*(1+2*frame/w),y+dy+frame*(dy/h)]); }
      this.prism(out,0,.09,trim);
      this.face(outline.map(p=>[p[0],p[1],.10]),glass,kind,outline.map(p=>[p[0]-l,p[1]-y]),[w,h]);
      if (this.fine) { this.box(x-.03,x+.03,y,t-.05,.09,.15,trim); this.box(l,r,y+h*.45,y+h*.45+.06,.09,.15,trim); }
      if (sill) this.box(l-.2,r+.2,y-.2,y-.04,0,.26,trim,PLAIN,'z');
      return;
    }
    if (!this.fine) {
      this.quad([l-frame,y-frame,.05],[r+frame,y-frame,.05],[r+frame,t+frame,.05],[l-frame,t+frame,.05],trim);
      this.quad([l,y,.08],[r,y,.08],[r,t,.08],[l,t,.08],glass,kind);
      return;
    }
    this.quad([l,y,.025],[r,y,.025],[r,t,.025],[l,t,.025],glass,kind);
    this.box(l-frame,l,y,t,0,.12,trim,PLAIN,'yYz');
    this.box(r,r+frame,y,t,0,.12,trim,PLAIN,'yYz');
    this.box(l-frame,r+frame,t,t+frame*1.25,0,.14,trim,PLAIN,'z');
    if (head) this.box(l-frame-.08,r+frame+.08,t+frame*1.25,t+frame*1.25+.09,0,.22,trim,PLAIN,'z');
    if (sill) this.box(l-frame-.08,r+frame+.08,y-.14,y,0,.24,trim,PLAIN,'z');
    else this.box(l-frame,r+frame,y-frame,y,0,.12,trim,PLAIN,'z');
    for (let i=1;i<=bars[0];i++) { const u=l+w*i/(bars[0]+1); this.box(u-.025,u+.025,y,t,.02,.075,trim,PLAIN,'yYz'); }
    for (let i=1;i<=bars[1];i++) { const v=y+h*i/(bars[1]+1); this.box(l,r,v-.035,v+.035,.02,.085,trim,PLAIN,'xXz'); }
    if (shutters!==undefined) for (const s of [-1,1]) {
      const u=x+s*(w/2+frame+.24);
      this.box(u-.22,u+.22,y-.04,t+.08,0,.08,shutters,PLAIN,'z');
      for (let i=0;i<2;i++) this.box(u-.15,u+.15,y+.08+i*h*.5,y-.04+(i+1)*h*.5,.08,.11,shutters,SEAM,'z');
    }
  }
  door(x,y,w,h,color,{ trim=WHITE, light=.3, frame=.14, glass=0x2f6f9e }={}) {
    const l=x-w/2, r=x+w/2, t=y+h;
    this.box(l-frame,l,y,t,0,.14,trim,PLAIN,'yz'); this.box(r,r+frame,y,t,0,.14,trim,PLAIN,'yz');
    this.box(l-frame,r+frame,t,t+frame*1.2,0,.18,trim,PLAIN,'z');
    this.quad([l,y,.03],[r,y,.03],[r,t,.03],[l,t,.03],color);
    if (!this.fine) return;
    const m=w*.15, split=y+h*(1-light)-.04;
    if (light) this.quad([l+m,split,.045],[r-m,split,.045],[r-m,t-m,.045],[l+m,t-m,.045],glass,GLASS);
    if (light<.7) for (const s of [0,1]) for (const v of [0,1]) {
      const p=l+m+s*(w-2*m+.08)/2, q=(w-2*m-.08)/2, b=y+m+v*(split-y-m)*.5;
      this.box(p,p+q,b,b+(split-y-m)*.5-.12,.03,.06,color,PLAIN,'z');
    }
    this.box(r-m*.75,r-m*.35,y+h*.44,y+h*.5,.03,.12,GOLD,PLAIN,'z');
  }
  rail(p,q,y,h,color,gap=.26) {
    const [x0,z0]=p, [x1,z1]=q, len=Math.hypot(x1-x0,z1-z0);
    this.bar([x0,y+h,z0],[x1,y+h,z1],.12,.10,color);
    this.bar([x0,y+.14,z0],[x1,y+.14,z1],.08,.08,color);
    if (!this.fine) return;
    const n=Math.max(1,Math.round(len/gap));
    for (let i=0;i<n;i++) { const t=(i+.5)/n, x=x0+(x1-x0)*t, z=z0+(z1-z0)*t; this.box(x-.03,x+.03,y+.14,y+h,z-.03,z+.03,color,PLAIN,'yY'); }
  }
  // Going down towards z1.
  steps(x0,x1,y,z0,z1,n,color,kind=PLAIN) {
    for (let i=0;i<n;i++) { const d=(z1-z0)/n; this.box(x0,x1,0,y*(1-i/n)-.02,z0+d*i,z0+d*(i+1),color,kind,'yz'); }
  }
  lantern(x,y,z) {
    this.box(x-.09,x+.09,y,y+.30,z-.09,z+.09,GOLD,GLOW,'');
    this.box(x-.13,x+.13,y+.30,y+.38,z-.13,z+.13,INK,PLAIN,'');
  }
  chimney(x,z,y0,y1,w=.8,color=0xc9553c,kind=BRICK) {
    this.box(x-w/2,x+w/2,y0,y1-.35,z-w/2,z+w/2,color,kind);
    this.box(x-w/2-.09,x+w/2+.09,y1-.35,y1-.13,z-w/2-.09,z+w/2+.09,WHITE,PLAIN,'');
    this.pole(x,z,y1-.13,y1+.12,w*.27,INK,8);
  }
  pump(x,z,y,h,color,yaw) {
    this.at(x,y,z,yaw,()=>{
      const s=h/4.4;
      this.box(-.62*s,.62*s,0,.25*s,-.46*s,.46*s,INK);
      this.box(-.52*s,.52*s,.25*s,3.0*s,-.36*s,.36*s,color);
      this.box(-.60*s,.60*s,3.0*s,3.2*s,-.44*s,.44*s,WHITE,PLAIN,'');
      this.quad([-.34*s,1.75*s,.37*s],[.34*s,1.75*s,.37*s],[.34*s,2.7*s,.37*s],[-.34*s,2.7*s,.37*s],WHITE);
      this.quad([-.25*s,2.2*s,.38*s],[.25*s,2.2*s,.38*s],[.25*s,2.55*s,.38*s],[-.25*s,2.55*s,.38*s],INK);
      this.pole(0,0,3.2*s,3.4*s,.18*s,INK);
      this.at(0,3.85*s,-.16*s,0,()=>{
        const old=this.m; this.m=old.clone().multiply(new window.THREE.Matrix4().makeRotationX(Math.PI/2));
        this.drum(0,0,[[.001,0],[.5*s,0],[.5*s,.3*s],[.001,.3*s]],14,[color,color,WHITE],PLAIN); this.m=old;
      });
      // The hose hangs in a loop at the side.
      const n=this.fine?7:3;
      for (let i=0;i<n;i++) { const p=t=>[.60*s+.22*s*Math.sin(t*Math.PI),(2.5-1.9*Math.sin(t*Math.PI)+.2*t)*s,.05*s+.35*s*t]; this.bar(p(i/n),p((i+1)/n),.09*s,.09*s,INK); }
    });
  }
  geometry() {
    const T=window.THREE, g=new T.BufferGeometry();
    for (const [name,data,n] of [['position',this.pos,3],['normal',this.nor,3],['color',this.col,3],['tile',this.tile,4],['wood',this.kind,2]]) g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(this.pos.length/3*2),2));
    g.setIndex(this.idx);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const HALF=Math.PI/2;

const plans={
  // Two storeys and a porch across the front.
  house_a(k) {
    const roof=0xc9443a;
    k.box(-4.2,4.2,0,1,-4.35,2.2,STONEWARE,SLAB);
    k.box(-4.1,4.1,1,6.75,-4.25,2.1,BODY,SIDING,'yY');
    k.at(0,0,-1.075,HALF,()=>k.prism([[-3.175,6.75],[3.175,6.75],[0,9.15]],-4.1,4.1,BODY,SIDING,null));
    k.gable(-4.5,4.5,-4.8,2.65,6.62,9.36,roof,SHINGLE);
    if (k.fine) for (const x of [-4.1,4.1]) for (const z of [-4.25,2.1]) k.box(x-.13,x+.13,1,6.7,z-.13,z+.13,WHITE);
    k.at(0,0,2.1,0,()=>{
      for (const x of [-2.55,0,2.55]) k.window(x,4.95,1.15,1.35);
      for (const x of [-2.6,2.6]) k.window(x,1.95,1.25,1.45);
      k.door(.1,1.05,1.15,2.35,0xe8a13c);
      if (k.fine) k.lantern(1.05,2.6,.12);
    });
    for (const [x,yaw] of [[4.1,HALF],[-4.1,-HALF]]) k.at(x,0,-1.05,yaw,()=>{ for (const y of [1.95,4.95]) k.window(0,y,1.2,1.5); });
    k.at(0,0,-4.25,Math.PI,()=>{ for (const y of [1.95,4.95]) for (const x of [-2.2,2.2]) k.window(x,y,1.15,1.45); });
    // Porch
    k.box(-4.3,4.3,.72,1.02,2.1,3.75,WHITE,PLAIN,'z',0xb98b8f,SEAM);
    k.box(-4.2,-.95,0,.72,3.5,3.62,STONEWARE,SLAB); k.box(1.15,4.2,0,.72,3.5,3.62,STONEWARE,SLAB);
    k.slope([-4.5,3.78,3.95],[4.5,3.78,3.95],[4.2,4.68,2.1],[-4.2,4.68,2.1],roof,SHINGLE);
    k.box(-4.25,4.25,3.38,3.66,3.45,3.65,WHITE,PLAIN,'');
    for (const x of [-4.1,-.9,1.1,4.1]) { k.box(x-.11,x+.11,1.02,3.4,3.44,3.66,WHITE); if (k.fine) { k.box(x-.17,x+.17,1.02,1.25,3.38,3.72,WHITE); k.box(x-.17,x+.17,3.2,3.4,3.38,3.72,WHITE); } }
    k.rail([-4.1,3.55],[-.9,3.55],1.02,.85,WHITE); k.rail([1.1,3.55],[4.1,3.55],1.02,.85,WHITE);
    k.rail([-4.1,2.1],[-4.1,3.55],1.02,.85,WHITE); k.rail([4.1,2.1],[4.1,3.55],1.02,.85,WHITE);
    k.steps(-.8,1.0,1.0,3.75,4.75,4,0xd8c4c6,SLAB);
    k.chimney(2.5,-1.6,8,10.1,.75);
  },

  // A bungalow under a hipped roof.
  house_b(k) {
    const roof=NAVY, y=3.02, top=4.9;
    k.box(-4.7,4.7,0,.55,-3.55,2.3,STONEWARE,SLAB);
    k.box(-4.6,4.6,.55,3.05,-3.45,2.2,BODY,SIDING,'yY');
    const A=[-5,y,2.7], B=[5,y,2.7], C=[5,y,-3.9], D=[-5,y,-3.9], E=[-1.5,top,-.6], F=[1.5,top,-.6];
    k.quad(A,B,F,E,roof,SHINGLE); k.quad(C,D,E,F,roof,SHINGLE);
    k.face([B,C,F],roof,SHINGLE,[[0,0],[6.6,0],[3.3,3.9]]); k.face([D,A,E],roof,SHINGLE,[[0,0],[6.6,0],[3.3,3.9]]);
    k.quad([D[0],y-.02,D[2]],[C[0],y-.02,C[2]],[B[0],y-.02,B[2]],[A[0],y-.02,A[2]],WHITE);
    k.box(-5,5,y-.2,y+.02,2.6,2.72,WHITE); k.box(-5,5,y-.2,y+.02,-3.92,-3.8,WHITE); k.box(-5.02,-4.9,y-.2,y+.02,-3.9,2.7,WHITE); k.box(4.9,5.02,y-.2,y+.02,-3.9,2.7,WHITE);
    if (k.fine) for (const x of [-4.6,4.6]) for (const z of [-3.45,2.2]) k.box(x-.12,x+.12,.55,3,z-.12,z+.12,WHITE);
    k.at(0,0,2.2,0,()=>{
      k.window(-2.75,1.3,1.35,1.2,{ bars:[2,1],shutters:0x2f8f8a });
      k.window(3.25,1.3,.95,1.2,{ shutters:0x2f8f8a });
      k.door(.5,.62,1.05,2.05,0x2b63c4);
      if (k.fine) k.lantern(-.35,1.95,.12);
    });
    for (const [x,yaw,s] of [[4.6,HALF,1],[-4.6,-HALF,-1]]) k.at(x,0,-.65,yaw,()=>{ for (const u of [-1.45,1.45]) k.window(u,1.3,.95,1.2,{ shutters:0x2f8f8a }); });
    k.at(0,0,-3.45,Math.PI,()=>{ k.window(-2.6,1.3,1.1,1.2); k.window(2.6,1.3,1.1,1.2); k.door(0,.6,1,2.05,WHITE); });
    k.box(-1,2,.3,.6,2.2,3.5,WHITE,PLAIN,'z',0xb98b8f,SEAM);
    k.slope([-1.25,2.98,3.62],[2.25,2.98,3.62],[1.75,3.62,1.5],[-.75,3.62,1.5],roof,SHINGLE);
    k.box(-1.05,2.05,2.66,2.84,3.24,3.42,WHITE,PLAIN,'');
    for (const x of [-.88,1.88]) { k.pole(x,3.32,.6,2.7,.12,WHITE); k.box(x-.18,x+.18,.6,.75,3.14,3.5,WHITE); }
    k.rail([-.88,2.2],[-.88,3.3],.6,.72,WHITE); k.rail([1.88,2.2],[1.88,3.3],.6,.72,WHITE);
    k.steps(-.4,1.4,.6,3.5,3.88,2,0xd8c4c6,SLAB);
    k.chimney(-3.5,-2.3,2.9,5.1,.75);
  },

  shop_a(k) {
    k.box(-3.85,3.85,0,.95,-3.35,2.25,STONEWARE,SLAB);
    k.box(-3.8,3.8,.95,9.75,-3.3,2.15,BODY,BRICK,'yY');
    k.box(-3.8,3.8,9.7,10.2,-3.3,2.15,BODY,BRICK,'y',0x8b7a9d,SLAB);
    k.box(-3.98,3.98,9.75,9.95,1.9,2.62,CREAM,PLAIN,'z'); k.box(-3.95,3.95,10.35,10.69,1.7,2.85,CREAM,PLAIN,''); k.box(-3.9,3.9,9.95,10.35,1.8,2.5,CREAM,PLAIN,'y');
    if (k.fine) for (let i=0;i<8;i++) { const x=-3.5+i; k.box(x-.13,x+.13,9.95,10.35,2.4,2.76,CREAM); }
    k.at(0,0,2.15,0,()=>{
      for (const x of [-1.8,1.8]) { k.window(x,6.5,1.45,2.05,{ trim:CREAM }); k.box(x-1,x+1,8.85,9.08,0,.3,CREAM,PLAIN,'z'); }
      k.box(-3.8,3.8,5.7,5.98,0,.26,CREAM,PLAIN,'z');
      k.box(-3.75,3.75,.35,4.35,0,.10,CREAM,PLAIN,'z');
      k.at(0,0,.1,0,()=>{
      k.window(-1.15,1.45,4.0,2.55,{ trim:TEAL,bars:[1,0],kind:SHOP,head:false });
      if (k.fine) for (let i=0;i<3;i++) k.box(-2.95+i*1.32,-1.83+i*1.32,.55,1.15,.10,.17,TEAL,PLAIN,'z');
      k.door(2.35,.38,1.35,2.9,TEAL,{ trim:CREAM,light:.72 });
      k.window(2.35,3.5,1.35,.5,{ trim:CREAM,bars:[0,0],sill:false,head:false });
      });
      k.slope([-3.75,4.35,1.22],[3.75,4.35,1.22],[3.75,5.68,.02],[-3.75,5.68,.02],0x12a094,STRIPE,WHITE,.05);
      k.quad([-3.75,4.0,1.22],[3.75,4.0,1.22],[3.75,4.35,1.22],[-3.75,4.35,1.22],0x12a094,STRIPE);
    });
    for (const [x,yaw] of [[3.8,HALF],[-3.8,-HALF]]) k.at(x,0,-.6,yaw,()=>k.window(0,6.5,1.35,2.05,{ trim:CREAM }));
    k.at(0,0,-3.3,Math.PI,()=>{ for (const x of [-1.8,1.8]) k.window(x,6.5,1.3,1.9,{ trim:CREAM }); k.door(1.6,.3,1.2,2.4,TEAL,{ trim:CREAM }); });
    k.box(-2.4,-1,10.2,10.6,-2.2,-1,SILVER,STEEL);
  },

  shop_b(k) {
    k.box(-3.95,3.95,0,.55,-3.3,2.25,STONEWARE,SLAB);
    k.box(-3.9,3.9,.55,9.1,-3.25,1.9,BODY,STUCCO,'yY',0x8b7a9d,SLAB);
    k.box(-3.9,3.9,8.85,8.95,-3.2,1.9,0x8b7a9d,SLAB,'y');
    const steps=[[-3.9,.55],[3.9,.55],[3.9,9.2],[2.15,9.2],[2.15,9.62],[1.05,9.62],[1.05,9.95],[-1.05,9.95],[-1.05,9.62],[-2.15,9.62],[-2.15,9.2],[-3.9,9.2]];
    k.prism(steps,1.8,2.2,BODY,STUCCO,BODY,STUCCO);
    for (const [a,b,y] of [[-4,-2.05,9.2],[2.05,4,9.2],[-2.25,-.95,9.62],[.95,2.25,9.62],[-1.15,1.15,9.95]]) k.box(a,b,y,y+.18,1.68,2.36,WHITE,PLAIN,'');
    k.at(0,0,2.2,0,()=>{
      k.box(-3.9,3.9,8.35,8.52,0,.14,WHITE,PLAIN,'z'); k.box(-3.9,3.9,5.0,5.2,0,.2,WHITE,PLAIN,'z');
      for (const x of [-1.8,1.8]) {
        k.window(x,6.1,1.45,1.75);
        k.box(x-.95,x+.95,5.55,5.98,.02,.46,WHITE,PLAIN,'z');
        for (let i=0;i<(k.fine?9:3);i++) {
          const u=x-.8+i*(k.fine?.2:.8), s=k.fine?.15:.3;
          k.drum(u,.26,[[.01,5.9],[s,6.0+.05*(i%2)],[s*.7,6.18+.06*(i%3)],[.01,6.26+.06*(i%3)]],6,i%2?0x2f9e52:[0x2f9e52,[0xff4f8d,0xffc845,0xffffff][i%3],[0xff4f8d,0xffc845,0xffffff][i%3]]);
        }
      }
      k.box(-3.8,3.8,.55,3.65,0,.08,WHITE,PLAIN,'z');
      k.at(0,0,.08,0,()=>{
      k.window(-2.3,1.35,2.35,2.1,{ trim:WHITE,bars:[1,0],kind:SHOP,head:false }); k.window(2.3,1.35,2.35,2.1,{ trim:WHITE,bars:[1,0],kind:SHOP,head:false });
      k.door(0,.35,1.3,3.05,MAGENTA,{ light:.5 });
      });
      k.slope([-3.85,3.85,1.12],[3.85,3.85,1.12],[3.85,4.95,.02],[-3.85,4.95,.02],MAGENTA,SEAM,MAGENTA,.05);
      k.quad([-3.85,3.5,1.12],[3.85,3.5,1.12],[3.85,3.85,1.12],[-3.85,3.85,1.12],0xff5f9f,STRIPE);
    });
    for (const [x,yaw] of [[3.9,HALF],[-3.9,-HALF]]) k.at(x,0,-.6,yaw,()=>k.window(0,6.1,1.3,1.75));
    k.at(0,0,-3.25,Math.PI,()=>{ for (const x of [-1.8,1.8]) k.window(x,6.1,1.3,1.75); k.door(0,.3,1.2,2.4,MAGENTA); });
  },

  garage(k) {
    // Paving
    for (const [a,b,c,d] of [[-11.8,5.2,-3.9,7.3],[5.2,11.3,-7.3,4.4]]) { k.box(a,b,0,.42,c,d,0xb7b4cf,SLAB); k.box(a-.06,b+.06,0,.30,c-.06,d+.06,TEAL,PLAIN,'yY'); }
    const F=4.7, B=-3.3, wall=(x0,x1,y0,y1,z0,z1,skip)=>k.box(x0,x1,y0,y1,z0,z1,y1<2.3?TEAL:WHITE,STUCCO,skip);
    // Workshop: three walls round an open bay
    for (const [y0,y1] of [[.42,2.2],[2.2,6.15]]) {
      wall(-11.5,-9.6,y0,y1,B,F,'yY'); wall(-2.1,-.9,y0,y1,B,F,'yY'); wall(-9.6,-2.1,y0,y1,B,B+.5,'yY');
      // Office
      wall(-.9,4.2,y0,y1,B,.4,'yYxZ');
    }
    k.box(-9.6,-2.1,5.2,6.15,F-.6,F,WHITE,STUCCO,'Y');
    k.box(-9.8,-1.9,4.95,5.45,F,F+.3,TEAL,PLAIN,'z');
    k.at(-5.85,0,B+.5,0,()=>{ k.window(0,3,3,1.1,{ trim:TEAL,bars:[4,1] });
      k.box(-3.3,3.3,1.25,1.4,0,.8,WOOD,PLAIN,'z'); if (k.fine) for (let i=0;i<5;i++) k.box(-3+i*1.4,-2.2+i*1.4,1.4,1.75+.2*(i%2),.1,.55,[RED,GOLD,MAGENTA,SILVER,NAVY][i],PLAIN,'z'); });
    k.box(-9.6,-2.1,.42,.47,B+.5,F,0x8d86ad,SLAB,'yxXz');
    // Office: glass on two sides
    k.box(-.9,4.2,.42,2.15,.4,F,TEAL,STUCCO,'yxz'); k.box(-.9,4.2,5.2,6.15,.4,F,WHITE,STUCCO,'xz');
    k.at(0,0,F-.12,0,()=>k.window(1.65,2.2,4.7,2.95,{ trim:WHITE,bars:[2,0],kind:SHOP,head:false,sill:false,frame:.16 }));
    k.at(4.08,0,0,HALF,()=>k.window(-2.5,2.2,3.9,2.95,{ trim:WHITE,bars:[1,0],kind:SHOP,head:false,sill:false,frame:.16 }));
    k.at(4.2,0,0,HALF,()=>k.door(1.35,.45,1.5,3.6,TEAL,{ light:.62 }));
    k.at(0,0,B,Math.PI,()=>{ for (const x of [2.5,6,9.4]) k.window(x,3,1.8,1.4,{ trim:TEAL,bars:[1,1] }); });
    k.at(-11.5,0,.7,-HALF,()=>{ for (const x of [-2.4,2.4]) k.window(x,3,1.9,1.4,{ trim:TEAL,bars:[1,1] }); });
    // Roof
    k.box(-12,4.6,6.12,6.8,-3.7,5.3,TEAL,PLAIN,'',0xcfd3ea,SLAB); k.box(-12.05,4.65,6.35,6.52,-3.75,5.35,WHITE,PLAIN,'yY');
    k.box(-8.5,-4.9,6.8,7.5,-3.1,-.6,WHITE,STUCCO); k.box(-8.65,-4.75,7.5,7.8,-3.25,-.45,TEAL,PLAIN,'');
    // Canopy and pumps
    k.box(3.7,12,7.95,8.95,-5.9,3.2,WHITE,PLAIN,'',0xcfd3ea,SLAB); k.box(3.64,12.06,8.22,8.68,-5.96,3.26,TEAL,PLAIN,'yY');
    for (const z of [2.8,-5.5]) { k.pole(9.7,z,.42,3.2,.24,TEAL,12); k.pole(9.7,z,3.2,7.95,.24,WHITE,12); }
    for (const x of [5.4,9.8]) for (const z of [-3.2,-.2]) k.box(x-.5,x+.5,7.84,7.95,z-.35,z+.35,WHITE,GLOW,'Y');
    k.box(9.1,10.5,.42,.62,-4.2,.9,WHITE,SLAB);
    for (const z of [-.3,-3.1]) k.pump(9.8,z,.6,4.4,MAGENTA,HALF);
    // Tyres by the bay
    for (let i=0;i<3;i++) k.drum(-10.6,5.5,[[.35,.45+i*.36],[.62,.48+i*.36],[.62,.76+i*.36],[.35,.8+i*.36]],k.fine?14:7,INK);
  },

  lighthouse(k) {
    const X=-2.2, Z=-1.05, n=k.fine?28:12;
    k.drum(X,Z,[[3.6,0],[3.5,1.05],[2.9,1.1]],8,STONEWARE,STONE,Math.PI/8);
    const r=y=>2.9-(y-1.1)*.072, ys=[1.1,2.75,5,7.2,9.45,11.7,13.9,15.2];
    k.drum(X,Z,ys.map(y=>[r(y),y]),n,ys.slice(1).map((_,i)=>i%2?WHITE:RED),STUCCO);
    for (const [y,a] of [[3.2,0],[7.7,0],[12.0,0],[5.3,HALF],[9.9,HALF],[5.3,-HALF],[9.9,Math.PI]]) k.at(X+Math.sin(a)*(r(y+.6)-.04),y,Z+Math.cos(a)*(r(y+.6)-.04),a,()=>k.window(0,0,.62,1.25,{ arch:1,frame:.16 }));
    // Gallery
    k.drum(X,Z,[[1.85,14.9],[2.75,15.55],[2.75,15.8],[1.6,15.8]],n,INK);
    if (k.fine) for (let i=0;i<20;i++) { const a=i/20*Math.PI*2; k.box(X+Math.sin(a)*2.6-.035,X+Math.sin(a)*2.6+.035,15.8,16.75,Z+Math.cos(a)*2.6-.035,Z+Math.cos(a)*2.6+.035,INK,PLAIN,'yY'); }
    for (const y of [16.3,16.75]) k.drum(X,Z,[[2.55,y],[2.66,y],[2.66,y+.09],[2.55,y+.09],[2.55,y]],n,INK);
    k.drum(X,Z,[[1.6,15.8],[1.6,16.9]],n,RED);
    k.drum(X,Z,[[1.42,16.9],[1.42,18.85]],12,0x6fc6e8,GLASS);
    for (let i=0;i<8;i++) { const a=i/8*Math.PI*2; k.pole(X+Math.sin(a)*1.46,Z+Math.cos(a)*1.46,16.9,18.9,.06,INK,5); }
    k.drum(X,Z,[[1.8,18.8],[1.75,19],[1.62,19.5],[1.2,20.1],[.55,20.45],[.22,20.55],[.22,20.7],[.3,20.85],[.04,21.1],[.02,21.5]],n,RED);
    // Keeper's cottage: a ridge along x and a wing to the front
    k.box(-.4,5.7,0,.75,-3.05,2.6,STONEWARE,STONE); k.box(2.05,5.6,0,.75,2.6,3.75,STONEWARE,STONE);
    k.box(-.3,5.6,.75,3.75,-2.95,2.5,WHITE,STUCCO,'yY'); k.box(2.15,5.5,.75,3.75,2.5,3.65,WHITE,STUCCO,'yYz');
    k.at(0,0,-.225,HALF,()=>k.prism([[-2.725,3.75],[2.725,3.75],[0,6.0]],-.3,5.6,WHITE,STUCCO,null));
    k.prism([[2.15,3.75],[5.5,3.75],[3.825,5.5]],0,3.65,WHITE,STUCCO,null);
    k.gable(-.5,5.85,-3.35,2.9,3.6,6.25,RED,SHINGLE);
    k.slope([5.85,3.6,4],[5.85,3.6,0],[3.825,5.75,0],[3.825,5.75,4],RED,SHINGLE);
    k.slope([1.8,3.6,0],[1.8,3.6,4],[3.825,5.75,4],[3.825,5.75,0],RED,SHINGLE);
    k.at(0,0,3.65,0,()=>k.window(3.83,1.6,.95,1.4));
    k.at(0,0,2.5,0,()=>{ k.door(.75,.8,1.05,2.2,0x2b63c4); k.window(1.65,1.7,.0001,.0001,{ frame:.0001,sill:false,head:false,bars:[0,0] }); });
    k.slope([-.05,3.2,3.4],[1.55,3.2,3.4],[1.55,3.7,2.5],[-.05,3.7,2.5],RED,SHINGLE);
    k.steps(.15,1.35,.75,2.5,3.5,3,STONEWARE,SLAB);
    k.at(5.6,0,0,HALF,()=>{ for (const x of [-1.3,1.6]) k.window(x,1.6,.95,1.4); });
    k.at(0,0,-2.95,Math.PI,()=>{ for (const x of [-4.2,-1.8]) k.window(x,1.6,.95,1.4); });
    k.chimney(4.6,-.9,5,7.2,.75,WHITE,STUCCO);
  },

  barn(k) {
    const wall=0xd2312c, roof=0x6f6f78, c=-2.95;
    k.box(-10.15,4.25,0,.75,-7.95,7.1,STONEWARE,STONE);
    const gambrel=(s,dy=0)=>[[c-7.05*s,6.3+dy],[c-4.75*s,11.2+dy],[c,12.95+dy],[c+4.75*s,11.2+dy],[c+7.05*s,6.3+dy]];
    k.prism([[-10,.75],[4.1,.75],...gambrel(.985,-.12).reverse()],-7.8,7,wall,SEAM,wall,SEAM);
    const g=[[c-7.95,6.05],[c-4.85,11.4],[c,13.15],[c+4.85,11.4],[c+7.95,6.05]];
    for (let i=0;i<4;i++) { const [x0,y0]=g[i], [x1,y1]=g[i+1]; i<2 ? k.slope([x0,y0,-8.4],[x0,y0,7.6],[x1,y1,7.6],[x1,y1,-8.4],roof,SEAM,WHITE,.3) : k.slope([x1,y1,7.6],[x1,y1,-8.4],[x0,y0,-8.4],[x0,y0,7.6],roof,SEAM,WHITE,.3); }
    const cross=(x0,x1,y0,y1)=>{ for (const [p,q] of [[y0,y1],[y1,y0]]) k.bar([x0,p,.17],[x1,q,.17],.24,.1,WHITE);
      k.box(x0-.12,x0+.12,y0,y1,.05,.26,WHITE,PLAIN,'z'); k.box(x1-.12,x1+.12,y0,y1,.05,.26,WHITE,PLAIN,'z'); k.box(x0-.12,x1+.12,y1-.12,y1+.12,.05,.27,WHITE,PLAIN,'z'); k.box(x0-.12,x1+.12,y0-.12,y0+.12,.05,.27,WHITE,PLAIN,'z'); };
    k.at(0,0,7,0,()=>{
      k.box(-6.7,.8,.15,5.75,0,.06,0xb52228,SEAM,'z');
      cross(-6.4,-3.15,.4,5.4); cross(-2.75,.5,.4,5.4); k.box(-6.95,1.05,5.62,5.98,0,.42,WHITE,PLAIN,'z');
      k.box(-4.7,-1.2,6.9,10.2,0,.06,0xb52228,SEAM,'z'); cross(-4.6,-1.3,7,10.1);
      for (const x of [-8.35,2.45]) k.window(x,2.75,1.2,1.65);
      k.bar([c,11.6,0],[c,11.9,1.1],.12,.12,INK); k.drum(c,1.1,[[.6,11.2],[.2,11.65],[.12,11.95]],10,INK);
      k.drum(c,1.1,[[.02,11.12],[.3,11.22]],8,GOLD,GLOW);
      for (const x of [-10,4.1]) k.box(x-.16,x+.16,.75,6.4,-.12,.16,WHITE);
    });
    for (const [x,yaw] of [[4.1,HALF],[-10,-HALF]]) k.at(x,0,-.4,yaw,()=>{ for (const u of [-4.6,0,4.6]) k.window(u,2.6,1.25,1.65); });
    k.at(0,0,-7.8,Math.PI,()=>{ for (const u of [-1,3,7]) k.window(u,2.6,1.25,1.65); });
    // Silo
    const n=k.fine?26:12, X=7.95, Z=-4.85;
    k.drum(X,Z,[[3.05,0],[3.05,1.15],[2.7,1.15]],n,STONEWARE,SLAB);
    k.drum(X,Z,[[2.7,1.15],[2.7,12.6]],n,SILVER,STEEL);
    for (let y=3;y<12.7;y+=1.6) k.drum(X,Z,[[2.72,y],[2.8,y+.03],[2.8,y+.16],[2.72,y+.19]],n,0x9aa3cc);
    k.drum(X,Z,[[2.85,12.5],[2.7,12.9],[2.45,13.7],[1.9,14.6],[1.05,15.2],[.3,15.45],[.02,15.5]],n,0xaab4dc,SEAM);
    if (k.fine) { for (const z of [-5.1,-4.6]) k.box(10.72,10.8,1.2,12.6,z-.04,z+.04,INK); for (let y=1.5;y<12.5;y+=.45) k.box(10.7,10.78,y,y+.06,-5.1,-4.6,INK,PLAIN,'zZ'); }
  },

  cinema(k) {
    const F=6.3;
    k.box(-5.8,5.8,0,1.65,-7.45,F-.4,ORANGE,STUCCO,'yYZ'); k.box(-5.8,5.8,1.65,8.55,-7.45,F-.4,CREAM,STUCCO,'yYZ');
    k.box(-5.8,5.8,8.5,8.6,-7.45,F-.4,0x8b7a9d,SLAB,'y');
    k.box(-5.95,-5.65,8.45,8.75,-7.5,F,ORANGE,PLAIN,''); k.box(5.65,5.95,8.45,8.75,-7.5,F,ORANGE,PLAIN,''); k.box(-5.9,5.9,8.45,8.75,-7.55,-7.3,ORANGE,PLAIN,'');
    for (const s of [-1,1]) for (const y of [7.35,7.68]) k.box(s>0?5.8:-5.9,s>0?5.9:-5.8,y,y+.16,-7.4,F-.4,ORANGE,PLAIN,s>0?'x':'X');
    // Front wall above the doors
    k.box(-5.9,5.9,3.5,8.8,F-.4,F,CREAM,STUCCO,'');
    k.box(-5.9,-4.15,0,3.5,F-1.4,F,CREAM,STUCCO,'yY'); k.box(4.15,5.9,0,3.5,F-1.4,F,CREAM,STUCCO,'yY');
    k.box(-5.95,-4.1,0,.95,F-1.4,F+.06,ORANGE,STUCCO,'yz'); k.box(4.1,5.95,0,.95,F-1.4,F+.06,ORANGE,STUCCO,'yz');
    k.box(-4.15,4.15,0,3.5,F-1.5,F-1.4,0xc84f35,STUCCO,'yYz'); k.box(-4.15,4.15,3.4,3.5,F-1.4,F,GOLD,GLOW,'YxXzZ'); k.box(-4.15,4.15,0,.06,F-1.4,F,0x7b557f,SLAB,'yz');
    // Stepped crown and blade
    k.box(-5.98,-4.9,7.95,9.2,F-.5,F+.12,ORANGE,PLAIN,''); k.box(4.9,5.98,7.95,9.2,F-.5,F+.12,ORANGE,PLAIN,'');
    for (const [w,y,z,c] of [[1.95,9.35,.14,CREAM],[1.6,9.85,.24,ORANGE],[1.2,10.3,.36,CREAM],[.78,10.75,.48,ORANGE]]) k.box(-w,w,5.3,y,F-.4,F+z,c,PLAIN,'y');
    k.box(-.3,.3,5.4,11.25,F+.48,F+1.1,ORANGE,PLAIN,''); k.drum(0,F+.79,[[.36,11.2],[.3,11.45],[.1,11.59]],10,ORANGE);
    k.box(-.09,.09,5.5,11.2,F+1.1,F+1.16,GOLD,GLOW,'z');
    k.at(0,0,F,0,()=>{
      for (const x of [-3.4,3.4]) { k.window(x,5.75,1.6,1.5,{ trim:ORANGE,bars:[1,1] }); for (const y of [7.6,7.95]) k.box(x-1.45,x+1.45,y,y+.14,0,.1,ORANGE,PLAIN,'z'); }
      for (const x of [-5.02,5.02]) k.window(x,1.3,.75,1.7,{ trim:GOLD,bars:[0,0],glass:x<0?MAGENTA:TEAL,kind:GLOW,head:false,sill:false });
    });
    k.at(0,0,F-1.4,0,()=>{ for (const x of [-3.1,-1.95,1.95,3.1]) k.door(x,.05,1.0,2.7,GOLD,{ trim:ORANGE,light:.85,frame:.07 }); });
    // Ticket booth
    k.box(-.85,.85,.05,1.25,F-1.4,F-.25,ORANGE,STUCCO,'yz'); k.box(-1,1,1.25,1.4,F-1.4,F-.1,WHITE,PLAIN,'z');
    k.box(-.8,.8,1.4,2.7,F-1.4,F-.3,0x6fc6e8,SHOP,'yYz'); k.box(-.95,.95,2.7,3.05,F-1.4,F-.15,ORANGE,PLAIN,'z');
    // Marquee: a wedge with bulbs round each panel
    const P=[[-5.55,F+.1],[0,7.5],[5.55,F+.1]];
    for (const [y,h,c] of [[3.45,.28,ORANGE],[5.02,.28,ORANGE]]) { k.quad([P[0][0],y,P[0][1]],[P[1][0],y,P[1][1]],[P[1][0],y+h,P[1][1]],[P[0][0],y+h,P[0][1]],c); k.quad([P[1][0],y,P[1][1]],[P[2][0],y,P[2][1]],[P[2][0],y+h,P[2][1]],[P[1][0],y+h,P[1][1]],c); }
    k.face([[P[0][0],5.3,P[0][1]],[0,5.3,7.5],[P[2][0],5.3,P[2][1]],[5.55,5.3,F],[-5.55,5.3,F]],ORANGE); k.face([[-5.55,3.45,F],[5.55,3.45,F],[P[2][0],3.45,P[2][1]],[0,3.45,7.5],[P[0][0],3.45,P[0][1]]],GOLD,GLOW);
    const n=k.fine?13:5;
    for (const s of [0,1]) for (let i=0;i<n;i++) { const t=(i+.5)/n, x=P[s][0]+(P[s+1][0]-P[s][0])*t, z=P[s][1]+(P[s+1][1]-P[s][1])*t; for (const y of [3.59,5.16]) k.box(x-.08,x+.08,y-.08,y+.08,z-.05,z+.1,0xfff0b8,GLOW,''); }
    k.box(-.16,.16,3.4,5.36,7.35,7.62,ORANGE,PLAIN,''); for (const x of [-5.55,5.55]) k.box(x-.13,x+.13,3.42,5.34,F,F+.24,ORANGE,PLAIN,'');
    for (const [x,yaw,s] of [[5.8,HALF,-1],[-5.8,-HALF,1]]) k.at(x,0,0,yaw,()=>{ for (const z of [1.9,-1.3,-4.5]) k.window(s*z,5.35,1.55,1.6,{ trim:ORANGE,bars:[1,1] }); });
    k.at(0,0,-7.45,Math.PI,()=>{ k.door(-2,.1,1.3,2.6,ORANGE); for (const x of [-3,0,3]) k.window(x,5.35,1.5,1.5,{ trim:ORANGE }); });
    k.box(-1.2,.4,8.6,9.2,-5.6,-4.2,SILVER,STEEL);
  },

  church(k) {
    const roof=NAVY;
    k.box(-4.35,4.35,0,.9,-6.75,4.7,STONEWARE,STONE);
    k.box(-4.2,4.2,.9,5.35,-6.6,4.6,WHITE,SIDING,'yY');
    k.prism([[-4.2,5.35],[4.2,5.35],[0,9.55]],-6.6,4.6,WHITE,SIDING,null);
    k.slope([-4.55,5.15,-6.9],[-4.55,5.15,4.95],[0,9.8,4.95],[0,9.8,-6.9],roof,SHINGLE); k.slope([4.55,5.15,4.95],[4.55,5.15,-6.9],[0,9.8,-6.9],[0,9.8,4.95],roof,SHINGLE);
    // Tower
    k.box(-1.35,1.35,0,.9,3.2,5.45,STONEWARE,STONE); k.box(-1.25,1.25,.9,10.1,3.2,5.35,WHITE,SIDING,'yY');
    k.box(-1.42,1.42,10.1,10.32,3.02,5.52,WHITE,PLAIN,''); k.box(-1.42,1.42,8.35,8.5,3.1,5.45,WHITE,PLAIN,'');
    for (const x of [-.98,.98]) for (const z of [3.5,5.05]) k.box(x-.18,x+.18,10.32,12.3,z-.18,z+.18,WHITE);
    k.box(-1.16,1.16,11.85,12.3,3.3,5.25,WHITE,PLAIN,''); k.box(-1.45,1.45,12.3,12.5,3.0,5.55,WHITE,PLAIN,'');
    k.drum(0,4.27,[[.5,10.75],[.36,11.0],[.28,11.45],[.05,11.6]],12,GOLD);
    k.drum(0,4.27,[[2.0,12.45],[1.35,13.0],[.02,17.5]],4,roof,SHINGLE,Math.PI/4);
    if (k.fine) for (const x of [-4.2,4.2]) for (const z of [-6.6,4.6]) k.box(x-.13,x+.13,.9,5.3,z-.13,z+.13,WHITE);
    k.at(0,0,5.35,0,()=>{
      k.door(0,.95,1.5,2.45,0xc02a3a,{ light:0,frame:.16 }); if (k.fine) k.box(-.02,.02,1,3.4,.03,.08,INK,PLAIN,'z');
      k.window(0,3.75,1.35,1.15,{ arch:1.7,sill:false,glass:0xf0578f }); k.window(0,5.75,.8,1.9,{ arch:1.7,glass:0x2fb8d4 });
      k.at(0,9.3,0,0,()=>{ const old=k.m; k.m=old.clone().multiply(new window.THREE.Matrix4().makeRotationX(HALF)); k.drum(0,0,[[.68,0],[.68,.12],[.56,.13]],20,INK); k.drum(0,0,[[.56,.1],[.001,.1001]],20,WHITE); k.m=old; k.bar([0,0,.14],[-.22,.2,.14],.07,.03,INK); k.bar([0,0,.14],[.3,.24,.14],.05,.03,INK); });
      for (const x of [-1.05,1.05]) if (k.fine) k.lantern(x,2.6,.16);
    });
    for (const [x,yaw,s] of [[4.2,HALF,-1],[-4.2,-HALF,1]]) k.at(x,0,0,yaw,()=>[2.6,-.9,-4.4].forEach((z,i)=>k.window(s*z,1.75,1.1,2.9,{ arch:1.7,glass:[0x2fb8d4,0xf0578f,0xf2a53a][i] })));
    k.at(0,0,-6.6,Math.PI,()=>k.window(0,2.6,1.7,4,{ arch:1.7,glass:0xf0578f }));
    k.steps(-1.15,1.15,.9,5.45,6.85,4,STONEWARE,SLAB);
    for (const x of [-1.25,1.25]) { k.bar([x,1.75,5.5],[x,.95,6.8],.08,.08,INK); k.bar([x,0,6.8],[x,.98,6.8],.09,.09,INK); }
  },

  diner(k) {
    const Z=-.47, shape=(r,w,d)=>{ const p=[]; for (const [sx,sz,a] of [[1,1,0],[1,-1,1],[-1,-1,2],[-1,1,3]]) for (let i=0;i<=(k.fine?5:2);i++) { const t=(a+i/(k.fine?5:2))*HALF; p.push([sx*(w-r)+Math.sin(t)*r,Z+sz*(d-r)+Math.cos(t)*r,Math.sin(t),Math.cos(t)]); } return p; };
    const band=(y0,y1,color,kind,o0=0,o1=o0)=>{ const p=shape(.75,7.95,2.0); let run=0; p.forEach((a,i)=>{ const b=p[(i+1)%p.length], A=[a[0]+a[2]*o0,y0,a[1]+a[3]*o0], B=[b[0]+b[2]*o0,y0,b[1]+b[3]*o0], C=[b[0]+b[2]*o1,y1,b[1]+b[3]*o1], D=[a[0]+a[2]*o1,y1,a[1]+a[3]*o1], w=Math.hypot(B[0]-A[0],B[2]-A[2]); if (w>.001) k.face([A,B,C,D],color,kind,[[run,0],[run+w,0],[run+w,y1-y0],[run,y1-y0]],kind===GLASS||kind===SHOP?[w,y1-y0]:null); run+=w; }); };
    band(0,.5,INK,PLAIN,-.1); band(.5,1.12,SILVER,STEEL,.02); band(1.12,1.2,WHITE,PLAIN,.05); band(1.2,1.62,TEAL,PLAIN,.03); band(1.62,1.7,WHITE,PLAIN,.05); band(1.7,1.98,SILVER,STEEL,.02);
    band(1.98,3.34,0x5fa9c4,GLASS,-.06); band(3.34,3.78,SILVER,STEEL,.02); band(3.78,4.06,MAGENTA,PLAIN,.08); band(4.06,4.12,WHITE,PLAIN,.08,-.05); band(4.12,4.42,SILVER,STEEL,-.05,-.55); band(4.42,4.6,SILVER,STEEL,-.55,-1.4);
    k.box(-6.55,6.55,4.5,4.61,Z-.62,Z+.62,SILVER,STEEL);
    for (const s of [-1,1]) for (let i=0;i<5;i++) { const x=s*(1.7+i*1.37); for (const z of [Z+1.94,Z-1.94]) k.box(x-.07,x+.07,1.95,3.38,z-.08,z+.08,SILVER,STEEL,'yY'); }
    for (const s of [-1,1]) for (const z of [-1,0,1]) k.box(s*7.89-.08,s*7.89+.08,1.95,3.38,Z+z*1.25-.07,Z+z*1.25+.07,SILVER,STEEL,'yY');
    // Entrance
    k.box(-1.35,1.35,0,.45,1.4,2.45,STONEWARE,SLAB); k.box(-1.25,1.25,.45,3.7,1.45,2.3,CREAM,STUCCO,'yz'); k.box(-1.4,1.4,3.7,3.95,1.4,2.45,MAGENTA,PLAIN,'z');
    k.at(0,0,2.3,0,()=>{ k.door(0,.5,1.1,2.7,TEAL,{ trim:SILVER,light:.8,frame:.1 }); for (const x of [-.93,.93]) k.window(x,1.4,.3,1.7,{ trim:SILVER,bars:[0,0],frame:.05,sill:false,head:false }); });
    k.box(-1.3,1.3,4.6,4.95,Z-.5,Z+.5,SILVER,STEEL);
  },

  motel(k) {
    k.box(-16.9,16.9,0,.55,-4.3,4.35,STONEWARE,SLAB,'y',0xcbb9c9,SLAB);
    k.box(-16.6,16.6,.55,5.1,-4.15,2.3,CREAM,STUCCO,'yY'); k.box(-16.65,16.65,.55,1.35,-4.2,2.35,0xf08a63,STUCCO,'yY');
    k.box(-17,17,5.1,5.75,-4.45,4.45,TEAL,PLAIN,'',0xcfd3ea,SLAB); k.box(-17.05,17.05,5.32,5.46,-4.5,4.5,WHITE,PLAIN,'yY');
    for (const x of [-16.4,-11.5,-6.65,-1.75,3.0,7.45,11.85,16.35]) { k.box(x-.13,x+.13,.55,5.1,3.95,4.21,WHITE); if (k.fine) { k.box(x-.2,x+.2,.55,.85,3.88,4.28,TEAL); for (const s of [-1,1]) if (Math.abs(x+s)<17) k.bar([x,4.5,4.08],[x+s*.6,5.1,4.08],.1,.1,WHITE); } }
    k.at(0,0,2.35,0,()=>[[-14.3,TEAL],[-9.4,MAGENTA],[-4.2,0xf59a24],[.6,TEAL],[5.3,0x2b63c4],[9.4,MAGENTA],[13.7,0x2b63c4]].forEach(([x,c],i)=>{
      k.door(x,.58,1.45,3.2,c,{ light:0 }); k.window(x+2.0,1.9,1.45,1.7,{ bars:[1,1] });
      if (k.fine) { k.lantern(x-1.05,3.1,.14); k.box(x-.18,x+.18,2.9,3.15,.03,.07,GOLD,PLAIN,'z'); } }));
    for (const [x,yaw] of [[16.6,HALF],[-16.6,-HALF]]) k.at(x,0,-.9,yaw,()=>k.window(0,1.9,1.6,1.7));
    k.at(0,0,-4.15,Math.PI,()=>{ for (let i=0;i<7;i++) k.window(-14+i*4.67,2.6,1.2,1.1); });
  },

  desertgas(k) {
    k.box(-9.9,9.9,0,.8,-11.2,11.2,0xd79a6a,SLAB); k.box(-.8,8.4,.8,1.15,7.6,10.3,STONEWARE,SLAB);
    k.box(-7.6,5.0,.8,8.75,-9.2,-1.4,CREAM,STUCCO,'yY'); k.box(-7.65,5.05,.8,2.3,-9.25,-1.35,RED,STUCCO,'yY');
    k.box(-8,5.5,8.7,9.75,-9.4,-.6,RED,PLAIN,'',0xcbb9c9,SLAB); k.box(-8.06,5.56,9.1,9.3,-9.46,-.54,WHITE,PLAIN,'yY');
    k.at(0,0,-1.35,0,()=>{
      k.door(-2.15,.85,2.1,5.4,0x2f8f8a,{ trim:RED,light:.6,frame:.2 });
      for (const x of [-5.4,1.5]) k.window(x,3.2,1.9,3.1,{ trim:RED,bars:[1,2],frame:.2 });
      k.bar([-2.15,7.9,0],[-2.15,8.2,1],.12,.12,INK); k.drum(-2.15,1,[[.75,7.35],[.3,7.8],[.14,8.2]],10,INK); k.drum(-2.15,1,[[.02,7.25],[.4,7.37]],8,GOLD,GLOW);
    });
    for (const [x,yaw] of [[5,HALF],[-7.6,-HALF]]) k.at(x,0,-5.3,yaw,()=>k.window(0,3.2,2.1,3,{ trim:RED,bars:[1,2],frame:.2 }));
    k.at(0,0,-9.2,Math.PI,()=>{ for (const x of [-1.5,4]) k.window(x,3.2,1.9,2.6,{ trim:RED,bars:[1,1],frame:.2 }); });
    k.box(-.95,9.3,9.95,10.68,.7,10.2,WHITE,PLAIN,'',0xd8c4c6,SLAB); k.box(-1,9.35,10.2,10.42,.64,10.26,RED,PLAIN,'yY');
    for (const [x,z] of [[-.25,9.6],[7.75,9.6],[-.25,1.5],[7.1,1.5]]) { k.pole(x,z,.8,4.3,.24,RED,12); k.pole(x,z,4.3,9.95,.24,WHITE,12); }
    for (const x of [2.4,5.8]) k.pump(x,8.9,1.1,5.8,RED,0);
    for (const x of [2,6]) k.box(x-.6,x+.6,9.84,9.95,4.6,5.6,WHITE,GLOW,'Y');
    for (let i=0;i<4;i++) k.drum(-8.2,-.2,[[.55,.85+i*.52],[.95,.9+i*.52],[.95,1.3+i*.52],[.55,1.35+i*.52]],k.fine?16:8,INK);
  },

  lodge(k) {
    const roof=PINE, F=3;
    k.box(-5.95,5.95,0,1.2,-5.85,3.1,STONEWARE,STONE);
    k.box(-5.8,5.8,1.2,4.75,-5.7,F,WOOD,LOG,'yY');
    const gz=-1.35;
    k.at(0,0,gz,HALF,()=>k.prism([[-4.35,4.75],[4.35,4.75],[0,8.2]],-5.8,5.8,WOOD,LOG,null));
    if (k.fine) for (const x of [-5.8,5.8]) for (const z of [-5.7,F]) k.drum(x,z,[[.2,1.2],[.2,4.8]],8,0x9c5120);
    k.slope([6.1,4.4,-6],[-6.1,4.4,-6],[-6.1,8.46,-1.3],[6.1,8.46,-1.3],roof,SEAM,WOOD,.2);
    k.slope([-6.1,5.05,2.65],[6.1,5.05,2.65],[6.1,8.46,-1.3],[-6.1,8.46,-1.3],roof,SEAM,WOOD,.2);
    k.slope([-6.3,3.98,5.35],[6.3,3.98,5.35],[6.1,5.05,2.65],[-6.1,5.05,2.65],roof,SEAM,WOOD,.2);
    // Dormer
    k.box(-.75,2.05,5.0,6.1,0,3.0,WOOD,LOG,'yYz'); k.prism([[-.75,6.1],[2.05,6.1],[.65,7.2]],0,3.0,WOOD,LOG,null);
    k.slope([-1.15,5.85,-.4],[-1.15,5.85,3.4],[.65,7.42,3.4],[.65,7.42,-.4],roof,SEAM,WOOD,.18); k.slope([2.45,5.85,3.4],[2.45,5.85,-.4],[.65,7.42,-.4],[.65,7.42,3.4],roof,SEAM,WOOD,.18);
    k.at(0,0,3,0,()=>k.window(.65,5.2,1.1,1.05,{ trim:PINE }));
    // Porch
    k.box(-5.6,5.6,0,.95,F,4.9,STONEWARE,STONE,'yz'); k.box(-5.7,5.7,.95,1.2,F,5.05,WOOD,PLAIN,'z',0xa8652f,SEAM);
    for (const x of [-5.3,-.75,2.35,5.3]) k.drum(x,4.8,[[.17,1.2],[.17,4.05]],8,0x9c5120);
    k.bar([-5.6,3.95,4.8],[5.6,3.95,4.8],.26,.26,0x9c5120);
    k.rail([-5.3,4.8],[-.75,4.8],1.2,.85,0xa8652f,.32); k.rail([2.35,4.8],[5.3,4.8],1.2,.85,0xa8652f,.32); k.rail([-5.3,3],[-5.3,4.8],1.2,.85,0xa8652f,.32); k.rail([5.3,3],[5.3,4.8],1.2,.85,0xa8652f,.32);
    k.steps(-.55,2.15,1.2,5.05,5.95,5,0xa8652f,SEAM);
    k.at(0,0,F,0,()=>{ for (const x of [-3,3.75]) k.window(x,2.15,1.45,1.3,{ trim:PINE,bars:[1,1] }); k.door(.75,1.22,1.15,2.15,0x7c3a1c,{ trim:PINE,light:.35 }); if (k.fine) for (const x of [-.25,1.75]) k.lantern(x,2.6,.14); });
    for (const [x,yaw,s] of [[5.8,HALF,-1],[-5.8,-HALF,1]]) k.at(x,0,0,yaw,()=>{ k.window(s*1.35,2.1,1.2,1.35,{ trim:PINE }); k.window(s*-3.6,2.1,1.2,1.35,{ trim:PINE }); k.window(s*-2.4,5.05,1,1.3,{ trim:PINE }); });
    k.at(0,0,-5.7,Math.PI,()=>{ for (const x of [-3.2,0,3.2]) k.window(x,2.1,1.3,1.35,{ trim:PINE }); });
    k.box(5.15,6.15,0,8.9,-1.05,.05,STONEWARE,STONE); k.box(5.05,6.25,8.9,9.15,-1.15,.15,STONEWARE,SLAB,''); k.pole(5.65,-.5,9.15,9.46,.24,INK,8);
  }
};

// One house in this colour, the next in another.
const bodies={
  house_a:[0x62b7e6,0xf7a08c,0x86cfa4,0xffd36e,0xb79be8,0xf6efe0],
  house_b:[0xffd257,0x79cdd6,0xff9f7d,0xf3e9d8,0xa9d977,0xf59bb8],
  shop_a:[0xd9552f,0xb8432f,0xe07b45,0xa94b4e],
  shop_b:[0xff93b4,0x7fd0cb,0xffc46b,0xc4a2ee]
};

const vertex=`
  attribute vec4 tile;
  attribute vec2 wood;
  varying vec4 vTile;
  varying vec3 vLot;
  varying float vHome;
  flat varying vec2 vWood;
`;

const paint=`
  {
    vec3 at=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    float day=printLight.x, night=printLight.y;
    float kind=floor(mod(vWood.x+.5,32.)), seed=vWood.y;
    vec2 p=vTile.xy, size=vTile.zw, px=fwidth(p)+1e-4;
    vec3 hue=diffuseColor.rgb;
    float grain=texture2D(coastGrain,p*vec2(.017,.0053)+seed).r;
    float stroke=texture2D(coastGrain,p*vec2(.004,.027)+seed*3.).r;
    float wash=texture2D(coastGrain,(at.xz+at.yx*vec2(.9,1.2))*.0019).r;
    float groove=0., raise=0., glow=0.;

    if (kind==1.) {
      // Clapboard: each board has its own tone and a shadow under its lip.
      float row=p.y/.27, f=fract(row), fine=1.-smoothstep(.16,.5,px.y/.27);
      float tone=texture2D(coastGrain,vec2(floor(row)*.137+floor(p.x/3.1+floor(row)*.37)*.21,.5)).r;
      hue*=1.+.13*(tone-.5)*fine;
      groove=(1.-smoothstep(.07,.07+.13+px.y*2.,f))*.55*fine;
      raise=smoothstep(.70,.92,f)*.35*fine;
    } else if (kind==2.) {
      vec2 b=vec2(p.x/.62,p.y/.235); b.x+=.5*mod(floor(b.y),2.);
      vec2 f=fract(b), id=floor(b), e=px/vec2(.62,.235);
      float fine=1.-smoothstep(.18,.5,e.y), tone=texture2D(coastGrain,id*vec2(.173,.311)+.03).r;
      float joint=1.-smoothstep(.03,.03+.05+e.x,min(f.x,1.-f.x))*smoothstep(.07,.07+.10+e.y,min(f.y,1.-f.y));
      // The mortar shows here and there. Elsewhere the paint fills it.
      float worn=smoothstep(.40,.56,texture2D(coastGrain,p*.0061+seed).r);
      hue*=1.+(.42*(tone-.5)+.22*step(.80,tone))*fine;
      groove=joint*fine*mix(.10,.52,worn);
    } else if (kind==3.) {
      float row=p.y/.42, id=floor(row), fine=1.-smoothstep(.16,.5,px.y/.42);
      float x=p.x/.56+.5*mod(id,2.)+.3*fract(id*.37), f=fract(row), g=fract(x);
      float tone=texture2D(coastGrain,vec2(floor(x)*.193,id*.271)).r;
      float lip=.10+.07*(tone-.5);
      hue*=1.+(.36*(tone-.5)+.25*step(.84,tone))*fine;
      groove=max((1.-smoothstep(lip,lip+.12+px.y*2.,f))*.62,(1.-smoothstep(.03,.07+px.x/.56,min(g,1.-g)))*.34*step(f,.8))*fine;
      raise=smoothstep(.72,.93,f)*.30*fine;
    } else if (kind==4.) {
      hue*=.95+.12*smoothstep(.38,.62,texture2D(coastGrain,p*.0047+seed).r);
      hue=mix(hue,hue*vec3(.86,.74,.88),.55*smoothstep(.57,.70,texture2D(coastGrain,p*vec2(.0081,.0023)+.4).r));
    } else if (kind==6.) {
      float u=p.x/.46, f=fract(u), fine=1.-smoothstep(.2,.55,px.x/.46);
      float tone=texture2D(coastGrain,vec2(floor(u)*.171,.3)).r;
      hue*=1.+.20*(tone-.5)*fine;
      groove=(1.-smoothstep(.05,.13+px.x*2.,f))*.55*fine;
      raise=(smoothstep(.10,.17,f)-smoothstep(.17,.30,f))*.40*fine;
    } else if (kind==7.) {
      float row=p.y/.40, f=fract(row), fine=1.-smoothstep(.2,.6,px.y/.40);
      float tone=texture2D(coastGrain,vec2(floor(row)*.197,p.x*.004)).r;
      hue*=1.+.30*(tone-.5);
      N=normalize(N+vec3(0.,(f-.5)*1.5*fine,0.));
      groove=(1.-smoothstep(.05,.20,min(f,1.-f)))*.60*fine+.22*step(.66,texture2D(coastGrain,p*vec2(.004,.061)).r)*fine;
      raise=smoothstep(.62,.78,f)*(1.-smoothstep(.78,.9,f))*.5*fine;
    } else if (kind==8.) {
      // Fieldstones: the nearest of nine points.
      vec2 g=p/.62, id=floor(g); float a=9., b=9.; vec2 who=id;
      for (int i=-1;i<2;i++) for (int j=-1;j<2;j++) {
        vec2 c=id+vec2(float(i),float(j)), o=vec2(texture2D(coastGrain,c*vec2(.137,.311)+.02).r,texture2D(coastGrain,c*vec2(.271,.173)+.52).r);
        float d=length(g-c-.5-(o-.5)*.7);
        if (d<a) { b=a; a=d; who=c; } else if (d<b) b=d;
      }
      float fine=1.-smoothstep(.2,.6,px.x/.62), tone=texture2D(coastGrain,who*vec2(.093,.217)).r;
      hue*=1.+.55*(tone-.5)*fine; hue=mix(hue,hue*vec3(1.14,.93,.82),step(.6,tone)*.6);
      groove=(1.-smoothstep(.05,.16,b-a))*.62*fine;
    } else if (kind==10.) {
      hue=mix(hue,vec3(1.,.93,.78),step(.5,fract(p.x/1.07)));
    } else if (kind==11.) {
      vec2 f=abs(fract(p/2.4+.5)-.5)*2.4;
      groove=(1.-smoothstep(.02,.05+px.x,min(f.x,f.y)))*.35*(1.-smoothstep(.1,.5,px.x));
      hue*=.93+.13*smoothstep(.42,.60,texture2D(coastGrain,p*.0041+seed).r);
    } else if (kind==12.) {
      // Ribbed steel: bands of sky and ground in every rib.
      float f=fract(p.y/.21), fine=1.-smoothstep(.2,.6,px.y/.21);
      hue*=mix(1.,.72+.50*smoothstep(.25,.75,f),fine);
      groove=(1.-smoothstep(.04,.14,f))*.45*fine; raise=smoothstep(.7,.85,f)*.55*fine;
    }

    // Only what the sun reaches directly counts as lit. This also picks up
    // the shadows of the trees and of the building itself.
    float direct=dot(reflectedLight.directDiffuse,vec3(.3,.5,.2)), ambient=dot(reflectedLight.indirectDiffuse,vec3(.3,.5,.2));
    float reach=direct/max(direct+ambient,1e-4);
    float lit=smoothstep(.27,.50,reach+.15*(stroke-.5)+.10*(wash-.5));
    vec3 shade=hue*mix(vec3(.44,.30,.72),vec3(.44,.48,.76),day)+vec3(.006,.004,.018);
    vec3 warm=hue*mix(vec3(1.08,.80,.76),vec3(1.16,1.08,.95),day);
    vec3 c=mix(shade,warm,lit);
    // Broad dry strokes, and paint worn pale along the corners.
    c*=1.+(kind==11. ? .0 : kind==4. ? .06 : .15)*(smoothstep(.36,.64,stroke)-.5);
    if (size.x>0. && kind!=5. && kind!=13. && kind!=9.) {
      vec2 q=min(p,size-p); float d=min(q.x,q.y), wide=.045+.05*grain;
      float worn=(1.-smoothstep(wide*.5,wide+px.x+px.y,d))*step(.2,min(size.x,size.y))*(1.-smoothstep(.05,.2,max(px.x,px.y)));
      c=mix(c,min(hue*1.5+.05,vec3(1.1))*mix(.55,1.05,lit),.38*worn);
    }
    c=mix(c,shade*.38+vec3(.008,.004,.02),groove);
    c+=hue*raise*(.12+.38*lit);
    // Undersides, and the violet shade that gathers near the ground.
    c*=mix(1.,.55,smoothstep(.4,.9,-N.y));
    c=mix(c,c*vec3(.66,.55,.80),.60*(1.-smoothstep(.0,1.3,vLot.y+.5*(grain-.5)))*step(abs(N.y),.6));

    if (kind==5. || kind==13.) {
      // Glass: a slip of sky, a room behind it and two hard glints.
      vec2 q=p/max(size,vec2(.01)); if (size.x<=0.) q=fract(p/vec2(1.4,2.));
      if (size.x>5.) q.x=fract(p.x/1.37);
      vec3 V=normalize(at-cameraPosition);
      float slide=dot(V,vec3(N.z,0.,-N.x))*.9+dot(V,vec3(0.,1.,0.))*.5;
      vec3 sky=mix(vec3(.36,.74,.98),vec3(.98,.86,.72),smoothstep(.1,1.,1.-q.y+.2*(grain-.5)));
      sky=mix(vec3(.90,.42,.50),sky,.25+.75*day);
      vec3 room=diffuseColor.rgb*.30;
      float home=fract(seed*7.3+vHome);
      if (kind==5.) {
        // Curtains in some of the rooms.
        float drape=step(.35,home)*smoothstep(.0,.02,abs(q.x-.5)-(.24+.10*q.y+.012*sin(q.y*19.)));
        room=mix(room,mix(vec3(.93,.80,.66),vec3(.96,.62,.60),step(.7,home))*(.62+.25*sin(q.x*70.)*.5),drape*.85);
      } else {
        // Shelves and boxes in a shop window.
        vec2 g=vec2(q.x*4.6,q.y*2.4); float t=texture2D(coastGrain,floor(g)*vec2(.31,.17)+seed).r;
        vec2 f=fract(g); float item=step(.12,f.x)*step(f.x,.86)*step(f.y,.15+.6*t)*step(.50,t)*step(q.y,.8);
        room=mix(room*1.2,mix(vec3(.90,.36,.38),mix(vec3(.98,.74,.30),vec3(.28,.70,.68),step(.55,t)),step(.48,t))*.62,item);
        room=mix(room,vec3(.18,.10,.20),(1.-smoothstep(.02,.07,f.y))*step(q.y,.8));
      }
      float facing=abs(dot(normal,normalize(vViewPosition)));
      float mirror=mix(.62,.20,facing)*(.55+.45*q.y);
      c=mix(room*(.5+.7*coastLight),sky*(.35+.65*coastLight),mirror*(1.-.8*night));
      float wide=clamp(size.x,.4,2.4), g=(q.x*wide+q.y*size.y*.62)/wide+slide;
      float glint=max(smoothstep(.0,.015,abs(fract(g*.62)-.5)-.40)*.0+step(abs(fract(g*.55)-.5),.075),step(abs(fract(g*.55+.16)-.5),.022));
      c+=glint*vec3(.50,.52,.50)*coastLight*(.35+.65*day)*(1.-night)*.62;
      // Dusk: the lamps come on in most of the rooms.
      float on=night*step(fract(home*5.7+.13),.74);
      c=mix(c,mix(vec3(1.35,.62,.22),vec3(1.65,1.08,.48),q.y*.5+.5*(1.-abs(q.x-.5)))*mix(vec3(1.),room*2.4+.35,.55),on);
      c=max(c,diffuseColor.rgb*.22*night);
      glow=on;
    } else {
      if (kind==9.) { c=hue*mix(.72+.35*lit,1.75,night); glow=night; }
      c+=mix(vec3(.18,.06,.10),vec3(.05,.08,.10),day)*pow(1.-abs(dot(normal,normalize(vViewPosition))),4.)*lit;
    }
    c*=mix((.16+.92*coastLight)*mix(1.,.62,night),1.,max(glow,(kind==5.||kind==13.)?.6:0.));
    outgoingLight=c+outgoingLight*(.12+.40*night)*(1.-glow);
  }`;

// The same paint for things that were made without it: benches, a riverboat,
// the pits. They have no boards or bricks, only their own colours.
export function paintProp(mat,light) {
  brush(mat,'prop',light,sh=>{
    sh.fragmentShader=lightGLSL+sh.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 propAt=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
      vec4 vTile=vec4(propAt.x+propAt.z,propAt.y,0.,0.); vec2 vWood=vec2(4.,.31); vec3 vLot=vec3(0.,9.,0.); float vHome=0.;
      `+paint+'\n#include <opaque_fragment>');
  });
}

export function buildTown(game,{ SimpleShade },light,warm) {
  const T=window.THREE, { World, InstLod, ShadowNear, BLD_HQ }=window;
  if (!BLD_HQ || !World.bldHQ) return null;
  const mat=new T.MeshLambertMaterial({ vertexColors:true });
  mat.name='Coast town';
  brush(mat,'town',light,sh=>{
    sh.vertexShader=vertex+sh.vertexShader
      // Only walls marked for it take the colour of the lot.
      .replace('#include <color_vertex>',`vColor=color;
        #ifdef USE_INSTANCING_COLOR
          if (wood.x>31.5) vColor*=instanceColor;
        #endif`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vTile=tile; vWood=wood; vLot=position-vec3(0.,uv.y,0.); vHome=0.;
        #ifdef USE_INSTANCING
          vHome=fract(dot(instanceMatrix[3].xz,vec2(.137,.311)));
        #endif`);
    sh.fragmentShader=lightGLSL+`varying vec4 vTile; varying vec3 vLot; varying float vHome; flat varying vec2 vWood;\n`
      +sh.fragmentShader.replace('#include <opaque_fragment>',paint+'\n#include <opaque_fragment>');
  });
  const made={};
  const build=(key,fine)=>made[key+fine]??=(()=>{ const k=new Kit(fine); plans[key](k); return k.geometry(); })();

  // Take the scans out, with the shadow-only copies of them.
  const keyOf=new Map();
  for (const key in plans) {
    const A=BLD_HQ[key];
    if (!A) continue;
    keyOf.set(A.mat,key);
    const sim=SimpleShade.simOf.get(A.mat);
    if (sim) keyOf.set(sim,key);
  }
  const sets=new Map();
  for (const S of InstLod.sets) if (keyOf.has(S.hi.material)) sets.set(S,keyOf.get(S.hi.material));
  const kept=new Set([...sets.keys()].flatMap(S=>[S.hi,S.lo]));
  const old=[], spots=new Map();
  game.scene.updateMatrixWorld(true);
  game.scene.traverse(o=>{
    if (!o.isMesh || kept.has(o) || !keyOf.has(o.material)) return;
    old.push(o);
    // Merged copies are already in world space. The originals and their
    // shadow twins still know where they stood.
    const { geo }=BLD_HQ[keyOf.get(o.material)];
    if (!o.isInstancedMesh && (o.geometry===geo || o.geometry===geo.userData.lod)) {
      const p=new T.Vector3().setFromMatrixPosition(o.matrixWorld);
      spots.set([keyOf.get(o.material),Math.round(p.x),Math.round(p.z)].join(),[keyOf.get(o.material),o.matrixWorld.clone()]);
    }
  });
  for (const o of old) { ShadowNear.only.delete(o); o.removeFromParent(); }

  const all=[];
  for (const [key,matrix] of spots.values()) {
    const mesh=new T.Mesh(build(key,true),mat);
    matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);
    mesh.name='coast '+key;
    mesh.castShadow=mesh.receiveShadow=true;
    game.scene.add(mesh);
    all.push(mesh);
  }
  for (const [S,key] of sets) {
    const colors=bodies[key].map(c=>new T.Color(c));
    S.hi.geometry=build(key,true); S.lo.geometry=build(key,false);
    // Neighbours along a street should differ.
    for (let i=0;i<S.n;i++) colors[Math.floor(Math.abs(S.xyz[i*3]*.071+S.xyz[i*3+2]*.113)*7.3+i)%colors.length].toArray(S.cols,i*3);
    for (const m of [S.hi,S.lo]) { m.material=mat; m.boundingSphere=m.boundingBox=null; m.instanceColor.needsUpdate=true; }
    S.nHi=-1;
    all.push(S.hi);
  }
  for (const P of ShadowNear.pools.values()) {
    const key=keyOf.get(P.mat);
    if (!key) continue;
    if (P.out) { ShadowNear.only.delete(P.out); P.out.removeFromParent(); P.out.dispose(); P.out=null; }
    P.geo=build(key,false); P.mat=mat;
  }
  ShadowNear.cx=1e9;
  InstLod.cx=1e9;
  for (const mesh of all) if (mesh.name==='coast cinema') letterCinema(mesh);
  // The scans' pictures would never be drawn again.
  for (const [m] of keyOf) for (const slot of ['map','roughnessMap','metalnessMap','aoMap','emissiveMap']) m[slot]?.dispose();
  if (all.length) warm.push(all[0],...all.filter(o=>o.isInstancedMesh).slice(0,1));
  return { mat,made,all };
}

// The changeable letters on the marquee, and the painted advertisement on the
// long wall.
function letterCinema(mesh) {
  const T=window.THREE, page=document.createElement('canvas');
  page.width=1024; page.height=256;
  const c=page.getContext('2d');
  c.fillStyle='#fff3d6'; c.fillRect(0,0,1024,256);
  c.fillStyle='#e9cfae'; for (const y of [84,168]) c.fillRect(0,y,1024,4);
  c.textAlign='center'; c.textBaseline='middle';
  c.fillStyle='#b52450'; c.font='900 74px Arial'; c.fillText('NOW SHOWING',512,66,900);
  c.fillStyle='#22183c'; c.font='900 126px Arial'; c.fillText('MAGENTA ’67',512,172,940);
  const print=new T.CanvasTexture(page);
  print.colorSpace=T.SRGBColorSpace; print.anisotropy=4;
  const pos=[], uv=[], idx=[];
  for (const [a,b] of [[[-5.42,6.44],[-.17,7.47]],[[.17,7.47],[5.42,6.44]]]) {
    const k=pos.length/3;
    pos.push(a[0],3.73,a[1], b[0],3.73,b[1], b[0],5.02,b[1], a[0],5.02,a[1]);
    uv.push(0,0, 1,0, 1,1, 0,1);
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  const panel=new T.BufferGeometry();
  panel.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  panel.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  panel.setIndex(idx); panel.computeVertexNormals();
  const lit=new T.MeshLambertMaterial({ map:print, emissive:0xffe2b0, emissiveMap:print, emissiveIntensity:0 });
  lit.color.setScalar(1.75); // Lit from behind by day too.
  (window.World.glowMats??=[]).push(lit);
  mesh.add(new T.Mesh(panel,lit));

  const poster=new T.TextureLoader().load('coast/cinema.svg');
  poster.colorSpace=T.SRGBColorSpace; poster.anisotropy=4;
  const sheet=new T.PlaneGeometry(10.3,2.98), at=sheet.attributes.uv;
  for (let i=0;i<at.count;i++) at.setY(i,.375+.625*at.getY(i));
  const wall=new T.Mesh(sheet,new T.MeshLambertMaterial({ map:poster, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2 }));
  wall.position.set(-5.83,3.29,-.59); wall.rotation.y=-Math.PI/2; wall.receiveShadow=true;
  mesh.add(wall);
}

import { brush, lightGLSL } from './brush.js?v=14';
import { Kit, paintProp, PLAIN, SIDING, BRICK, SHINGLE, STUCCO, GLASS, SEAM, LOG, STONE, GLOW, STRIPE, SLAB, STEEL, SHOP,
  WHITE, CREAM, TEAL, MAGENTA, INK, STONEWARE, ORANGE, NAVY, SILVER, WOOD, PINE, GOLD } from './town.js?v=14';

// Magnolia Bluff, Wharf Row, Mossport and the chalet by Glass Lake. The game
// says where each building stands and how big it is (World.plots). These fill
// the same lots, so the car still meets the walls where it sees them.

const HALF=Math.PI/2, IRON=0x33274a;

const walls=[0xc4492f,0x8d7f9b,0xb65a35,0xff9f8c,0xffd06a,0x7fd3b0,0x82bdf0,0xf8e6c8];
const shutters=[0x1f6e62,0x3a3260,0x2b5d8a,0x187a78,0xd4483a,0x2a6f8f,0x3a4a9c,0xb4336f];
const doors=[0xf2b03c,0xd61f78,0x17a3a6,0xc8372f,0x2b63c4,0xd61f78,0xf2913c,0x17a3a6];

// Fronts face +z on z=0. The house runs back to -d.
function townhouse(k,p) {
  const { w,H,d,dx,hp,gy,n,style }=p, kind=p.brick?BRICK:STUCCO, wall=walls[style], shut=shutters[style], base=H*.18;
  const top=H-.12, trim=style===7?0xfffaf0:WHITE;
  k.box(-w/2,w/2,-.3,base-.12,-d,.05,p.brick?0xb7a3ae:0xd9c3c4,STONE,'yY');
  k.box(-w/2,w/2,base-.12,H,-d,0,wall,kind,'yY');
  // A flat roof behind its own low walls.
  k.box(-w/2+.05,w/2-.05,H-.35,H-.25,-d+.05,-.1,0x8b7a9d,SLAB,'y');
  k.box(-w/2,w/2,base-.14,base+.02,.0,.12,trim,PLAIN,'z');
  // Cornice, on brackets.
  k.box(-w/2-.04,w/2+.04,top-.55,top-.30,0,.24,trim,PLAIN,'z');
  k.box(-w/2-.08,w/2+.08,top-.05,top+.22,-.30,.68,trim,PLAIN,'');
  k.box(-w/2-.05,w/2+.05,top-.30,top-.05,0,.46,trim,PLAIN,'zY');
  if (k.fine) { const m=Math.round(w/.72); for (let i=0;i<=m;i++) { const x=-w/2+.12+(w-.24)*i/m; k.box(x-.08,x+.08,top-.52,top-.05,.22,.60,trim,PLAIN,'zY'); } }
  if (style===3 || style===6) k.at(0,0,.02,0,()=>k.prism([[-w*.24,top+.2],[w*.24,top+.2],[0,top+1.15]],-.2,.34,trim,PLAIN,trim));
  if (style===1 || style===4) for (const s of [-1,0,1]) k.box(s*(w/2-.25)-.2,s*(w/2-.25)+.2,top+.2,top+.75,-.25,.2,trim,PLAIN,'');
  // Three bays.
  const bays=[-w/3,0,w/3], ww=Math.min(1.12,w*.145), lintel=x=>y=>{ if (p.brick) k.box(x-ww/2-.24,x+ww/2+.24,y,y+.24,0,.16,CREAM,PLAIN,'z'); };
  k.at(0,0,0,0,()=>{
    for (const x of bays) {
      const up=[[.765,.145],[.485,.19]];
      for (const [a,b] of up) { k.window(x,H*a,ww,H*b,{ trim,bars:[1,1],shutters:shut,head:!p.brick }); lintel(x)(H*(a+b)+.15); }
      if (Math.abs(x-dx)<.3) {
        const h=Math.min(2.55,H*.21);
        k.at(0,0,.02,0,()=>{
          k.window(dx,hp+h-.1,1.15,.95,{ trim,arch:1,sill:false });
          k.door(dx,hp-.02,1.15,h,doors[style],{ trim,light:.22,frame:.2 });
        });
        for (const s of [-1,1]) k.box(dx+s*.92-.13,dx+s*.92+.13,hp-.02,hp+h+.15,0,.3,trim,PLAIN,'yz');
        if (k.fine) { k.lantern(dx-1.28,hp+1.75,.16); }
      } else { k.window(x,H*.225,ww*1.06,H*.19,{ trim,bars:[1,2],shutters:shut,head:!p.brick }); lintel(x)(H*.415+.15); }
      if (Math.abs(x-dx)>.3) k.window(x,H*.055,.95,H*.075,{ trim,bars:[1,0],head:false });
    }
  });
  k.at(0,0,-d,Math.PI,()=>{ for (const x of bays) for (const [a,b] of [[.765,.13],[.485,.17],[.225,.17]]) k.window(x,H*a,ww,H*b,{ trim }); });
  // The end walls of a row have windows too.
  for (const [open,x,yaw] of [[p.openL,-w/2,-HALF],[p.openR,w/2,HALF]]) if (open) k.at(x,0,-d/2,yaw,()=>{ for (const u of [-d*.27,d*.27]) for (const [a,b] of [[.765,.13],[.485,.17],[.225,.17]]) k.window(u,H*a,ww,H*b,{ trim,shutters:shut }); });
  const side=(Math.round(p.x*7)&1)*2-1;
  k.chimney(side*(w/2-.62),-d*.3,H-.4,H+1.75,.95,0xb8492f); k.chimney(-side*(w/2-.6),-d*.75,H-.4,H+1.35,.8,0xb8492f);
  // Stoop
  const stone=0xe9d6d2, rise=hp-gy;
  k.box(dx-.95,dx+.95,-.3,hp,.02,1.3,stone,SLAB,'yz');
  for (let j=1;j<n;j++) k.box(dx-.85,dx+.85,-.3,hp-j*rise/n,1.3+(j-1)*.3,1.3+j*.3,stone,SLAB,'yz');
  const z1=1.3+(n-1)*.3;
  for (const s of [-.88,.88]) {
    k.bar([dx+s,hp+.92,.05],[dx+s,hp+.92,1.3],.08,.06,IRON); k.bar([dx+s,hp+.92,1.3],[dx+s,gy+.98,z1],.08,.06,IRON);
    const m=k.fine?9:3;
    for (let j=0;j<=m;j++) { const t=j/m, z=1.3+(z1-1.3)*t, y=hp+(gy+.05-hp)*t; k.box(dx+s-.025,dx+s+.025,y-.05,y+.93,z-.025,z+.025,IRON,PLAIN,'yY'); }
    if (k.fine) { for (let j=0;j<4;j++) k.box(dx+s-.02,dx+s+.02,hp,hp+.92,.15+j*.32,.19+j*.32,IRON,PLAIN,'yY'); k.drum(dx+s,z1,[[.09,gy],[.09,gy+1.02],[.13,gy+1.08],[.02,gy+1.22]],8,IRON); }
  }
  if (p.balcony) {
    const y=H*.4531, b=w-.5;
    k.box(-b/2,b/2,y-.14,y,0,1.02,IRON,PLAIN,'z');
    for (const s of k.fine?[-1,-.33,.33,1]:[-1,1]) k.bar([s*(b/2-.15),y-.75,.05],[s*(b/2-.15),y-.1,.9],.07,.07,IRON);
    k.rail([-b/2,1],[b/2,1],y,.98,IRON,.16); k.rail([-b/2,0],[-b/2,1],y,.98,IRON,.16); k.rail([b/2,1],[b/2,0],y,.98,IRON,.16);
    // Window boxes hang on the rail.
    for (const x of [-w/3,0,w/3]) {
      k.box(x-.5,x+.5,y+.5,y+.72,1.02,1.26,0x8d3f33,PLAIN,'z');
      for (let i=0;i<(k.fine?6:2);i++) { const u=x-.4+i*(k.fine?.16:.8), f=[0xff4f8d,0xffc845,0xffffff,0xff7a4a][(i+style)%4]; k.drum(u,1.15,[[.02,y+.66],[.15,y+.76],[.12,y+.92],[.01,y+1.0]],5,[0x2f9e52,i%2?0x2f9e52:f,i%2?0x3fb35c:f]); }
    }
  }
}

const mills=[{ wall:0xb9402c,trim:CREAM },{ wall:0x9a5638,trim:0xf3dcb4 },{ wall:0xe0b478,trim:0xfff3df },{ wall:0x8c4f52,trim:0xf6dfc4 }];

function warehouse(k,p) {
  const { w,H,d,nb,style }=p, { wall,trim }=mills[style], bay=w/nb, base=.45;
  const s0=4.65, storey=(H-1.5-s0)/3, ww=1.65, wh=storey*.70;
  k.box(-w/2,w/2,0,H-.3,-d,0,wall,BRICK,'yY');
  k.box(-w/2,w/2,H-.9,H-.8,-d+.1,-.1,0x8b7a9d,SLAB,'y');
  k.box(-w/2-.02,w/2+.02,0,base,0,.28,STONEWARE,STONE,'yz');
  // Piers stand proud between the bays, up to an arcade under the cornice.
  for (let i=0;i<=nb;i++) { const x=-w/2+i*bay, a=Math.max(-w/2,x-.36), b=Math.min(w/2,x+.36);
    k.box(a,b,base,H-1.25,0,.24,wall,BRICK,'yYz'); k.box(a-.05,b+.05,base,base+.75,0,.34,STONEWARE,STONE,'yz'); k.box(a-.05,b+.05,H-1.5,H-1.2,0,.34,trim,PLAIN,'z');
    if (k.fine) k.box(a-.04,b+.04,s0-.42,s0-.12,0,.36,trim,PLAIN,'z'); }
  k.box(-w/2,w/2,s0-.12,s0+.16,0,.32,trim,PLAIN,'z');
  k.box(-w/2-.05,w/2+.05,H-1.2,H-.85,0,.38,trim,PLAIN,'z'); k.box(-w/2-.12,w/2+.12,H-.42,H-.08,-.4,.86,trim,PLAIN,''); k.box(-w/2-.05,w/2+.05,H-.85,H-.42,-.3,.42,wall,BRICK,'yY');
  if (k.fine) { const m=nb*5; for (let i=0;i<=m;i++) { const x=-w/2+.2+(w-.4)*i/m; k.box(x-.1,x+.1,H-.82,H-.42,.4,.78,trim,PLAIN,'zY'); } }
  if (nb>3) k.prism([[-bay*.9,H-.1],[bay*.9,H-.1],[bay*.9,H+.35],[0,H+1.25],[-bay*.9,H+.35]],-.35,.3,trim,STUCCO,trim);
  for (let i=0;i<nb;i++) {
    const x=-w/2+(i+.5)*bay;
    // Shop under a stone arch
    const pane=[TEAL,MAGENTA,0x2b63c4,0xc8372f,PINE][(i+style*2)%5];
    k.at(0,0,.03,0,()=>k.window(x,base,2.95,3.75,{ trim,arch:.92,kind:SHOP,glass:0x54758c,frame:.28,sill:false }));
    k.box(x-1.47,x+1.47,base,base+.62,.1,.30,pane,SEAM,'yz'); k.box(x-1.47,x+1.47,2.72,2.86,.1,.24,pane,PLAIN,'z');
    if (k.fine) for (const u of [-.62,.62]) k.box(x+u-.05,x+u+.05,base+.6,2.75,.1,.24,pane,PLAIN,'yYz');
    if (i%2===0) k.at(0,0,.14,0,()=>k.door(x,.32,1.14,2.42,pane,{ trim:pane,light:.66,frame:.09 }));
    for (let f=0;f<3;f++) k.window(x,s0+.42+f*storey,ww,wh,{ trim,arch:f<2?1:.6,frame:.17 });
    if (p.awning!==undefined) {
      const c=[0xd61f78,0x17a3a6,0xf0692e,0x2b63c4,0xf2b03c][(style*2+(p.x>>4))%5], y=4.32;
      k.slope([x-1.86,y-.86,2.0],[x+1.86,y-.86,2.0],[x+1.86,y,.30],[x-1.86,y,.30],c,STRIPE,WHITE,.04);
      k.quad([x-1.86,y-1.16,2.0],[x+1.86,y-1.16,2.0],[x+1.86,y-.86,2.0],[x-1.86,y-.86,2.0],c,STRIPE);
    } else if (k.fine && i<nb-1) { k.lantern(x+bay/2,2.75,.52); k.box(x+bay/2-.03,x+bay/2+.03,3.05,3.13,.24,.55,INK,PLAIN,'z'); }
  }
  // An iron gallery along one floor of some of them
  if (style===0 || style===3) {
    const y=s0+storey+.22;
    k.box(-w/2+.3,w/2-.3,y-.12,y,.2,1.5,IRON,PLAIN,'z'); k.rail([-w/2+.3,1.46],[w/2-.3,1.46],y,1,IRON,.2);
    for (const s of [-1,1]) k.rail([s*(w/2-.3),.2],[s*(w/2-.3),1.46],y,1,IRON,.2);
    for (let i=0;i<=nb;i++) { const x=Math.max(-w/2+.5,Math.min(w/2-.5,-w/2+i*bay)); k.bar([x,y-1.1,.25],[x,y-.1,1.4],.1,.1,IRON); }
  }
  k.at(0,0,-d,Math.PI,()=>{ for (let i=0;i<nb;i++) for (let f=1;f<3;f++) k.window(-w/2+(i+.5)*bay,s0+.42+f*storey,ww,wh,{ trim,arch:.6 }); });
  for (const [x,yaw] of [[w/2,HALF],[-w/2,-HALF]]) k.at(x,0,-d/2,yaw,()=>{ for (const u of [-4,0,4]) for (let f=1;f<3;f++) k.window(u,s0+.42+f*storey,1.4,wh*.9,{ trim,arch:.6 }); });
  for (const s of [-1,1]) k.chimney(s*(w/2-1.3),-d*.55,H-.9,H+1.9,1.05,0xb8492f);
  if (style===2 || nb===6) { // water tank
    const x=w*.18, z=-d*.6; for (const a of [-1,1]) for (const b of [-1,1]) k.bar([x+a*1.1,H-.9,z+b*1.1],[x+a*.85,H+1.7,z+b*.85],.14,.14,INK);
    k.drum(x,z,[[1.45,H+1.7],[1.4,H+4.1]],k.fine?18:9,WOOD,SEAM); k.drum(x,z,[[1.65,H+4.05],[.05,H+5.3]],k.fine?18:9,0x5a4a72,SEAM); for (const y of [2.1,2.9,3.7]) k.drum(x,z,[[1.47,H+y],[1.47,H+y+.09]],k.fine?18:9,INK);
  } else k.box(-1.4,.9,H-.9,H+.5,-d*.6,-d*.42,SILVER,STEEL);
}

const cabins=[0x2fbdb4,0xff7f66,0xffcb4d,0xb08cf0,0x86dba0,0x6fbdf5,0xffa765,0xff8fb5,0xfff3df,0x4fd0b0];
function cottage(k,p) {
  const { w,dp,gy }=p, fl=2.5, bh=3.2, pd=2.6, e=fl+bh, back=-pd-dp;
  const wall=cabins[Math.abs(Math.round(p.x*3.1+p.z*1.7))%cabins.length], roof=[0xd5463c,0x3f8f86,0x5b6079,0xe9e2ea,0x2f6f9e][Math.abs(Math.round(p.x*1.3+p.z*2.9))%5];
  const shut=[0x1d7f8c,0xfff3df,0xd61f78,0x2b63c4][Math.abs(Math.round(p.z*1.9))%4], post=0x8a5a4a;
  for (const x of [-w/2+.3,0,w/2-.3]) for (const z of [.05,-pd-.15,-pd-dp/2-.15,back+.15]) k.box(x-.15,x+.15,-.4,fl-.25,z-.15,z+.15,post);
  if (k.fine) for (const x of [-w/2+.3,w/2-.3]) { k.bar([x,.3,-pd-.15],[x,fl-.4,-pd-dp/2-.15],.09,.09,post); k.bar([x,fl-.4,-pd-dp/2-.15],[x,.3,back+.15],.09,.09,post); }
  // A lattice skirt round the back half
  k.box(-w/2,w/2,fl-.32,fl,back-.05,.12,WHITE,PLAIN,'',0xc98f78,SEAM);
  k.box(-w/2,w/2,fl,e,back,-pd,wall,SIDING,'yY');
  if (k.fine) for (const x of [-w/2,w/2]) for (const z of [back,-pd]) k.box(x-.1,x+.1,fl,e,z-.1,z+.1,WHITE,PLAIN,'yY');
  k.at(0,0,-pd,0,()=>{
    for (const x of [-w/3,w/3]) k.window(x,fl+.85,1.05,1.45,{ shutters:shut });
    k.door(0,fl+.02,1.05,2.15,[MAGENTA,0xf2b03c,0x17a3a6,0xc8372f][Math.abs(Math.round(p.x))%4],{ light:.45 });
    if (k.fine) k.lantern(.85,fl+1.75,.14);
  });
  for (const [x,yaw,s] of [[w/2,HALF,-1],[-w/2,-HALF,1]]) k.at(x,0,-pd-dp/2,yaw,()=>{ for (const u of [-dp*.22,dp*.22]) k.window(u,fl+.85,1.0,1.4,{ shutters:shut }); });
  k.at(0,0,back,Math.PI,()=>{ for (const x of [-w/4,w/4]) k.window(x,fl+.95,1.05,1.3); });
  const o=.5, X=w/2+o, z0=back-o, z1=-pd+o*.6, zm=(z0+z1)/2, y=e-.06, r=e+2.35;
  if (p.hip) {
    const a=Math.max(.4,X-(z1-z0)/2), A=[-X,y,z1],B=[X,y,z1],C=[X,y,z0],D=[-X,y,z0],E=[-a,r,zm],F=[a,r,zm], run=(z1-z0)/2;
    k.quad(A,B,F,E,roof,SEAM); k.quad(C,D,E,F,roof,SEAM); k.face([B,C,F],roof,SEAM,[[0,0],[2*run,0],[run,run]]); k.face([D,A,E],roof,SEAM,[[0,0],[2*run,0],[run,run]]);
    k.quad([D[0],y-.02,D[2]],[C[0],y-.02,C[2]],[B[0],y-.02,B[2]],[A[0],y-.02,A[2]],WHITE);
    k.box(-X,X,y-.2,y+.03,z1-.06,z1+.05,WHITE,PLAIN,''); k.box(-X,X,y-.2,y+.03,z0-.05,z0+.06,WHITE,PLAIN,''); for (const s of [-1,1]) k.box(s*X-.06,s*X+.06,y-.2,y+.03,z0,z1,WHITE,PLAIN,'');
    k.box(-a-.1,a+.1,r-.05,r+.08,zm-.1,zm+.1,roof,PLAIN,'');
  } else {
    k.prism([[-w/2,e],[w/2,e],[0,r-.12]],back,-pd,wall,SHINGLE,null);
    k.slope([-X,y-.12,z0],[-X,y-.12,z1],[0,r,z1],[0,r,z0],roof,SEAM); k.slope([X,y-.12,z1],[X,y-.12,z0],[0,r,z0],[0,r,z1],roof,SEAM);
    k.at(0,0,-pd,0,()=>k.window(0,e+.62,.72,.8,{ arch:1,sill:false }));
  }
  // Porch
  k.slope([-w/2-.2,fl+2.52,.45],[w/2+.2,fl+2.52,.45],[w/2+.2,e-.12,-pd+.02],[-w/2-.2,e-.12,-pd+.02],roof,SEAM,WHITE,.12);
  k.box(-w/2,w/2,fl+2.34,fl+2.56,-.12,.08,WHITE,PLAIN,'');
  for (const x of [-w/2+.12,-.95,.95,w/2-.12]) { k.box(x-.085,x+.085,fl,fl+2.4,-.12,.05,WHITE,PLAIN,'yY'); if (k.fine) { k.box(x-.14,x+.14,fl,fl+.2,-.17,.1,WHITE); for (const s of [-1,1]) if (Math.abs(x+s*.5)<w/2) k.bar([x,fl+1.95,-.03],[x+s*.45,fl+2.36,-.03],.07,.07,WHITE); } }
  k.rail([-w/2+.12,-.03],[-.95,-.03],fl,.88,WHITE,.2); k.rail([.95,-.03],[w/2-.12,-.03],fl,.88,WHITE,.2); for (const s of [-1,1]) k.rail([s*(w/2-.06),-pd],[s*(w/2-.06),-.03],fl,.88,WHITE,.2);
  // Steps, open at the back
  const n=9; for (let i=0;i<n;i++) { const t=(i+.5)/n, h=fl+(gy-fl)*t; k.box(-.68,.68,h-.07,h+.03,.05+t*3,.39+t*3,0xc98f78,PLAIN,''); }
  for (const s of [-.72,.72]) { k.bar([s,fl-.12,.1],[s,gy-.12,3.35],.09,.24,WHITE); k.bar([s,fl+.88,.05],[s,gy+.9,3.3],.08,.07,WHITE); for (let i=0;i<(k.fine?6:2);i++) { const t=(i+.5)/(k.fine?6:2); k.box(s-.03,s+.03,fl+(gy-fl)*t-.1,fl+.88+(gy-fl)*t,.1+t*3.2-.03,.1+t*3.2+.03,WHITE,PLAIN,'yY'); } }
  if (k.fine) { // a surfboard against a post, or a hammock's worth of chairs
    if (Math.abs(Math.round(p.x*2))%2) k.at(w/2-1.1,fl+.05,-pd+.35,.3,()=>{ const old=k.m; k.m=old.clone().multiply(new window.THREE.Matrix4().makeRotationX(-.16)); k.prism([[-.1,0],[.1,0],[.26,.7],[.25,1.35],[0,2.1],[-.25,1.35],[-.26,.7]],0,.07,wall===0xffcb4d?MAGENTA:0xffcb4d,PLAIN,WHITE); k.box(-.03,.03,.1,1.95,.07,.08,WHITE,PLAIN,'z'); k.m=old; });
    else for (const x of [-w/2+1,-w/2+2]) { k.box(x-.28,x+.28,fl+.38,fl+.45,-1.5,-.95,shut); k.at(x,fl+.42,-1.5,0,()=>k.bar([0,0,0],[0,.75,-.22],.56,.06,shut)); for (const a of [-.25,.25]) for (const b of [-1.45,-1]) k.box(x+a-.03,x+a+.03,fl,fl+.62,b-.03,b+.03,shut); }
  }
}

function pavilion(k,p) {
  const { hw,L }=p, X=hw-1.2, roof=0x178f8c;
  const rail=(a,b)=>k.rail(a,b,0,1.05,WHITE,.24);
  rail([-hw+.1,L/2-.1],[hw-.1,L/2-.1]); for (const s of [-1,1]) { rail([s*(hw-.1),-L/2+.1],[s*(hw-.1),L/2-.1]); rail([s*5,-L/2+.1],[s*(hw-.1),-L/2+.1]); }
  for (let i=0;i<=5;i++) { const z=-L/2+3+i*(L-6)/5; for (const s of [-1,1]) {
    k.pole(s*X,z,0,5,.17,WHITE,8); k.box(s*X-.28,s*X+.28,0,.5,z-.28,z+.28,WHITE); k.box(s*X-.26,s*X+.26,4.6,4.95,z-.26,z+.26,WHITE);
    if (k.fine) for (const a of [-1,1]) if (Math.abs(z+a)<L/2-2.8) k.bar([s*X,3.7,z],[s*X,4.9,z+a*1.15],.12,.12,WHITE);
  } }
  const E=hw-.6, Z=L/2-2.4;
  k.box(-E+.2,E-.2,4.9,5.35,-Z+.2,Z-.2,WHITE,PLAIN,'',WHITE);
  if (k.fine) for (let i=0;i<26;i++) { const t=i/25*2-1; for (const s of [-1,1]) k.box(t*E*.94-.07,t*E*.94+.07,4.72,4.88,s*(Z-.15)-.07,s*(Z-.15)+.07,GOLD,GLOW,''); }
  // The hipped roof breaks at a clerestory under a smaller one.
  const hip=(x,z,y0,x1,z1,y1)=>{ const A=[-x,y0,z],B=[x,y0,z],C=[x,y0,-z],D=[-x,y0,-z],a=[-x1,y1,z1],b=[x1,y1,z1],c=[x1,y1,-z1],d=[-x1,y1,-z1]; k.quad(A,B,b,a,roof,SEAM); k.quad(B,C,c,b,roof,SEAM); k.quad(C,D,d,c,roof,SEAM); k.quad(D,A,a,d,roof,SEAM); for (const [p0,p1] of [[A,B],[B,C],[C,D],[D,A]]) k.quad([p0[0],p0[1]-.24,p0[2]],[p1[0],p1[1]-.24,p1[2]],p1,p0,WHITE); };
  hip(hw+.2,L/2-1.2,5.45,hw*.42,L*.2,7.9);
  const x=hw*.42-.3, z=L*.2-.3; k.box(-x,x,7.6,8.9,-z,z,WHITE,PLAIN,'yY');
  for (const [r,yaw,W] of [[z,0,x],[z,Math.PI,x],[x,HALF,z],[x,-HALF,z]]) k.at(0,0,0,yaw,()=>k.at(0,0,r,0,()=>{ const m=Math.max(2,Math.round(W*2/1.5)); for (let i=0;i<m;i++) k.window(-W+(i+.5)*W*2/m,8.05,W*2/m-.4,.6,{ bars:[1,0],sill:false,head:false,frame:.1 }); }));
  hip(hw*.42+.35,L*.2+.35,8.95,.5,L*.2-hw*.42+.6>0?.5:.4,11.3);
  k.drum(0,0,[[.34,11.2],[.2,11.7],[.08,12.0],[.05,13.4]],8,GOLD); k.quad([.05,12.7,0],[1.35,12.85,0],[1.35,13.25,0],[.05,13.35,0],MAGENTA); k.quad([1.35,12.85,-.01],[.05,12.7,-.01],[.05,13.35,-.01],[1.35,13.25,-.01],MAGENTA);
}

function cathedral(k) {
  const stone=0xffeed2, trim=0xfffaf0, slate=0x54628f, copper=0x2fa08f, F=-6.5, B=-34.5;
  const old=()=>k.m;
  k.box(-8.2,8.2,-.3,1.1,B,F,STONEWARE,STONE,'yY'); k.box(-8,8,1.1,14,B,F,stone,STUCCO,'yY');
  k.slope([-8.6,13.8,B-.2],[-8.6,13.8,F+.2],[0,21.5,F+.2],[0,21.5,B-.2],slate,SHINGLE,trim,.3); k.slope([8.6,13.8,F+.2],[8.6,13.8,B-.2],[0,21.5,B-.2],[0,21.5,F+.2],slate,SHINGLE,trim,.3);
  k.prism([[-8,14],[8,14],[0,21.2]],B,B+.3,stone,STUCCO,null);
  const colors=[0x2fb8d4,0xf0578f,0xf2a53a,0x7a5be0];
  for (const [x,yaw] of [[8,HALF],[-8,-HALF]]) k.at(x,0,-20.5,yaw,()=>{
    for (let i=0;i<5;i++) k.window(-11.2+i*5.6,3.2,2.0,8.2,{ trim,arch:1.7,glass:colors[i%4],frame:.24 });
    for (let i=0;i<=5;i++) { const u=-14+i*5.6; k.box(u-.45,u+.45,-.3,9.5,0,1.5,stone,STUCCO,'yz'); k.quad([u-.45,9.5,1.5],[u+.45,9.5,1.5],[u+.45,11.6,.05],[u-.45,11.6,.05],slate,SHINGLE); k.quad([u-.45,9.5,0],[u-.45,9.5,1.5],[u-.45,11.6,.05],[u-.45,11.55,0],stone,STUCCO); k.quad([u+.45,9.5,1.5],[u+.45,9.5,0],[u+.45,11.55,0],[u+.45,11.6,.05],stone,STUCCO); }
  });
  // Apse
  k.drum(0,B,[[8,-.3],[8,12]],k.fine?20:12,stone,STUCCO); k.drum(0,B,[[8.6,11.9],[.1,18]],k.fine?20:12,slate,SHINGLE);
  for (let i=0;i<5;i++) { const a=Math.PI+(i-2)*.52; k.at(Math.sin(a)*7.9,0,B+Math.cos(a)*7.9,a,()=>k.window(0,3,1.5,6.4,{ trim,arch:1.7,glass:colors[i%4] })); }
  // Between the towers
  k.box(-6.5,6.5,-.3,17,-1.2,0,stone,STUCCO,'y'); k.prism([[-6.5,17],[6.5,17],[0,22.6]],-1.2,.05,stone,STUCCO,trim); k.box(-6.5,6.5,16.7,17.1,-.1,.3,trim,PLAIN,'z'); k.box(-6.5,6.5,8.1,8.5,0,.28,trim,PLAIN,'z');
  k.bar([-6.6,17.0,.15],[0,22.75,.15],.4,.5,trim); k.bar([6.6,17.0,.15],[0,22.75,.15],.4,.5,trim);
  k.at(0,12.3,0,0,()=>{ const m=k.m; k.m=m.clone().multiply(new window.THREE.Matrix4().makeRotationX(HALF)); const n=k.fine?28:14;
    k.drum(0,0,[[3.1,-.1],[3.1,.32],[2.62,.34]],n,trim); k.drum(0,0,[[2.62,.2],[.001,.2001]],n,0x7a5be0,GLOW);
    for (let i=0;i<8;i++) { const a=i*Math.PI/4; k.drum(Math.sin(a)*1.72,Math.cos(a)*1.72,[[.62,.2],[.62,.26],[.001,.2601]],10,colors[i%4],GLOW); } k.drum(0,0,[[.7,.2],[.7,.3],[.001,.3001]],12,0xf2a53a,GLOW);
    k.m=m; if (k.fine) for (let i=0;i<8;i++) { const a=(i+.5)*Math.PI/4; k.bar([Math.sin(a)*.6,Math.cos(a)*.6,.27],[Math.sin(a)*2.7,Math.cos(a)*2.7,.27],.12,.12,trim); } });
  for (const x of [-4.2,0,4.2]) { const b=x===0; const W=b?2.5:1.8, h=b?4.4:3.6;
    k.at(0,0,.02,0,()=>{ k.window(x,.6,W+.5,h+2.2,{ trim,arch:1.7,glass:colors[b?1:0],frame:.4,sill:false }); k.box(x-W/2-.05,x+W/2+.05,.6,h,.09,.22,0xb4412f,SEAM,'yz'); k.box(x-.04,x+.04,.6,h,.2,.27,INK,PLAIN,'z'); k.box(x-W/2-.2,x+W/2+.2,h,h+.24,.08,.3,trim,PLAIN,'z'); }); }
  for (const s of [-1,1]) k.at(s*9.8,0,-3.3,0,()=>{
    k.box(-3.45,3.45,-.3,1.3,-3.45,3.45,STONEWARE,STONE,'yY'); k.box(-3.3,3.3,1.3,25,-3.3,3.3,stone,STUCCO,'yY');
    for (const a of [-1,1]) for (const b of [-1,1]) k.box(a*3.2-.42,a*3.2+.42,-.3,24.2,b*3.2-.42,b*3.2+.42,stone,STUCCO,'yY',trim);
    for (const y of [8.1,16.7,24.4]) k.box(-3.75,3.75,y,y+.5,-3.75,3.75,trim,PLAIN,'');
    for (const yaw of [0,HALF,Math.PI,-HALF]) k.at(0,0,0,yaw,()=>k.at(0,0,3.3,0,()=>{ k.window(0,2.6,1.5,4.4,{ trim,arch:1.7,glass:colors[2] }); k.window(0,10,1.5,5,{ trim,arch:1.7,glass:colors[0] }); for (const x of [-1.05,1.05]) k.window(x,18.2,1.25,4.6,{ trim,arch:1.7,glass:0x3a2f68 }); }));
    k.drum(0,0,[[3.7,25],[3.3,25.6],[1.5,34],[.1,44.6]],8,copper,SEAM,Math.PI/8);
    if (k.fine) for (let i=0;i<4;i++) { const a=i*HALF; k.at(0,0,0,a,()=>k.at(0,26.2,2.5,0,()=>{ k.box(-.55,.55,0,1.5,-1,.35,trim); k.prism([[-.75,1.5],[.75,1.5],[0,2.6]],-1,.45,copper); k.quad([-.32,.2,.37],[.32,.2,.37],[.32,1.35,.37],[-.32,1.35,.37],INK); })); }
    for (const a of [-1,1]) for (const b of [-1,1]) k.drum(a*3.2,b*3.2,[[.55,24.9],[.55,26.2],[.7,26.3],[.03,29.2]],4,trim,PLAIN,Math.PI/4);
    k.drum(0,0,[[.12,44.4],[.12,47.1],[.02,47.2]],6,GOLD); k.box(-.65,.65,46.05,46.25,-.08,.08,GOLD,PLAIN,'');
  });
  for (let i=0;i<3;i++) k.box(-13+i*.2,13-i*.2,-.3,.2+i*.2,.0,2.4-i*.7,0xe9d6d2,SLAB,'yz');
}

function chalet(k) {
  const W=7, H=10, D=8, SNOW=0xf6f2ff, roof=0x8a3f2c;
  k.box(-7.2,7.2,-.6,.7,-D-.1,D+.1,STONEWARE,STONE,'yY'); k.box(-W,W,.7,2.75,-D,D,WOOD,LOG,'yY');
  for (const [z,yaw] of [[D,0],[-D,Math.PI]]) k.at(0,0,z,yaw,()=>{
    if (yaw) { k.prism([[-W+.2,2.6],[W-.2,2.6],[0,2.6+H-.3]],-.2,0,WOOD,LOG,null); for (const x of [-1.6,1.6]) k.window(x,4.2,1.3,1.6,{ trim:PINE }); return; }
    // Glass gable
    const g=0x4fa3c8, t=H-.6, half=y=>(W-.4)*(1-y/t);
    k.box(-W,W,2.5,2.9,-.2,.35,0x7c3a1c,PLAIN,'z');
    const rows=[0,2.5,4.9,7.1]; rows.forEach((y,i)=>{ const y1=rows[i+1]??t, n=i<3?4-i:1; for (let j=0;j<n;j++) { const at=(u,v)=>{ const h=half(v); return [-h+2*h*u,2.6+v,.02]; }; const a=at(j/n,y),b=at((j+1)/n,y),c=at((j+1)/n,y1),d=at(j/n,y1); if (y1===t) k.face([a,b,[0,2.6+t,.02]],g,GLASS,[[0,0],[1.4,0],[.7,2]],[1.4,2]); else k.face([a,b,c,d],g,GLASS,[[0,0],[2,0],[2,2],[0,2]],[2,2]); } if (i) k.bar([-half(y),2.6+y,.1],[half(y),2.6+y,.1],.26,.2,0x9c5120); });
    k.box(-.13,.13,2.6,2.6+t-.3,0,.22,0x9c5120); for (const s of [-1,1]) k.bar([s*half(0)*.5,2.6,.1],[s*half(4.9)*.5,7.5,.1],.18,.2,0x9c5120);
    for (const x of [-5.2,-2.6,2.6,5.2]) k.window(x,1.05,1.5,1.15,{ trim:PINE,bars:[1,0],shutters:0xc8372f }); k.door(0,.35,1.5,2.05,0xc8372f,{ trim:PINE,light:.5 });
    if (k.fine) for (const x of [-1.25,1.25]) k.lantern(x,1.7,.14);
  });
  // Roof slabs carry snow with a thick, rolled lip.
  for (const s of [-1,1]) {
    const e=s*(W+1.3), a=[e,1.9,-s*(-D-.9)], b=[e,1.9,-s*(D+.9)], c=[0,13.1,-s*(D+.9)], d=[0,13.1,-s*(-D-.9)];
    k.slope(...(s<0?[[e,1.9,-D-.9],[e,1.9,D+.9],[0,13.1,D+.9],[0,13.1,-D-.9]]:[[e,1.9,D+.9],[e,1.9,-D-.9],[0,13.1,-D-.9],[0,13.1,D+.9]]),roof,SHINGLE,0x9c5120,.5);
    const u=(t)=>[e*(1-t),1.9+11.2*t], up=.34, [x0,y0]=u(.12), [x1,y1]=u(1);
    const q=s<0?[[x0,y0+up,-D-.7],[x0,y0+up,D+.7],[x1,y1+up*1.4,D+.7],[x1,y1+up*1.4,-D-.7]]:[[x0,y0+up,D+.7],[x0,y0+up,-D-.7],[x1,y1+up*1.4,-D-.7],[x1,y1+up*1.4,D+.7]];
    k.slope(...q,SNOW,STUCCO,SNOW,.36);
    if (k.fine) for (let i=0;i<9;i++) { const z=-D+i*2*D/8; k.drum(x0-s*.0,z,[[.02,y0-.75-.35*((i*7)%3)],[.09,y0+.05]],5,0xcfe6ff); }
  }
  for (const z of [D+.9,-D-.9]) { k.bar([-W-1.3,1.9,z],[.45,13.5,z],.42,.3,0x7c3a1c); k.bar([W+1.3,1.9,z],[-.45,13.5,z],.42,.3,0x7c3a1c); }
  // Deck
  k.box(-W-1.5,W+1.5,-.4,.3,D,D+4,0x9c5120,SEAM,'z',0xb06a3a,SEAM); k.rail([-W-1.5,D+3.9],[-1.6,D+3.9],.3,.95,0x9c5120,.3); k.rail([1.6,D+3.9],[W+1.5,D+3.9],.3,.95,0x9c5120,.3); for (const s of [-1,1]) k.rail([s*(W+1.45),D],[s*(W+1.45),D+3.9],.3,.95,0x9c5120,.3);
  k.box(W*.45-.85,W*.45+.85,2,H+4.1,-D/2-.85,-D/2+.85,STONEWARE,STONE,'y'); k.box(W*.45-1,W*.45+1,H+4.1,H+4.35,-D/2-1,-D/2+1,SNOW,PLAIN,'');
  if (k.fine) [0xd61f78,0x2b63c4,0xf2b03c,0xd61f78,0x17a3a6].forEach((c,i)=>k.bar([-W+.5+i*.28,.3,D+3.7],[-W+.55+i*.28,2.25,D+3.85],.11,.05,c));
}

const plans={ townhouse,warehouse,cottage,pavilion,cathedral,chalet };

// Crowns are broad planes of colour, ragged at the edge. The wood is plum,
// brushed along the limb.
function liveOak(ragged) { return sh=>{
  sh.fragmentShader=lightGLSL+sh.fragmentShader.replace('#include <opaque_fragment>',`
  {
    vec3 at=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz, n=inverseTransformDirection(normal,viewMatrix);
    float night=printLight.y, day=max(printLight.x,.85*night);
    vec2 p=vec2(at.x*.83+at.z*.55,at.y+.31*(at.z-at.x));
    float mark=texture2D(coastGrain,p*vec2(.0085,.0125)).r, dab=texture2D(coastGrain,p.yx*vec2(.021,.029)+.37).r;
    float crown=smoothstep(.0,.02,diffuseColor.g-.98*diffuseColor.r), facing=abs(dot(normal,normalize(vViewPosition)));
    ${ragged ? 'if (crown>.5 && facing<.50*smoothstep(.38,.66,.55*mark+.45*dab)*(1.-smoothstep(.25,.9,fwidth(p.x)+fwidth(p.y)))) discard;' : ''}
    float direct=dot(reflectedLight.directDiffuse,vec3(.3,.5,.2)), ambient=dot(reflectedLight.indirectDiffuse,vec3(.3,.5,.2));
    float reach=smoothstep(.12,.42,direct/max(direct+ambient,1e-4));
    float plane=.52*dot(n,coastSun)*mix(.35,1.,reach)+.40*n.y+.34*(mark-.5)+.26*(dab-.5);
    vec3 deep=mix(vec3(.050,.022,.085),vec3(.010,.058,.066),day), mid=mix(vec3(.150,.050,.090),vec3(.026,.142,.066),day);
    vec3 sun=mix(vec3(.420,.140,.080),vec3(.120,.300,.055),day), tip=mix(vec3(.90,.36,.12),vec3(.40,.54,.10),day);
    vec3 leaf=mix(deep,mid,smoothstep(-.20,-.12,plane));
    leaf=mix(leaf,sun,smoothstep(.17,.24,plane));
    leaf=mix(leaf,tip,smoothstep(.52,.58,plane)*reach);
    // Holes in the roof of leaves let pale spots through from below.
    leaf=mix(leaf,mix(sun,tip,.35),smoothstep(.66,.70,dab)*smoothstep(.1,-.5,n.y)*.55);
    float streak=texture2D(coastGrain,vec2(at.x+at.z,at.y*.35)*vec2(.031,.006)).r;
    float limb=.55*dot(n,coastSun)*reach+.30*n.y+.36*(streak-.5);
    vec3 bark=mix(mix(vec3(.040,.018,.060),vec3(.050,.034,.075),day),mix(vec3(.150,.060,.085),vec3(.165,.100,.110),day),smoothstep(-.10,-.03,limb));
    bark=mix(bark,mix(vec3(.60,.25,.14),vec3(.46,.32,.23),day),smoothstep(.24,.31,limb));
    vec3 c=mix(bark,leaf,crown)*mix(vec3(1.),vec3(.22,.24,.55),night)*(.20+.86*coastLight+.30*night);
    outgoingLight=c+outgoingLight*(.08+.45*night);
  }
  #include <opaque_fragment>`);
}; }

function moss(sh) {
  sh.fragmentShader=lightGLSL+sh.fragmentShader.replace('#include <opaque_fragment>',`
  {
    float night=printLight.y, day=max(printLight.x,.85*night), l=dot(diffuseColor.rgb,vec3(.3,.6,.1));
    float direct=dot(reflectedLight.directDiffuse,vec3(.3,.5,.2)), ambient=dot(reflectedLight.indirectDiffuse,vec3(.3,.5,.2));
    float reach=smoothstep(.16,.46,direct/max(direct+ambient,1e-4)), strand=smoothstep(.10,.42,l);
    vec3 c=mix(mix(vec3(.11,.045,.15),vec3(.070,.110,.150),day),mix(vec3(.36,.17,.24),vec3(.24,.34,.30),day),strand);
    c=mix(c,mix(vec3(.95,.50,.28),vec3(.66,.76,.44),day),reach*strand*.85);
    outgoingLight=c*mix(vec3(1.),vec3(.24,.27,.6),night)*(.20+.84*coastLight+.3*night)+outgoingLight*.4*night;
  }
  #include <opaque_fragment>`);
}

export function buildOldTown(game,{ SimpleShade },light,mat,warm) {
  const T=window.THREE, { World, Lod, ShadowNear }=window;
  // Trees, and everything made of plain coloured boxes
  const seen=new Set();
  game.scene.traverse(o=>{
    for (const m of [].concat(o.material||[])) {
      if (seen.has(m)) continue;
      seen.add(m);
      const key=m.customProgramCacheKey?.()||'';
      const all=[m,SimpleShade?.simOf?.get(m)].filter(Boolean);
      if (key.endsWith('/oakSee')) brush(m,m.map?'moss':'liveoak',light,m.map?moss:liveOak(true));
      else if (m.name==='lc leaves') brush(m,'liveoak',light,liveOak(false));
      else if (m.name?.startsWith('lc ')) { for (const q of all) paintProp(q,light); }
      else continue;
      warm.push(o);
    }
  });
  if (!mat || !World.plots?.length) return;

  // Rows that stand together are one mesh, and swap to simple shapes together.
  const plots=World.plots, groups=new Map();
  for (const p of plots) {
    if (p.kind==='townhouse') {
      const end=s=>{ const x=p.x+Math.cos(p.ry)*s*(p.w/2+1)-Math.sin(p.ry)*4, z=p.z-Math.sin(p.ry)*s*(p.w/2+1)-Math.cos(p.ry)*4; return !plots.some(q=>q!==p && q.kind==='townhouse' && Math.hypot(q.x-Math.sin(q.ry)*4-x,q.z-Math.cos(q.ry)*4-z)<4.6); };
      p.openL=end(-1); p.openR=end(1);
    }
    const size=p.kind==='warehouse'?70:p.kind==='cottage'?80:60, key=[p.kind,Math.floor(p.x/size),Math.floor(p.z/size)].join();
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(p);
  }
  const make=(list,fine)=>{
    const k=new Kit(fine), lift=[];
    for (const p of list) {
      k.at(p.x,p.y,p.z,p.ry,()=>plans[p.kind](k,p));
      while (lift.length<k.pos.length/3) lift.push(p.y+.3);
    }
    const g=k.geometry(), uv=g.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setY(i,lift[i]);
    return g;
  };
  const parents={}, old=[];
  game.scene.traverse(o=>{ if (o.name==='lcBuild') old.push(o); });
  for (const o of old) {
    // Hide it with the rest of its area, as the game does.
    const at=o.parent?.name||'scene'; parents[at]=o.parent;
    o.traverse(m=>{ ShadowNear.only?.delete(m); if (m.isMesh) m.geometry.dispose(); });
    o.removeFromParent();
  }
  const home={ townhouse:'town',warehouse:'town',cathedral:'town',cottage:'beach',pavilion:'beach' };
  let tris=0, first=true;
  for (const list of groups.values()) {
    const { kind }=list[0], hi=make(list,true), lo=make(list,false), box=hi.boundingBox;
    hi.userData.lod=lo;
    const mesh=new T.Mesh(hi,mat);
    mesh.name='coast '+kind; mesh.castShadow=mesh.receiveShadow=true; mesh.matrixAutoUpdate=false; mesh.updateMatrix();
    (parents[home[kind]]||Object.values(parents).find(q=>q && !['town','beach'].includes(q.name))||game.scene).add(mesh);
    ShadowNear.lodCaster(mesh);
    Lod.addTile(mesh,lo,kind==='cathedral'?170:kind==='warehouse'?110:85,box.min.x,box.max.x,box.min.z,box.max.z);
    tris+=hi.index.count/3;
    if (first) { warm.push(mesh); first=false; }
  }
  window.__oldTown={ meshes:groups.size,tris };
}

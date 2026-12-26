import { brush, lightGLSL } from './brush.js?v=22';
import { makeCoatPrint, flanks } from './coats.js?v=22';
import { assemble, adjustFace, details, faceSurface, flock, iguanaFoot } from './animal-models.js?v=22';
import { contactShadows } from './tracks.js?v=22';
import { paintBirds } from './birds.js?v=22';
import { paintMarine } from './marine.js?v=22';

// A narrow ink contour, cool shadows and a second cut of sun on the
// planes facing the sky. Keep the engine's lamps, weather and distance fog.
const fur = `
  {
    vec3 N = inverseTransformDirection(normal,viewMatrix);
    float facing = clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float day = printLight.x, night = printLight.y, wet = printLight.z;
    float sun = dot(N,coastSun);
    float light = sun*.67+N.y*.44;
    float soft = max(.045,fwidth(light)*.62);
    float mid = smoothstep(-.08-soft,-.08+soft,light);
    float top = smoothstep(.64-soft,.64+soft,light);
    vec3 dye = diffuseColor.rgb;
    vec3 shade = mix(vec3(.61,.33,.66),vec3(.46,.48,.78),day);
    vec3 warm = mix(vec3(1.18,.69,.53),vec3(1.,.9,.79),day);
    vec3 printInk = mix(shade,warm,mid);
    vec3 base = dye*printInk*(.94+.12*N.y+.08*sun);
    base += vec3(.013,.007,.027)*(1.-mid);
    base += (dye*.29+vec3(.072,.033,.017))*top;
    float edge = 1.-smoothstep(.16,.45,facing);
    float glow = smoothstep(.13,.51,sun)*edge*(1.-.65*wet);
    base += vec3(1.,.54,.2)*glow*.65;
    float line = 1.-smoothstep(.05,.17+min(.12,fwidth(facing)*.55),facing);
    base = mix(base,vec3(.017,.006,.039)+.14*base,line*.89);
    vec3 dusk = vec3(.016,.012,.043)+dye*vec3(.19,.16,.36);
    vec3 ink = mix(base,dusk,max(night,1.-coastLight)*.96);
    outgoingLight = ink*(.67-.11*wet)+outgoingLight*(.5+.36*night+.08*wet);
    // The tiny bright reflections in the eyes stay clean in shadow.
    outgoingLight += dye*step(.75,vMark.y)*(.32+.12*night);
  }
`;

function illustratedMaterial(light,texture) {
  const T = window.THREE;
  const mat = new T.MeshLambertMaterial({vertexColors:true});
  mat.name = 'Coast wildlife';
  brush(mat,'wildlife',{ ...light, coatPrint:{value:texture} },shader => {
    shader.vertexShader = 'attribute vec3 coastPrint; varying vec2 vMark;\n'+
      shader.vertexShader.replace('#include <color_vertex>',`
        #include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.xyz = color.xyz * mix(vec3(1.),instanceColor,coastPrint.z);
        #endif
        vMark = coastPrint.xy;`);
    shader.fragmentShader = lightGLSL+'uniform sampler2D coatPrint; varying vec2 vMark;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec4 pigment = texture2D(coatPrint,vMark);
        float detail = 1.-smoothstep(.036,.113,length(fwidth(vMark)));
        diffuseColor.rgb = mix(diffuseColor.rgb,pigment.rgb,pigment.a*detail);`)
      .replace('#include <opaque_fragment>',fur+'\n#include <opaque_fragment>');
  });
  return mat;
}

const plum = 0x231634, cream = 0xffefc7;
const bays = new Map([
  [0x7a4426,0xbb4e2f], [0x4e2c1c,0x85374a], [0x9a5630,0xe27238],
  [0x262120,0x3f3557], [0x8e8984,0xc5b9c5], [0xb38c58,0xf4b549], [0x6a3a20,0xa34142]
]);

// Read the old masks before replacing the colours. Small features on the
// Blender alligator have their own swatches in the original 2048 x 1024 UVs.
function gator(part,uv,i,y,z,ny,bright) {
  const u = uv ? uv.getX(i)*2048 : 0, v = uv ? uv.getY(i)*1024 : 0;
  if (u>1875 && v>585 && v<636) return u<1926 ? cream : plum;
  if (!uv && bright>.77) return cream;
  if (part === 'jaw') return ny>.59 ? 0xc24a66 : 0xffdf90;
  if (part === 'head') {
    if (u>1864 || v>690) return plum;
    if (ny<-.63) return 0x983c52;
    if (y<.049) return 0xe6df86;
    if (ny>.6) return z>.54 ? 0x12866f : 0x146766;
    return ny>.06 ? 0x23aa88 : 0x115668;
  }
  if (part === 'tail') {
    if (u>1870) return y>.155 ? 0x92d290 : 0x174953;
    if (ny<-.5) return 0xeed989;
    return z<-.15 && z>-.32 ? 0x113552 : 0x329873;
  }
  if (part === 'legs') return ny<-.42 ? 0xb1d78a : ny>.42 ? 0x228365 : 0x12535d;
  return ny>.62 ? 0x15746b : 0x33a678;
}

function paintPiece(geo,id,part,variant) {
  const T = window.THREE;
  const { position:p, normal:n, color:old, mark, uv } = geo.attributes;
  const swatches = new Map();
  const col = new T.BufferAttribute(new Float32Array(p.count*3),3);
  const print = new T.BufferAttribute(new Float32Array(p.count*3),3);
  const leg = part.startsWith('leg'), lower = leg && part.endsWith('L');
  const box = part==='body' && flanks[id];
  for (let i=0; i<p.count; i++) {
    const x=Math.abs(p.getX(i)), y=p.getY(i), z=p.getZ(i), ny=n.getY(i), nz=n.getZ(i);
    const r = old?.getX(i) ?? 0, b = old?.getZ(i) ?? 0;
    let ink, tint = 0;
    if (id==='horse') {
      ink=0xffffff;
      if (part==='tail' || (part==='neck' && r<.12)) ink=plum;
      if (part==='head') {
        if (r<.065) ink=plum;
        else if (mark?.getX(i)>.7 && r>.72 && x<.052 && y>-.474) ink=cream;
        else if (y<-.4) ink=0x71344a;
        else if (y>.11) ink=0xa84232;
      }
      if (leg) {
        if (lower && y<-.462) ink=plum;
        else if (lower && variant==='blaze' && part==='legHL' && y<-.15) ink=cream;
        else if (lower) ink=0x452342;
        else if (y<(part==='legFU'?-.39:-.59)) ink=0x452342;
      }
      tint=ink===0xffffff ? 1 : 0;
    } else if (id==='deer') {
      ink=variant==='buck'?0xc2562d:0xe57639;
      if (lower || (leg && y<(part==='legFU'?-.31:-.45))) ink=0xf1ae67;
      if (leg && r<.08) ink=plum;
      if (part==='neck' && nz>.46 && y>.16) ink=cream;
      if (part==='tail') ink=r>.55 ? cream : 0x923143;
      if (part==='head') {
        if (r<.04) ink=plum;
        else if (r>.41 && b<.68 && y>.025) ink=y>.18 ? 0xffdc91 : 0xc67a3c;
        else if (r>.58) ink=cream;
        else if (y<-.139) ink=0xffb370;
      }
    } else if (id==='bighorn') {
      ink=leg ? 0x733247 : part==='neck' ? 0x934136 : 0xb95938;
      if (part==='tail' || (leg && r<.055)) ink=plum;
      if (part==='head') {
        if (r<.039) ink=plum;
        else if (r>.28 && b>.104 && (y>-.065 || x>.079 || z<-.035)) {
          const band=Math.cos(11*Math.atan2(y+.081,z+.014));
          ink=band<-.66 ? 0xb96b33 : ny>.32 ? 0xffdb79 : 0xe6a348;
        } else if (y<-.159 || r>.61) ink=cream;
        else ink=0x82403e;
      }
    } else if (id==='polar') {
      ink=ny<-.45 ? 0xc6c6ea : ny<.08 ? 0xefe5ed : 0xfff4da;
      if (r<.06) ink=plum;
      else if (lower && y<-.29) ink=0xb0b9df;
      else if (part==='head' && z>.25) ink=0xffdfbe;
    } else if (id==='possum') {
      ink=0x846da3;
      if (part==='head') {
        ink=cream;
        if(y<-.15) ink=0xf3728b;
      }
      if (leg) ink=r>.38 ? 0xff9691 : plum;
      if (part==='tail') ink=z>-.121 ? plum : Math.cos(z*65)>.25 ? 0xe17692 : 0xffad9c;
    } else if (id==='seal') {
      ink=part==='body' ? 0x5384ad : 0x2f446f;
      if (part==='body' && z>.65) ink=y<.39 ? 0xe9e8e6 : 0x69a6c8;
      if (r<.012) ink=plum;
    } else if (id==='iguana') {
      ink=ny<-.47 ? 0xddff75 : 0x4cdf72;
      if (part==='jaw') ink=0xffda59;
      if (part==='head' && r<.005 && b<.005) ink=plum;
      if (part==='body' && x<.036 && y>.38) ink=y>.49 ? 0xffba32 : 0xe2632e;
      if (part==='tail') ink=y>.16 ? 0xffa435 : z<-.13 && z>-.28 ? 0x076064 : 0x56e65b;
      if (leg && z>.28) ink=z>.425 ? plum : 0x21a969;
    } else if (id==='gator') ink=gator(part,uv,i,y,z,ny,r);
    if (!swatches.has(ink)) swatches.set(ink,new T.Color(ink));
    const c=swatches.get(ink), shade=.93+.07*ny;
    col.setXYZ(i,c.r*shade,c.g*shade,c.b*shade);
    if (box) {
      const [tile,back,front,bottom,top]=box;
      const u=T.MathUtils.clamp((z-back)/(front-back),0,1);
      const v=T.MathUtils.clamp((top-y)/(top-bottom),0,1);
      print.setXYZ(i,((tile%2)*512+16+480*u)/1024,(Math.floor(tile/2)*192+16+160*v)/1024,tint);
    } else print.setXYZ(i,0,0,tint);
  }
  geo.setAttribute('color',col);
  geo.setAttribute('coastPrint',print);
}

export function paintWildlife(game,{SimpleShade},light) {
  const {THREE:T,CRITTERS,Gators,SheepDog} = window;
  const page = makeCoatPrint();
  const coat = illustratedMaterial(light,page);
  const white = new T.Color();
  function install(mesh,shape) {
    // Use the same inexpensive program on both lighting settings. Release
    // any stand-in registered at startup so toggling lighting keeps the art.
    SimpleShade.fullOf.delete(mesh);
    if (!shape.attributes.coastPrint) {
      const n=shape.attributes.position.count;
      shape.setAttribute('coastPrint',new T.BufferAttribute(new Float32Array(3*n),3));
    }
    if (mesh.geometry!==shape) {
      mesh.geometry.dispose();
      mesh.geometry=shape;
    }
    mesh.material=coat;
    if (!mesh.instanceColor) {
      mesh.setColorAt(0,white);
      mesh.instanceColor.array.fill(1);
    }
  }
  function decorate(mesh,id,part,variant,rig,close) {
    const geo=mesh.geometry;
    if (part==='head' && rig?.eyes) faceSurface(geo,id,variant);
    const pieces=details(id,part,rig,close);
    // The possum has a new rounded ruff in place of the cylinder.
    if (part!=='neck' || id!=='possum') {
      paintPiece(geo,id,part,variant);
      pieces.unshift(id==='iguana' && part==='legs' ? iguanaFoot(geo) : geo);
    }
    const shape=assemble(pieces);
    if (part==='head' && id==='possum') shape.rotateX(-.58);
    install(mesh,shape);
  }

  for (const sp of CRITTERS.species) {
    for (const [variant,P] of Object.entries(sp.parts)) {
      adjustFace(sp.id,P.G);
      if(sp.id==='horse') for (const a of P.L) a.tint=bays.get(a.tint) ?? a.tint;
      for (const [index,set] of P.sets.entries()) {
        for (const [part,bones] of Object.entries(set)) {
          for (const mesh of [].concat(bones)) {
            if(mesh?.isInstancedMesh) decorate(mesh,sp.id,part,variant,P.G,index===0);
          }
        }
      }
      if (sp.id==='possum') {
        const tilt=new T.Matrix4().makeRotationX(-.58);
        for (const e of P.G.eyes) new T.Vector3(...e).applyMatrix4(tilt).toArray(e);
      }
    }
    if (sp.id==='horse') CRITTERS.pose(sp,game.camera.position);
  }
  if (Gators?.parts) {
    for (const [part,bones] of Object.entries(Gators.parts)) {
      for (const bone of [].concat(bones)) decorate(bone.im||bone,'gator',part,null,null,true);
    }
  }
  if (SheepDog?.mesh) install(SheepDog.mesh,flock());
  game.renderer.initTexture(page);
  const {update,shadows}=contactShadows(game.scene);
  const warm=[shadows,SheepDog?.mesh];
  paintBirds(game,warm);
  paintMarine({SimpleShade},light,warm);
  return {update,warm};
}

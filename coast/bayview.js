import { brush, lightGLSL } from './brush.js?v=10';

// The garage roundel uses the two caps of one cylinder. On the normal
// cylinder UVs the lettering on the southbound approach is upside down.
function garageSign(scene) {
  let sign;
  scene.traverse(o => {
    const { geometry:g, material:m } = o;
    if (g?.type === 'CylinderGeometry' && g.parameters.radiusTop === 2.2 &&
        g.parameters.height === .3 && m[1]?.map && m[1].map === m[2]?.map) sign = o;
  });
  if (!sign) return;
  // Cover the mounting post, which otherwise projects through both faces.
  sign.geometry.scale(1,1.5,1);
  const { normal, uv } = sign.geometry.attributes;
  for (let i=0; i<normal.count; i++) {
    if (normal.getY(i) < -.99) uv.setXY(i,1-uv.getX(i),1-uv.getY(i));
  }
  uv.needsUpdate = true;
  const old = sign.material[1].map;
  new window.THREE.TextureLoader().load('coast/garage.svg', tex => {
    tex.colorSpace = old.colorSpace;
    tex.anisotropy = old.anisotropy;
    sign.material[1].map = sign.material[2].map = tex;
    old.dispose();
  });
}

// The sign and the two angled faces of the marquee share one small
// illustration. Project in the picture house's own coordinates so they
// take its weathering, lighting and shadows without an extra decal mesh.
export function paintBayview(scene, { cinema }, simple, light) {
  garageSign(scene);
  if (!cinema) return;
  const T = window.THREE;
  const poster = new T.TextureLoader().load('coast/cinema.svg');
  poster.colorSpace = T.SRGBColorSpace;
  poster.anisotropy = 4;
  const palette = { ...light, cinemaInk:{ value:poster } };
  for (const mat of [cinema.mat,simple.simOf.get(cinema.mat)]) {
    if (!mat) continue;
    brush(mat,'cinema',palette,sh => {
      sh.vertexShader = 'varying vec3 vWall;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvWall = position;');
      sh.fragmentShader = lightGLSL + 'uniform sampler2D cinemaInk; varying vec3 vWall;\n' +
        sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          bool fascia = vWall.z > 6.46;
          vec2 signUV = vec2((vWall.z+.59)/10.3,(vWall.y-3.29)/2.98)+.5;
          if (fascia) {
            float x = vWall.x < 0. ? (vWall.x+2.77)/4.53 : (vWall.x-1.96)/3.1;
            signUV = vec2(x,(vWall.y-4.6)/1.05)+.5;
          }
          float area = 1.-step(.5,max(abs(signUV.x-.5),abs(signUV.y-.5)));
          if (!fascia) area *= 1.-step(-4.8,vWall.x);
          vec2 coords = clamp(signUV,0.,1.);
          coords.y = fascia ? coords.y*.375 : .375+coords.y*.625;
          vec4 tint = texture2D(cinemaInk,coords);
          float age = texture2D(coastGrain,vWall.zy*.117).r;
          float coat = area*tint.a*(fascia ? 1. : .66+.32*age);
          // Light the cream panels from within. Keep the trim and the
          // cut-out letters dark so the title also reads after sunset.
          float panel = fascia ? smoothstep(.075,.39,min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)))
            * (1.-smoothstep(.52,.73,abs(vWall.y-4.6))) : 0.;
          diffuseColor.rgb = mix(diffuseColor.rgb,tint.rgb,coat);`)
          .replace('#include <opaque_fragment>', `
          outgoingLight += tint.rgb*coat*(.026+.065*printLight.y);
          outgoingLight += vec3(1.,.64,.34)*panel*(1.-.94*coat)*(.05+.08*(1.-printLight.x)+.48*printLight.y);
          #include <opaque_fragment>`);
    });
  }
}

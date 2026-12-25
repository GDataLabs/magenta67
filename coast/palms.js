import { brush } from './brush.js?v=17';

// Reuse the instance transforms, distance culling, wind, impact animation
// and collision volumes. The mirror and the sun use the same shorter mesh.
export function plantPalms({ props }, { sets }, { list }, light) {
  const palms = new Set(props.palm);
  const close = palmGeometry(17, 9);
  const middle = palmGeometry(7, 6);
  const far = palmGeometry(3, 4);
  const mat = props.palm[0].material;
  mat.side = window.THREE.DoubleSide;
  for (const { hi, lo } of sets) {
    if (!palms.has(hi)) continue;
    hi.geometry = close;
    lo.geometry = middle;
  }
  for (const tile of list) {
    if (!palms.has(tile.mesh)) continue;
    tile.hi = middle;
    tile.lo = far;
  }
  for (const pool of window.ShadowNear.pools.values()) {
    if (pool.mat !== mat) continue;
    pool.geo = middle;
    if (pool.out) pool.out.geometry = middle;
  }

  // The bark and both sides of a frond have separate noon and evening
  // inks. Blend on the game's clock, including the transition at dawn.
  brush(mat,'palm',light, shader => {
    shader.vertexShader = 'uniform vec3 printLight; attribute vec3 leafDay;\n' +
      shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb = mix(vColor.rgb,leafDay,printLight.x);`);
    shader.fragmentShader = 'uniform vec3 printLight;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', `
        outgoingLight = outgoingLight*.78 + diffuseColor.rgb *
          (.27+.18*printLight.x)*(1.-.84*printLight.y);
        #include <opaque_fragment>`);
  });
}

function palmGeometry(segments, sides) {
  const { BufferGeometry, Float32BufferAttribute, Color } = window.THREE;
  const points = [], colors = [], day = [];
  const color = new Color();
  function tri(a, b, c, tint) {
    points.push(...a, ...b, ...c);
    for (let j = 0; j < 2; j++) {
      color.setHex(tint[j]);
      const target = j ? day : colors;
      for (let k = 0; k < 3; ++k) target.push(color.r,color.g,color.b);
    }
  }
  const tau = 2 * Math.PI;
  const trunk = (t, i) => {
    const r = .19 - .097*t + .09*t**10 + .047*(1-t)**9;
    return [.72*t*t + r*Math.cos(i*tau/sides), 7.02*t, r*Math.sin(i*tau/sides)];
  };
  const rings = sides === 9 ? 16 : 5;
  for (let j = 0; j < rings; ++j) {
    const bark = j % 3 ? [0x482442,0x814a45] : [0x592344,0x955447];
    for (let i = 0; i < sides; ++i) {
      const a = trunk(j/rings,i), b = trunk(j/rings,i+1);
      const c = trunk((j+1)/rings,i), d = trunk((j+1)/rings,i+1);
      tri(a,c,b,bark);
      tri(b,c,d,bark);
    }
  }

  // A folded, tapering blade follows a single curved spine. Cut a few
  // splits into its outer edge and leave the rest as solid brush shapes.
  const leaves = sides === 4 ? 10 : 16;
  const rib = [0x77365f,0xa4d877];
  for (let i = 0; i < leaves; ++i) {
    const angle = i * 2.4;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const lift = i / (leaves-1);
    const length = 3.78 - 1.58*lift + .23*Math.cos(i*13);
    const curl = .57*Math.cos(i*5);
    const leaf = (t, side) => {
      const breadth = (.47-lift*.11) * Math.sin(Math.PI*t)**.68;
      const sweep = Math.abs(side)*breadth;
      const u = t + .23*sweep;
      const x = length*u;
      const y = 7 + (2.1+2.45*lift)*u - (4.73-1.94*lift)*u*u;
      const bend = side*breadth + curl*u*u;
      const drop = sweep*(.6+.39*t+.13*Math.sin(angle));
      return [.72+x*dx-bend*dz, y-drop, x*dz+bend*dx];
    };
    for (const s of [-1,1]) {
      const shade = s < 0 ? [0x291d50,0x126661] : [0x39245b,0x179776];
      const sun = [0x602957,0x55b07b];
      for (let j = 0; j < segments; ++j) {
        const t = j/segments, u = (j+1)/segments;
        const a = leaf(t,0), b = leaf(u,0);
        const serration = j > 0 && j < segments-1 && (j+2*i+s)%5 !== 0;
        const lengthAt = k => s*(.91+.11*Math.cos(15*k+3*i+s));
        const end = leaf(u,lengthAt(j+1)), start = leaf(t,lengthAt(j));
        const tint = (j+3*i+s)%8 === 0 ? sun : shade;
        const spine = segments > 7 && j > 0 && j < segments-1;
        const edge = spine ? leaf(u,s*.08) : b;
        if (spine) tri(a,b,edge,rib);
        if (j !== segments-1) tri(a,edge,end,tint);
        if (serration) {
          const cut = leaf(t+.42/segments,s*(.36+.23*Math.cos(i+j*3+s)));
          tri(a,end,cut,tint);
          tri(a,cut,start,shade);
        } else if (j > 0) tri(a,end,start,tint);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));
  g.setAttribute('leafDay',new Float32BufferAttribute(day,3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

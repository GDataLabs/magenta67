// All the street trees share two meshes. Retain the game's instance matrices,
// collision volumes, wind shader and distance culling.
export function plantPalms({ props }, { sets }, { list }) {
  const palms = new Set(props.palm);
  const close = palmGeometry(21);
  const middle = palmGeometry(7);
  for (const { hi, lo } of sets) {
    if (!palms.has(hi)) continue;
    hi.material.side = THREE.DoubleSide;
    hi.geometry = close;
    lo.geometry = middle;
  }
  for (const tile of list) {
    if (palms.has(tile.mesh)) tile.hi = middle;
  }
}

function palmGeometry(segments) {
  const { BufferGeometry, Float32BufferAttribute, Color } = window.THREE;
  const points = [], colors = [];
  const color = new Color();
  function tri(a, b, c, tint) {
    points.push(...a, ...b, ...c);
    color.setHex(tint);
    for (let i = 0; i < 3; ++i) colors.push(color.r, color.g, color.b);
  }
  const tau = 2 * Math.PI;
  const trunk = (t, i) => {
    const r = .216 - .108 * t + .075 * t ** 10;
    return [.72 * t * t + r * Math.cos(i * tau / 8), 7.06 * t, r * Math.sin(i * tau / 8)];
  };
  for (let j = 0; j < 14; ++j) {
    const bark = j % 3 ? 0x542940 : 0x632c42;
    for (let i = 0; i < 8; ++i) {
      const a = trunk(j/14,i), b = trunk(j/14,i+1);
      const c = trunk((j+1)/14,i), d = trunk((j+1)/14,i+1);
      tri(a,c,b,bark);
      tri(b,c,d,bark);
    }
  }

  // Fan each arch into tapering, slightly irregular leaflets. The upper
  // fan points up, the longer outer branches droop towards the ground.
  for (let i = 0; i < 17; ++i) {
    const angle = i * 2.4;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const lift = i / 16, length = 3.7 - 1.75 * lift + .34 * Math.cos(i * 13);
    const leaf = (t, side, drop) => {
      const x = length * t;
      const y = 7 + (1.9 + 2.4 * lift) * t - (4.55 - 2.1 * lift) * t * t;
      return [.72 + x * dx - side * dz, y - drop, x * dz + side * dx];
    };
    for (let j = 0; j < segments; j++) {
      const t = j / segments, next = (j + 1) / segments;
      const width = Math.sin(Math.PI * (.08 + .91*t)) ** .7 * (.54 - lift * .15);
      const a = leaf(t,0,0), b = leaf(next,0,0);
      for (const s of [-1,1]) {
        const cut = .91 + .12 * Math.sin(j * 31 + i * 21 + s);
        const edge = leaf(t + .12, s * width * cut, width * (.77 + .21*s));
        const base = leaf(t + .02, s * width * .3, width * .1);
        const tone = s > 0 ? 0x193552 : 0x352046;
        tri(a,b,base,0x48244f);
        tri(base,b,edge,(i+j)%4 ? tone : 0x644068);
        tri(a,base,edge,tone);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setAttribute('color',new Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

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

// The rest of the town is drawn in town.js.
export function paintBayview(scene) {
  garageSign(scene);
}

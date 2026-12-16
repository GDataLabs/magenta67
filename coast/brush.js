// A single repeating field of ink speckles. Stretch it in world space for
// dry brush strokes. Mipmaps smooth the fine marks as the road recedes.
export function brushTexture() {
  const T = window.THREE;
  const side = 256;
  const bytes = new Uint8Array(side * side);
  let seed = 1967;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  const tex = new T.DataTexture(bytes,side,side,T.RedFormat);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Chain the game's hooks. The original shaders still handle custom paint,
// terrain, weather, shadows and all the animated surface displacement.
export function brush(mat, name, uniforms, modify) {
  const original = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const suffix = '|coast-' + name;
  if (key.endsWith(suffix)) return;
  mat.customProgramCacheKey = () => key + suffix;
  mat.onBeforeCompile = function (shader, renderer) {
    original.call(this,shader,renderer);
    Object.assign(shader.uniforms, uniforms);
    modify(shader);
  };
  mat.needsUpdate = true;
}

export const lightGLSL = `
  uniform vec3 printLight;
  uniform vec3 coastSun;
  uniform float coastLight;
  uniform sampler2D coastGrain;
`;

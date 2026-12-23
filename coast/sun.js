import { appleMobile } from './mobile.js?v=12';

// Low sunlight spilling around rooftops and palm fronds. It runs inside
// the existing grading pass: a warm glow, plus a few steps towards the
// sun that pick up whatever sky shows between the shapes in front of it.
const spill = `
  uniform vec3 sunSpot;   // place on the screen, strength
  uniform float sunRays;
  varying float sunSeen;
  vec3 sunlight(vec3 c, vec2 uv) {
    if (sunSpot.z < .004) return c;
    vec2 q = uv-sunSpot.xy;
    float d = length(q*vec2(res.x/res.y,1.));
    float glow = sunSeen*(.27*exp(-6.2*d)+.10*exp(-1.9*d));
    float shafts = 0.;
    if (sunRays > .5 && d < .82) {
      float jitter = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      vec2 stepUV = -q*.62/8.;
      vec2 at = uv+stepUV*jitter;
      float fade = 1.;
      for (int i=0;i<8;i++) {
        vec2 near = (at-sunSpot.xy)*vec2(res.x/res.y,1.);
        float g = texture2D(tDiffuse,at).g;
        shafts += fade*smoothstep(.55,1.25,g)*exp(-9.*dot(near,near));
        fade *= .90;
        at += stepUV;
      }
      shafts *= .125*(1.-smoothstep(.30,.82,d));
    }
    vec3 warm = mix(vec3(1.,.36,.13),vec3(1.,.62,.27),exp(-3.*d));
    return c+warm*sunSpot.z*(glow+.40*shafts);
  }
`;

// Look at the sun's disc once per corner of the screen quad, rather than
// for every pixel, to find how much of it is hidden.
const look = `
  uniform sampler2D tDiffuse;
  uniform vec2 res;
  uniform vec3 sunSpot;
  varying float sunSeen;
`;
const measure = `
  sunSeen = 0.;
  if (sunSpot.z > .004) {
    float ring = .028;
    for (int i=0;i<9;i++) {
      float a = float(i)*.785398;
      vec2 at = sunSpot.xy+(i==8 ? vec2(0.) : vec2(cos(a)*res.y/res.x,sin(a))*ring);
      // Off the edge there's nothing to measure. Assume the sun is there.
      vec2 inside = step(vec2(0.),at)*step(at,vec2(1.));
      float g = textureLod(tDiffuse,clamp(at,0.,1.),0.).g;
      sunSeen += mix(.55,smoothstep(.45,1.,g),inside.x*inside.y);
    }
    sunSeen /= 9.;
  }
`;

export function sunshine(game, { Post, Upscale }) {
  const T = window.THREE;
  const spot = { value:new T.Vector3() };
  const rays = { value:appleMobile ? 0 : 1 };
  for (const mat of [Post.mat,Upscale.gradeFull]) {
    const mark = 'vec3 c = hdrIn(uv0);';
    if (!mat?.fragmentShader.includes(mark) || !/void main\s*\(\)\s*{/.test(mat.vertexShader)) continue;
    mat.uniforms.sunSpot = spot;
    mat.uniforms.sunRays = rays;
    mat.vertexShader = look+mat.vertexShader.replace(/void main\s*\(\)\s*{/,m => m+measure);
    mat.fragmentShader = mat.fragmentShader
      .replace('void main()',spill+'void main()')
      .replace('float l = dot(c, vec3(0.2126','c = sunlight(c,uv0);\n          float l = dot(c, vec3(0.2126');
    mat.needsUpdate = true;
  }
  const point = new T.Vector3(), ahead = new T.Vector3();
  const { smoothstep } = T.MathUtils;
  return {
    update({ coastLight, printLight }) {
      // The first thing to go when the engine lightens its graphics.
      rays.value = appleMobile || window.Lite.level > 0 ? 0 : 1;
      const { camera, env } = game;
      const dir = env.sunDir;
      camera.updateMatrixWorld();
      camera.getWorldDirection(ahead);
      const facing = ahead.dot(dir);
      let power = 0;
      if (facing > .12 && dir.y > -.06) {
        point.copy(dir).multiplyScalar(1000).add(camera.position).project(camera);
        const off = Math.max(0,Math.abs(point.x)-1,Math.abs(point.y)-1);
        power = coastLight.value*(1-printLight.value.y)*(1-.85*printLight.value.z)
          *(1-.55*smoothstep(dir.y,.3,.62))*(1-smoothstep(off,.05,.8))
          *(1-window.__dbg.HighSky.spaceK(camera.position.y))*smoothstep(facing,.12,.4);
        // Underground and under the sea, the sky isn't on screen at all.
        if (!env.sky.visible) power = 0;
      }
      spot.value.set(point.x*.5+.5,point.y*.5+.5,power);
    }
  };
}

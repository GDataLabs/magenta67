// Inject the art after the game's texture, lighting and wet-road calculations.
// Keeping the original material hooks preserves paint selection and weather.
function paintMaterial(mat, code, uniforms) {
  const original = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '|coast-v2';
  mat.onBeforeCompile = function (shader, renderer) {
    original.call(this,shader,renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = 'uniform vec3 coastSun; uniform float coastLight;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', code + '\n#include <opaque_fragment>');
  };
  mat.needsUpdate = true;
}

const bodyPaint = `
  {
    vec3 V = normalize(vViewPosition);
    vec3 N = inverseTransformDirection(normal,viewMatrix);
    vec3 R = inverseTransformDirection(reflect(-V,normal),viewMatrix);
    float rim = 1.-max(0.,dot(V,normal));
    float glow = smoothstep(-.36,.74,dot(N,coastSun));
    float reflection = R.y + .14 * R.x;
    // Sharp ribbons of sky and gold follow the curved metal.
    float belt = smoothstep(.06,.10,reflection) - smoothstep(.19,.22,reflection);
    float lip = smoothstep(.62,.68,reflection) - smoothstep(.70,.74,reflection);
    float light = .37 + .3*glow + .29*smoothstep(.12,.16,N.y) + .2*smoothstep(.8,.84,N.y);
    vec3 lacquer = diffuseColor.rgb * light * vec3(1.85,1.05,2.55);
    lacquer += vec3(.04,.008,.045) + vec3(.28,.019,.11) * smoothstep(.60,.75,N.y);
    lacquer += (vec3(1.,.55,.23)*belt+vec3(1.,.78,.43)*lip) * (.22+.85*glow);
    lacquer += vec3(1.,.52,.24) * smoothstep(.72,.86,rim);
    outgoingLight = mix(outgoingLight, lacquer + outgoingLight*.23, .9*pMask*coastLight);
  }`;

const asphalt = `
  {
    vec3 viewRay = normalize(vRWP - cameraPosition);
    vec2 sun = normalize(coastSun.xz + .0001);
    float beam = max(0.,dot(normalize(viewRay.xz+.0001),sun));
    // Keep the brushed asphalt continuous across intersections. An irregular
    // highlight catches the low sun, fading out before it can shimmer far away.
    vec2 p = vRWP.xz;
    float grain = aN(p * 2.7);
    float grit = aN(p * vec2(1.8,10.) + grain*.63);
    float ribbons = aN(p * vec2(.26,14.7) + grain*.28);
    float fleck = smoothstep(.55,.89,grit*.41+ribbons*.59);
    float twilight = 1.-smoothstep(.30,.64,coastSun.y);
    float fade = (1.-smoothstep(9.,38.,rdist)) * (.12+.88*twilight);
    float light = smoothstep(.014,.21,outgoingLight.r);
    vec3 violet = vec3(.012,.005,.026) + outgoingLight*vec3(.94,.83,1.07);
    vec3 streak = vec3(.18,.011,.047) * fleck;
    streak += vec3(.9,.13,.038)*pow(beam,26.)*(.038+.55*fleck);
    streak += vec3(.85,.44,.13)*pow(beam,135.)*fleck;
    vec3 pavement = violet + streak*fade*(.45+.55*light);
    vec3 markings = outgoingLight * 1.5 + vec3(.25,.12,.05);
    outgoingLight = mix(outgoingLight,mix(pavement,markings,paint),coastLight*(1.-.66*uWet));
  }`;

// The game's shader warmup finishes before the Coast materials are installed.
// Prepare both kinds of asphalt for rain now, including the direct and
// offscreen paths the game switches between at different resolutions.
function warmRoads({ renderer, camera, scene }, materials) {
  if (!scene.environment || !materials.size) return;
  const T = window.THREE;
  const roads = new T.Group();
  const target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
  const previous = renderer.getRenderTarget();
  const geometry = new T.PlaneGeometry();
  const saved = [];
  try {
    for (const mat of materials.values()) {
      saved.push([mat, mat.envMap, mat.combine]);
      mat.combine = T.MixOperation;
      roads.add(new T.Mesh(geometry, mat));
    }
    for (const env of [scene.environment, null]) {
      for (const mat of materials.values()) mat.envMap = env;
      for (const output of [target, null]) {
        renderer.setRenderTarget(output);
        renderer.compile(roads, camera, scene);
      }
    }
  } finally {
    for (const [mat, map, combine] of saved) {
      mat.envMap = map;
      mat.combine = combine;
      mat.needsUpdate = true;
    }
    renderer.setRenderTarget(previous);
    target.dispose();
    geometry.dispose();
  }
}

export function paintWorld(game) {
  const sky = game.env.sky.material;
  const uniforms = { coastSun: sky.uniforms.sunDir, coastLight: {value:1} };
  const samples = new Map();
  for (const mat of new Set(window.World.roadMats)) {
    const key = mat.customProgramCacheKey();
    if (!key.startsWith('ground-asphalt-v2')) continue;
    paintMaterial(mat,asphalt,uniforms);
    samples.set(key, mat);
  }
  warmRoads(game, samples);
  let model;
  const render = game.renderParts;
  game.renderParts = function(player) {
    if (player.mesh !== model) {
      model = player.mesh;
      model.traverse(o => {
        if (o.material?.isMeshPhysicalMaterial && o.material.customProgramCacheKey() === 'hqbody3') {
          paintMaterial(o.material,bodyPaint,uniforms);
        }
      });
    }
    uniforms.coastLight.value = Math.min(1,this.env.sun.intensity / 2) * (1 - .75 * (this.env.L.nightK || 0));
    render.call(this,player);
  };
}

// Mirrored azimuth gives a continuous 360 degree wrap, even though the
// painting itself is a flat strip. Keep the game's moving sun and weather.
export function paintSky(sky) {
  const T = window.THREE;
  const texture = new T.TextureLoader().load('coast/cirrus.webp');
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = T.MirroredRepeatWrapping;
  sky.uniforms.cirrus = { value: texture };
  sky.fragmentShader = 'uniform sampler2D cirrus;\n' + sky.fragmentShader.replace('gl_FragColor = vec4(c, 1.0);', `
    float sunset = 1. - smoothstep(.3,.55,sunDir.y);
    float clearSky = (1.-moon)*(1.-limb)*min(disc*2.5,1.);
    float az = atan(d.z,d.x) * .63661977;
    // Avoid the atan branch cut forcing a coarse mip on a vertical seam.
    vec2 coord = vec2(az+.47,h*1.67);
    vec2 gx = dFdx(coord), gy = dFdy(coord);
    gx.x -= 4.*round(gx.x/4.);
    gy.x -= 4.*round(gy.x/4.);
    vec3 clouds = textureGrad(cirrus,coord,gx,gy).rgb;
    float brush = smoothstep(.035,.41,clouds.g);
    vec3 daytime = c + vec3(.63,.41,.32)*brush;
    vec3 evening = clouds * vec3(.92,1.16,1.31) + vec3(.25,.092,.021)*pow(s,14.);
    float skyFade = smoothstep(-.02,.055,h)*(1.-smoothstep(.45,.68,h));
    c = mix(c,mix(daytime,evening,sunset),clearSky*skyFade);
    vec3 gold = mix(vec3(1.25,.48,.13),vec3(1.8,1.52,.69),smoothstep(-.10,.09,h-sunDir.y));
    float discSize = mix(.9994,.9941,sunset);
    c = mix(c,gold,clearSky*smoothstep(discSize,discSize+.00026,s));
    gl_FragColor = vec4(c, 1.0);`);
  sky.needsUpdate = true;
}

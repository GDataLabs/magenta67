// The ground sky samples stars in the dome shader. In orbit those dots
// can fall between samples as the renderer lowers resolution. Project a
// fixed set of directions instead, with a minimum core size in pixels.
export function orbitalStars(dome) {
  const T = window.THREE;
  const sky = dome.material;
  const fade = { value:0 };
  sky.uniforms.orbitFade = fade;
  sky.fragmentShader = 'uniform float orbitFade;\n' + sky.fragmentShader
    .replace('if (stars > 0.0)', 'if (stars > 0.0 && orbitFade < 1.0)')
    .replace('st * min(stars, 1.0)', 'st * min(stars, 1.0) * (1.0 - orbitFade)');

  // Uniform in height and azimuth gives equal density across the dome.
  // Use a private sequence so the sky stays put across visits and games.
  let seed = 1967;
  const random = () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const count = 3650;
  const directions = new Float32Array(count*3);
  const traits = new Float32Array(count*2);
  for (let i=0; i<count; i++) {
    const y = .035 + .965*random();
    const angle = 2*Math.PI*random();
    const radius = Math.sqrt(1-y*y);
    directions[3*i] = radius*Math.cos(angle);
    directions[3*i+1] = y;
    directions[3*i+2] = radius*Math.sin(angle);
    traits[2*i] = random();
    traits[2*i+1] = random();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(directions,3));
  geometry.setAttribute('traits',new T.BufferAttribute(traits,2));
  const height = { value:1 };
  const material = new T.ShaderMaterial({
    name:'Coast orbital stars',
    uniforms:{ orbitFade:fade, pixelHeight:height, sunDir:sky.uniforms.sunDir },
    depthWrite:false, depthTest:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 traits;
      uniform float pixelHeight, orbitFade;
      uniform vec3 sunDir;
      varying vec3 light;
      varying float span, glint;
      void main() {
        vec3 dir = mat3(viewMatrix) * position;
        gl_Position = projectionMatrix * vec4(dir,1.);
        gl_Position.z = gl_Position.w * .99999;
        float power = traits.x * traits.x;
        glint = smoothstep(.91,1.,traits.x);
        float halfWidth = max(.61+.25*traits.x, pixelHeight*(.0004+.00042*traits.x));
        gl_PointSize = ceil(halfWidth*(5.+6.*glint));
        span = gl_PointSize / halfWidth;
        float horizon = smoothstep(.035,.28,position.y);
        float glare = smoothstep(.985,.9993,dot(position,normalize(sunDir)));
        vec3 tint = mix(vec3(.65,.82,1.),vec3(1.,.89,.78),traits.y);
        // At very low resolutions keep the brightest stars distinct.
        float detail = smoothstep(210.,480.,pixelHeight);
        float visible = mix(smoothstep(.35,.85,traits.x),1.,detail);
        light = tint * (.29 + 2.58*power) * orbitFade * horizon * (1.-glare) * visible;
      }`,
    fragmentShader:`
      varying vec3 light;
      varying float span, glint;
      void main() {
        vec2 p = abs(gl_PointCoord-.5)*span;
        float r2 = dot(p,p);
        float star = exp2(-r2);
        // A few four-point highlights echo the glints on the car.
        float ray = min(p.x,p.y);
        star += glint*.40*exp2(-.20*r2-4.*ray*ray);
        gl_FragColor = vec4(light*star,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const points = new T.Points(geometry,material);
  points.frustumCulled = false;
  // Draw just after the dome, before the opaque world and cloud layers.
  points.renderOrder = dome.renderOrder+.1;
  const viewport = new T.Vector4();
  points.onBeforeRender = renderer => {
    height.value = renderer.getCurrentViewport(viewport).w;
  };
  dome.add(points);
  return {
    points,
    update(space) {
      // Follow the same transition as the atmosphere, day and night.
      fade.value = sky.uniforms.stars.value > 0 ? T.MathUtils.smoothstep(space,.06,.84) : 0;
      points.visible = fade.value>0;
    }
  };
}

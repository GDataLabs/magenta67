// The ground sky samples stars in the dome shader. In orbit those dots
// can fall between samples as the renderer lowers resolution. Project a
// fixed set of directions instead, with a minimum core size in pixels.
export function orbitalStars(dome) {
  const T = window.THREE;
  const sky = dome.material;
  const fade = { value:0 };
  sky.uniforms.orbitFade = fade;
  // How much of the night sky is out: a few of the brightest from the
  // ground, more with every climb, and all of it from low Earth orbit.
  const reach = { value:0 }, moonlit = { value:0 };
  sky.uniforms.starReach = reach;
  sky.uniforms.moonStars = moonlit;
  sky.fragmentShader = 'uniform float orbitFade; uniform float moonStars;\n' + sky.fragmentShader
    .replace('if (stars > 0.0)', 'if (stars > 0.0 && orbitFade < 1.0)')
    .replace('st * min(stars, 1.0)', 'st * min(stars, 1.0) * (1.0 - orbitFade) * moonStars');

  // Uniform in height and azimuth gives equal density across the dome.
  // Use a private sequence so the sky stays put across visits and games.
  let seed = 1967;
  const random = () => {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const count = 5200;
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
  const height = { value:1 }, time = { value:0 };
  // A meteor now and then: where it starts and ends, and how far along it is.
  const from = { value:new T.Vector3(0,1,0) }, to = { value:new T.Vector3(0,1,.1) }, along = { value:-1 };
  sky.uniforms.meteorA = from; sky.uniforms.meteorB = to; sky.uniforms.meteorK = along;
  let next = 6, last = 0;
  const material = new T.ShaderMaterial({
    name:'Coast orbital stars',
    uniforms:{ orbitFade:fade, starReach:reach, pixelHeight:height, time, sunDir:sky.uniforms.sunDir },
    depthWrite:false, depthTest:true, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 traits;
      uniform float pixelHeight, orbitFade, starReach, time;
      uniform vec3 sunDir;
      varying vec3 light;
      varying float span, glint;
      void main() {
        vec3 dir = mat3(viewMatrix) * position;
        gl_Position = projectionMatrix * vec4(dir,1.);
        gl_Position.z = gl_Position.w;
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
        // The brightest come out first; each one swells as it appears.
        visible *= smoothstep(0.,.05+.10*starReach,traits.x-(1.-1.15*starReach));
        // Low down the air dims them, and only a few carry their points.
        visible *= mix(.62,1.,smoothstep(.05,.6,starReach));
        glint *= mix(step(.72,traits.y),1.,smoothstep(.1,.7,starReach));
        float twinkle = 1. + .32*glint*sin(time*(2.+3.*traits.y)+40.*traits.y);
        light = tint * (.29 + 2.58*power) * twinkle * orbitFade * horizon * (1.-glare) * visible;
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
  // Draw on the visible sky, before the translucent cloud layers.
  points.renderOrder = dome.renderOrder+.1;
  const viewport = new T.Vector4();
  points.onBeforeRender = renderer => {
    height.value = renderer.getCurrentViewport(viewport).w;
  };
  dome.add(points);
  return {
    points,
    update(space, night, wet, eye) {
      // From the surface of the game's low-hanging moon there's no air.
      const { MOON } = window.__moon;
      const near = Math.hypot(eye.x-MOON.x,eye.y-MOON.y,eye.z-MOON.z);
      moonlit.value = T.MathUtils.smoothstep(MOON.R+150-near,0,125);
      const climb = Math.min(1,Math.max(0,eye.y)/2500);
      reach.value = Math.max(moonlit.value,.022+.978*Math.pow(climb,1.75));
      // Follow the same transition as the atmosphere, day and night. On a
      // clear night they start to show from the island, too.
      const clear = Math.min(1,sky.uniforms.stars.value)*T.MathUtils.smoothstep(night,.45,.95)*(1-wet);
      fade.value = sky.uniforms.stars.value > 0 ? Math.max(T.MathUtils.smoothstep(space,.06,.84),.9*clear) : 0;
      const now = performance.now()/1000, dt = Math.min(.1,now-last);
      last = now; time.value = now%1000;
      if (along.value>=0) { along.value += dt/.85; if (along.value>1.5) along.value = -1; }
      else if (fade.value>.5 && reach.value>.2 && (next-=dt)<0) {
        next = 7+Math.random()*16; along.value = 0;
        const a = Math.random()*6.283, h = .35+.45*Math.random(), r = Math.sqrt(1-h*h), b = a+(Math.random()<.5?-1:1)*(.18+.22*Math.random()), l = h-.06-.16*Math.random(), s = Math.sqrt(1-l*l);
        from.value.set(r*Math.cos(a),h,r*Math.sin(a)); to.value.set(s*Math.cos(b),l,s*Math.sin(b));
      }
      points.visible = fade.value>0;
    }
  };
}

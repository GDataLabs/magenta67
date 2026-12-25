// The same palette for every view, including the small rear-view mirror.
// Inputs are display colours, after the game's exposure / weather grade.
const ink = `
  uniform vec3 printLight; // day, night and rain
  float density(vec3 c) { return dot(c,vec3(.284,.596,.120)); }

  // Draw on the dark side of a coherent edge. Isolated glints and grain
  // shouldn't generate an outline that jumps a pixel as the car moves.
  float stroke(float center, vec4 neighbors) {
    vec2 slope = abs(neighbors.xz - neighbors.yw);
    float edge = max(slope.x,slope.y) + .28*min(slope.x,slope.y);
    float bright = max(max(neighbors.x,neighbors.y),max(neighbors.z,neighbors.w));
    float shade = smoothstep(.04,.27,bright-center);
    return smoothstep(.13,.39,edge) * (.21+.67*shade);
  }

  vec3 printColor(vec3 c, float edge) {
    float l = density(c);
    float day = printLight.x, night = printLight.y;
    vec3 inkBlue = vec3(.064,.045,.143);
    vec3 shade = mix(vec3(.186,.112,.326),vec3(.104,.189,.319),day);
    vec3 tint = mix(vec3(.561,.313,.55),vec3(.36,.479,.616),day);
    vec3 gold = mix(vec3(1.,.674,.489),vec3(.996,.829,.662),day);
    vec3 base = mix(inkBlue,shade,smoothstep(.035,.24,l));
    base = mix(base,tint,smoothstep(.20,.50,l));
    base = mix(base,gold,smoothstep(.42,.78,l));
    base = mix(base,vec3(1.,.981,.841),smoothstep(.71,.97,l));
    float sat = max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
    vec3 dye = (c-l)*vec3(1.13,1.08,1.14);
    vec3 paint = mix(base,vec3(l),.34+.32*sat) + dye*(.91+.09*sat);

    // Soft shoulders on the bands let gradients survive. A very light,
    // fixed paper tooth breaks up quantization without a moving dot grid.
    float steps = l*6.;
    float level = (floor(steps)+smoothstep(.31,.69,fract(steps)))/6.;
    paint += (level-l)*.54;
    float grain = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    paint = max(inkBlue,paint) + (grain-.5)*.016;
    paint += vec3(.006,.019,.037) * (night + .4*printLight.z) * (1.-l);
    vec3 line = inkBlue*.68 + paint*.12;
    return mix(paint,line,edge*(1.-.23*night));
  }
`;

// For a render target, estimate perceived contrast directly in linear light.
const hdr = `
  float keyLight(vec3 c) {
    float v = max(0., density(c));
    return sqrt(v/(.78+v));
  }
  float keyAt(sampler2D img, vec2 p) {return keyLight(texture2D(img,p).rgb);}
  float hdrEdge(sampler2D img, vec2 uv, vec2 stepPx, vec3 center) {
    vec2 x = vec2(stepPx.x,0.), y = vec2(0.,stepPx.y);
    vec4 n = vec4(keyAt(img,uv-x),keyAt(img,uv+x),keyAt(img,uv-y),keyAt(img,uv+y));
    return stroke(keyLight(center)*1.12,n*1.12);
  }
`;

// The phone has no multisample buffer. Reuse the four outline samples
// to soften stair steps at strong edges, leaving flat paint untouched.
// Limit the contribution of bright glints in the linear-light buffer.
const phoneEdge = `
  float coastSmooth(inout vec3 c, vec2 p) {
    vec2 x=vec2(1./res.x,0.), y=vec2(0.,1./res.y);
    vec3 a=hdrIn(p-x), b=hdrIn(p+x), d=hdrIn(p-y), e=hdrIn(p+y);
    vec4 n=vec4(keyLight(a),keyLight(b),keyLight(d),keyLight(e));
    float edge=stroke(keyLight(c)*1.12,n*1.12);
    float contrast=max(max(n.x,n.y),max(n.z,n.w))-min(min(n.x,n.y),min(n.z,n.w));
    vec3 hi=c+vec3(1.);
    vec3 avg=(min(hi,a)+min(hi,b)+min(hi,d)+min(hi,e))*.25;
    c=mix(c,avg,.46*smoothstep(.08,.42,contrast));
    return edge*.78;
  }
`;

export function installInk(game, { Post, Upscale }, printLight) {
  const T = window.THREE;
  const output = '#include <colorspace_fragment>';
  // The first automatic step normally removes the post pass and compiles
  // a second version of the entire world for the screen. Keep the ink
  // pass and 4x antialiasing. At step one, shade 7/8 as many pixels per
  // axis instead. Do not stack the reduction with the resolution guard.
  const { Lite, Res, Hitch } = window;
  const to = Lite.to;
  Lite.to = function (level) {
    if (level >= 1 && this.level === 0 && Post.enabled && game.quality === 'high' && !window.VR.on) {
      this.postWas = true;
      this.level = 1;
    }
    return to.call(this,level);
  };
  // Only where pixels are small: on a 1x monitor every one of them shows.
  const inkScale = () => Lite.level && Res.scale >= .995 && game.renderer.getPixelRatio() >= 1.5 ? .875 : 1;
  // Make the separate build and its internal target identifiable in a
  // copied smoothness report. The engine's resolution field stays intact.
  const settings = Hitch.settings;
  Hitch.settings = function () {
    const report = settings.call(this);
    if (report) {
      report.art = 'Sunset Coast 17';
      report.artScale = Post.enabled && !Upscale.on() && !window.Split.on && !window.VR.on
        ? Math.round(100*inkScale()) : 100;
    }
    return report;
  };
  Hitch.settings();
  // High already has a full-screen pass. Grade it in place rather than
  // copying a fully resolved Retina framebuffer and drawing a second quad.
  const mat = Post.mat;
  mat.uniforms.maxBlur.value = 0;
  mat.uniforms.printLight = printLight;
  const linear = game.renderer.coastLinear;
  mat.fragmentShader = ink + hdr + mat.fragmentShader
    .replace('void main()', (linear ? phoneEdge : '') + 'void main()')
    .replace('vec3 c = hdrIn(uv0);', 'vec3 c = hdrIn(uv0); float line = ' + (linear
      ? 'coastSmooth(c,uv0);' : 'hdrEdge(tDiffuse, uv0, vec2(max(1.,res.y/865.))/res,c);'))
    .replace(output, output + '\n    gl_FragColor.rgb = printColor(gl_FragColor.rgb, line);');
  mat.needsUpdate = true;

  // RCAS has already fetched all five taps at output resolution.
  if (Upscale.rcas) {
    const rcas = Upscale.rcas;
    rcas.uniforms.printLight = printLight;
    rcas.fragmentShader = rcas.fragmentShader.replace('void main()', ink + 'void main()')
      .replace(/}\s*$/, `
        float line = stroke(density(e),vec4(density(d),density(f),density(b),density(h)));
        upsOut.rgb = printColor(upsOut.rgb,line);
      }`);
    rcas.needsUpdate = true;
  }

  const mirror = window.Mirror.mat;
  if (mirror) {
    mirror.onBeforeCompile = sh => {
      sh.uniforms.printLight = printLight;
      sh.fragmentShader = ink + sh.fragmentShader.replace(output, output + `
        gl_FragColor.rgb = printColor(gl_FragColor.rgb,0.);`);
    };
    mirror.customProgramCacheKey = () => 'coast-mirror-1';
    mirror.needsUpdate = true;
  }

  // Direct and split-screen rendering have no intermediate colour target.
  const size = new T.Vector2();
  const frame = { value: null };
  let phoneTarget;
  const screen = new T.Scene();
  const material = new T.ShaderMaterial({
    uniforms: { frame, size: { value: size }, printLight },
    vertexShader: 'varying vec2 uv0; void main() { uv0=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: ink + `
      uniform sampler2D frame;
      uniform vec2 size;
      varying vec2 uv0;
      float lum(vec2 p){ return density(texture2D(frame,p).rgb); }
      void main(){
        vec3 c = texture2D(frame,uv0).rgb;
        vec2 px = max(1.,size.y/865.) / size;
        vec2 x = vec2(px.x,0.), y = vec2(0.,px.y);
        vec4 n = vec4(lum(uv0-x),lum(uv0+x),lum(uv0-y),lum(uv0+y));
        gl_FragColor = vec4(printColor(c,stroke(density(c),n)),1.);
      }`,
    depthTest: false, depthWrite: false, toneMapped: false
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled = false;
  screen.add(quad);

  for (const path of [Post, window.Split]) {
    const draw = path.render;
    path.render = function (...args) {
      const direct = path !== Post || !(Post.enabled || Upscale.on());
      // One single-sample target replaces a screen copy and lets Three
      // share all the world's shader programs with the cockpit mirrors.
      if (linear && direct && path===Post) {
        const r = game.renderer;
        r.getDrawingBufferSize(size);
        if (!size.x || !size.y) return;
        phoneTarget ??= new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType});
        phoneTarget.setSize(size.x,size.y);
        const u = mat.uniforms;
        u.tDiffuse.value=phoneTarget.texture;
        u.res.value.copy(size);
        u.warm.value=game.env.L.warm ?? .35;
        r.setRenderTarget(phoneTarget);
        try { r.render(...args); } finally { r.setRenderTarget(null); }
        r.render(Post.qScene,Post.qCam);
        return;
      }
      if (path === Post && Post.enabled && !Upscale.on()) {
        const rt = Post.ensureRT();
        game.renderer.getDrawingBufferSize(size).multiplyScalar(inkScale()).round();
        if (rt.width !== size.x || rt.height !== size.y) {
          rt.setSize(size.x,size.y);
          mat.uniforms.res.value.copy(size);
        }
      }
      draw.apply(this,args);
      if (!direct) return;
      const r = game.renderer;
      r.getDrawingBufferSize(size);
      if (!size.x || !size.y) return;
      const texture = frame.value;
      if (!texture || texture.image.width !== size.x || texture.image.height !== size.y) {
        texture?.dispose();
        frame.value = new T.FramebufferTexture(size.x,size.y);
        frame.value.magFilter = frame.value.minFilter = T.LinearFilter;
      }
      r.copyFramebufferToTexture(frame.value);
      r.render(screen,Post.qCam);
    };
  }
  return material;
}

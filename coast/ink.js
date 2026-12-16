// Read the finished color after all render paths, so the same illustration
// treatment works with direct rendering, high graphics, and FSR. Keeping this
// pass after the upscale also keeps the line weight independent of input size.
const fragmentShader = `
  uniform sampler2D frame;
  uniform vec2 size;
  varying vec2 uv0;

  float luma(vec3 c) { return dot(c, vec3(.299,.587,.114)); }
  float sampleL(vec2 offset) { return luma(texture2D(frame, uv0 + offset).rgb); }

  void main(){
    vec3 c = texture2D(frame,uv0).rgb;
    float l = luma(c);
    vec2 px = max(1.,size.y/690.) / size;
    vec2 dx = vec2(px.x,0.), dy = vec2(0.,px.y);
    float left = sampleL(-dx), right = sampleL(dx);
    float up = sampleL(dy), down = sampleL(-dy);
    float light = max(max(up,down),max(left,right));
    float dark = min(min(up,down),min(left,right));
    float edge = max(light-l, (l-dark)*.49);
    float line = smoothstep(.089,.27,edge);
    float fine = smoothstep(.115,.31,length(vec2(right-left,up-down)));

    // Separate the palette into ink, cool fill, warm light and paper white.
    // Keep the bright colors of the car and signs independent of the key.
    vec3 ink = vec3(.065,.044,.145);
    vec3 shade = vec3(.189,.118,.324);
    vec3 base = mix(ink,shade,smoothstep(.045,.25,l));
    base = mix(base,vec3(.558,.322,.55),smoothstep(.21,.49,l));
    base = mix(base,vec3(1.,.657,.465),smoothstep(.42,.78,l));
    base = mix(base,vec3(1.,.971,.784),smoothstep(.73,.95,l));
    float chroma = max(c.r,max(c.g,c.b)) - min(c.r,min(c.g,c.b));
    vec3 tint = (c-l) * vec3(1.15,1.06,1.12);
    vec3 paint = mix(base,vec3(l),.33 + .34*chroma) + tint * (.9 + .11*chroma);
    float steps = l * 6.;
    float posterLuma = (floor(steps) + smoothstep(.41,.59,fract(steps))) / 6.;
    paint += (posterLuma - l) * .68;
    paint = max(ink,paint);
    // A little dry ink in the half-tones, like shaded areas on the poster.
    vec2 p = gl_FragCoord.xy / max(1.,size.y/850.);
    float screen = sin((p.x+p.y)*1.32) * sin((p.x-p.y)*1.32);
    float coverage = smoothstep(.13,.32,l) * (1.-smoothstep(.43,.65,l));
    paint = mix(paint,ink,smoothstep(.53,.95,screen)*coverage*.21);
    float grain = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    paint += (grain-.5)*.033;
    paint = mix(paint, ink * .75, max(line*.90,fine*.41));
    gl_FragColor = vec4(paint,1.);
  }`;

export function installInk(game, post) {
  const T = window.THREE;
  const size = new T.Vector2();
  const frame = { value: null };
  const screen = new T.Scene();
  const material = new T.ShaderMaterial({
    uniforms: { frame, size: { value: size } },
    vertexShader: 'varying vec2 uv0; void main() { uv0 = uv; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader, depthTest: false, depthWrite: false, toneMapped: false
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2,2),material);
  quad.frustumCulled = false;
  screen.add(quad);

  function finish() {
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
    r.render(screen,post.qCam);
  }
  for (const path of [post, window.Split]) {
    const draw = path.render;
    path.render = function (...args) {
      draw.apply(this,args);
      finish();
    };
  }
}

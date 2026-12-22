// Light the road by hand after dark. The engine's two spotlights stay on
// for walls and cars. These broad, brushed shapes add their reach on the
// ground without another light in every material.
export const beamGLSL = `
  uniform float coastBeam;
  uniform vec4 coastCar;      // position, visibility of the chassis
  uniform vec4 coastHeading;  // forward direction, tail and street lights
  uniform vec4 coastOther;
  uniform vec4 coastOtherHeading;

  float lampPool(float away, float grain) {
    float level = 1.-smoothstep(1.5,11.5,away+3.2*(grain-.5));
    return .55*level*level+.30*smoothstep(.30,.42,level)+.22*smoothstep(.68,.78,level);
  }
  float beam(vec4 car, vec2 forward, vec3 point, float grain) {
    vec3 q = point-car.xyz;
    float ahead = dot(q.xz,forward);
    if (car.w < .5 || ahead < 1.6 || ahead > 58.) return 0.;
    float side = dot(q.xz,vec2(forward.y,-forward.x));
    float width = .62+.215*ahead;
    float left = (side-.62-.05*ahead)/width, right = (side+.62+.05*ahead)/width;
    float level = max(exp(-1.5*left*left),exp(-1.5*right*right));
    level *= smoothstep(1.7,4.8,ahead)*(1.-smoothstep(17.,57.,ahead));
    level *= 1.-smoothstep(1.6,5.,abs(q.y));
    float inked = level+.24*(grain-.5)*smoothstep(.02,.25,level);
    return .50*level+.27*smoothstep(.16,.27,inked)+.33*smoothstep(.50,.63,inked);
  }
  float headlamps(vec3 point, float grain) {
    if (coastBeam < .02) return 0.;
    float light = beam(coastCar,coastHeading.xy,point,grain);
    if (coastOther.w > .5) light = max(light,beam(coastOther,coastOtherHeading.xy,point,grain));
    return light*min(1.,coastBeam);
  }
`;

// Spray, dust and splashes are soft round discs in the engine. Seen from
// behind a wet car they stack into large pale circles. Break each puff up
// with the paper grain, and thin it out before it reaches the lens.
export function paintSpray({ particles }, light) {
  const mat = particles?.points?.material;
  if (!mat?.fragmentShader.includes('gl_PointCoord')) return;
  mat.uniforms.coastGrain = light.coastGrain;
  mat.uniforms.printLight = light.printLight;
  mat.vertexShader = mat.vertexShader
    .replace('varying float vA;','varying float vA; varying vec3 vPuff;')
    .replace('gl_Position = projectionMatrix * mvPosition;',`
      float depth = -mvPosition.z;
      vA *= smoothstep(1.2,6.5,depth);
      gl_PointSize = min(gl_PointSize,scale*.30);
      vPuff = vec3(fract(position.xz*.37+alpha*.05),size);
      gl_Position = projectionMatrix * mvPosition;`);
  mat.fragmentShader = 'uniform sampler2D coastGrain; uniform vec3 printLight; varying vec3 vPuff;\n' +
    mat.fragmentShader.replace('float a = vA * smoothstep(0.5, 0.15, r);',`
      float cloud = texture2D(coastGrain,gl_PointCoord*.052+vPuff.xy).r;
      float fine = texture2D(coastGrain,gl_PointCoord*vec2(.19,.11)+vPuff.yx).r;
      float body = 1.-r*2.;
      float edge = body+.62*(cloud-.5)+.30*(fine-.5);
      float a = vA*(.46*smoothstep(.0,.50,edge)+.46*smoothstep(.30,.42,edge));
      a *= smoothstep(0.,.20,body);`)
    .replace('vC * tint','vC * tint * mix(vec3(1.),vec3(.46,.50,.80),printLight.y)');
  mat.needsUpdate = true;
}

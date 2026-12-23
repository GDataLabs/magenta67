import { brush, lightGLSL } from './brush.js?v=15';

// Both sides of the moving wave patch use the same world-space brush and
// clock. Keep the game's displacement, foam, submerged view and reef cutouts.
const sea = `
  {
    vec2 p = seaXZ;
    float day = printLight.x, night = printLight.y;
    float dist = distance(cameraPosition.xz,p);
    vec2 dir = normalize(p-cameraPosition.xz+.0001);
    float sun = max(0.,dot(dir,normalize(coastSun.xz+.0001)));
    float t = coastTime;
    vec2 uv = vec2(.80*p.x+.60*p.y,.80*p.y-.60*p.x);
    float swell = texture2D(coastGrain,uv*vec2(.00063,.0024)-vec2(.00035,.0014)*t).r;
    float brush = texture2D(coastGrain,uv*vec2(.0016,.016)+vec2(.001,-.003)*t + swell*.002).r;
    float crests = smoothstep(.25,.54,seaHeight+swell*.22);
    float lace = smoothstep(.46,.53,seaHeight+.075*brush+.19*swell);
    vec3 deep = mix(vec3(.035,.023,.192),vec3(.0015,.193,.359),day);
    vec3 clear = mix(vec3(.235,.081,.43),vec3(.019,.59,.564),day);
    vec3 horizon = mix(vec3(.567,.165,.294),vec3(.155,.529,.741),day);
    vec3 surf = mix(vec3(1.,.57,.475),vec3(.81,.99,.914),day);

    vec3 water = mix(deep,clear,.24+.56*smoothstep(-.22,.18,seaHeight+.23*(swell-.5)));
    water = mix(water,horizon,smoothstep(85.,460.,dist)*.75);
    water = mix(water,surf,.18*crests+.63*lace);
    // Low sunset across the swells, with broken horizontal glints towards
    // the eye. Broad strokes survive distance, the smaller ones mip away.
    float stroke = smoothstep(.61,.71,.33*swell+.67*brush);
    float lowSun = 1.-smoothstep(.28,.67,coastSun.y);
    float beam = pow(sun,34.)*lowSun;
    float gleam = pow(sun,160.)*lowSun;
    water += surf * (.12*stroke + .22*beam);
    water += vec3(1.48,.59,.109)*(.32*gleam + stroke*(.27+1.4*gleam)*beam);
    float lit = smoothstep(-.5,1.,cameraPosition.y)*(1.-night)*coastLight;
    outgoingLight = mix(outgoingLight,water+outgoingLight*.17,.74*lit);
    outgoingLight += night * vec3(.06,.086,.215) * (lace+.41*stroke+.36*pow(sun,66.));
  }`;

export function paintSea({ sea: ocean }, waves, simple, light) {
  const uniforms = { ...light, coastTime: { value: 0 } };
  function coat(mesh, local) {
    const full = simple.full(mesh.material);
    for (const mat of new Set([full,mesh.material,simple.simOf.get(full)])) {
      if (!mat) continue;
      brush(mat,'sea',uniforms, sh => {
        const coords = local ? 'vec2 seaXZ=vWW.xz; float seaHeight=vCrest;'
          : 'vec2 seaXZ=vSeaW; float seaHeight=0.;';
        sh.fragmentShader = lightGLSL + 'uniform float coastTime;\n' +
          sh.fragmentShader.replace('#include <opaque_fragment>', coords + sea + '\n#include <opaque_fragment>');
      });
    }
  }
  coat(ocean,false);
  coat(waves.patch,true);
  return () => { uniforms.coastTime.value = waves.t; };
}

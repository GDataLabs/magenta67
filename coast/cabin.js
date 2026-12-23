import { brush, lightGLSL } from './brush.js?v=16';

// The driver's seat, drawn like the world outside. Plum and wine shapes
// replace the photographic vinyl grain, and the sun comes in through the
// glass: each point looks back along the light to see if it passes a window.
// The shapes slide over the dash as the car turns.
const cabinGLSL = lightGLSL + `
  uniform mat4 cabin;
  uniform vec4 dialInk;
  float pane(vec2 p, vec2 lo, vec2 hi, float soft) {
    vec2 a=smoothstep(lo-soft,lo+soft,p)*(1.-smoothstep(hi-soft,hi+soft,p));
    return a.x*a.y;
  }
  float sunIn(vec3 q, vec3 s) {
    float light=0.;
    // Windshield, sloping back from the cowl to the roof.
    float d=dot(vec3(0.,.894,.447),s);
    if (d>.02) {
      vec3 h=q+s*((1.198-dot(vec3(0.,.894,.447),q))/d);
      light=pane(h.xy,vec2(-.60,.955),vec2(.60,1.255),.018);
    }
    if (abs(s.x)>.05) {
      vec3 h=q+s*((sign(s.x)*.70-q.x)/s.x);
      light=max(light,pane(h.zy,vec2(-.72,.94),vec2(.02,1.22),.018));
      light=max(light,pane(h.zy,vec2(.10,.94),vec2(.36,1.12),.018));
    }
    if (s.z<-.05) {
      vec3 h=q+s*((-1.25-q.z)/s.z);
      light=max(light,pane(h.xy,vec2(-.52,.98),vec2(.52,1.17),.02));
    }
    return light;
  }
`;

const start = `
  {
    vec3 cw=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
    vec3 q=(cabin*vec4(cw,1.)).xyz;
    vec3 gn=normalize(vNormal)*(gl_FrontFacing ? 1. : -1.);
    vec3 wn=inverseTransformDirection(gn,viewMatrix);
    vec3 cn=normalize(mat3(cabin)*wn), s=normalize(mat3(cabin)*coastSun);
    vec3 toEye=normalize(vViewPosition);
    float day=printLight.x, night=printLight.y;
    float grain=texture2D(coastGrain,vec2(q.x*.62+q.y*.21,q.z*.19+q.y*.33)*.62).r;
    float face=dot(cn,s);
    float shaft=sunIn(q,s)*smoothstep(-.02,.16,face+.10*(grain-.5))*(1.-night)*coastLight*(1.-.8*printLight.z);
    // Light off the sky fills upward surfaces near the glass.
    float sky=smoothstep(-.15,.85,cn.y)*smoothstep(.45,.95,q.y+.25*q.z);
    float rim=pow(1.-abs(dot(gn,toEye)),3.);
    vec3 sunInk=mix(vec3(1.15,.43,.20),vec3(1.08,.93,.70),day);
    vec3 skyInk=mix(mix(vec3(.62,.17,.42),vec3(.42,.62,.88),day),vec3(.07,.10,.30),night);
    // The instruments glow on what's around them after dark: blue, and red
    // in the afterburner, when it is strong enough to show by day.
    float gauges=exp(-dot((q-vec3(.36,.90,.26))*vec3(.8,1.5,1.4),(q-vec3(.36,.90,.26))*vec3(.8,1.5,1.4))/.055);
    vec3 dials=max(night,dialInk.w)*gauges*dialInk.rgb*(.35+.65*max(0.,.4-cn.z));
    vec3 c;
`;
const end = `
    outgoingLight=c;
  }
  #include <opaque_fragment>`;

// Cloth, vinyl, leather and paint: two flat tones with a soft boundary.
// The colour grade turns every dark violet. Lean the trim towards olive
// by the same amount, so that black reads as black.
const soft = start+`
    vec3 hue=mix(cabinHue.rgb,diffuseColor.rgb*vec3(.78,.62,.80),cabinHue.a);
    float sheen=cabinTrim.x;
    float pleat=abs(fract(q.x*11.)-.5);
    hue*=mix(1.,.5,cabinTrim.y*(1.-smoothstep(.03,.075,pleat))*smoothstep(.25,.6,abs(cn.y)+abs(cn.z)));
    float tone=smoothstep(.22,.62,sky+.34*(grain-.5)+.06*cn.y);
    c=hue*mix(vec3(.52,.44,.92),vec3(.55,.66,.92),day)*mix(1.,.42,night);
    c=mix(c,c*1.3+hue*skyInk*1.7+skyInk*sheen*.42,tone*(.35+.65*max(coastLight,.45*night)));
    c+=rim*skyInk*(.03+sheen*.6);
    float l=dot(c,vec3(.284,.596,.120));
    c=mix(l*vec3(.80,.75,.50),c,cabinHue.a);
    c+=shaft*(hue*sunInk*3.0+sunInk*(.030+sheen*.7));
    c+=dials*(hue*2.0+sheen*.6);
`+end;

// Metal reflects a drawn horizon: bright sky, an ink line, warm ground.
const metal = start+`
    vec3 r=mat3(cabin)*inverseTransformDirection(reflect(-toEye,gn),viewMatrix);
    float up=r.y+.05*(grain-.5);
    vec3 high=mix(mix(vec3(.98,.55,.40),vec3(.72,.88,1.),day),vec3(.16,.17,.42),night);
    vec3 zenith=mix(mix(vec3(.42,.20,.62),vec3(.26,.44,.80),day),vec3(.055,.05,.19),night);
    vec3 low=mix(mix(vec3(.32,.085,.20),vec3(.30,.27,.36),day),vec3(.075,.045,.13),night);
    c=mix(low,vec3(.045,.022,.10),smoothstep(-.20,-.10,up));
    c=mix(c,high,smoothstep(.02,.06,up));
    c=mix(c,vec3(1.12,1.0,.86)*mix(1.,.45,night),smoothstep(.20,.23,up)*(1.-smoothstep(.34,.40,up)));
    c=mix(c,zenith,smoothstep(.52,.66,up));
    c*=.34+.66*max(coastLight,.55*night);
    c+=shaft*sunInk*.34+dials*.8;
`+end;

const wood = start+`
    vec3 hue=diffuseColor.rgb;
    float l=dot(hue,vec3(.3,.6,.1));
    float vein=smoothstep(.45,.62,texture2D(coastGrain,vMapUv*vec2(.055,.011)).r);
    hue=mix(vec3(.165,.030,.042),vec3(.42,.105,.045),smoothstep(.03,.12,l)*.55+.45*vein);
    float band=dot(normalize(gn+vec3(0.,.0,0.)),normalize(vec3(-.15,.85,.5)));
    c=hue*mix(vec3(.72,.55,.86),vec3(1.),day)*mix(1.,.40,night);
    c+=hue*skyInk*1.6*smoothstep(.25,.55,band)*(.3+.7*coastLight);
    c+=mix(sunInk,skyInk*2.,night)*.42*smoothstep(.90,.935,band)*(.25+.75*max(coastLight,.5*night));
    c+=shaft*hue*sunInk*2.8+dials*hue*3.;
`+end;

// Darkness, share of the car's own colour, sheen, pleats.
const trim = {
  pad:[.0125,0,.020,0], padC:[.0125,0,.020,0], vinyl:[.0125,0,.020,0], leather:[.017,0,.034,1],
  carpet:[.008,0,.0,0], liner:[.020,0,.008,0], black:[.008,0,.030,0], gloss:[.005,0,.07,0], tunnel:[.005,0,.035,0],
  band:[0,1,.05,0], bandC:[0,1,.05,0], red:[0,1,.08,0]
};
const other = { chrome:['metal',metal], alu:['metal',metal], wood:['wood',wood] };

export function paintCabin(game,{ Cockpit },light,warm) {
  const T=window.THREE, uniforms={ ...light, cabin:{ value:new T.Matrix4() }, dialInk:{ value:new T.Vector4(.12,.30,.95,0) } };
  const board=new T.PlaneGeometry();
  let count=0;
  function dress() {
    const mats=Cockpit.mats(), names=Object.keys(mats);
    if (names.length===count) return;
    count=names.length;
    for (const name of names) {
      const mat=mats[name];
      const t=trim[name], [kind,code]=t ? ['soft',soft] : other[name]||[];
      if (!code || !mat.isMeshStandardMaterial) continue;
      // The relief is what broke up into black grit through the ink pass.
      if (mat.bumpMap) mat.bumpMap=null;
      const own=t ? { cabinHue:{ value:new T.Vector4(t[0],t[0],t[0],t[1]) }, cabinTrim:{ value:new T.Vector2(t[2],t[3]) } } : {};
      brush(mat,'cabin-'+kind,{ ...uniforms, ...own },sh=>{
        sh.fragmentShader=(t ? 'uniform vec4 cabinHue; uniform vec2 cabinTrim;\n' : '')+cabinGLSL+
          sh.fragmentShader.replace('#include <opaque_fragment>',code);
      });
      warm?.push({ isMesh:true, geometry:board, material:mat });
    }
  }
  dress();
  warm=null; // Loading is over by the time another car adds its own trim.
  const sync=Cockpit.sync;
  Cockpit.sync=function(g) {
    sync.call(this,g);
    if (!this.root) return;
    dress();
    this.night=light.printLight?.value.y ?? 0;
    const red=this.burnK||0;
    uniforms.dialInk.value.set(.12+.38*red,.30-.25*red,.95-.91*red,.35*red);
    const frame=this.frame({ mesh:this.root });
    frame.updateWorldMatrix(true,false);
    uniforms.cabin.value.copy(frame.matrixWorld).invert();
    // Other cars' seats sit elsewhere. Work in the Magenta '67's cabin.
    if (this.off) uniforms.cabin.value.premultiply(shift.makeTranslation(-this.off.x,-this.off.y,-this.off.z));
  };
  const shift=new T.Matrix4();
}

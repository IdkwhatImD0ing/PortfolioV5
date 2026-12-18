import { type MeshBasicMaterial, Vector3 } from "three";
import { stairKey } from "@/lib/sect/causeway-route";
import { finishScan } from "./finish-maps";
import { SECT_PULL, type DetailUniforms } from "./materials";

// The sleeve carries dimensions in the object's own moving frame. The
// sky and sun terms stay attached to the masonry through the map handoffs.
const RAILING = /* glsl */ `
centroid varying vec4 vRail;
centroid varying vec4 vRailAccess;
uniform sampler2D tSectGroundNoise, tSectDetail, tRailCarving, tRailScan, tRailFlight;
uniform float uSectDetailOn, uRailCarving, uRailScan, uRailDay, uRailFlight;
uniform vec3 uSectSun, uRailKey;
float railNoise(vec2 p) {
  vec3 h = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h += dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float railCut(float d, float size, float aa) {
  return (1.-smoothstep(0.,size+aa,abs(d)))*min(1.,size/max(aa,.001));
}
vec3 railing(vec3 base) {
  vec3 p = vSectWorld;
  vec3 n = cross( dFdx( vSectWorld ), dFdy( vSectWorld ) );
  n *= inversesqrt(max(1.e-26,dot(n,n)));
  float distanceM = length(cameraPosition-p);
  vec3 m = vRail.xyz;
  float kind = vRail.w;
  vec2 world = p.xz + vec2(.49,-.82)*p.y;
  vec2 uv = kind >= .5 && kind <= 2.5 ? mix(m.xy, world, abs(n.y)) : world;
  vec3 coverage = max(fwidth(m), vec3(.001));
  float rowWidth = max(fwidth(vRailAccess.w),.001);
  vec2 cut = vec2(m.z, -m.y);
  vec2 gx = dFdx(cut), gy = dFdy(cut);
  vec2 tile = m.xy/vec2(264.,-452.8);
  vec2 tx = dFdx(tile), ty = dFdy(tile);
  vec2 rain = p.xz*vec2(.337,.047);
  vec2 rx = dFdx(rain), ry = dFdy(rain);
  float pixel = .5*(length(dFdx(p))+length(dFdy(p)));
  float near = 1.-smoothstep(.11,.27,pixel);
  float fine = 1.-smoothstep(.032,.19,pixel);
  vec3 noise = (texture2D(tSectGroundNoise, world*.143).bgr-.5)*uSectDetailOn;
  float grain = (texture2D(tSectDetail,world*.22).r-.5)*uSectDetailOn;
  vec3 scan = (texture2D(tRailScan,uv*vec2(.34,-.33)+vec2(.27,.14)).rgb-.5)*uRailScan;
  if (kind < .5) {
    // The border stones, exposed ground strips and metal shaft collars.
    float light = .74+.24*n.y+.42*max(0.,dot(n,uSectSun));
    float surface = light*(1.+.30*noise.x+1.08*grain);
    return base*mix(1.,surface,1.-smoothstep(100.,260.,distanceM));
  }
  vec3 access = clamp(vRailAccess.xyz,0.,1.);
  float sky = access.y, sun = access.x;
  float polish = 0., soot = 0.;
  vec3 slope = vec3(scan.y,.31*noise.y,scan.z)*.56;
  if (kind < 2.5) {
    bool outside = kind < 1.5;
    float bay = floor(m.z);
    float phase = m.z-bay;
    float stop = min(phase,1.-phase)*4.32;
    float depth = -m.y;
    float wear = clamp(.48+noise.z-1.09*scan.x+grain,.0,1.);
    // A rail is cut as two lengths per bay, with the thin shadow of the
    // socket directly below the post continuing down the panel.
    float end = min(stop,abs(phase-.5)*4.32);
    float seam = railCut(end+.073*scan.y,.022+.019*wear,coverage.x*.57);
    float cap = 1.-smoothstep(.12,.265,depth);
    float panel = outside ? (depth-.86)/1.08 : (depth-.136)/.862;
    float groove = min(abs(depth-1.017),abs(depth-1.809));
    float joint = railCut(groove+.02*noise.x,.022,coverage.y*.59);
    base *= 1.-near*(.55*cap*seam+.48*joint);
    base *= .95+.11*railNoise(vec2(floor(m.z*2.),floor(m.x-phase*4.32+.5)));
    base *= 1.-.46*exp(-max(stop-.164,0.)*7.)*(1.-cap*.48);
    // The field is carved below the lip. Keep the derivatives of the whole
    // panel at the joints, so they cannot bleed into the next carving.
    if (panel > .018 && panel < .982 && near > 0.) {
      float motif = mod(bay+(outside ? 0. : 2.),4.);
      vec2 plate = vec2(phase,(motif+panel)*.25);
      vec2 grad = vec2(1.,outside ? .2315 : .29);
      vec3 carved = textureGrad(tRailCarving,plate,gx*grad,gy*grad).rgb;
      float field = near*uRailCarving*(outside ? .96 : .71);
      field *= smoothstep(.035,.109,min(panel,1.-panel))*(1.-.32*wear);
      float chip = smoothstep(.05,.38,-1.16*scan.x+noise.x*.5);
      float bevel = field*(1.-.82*chip);
      vec3 tangent = cross(n,vec3(0.,1.,0.))*(outside ? 1. : -1.);
      slope += (tangent*(carved.g-.5)+vec3(0.,carved.b-.5,0.))*2.32*bevel;
      base *= 1.+1.85*bevel*(carved.r-.5);
    }
    float streak = exp(-abs(stop-.32+.17*noise.y+.11*scan.y)*6.1);
    float foot = smoothstep(outside ? 1.61 : .69,outside ? 2.2 : 1.05,depth+.14*noise.z);
    soot = .77*foot+.65*streak*smoothstep(.17,.98,depth);
    polish = cap*smoothstep(.54,.93,n.y);
    base *= 1.-.21*exp(-abs(depth-.921)*9.)-.25*exp(-abs(depth-2.21)*13.);
  } else if (kind < 4.5) {
    // The light box has a dark frame, a slender metal mullion, and the
    // warmer centre of a lamp seen through silk. Its rims still catch sun.
    if (kind > 3.5 && m.y > .755 && m.y < 1.218) {
      vec2 side = abs(vec2(m.x-.26,m.z));
      float x = min(side.x,side.y);
      float lip = max(.204+(m.y-.78)*.058-x,0.);
      float h = abs(m.y-.981);
      float aa = max(.001,pixel*.43);
      float panel = smoothstep(-aa,.039+aa,min(lip,.223-h));
      float edge = max(railCut(x,.009,aa),railCut(.123-h,.006,aa));
      float paper = panel*(1.-.72*edge);
      float fire = 1.-smoothstep(.0,.216,length(vec2(x*.89,h)));
      return mix(vec3(.092,.048,.023),base*(.82+.41*fire),paper);
    }
    float end = max(abs(m.x-.26),abs(m.z));
    soot = smoothstep(.76,1.44,-m.y)*.42+smoothstep(.272,.365,end)*.25;
    polish = smoothstep(.15,.6,m.y)*.35;
    base *= 1.-.29*exp(-abs(m.y-.246)*16.);
  } else if (kind > 6.5) {
    // The paired carvings turn at the diameter of the sun. Transform
    // both tangent axes back into the actual 18/22 slope of the flight.
    float code = floor(m.z+.5);
    float animal = mod(floor(code*.25),2.);
    vec2 signUV = 1.-2.*mod(floor(code/vec2(1.,2.)),2.);
    vec2 plate = tile + vec2(.5, .5+.5*animal);
    vec2 pad = clamp(max(abs(tx),abs(ty))*.83,vec2(.0017),vec2(.05));
    plate = clamp(plate,vec2(0.,.5*animal)+pad,vec2(1.,.5+.5*animal)-pad);
    vec3 art = textureGrad(tRailFlight,plate,tx,ty).rgb;
    vec2 face = (2.*art.gb-1.)*signUV;
    float z = sqrt(max(.034,1.-dot(face,face)));
    vec3 normal = normalize(vec3(.934*face.x,.774*z,.633*z-1.18*face.y));
    float strength = near*uRailFlight;
    n = mix(n,normal,strength);
    float cavity = clamp(2.21*(art.r-.523),-.75,.31);
    base *= 1. + strength*cavity;
    base *= 1. - .26*strength*smoothstep(.11,.32,abs(face.x)+.37*abs(face.y))*(1.-sky);
    // Small patches of leaf survive on the solar petals, edged with bronze.
    float radius = length(m.xy)*.0125;
    float aa = max(.004,pixel*.47);
    float disc = 1.-smoothstep(.276-aa,.307+aa,radius);
    float bead = railCut(radius-.291,.045,aa);
    float halo = railCut(radius-.732,.024,aa);
    float angle = atan(m.y,m.x+.0001);
    float petals = abs(sin(mix(6.,4.,animal)*angle));
    float rays = smoothstep(.28,.37,radius)*(1.-smoothstep(.584,.708,radius));
    float sunDisk = step(7.5,code);
    float gold = mix(.17,1.,sunDisk)*disc+.85*bead+.89*halo;
    gold += sunDisk*rays*(.13+.96*smoothstep(.28,.82,petals));
    gold = min(1.,gold)*(.71+.29*smoothstep(-.13,.06,scan.x+.28*noise.x));
    base *= mix(vec3(1.),vec3(1.96,1.056,.274),gold);
    base *= 1.-.28*strength*railCut(radius-.783,.042,aa);
    polish = .19+.81*gold;
    soot = .53*smoothstep(1.37,1.65,abs(m.x)*.0125)+.31*max(0.,-cavity);
    slope *= .55;
  } else if (kind > 5.5) {
    // The broad entrance. Water comes down the two channels under each
    // coping. It crosses several risers before finding a joint between
    // blocks. On open ground its colour continues through the landings.
    bool apron = m.y < -17.;
    bool landing = !apron && m.y < -.5;
    vec2 flow = (textureGrad(tSectGroundNoise,rain,rx,ry).ba-.5)*uSectDetailOn;
    float x = abs(m.x);
    float border = apron ? abs(x-8.37)-.686 : landing ? max(x-5.67,-2.) : abs(x-4.45)-1.13;
    float bank = smoothstep(-.16,.81,border+.58*flow.g+.207*noise.x);
    float walk = abs(x-4.45+.31*sin(.39*p.z+.57*sign(m.x)));
    float traffic = apron ? 0. : exp(-3.16*pow(abs(walk-.58+.11*noise.x),2.));
    float age = smoothstep(-.29,.394,.71*flow.r+.419*noise.x-1.23*scan.x+.35*grain+.18*bank);
    float stripe = smoothstep(.06,.41,flow.g+.45*flow.r+.095*noise.y+.41*scan.z);
    float shoulder = smoothstep(.11,.9,n.y);
    float deposit = (.274+.39*age)*bank+.482*stripe*(1.-.68*traffic);
    float crossLine = landing ? m.z*3./2.2 : apron ? m.z/1.32 : .5;
    float line = floor(m.y+.5)*7.+min(floor(crossLine),apron ? 3. : 2.);
    float side = landing ? 0. : sign(m.x);
    float run = apron ? 1.364 : mix(1.184,1.884,railNoise(vec2(side,-line)));
    float across = apron ? x-8.37 : m.x+run*railNoise(vec2(line,side+14.));
    float q = across/run+.012*scan.z+.006*noise.x;
    float u = (fract(q+.5)-.5)*run;
    float v = (fract(crossLine+.5+.03*scan.z)-.5)*(apron ? 1.32 : .733);
    float aa = max(.001,.47*coverage.x);
    float seam = max(railCut(u,.017+.016*age,aa),railCut(v,.022,.43*coverage.z));
    float dense = railNoise(vec2(floor(q),line+side*17.));
    float pale = railNoise(vec2(line,floor(q)+79.));
    vec3 stone = mix(vec3(.707,.805,.949),vec3(.991,.987,.965),dense);
    base *= stone*(.861+.244*pale);
    base *= 1.-.239*age-.438*seam*near-.086*bank;
    base *= mix(vec3(1.),vec3(.582,.649,.675),min(deposit,1.));
    if (!landing && !apron) {
      // Negative coordinates lie on the tread, positive ones below its lip.
      float cove = smoothstep(.054,.171,abs(m.z)+.032*flow.r);
      float chip = smoothstep(.08,.29,-1.03*scan.x+.32*noise.z+.72*flow.g);
      float edge = railCut(m.z-.006,.036,.52*coverage.z);
      base *= 1.-.32*cove*(.49+.51*age)-.39*chip*edge*near;
      base *= .94+.18*traffic+.12*shoulder;
      deposit += .31*cove;
      slope += edge*near*vec3(.24*noise.z,-.39*chip,0.);
    }
    if (apron) {
      float channel = railCut(abs(x-8.37)-.986,.088,.49*coverage.x);
      base *= 1.-channel*.49;
      deposit += .72*channel;
    }
    polish = (.08+.92*traffic)*shoulder;
    slope *= 1.19-.81*traffic;
    soot = deposit*.74;
  } else {
    // Traffic follows the two winding footpaths of the narrow spans.
    float transverse = m.x;
    float lane = abs(transverse-.21*sin(m.y*.36));
    float traffic = exp(-abs(lane-1.04)*2.41);
    float wall = smoothstep(1.96,2.49,abs(transverse));
    float shoulder = smoothstep(.14,.92,n.y);
    float flags = vRailAccess.w;
    float aa = max(.001,coverage.x*.54);
    if (flags >= 0. && shoulder > .01 && rowWidth < .61) {
      float line = floor(flags);
      float run = mix(1.09,1.63,railNoise(vec2(237.,line)));
      float across = transverse + run*(.12+.44*mod(line,2.))+.053*scan.x;
      float cell = floor(across/run);
      float du = (fract(across/run+.5)-.5)*run;
      float dv = fract(flags+.51+.035*noise.x+.052*scan.y)-.5;
      float joint = max(railCut(du,.019,aa),railCut(dv,.023,.46*rowWidth));
      float tone = railNoise(vec2(cell,line));
      vec3 mineral = mix(vec3(.88,.95,1.06),vec3(1.04,1.01,.92),railNoise(vec2(line,cell+51.)));
      base *= mix(vec3(1.),mineral*(.88+.19*tone),near*shoulder);
      base *= 1.-near*joint*(.515-.11*traffic);
      slope.y += sign(dv)*joint*.45;
    } else {
      float d = fract((transverse+.47+.086*noise.z+.087*scan.x)/1.714+.5)-.5;
      float joint = railCut(d*1.714,.013+.01*wall,aa);
      base *= 1.-fine*joint*(.31-.13*traffic);
    }
    soot = (.77*wall+.12*(1.-shoulder))*(1.-traffic);
    polish = shoulder*(.2+.8*traffic)*clamp(m.z,0.,1.);
    slope *= 1.19-.74*traffic;
  }
  float worn = clamp(soot*(.67+noise.x-1.37*scan.x),.0,1.);
  base *= mix(vec3(1.),vec3(.46,.56,.36),worn);
  base *= exp2(clamp(near*(1.68*scan.r+.72*grain+.47*noise.y),-.81,.72));
  n += fine*(slope-n*dot(n,slope));
  n *= inversesqrt(max(.01,dot(n,n)));
  float hemi = (.47+.53*sky)*(.9+.27*n.y);
  vec3 ambient = mix(vec3(.53,.59,.68),vec3(.571,.628,.71),uRailDay)*hemi;
  float amount = uRailDay*(.051+.949*sun);
  vec3 direct = amount*max(0.,dot(n,uSectSun))*vec3(.818,.535,.297);
  float soft = access.z*max(.0,dot(n,uRailKey));
  direct += mix(vec3(.19,.225,.28),vec3(.675,.498,.309),uRailDay)*soft;
  vec3 view = (cameraPosition-p)/max(.01,distanceM);
  vec3 mirror = reflect(-view,n);
  float gloss = pow(clamp(dot(mirror,uSectSun),.0,1.),36.);
  float fresnel = pow(clamp(1.-dot(n,view),.0,1.),4.);
  vec3 bounce = polish*near*(.027+.11*fresnel)*sky*vec3(.73,.84,.96);
  bounce += (.37+.63*polish)*amount*gloss*vec3(.168,.128,.082);
  return clamp(base*(ambient+direct)+bounce,0.,1.41);
}
`;

export function finishRail(material: MeshBasicMaterial, detail: DetailUniforms, id: string) {
  const prior = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + "|stair-relief";
  material.onBeforeCompile = function (shader, renderer) {
    prior.call(this, shader, renderer);
    const { tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun } = detail;
    const stone = finishScan("stone"), relief = finishScan("causeway");
    const flight = id === "gate" ? finishScan("flight") : relief;
    const { x, y, z } = stairKey(id);
    Object.assign(shader.uniforms, {
      tSectGroundNoise, tSectDetail, uSectDetailOn, uSectSun,
      tRailCarving: relief.tFinishScan, uRailCarving: relief.uFinishScan,
      tRailFlight: flight.tFinishScan, uRailFlight: flight.uFinishScan,
      tRailScan: stone.tFinishScan, uRailScan: stone.uFinishScan, uRailDay: SECT_PULL.uSectPullAmount,
      uRailKey: { value: new Vector3(x, y, z) },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec4 railMetric;
        centroid varying vec4 vRail;
        centroid varying vec4 vRailAccess;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float kind = floor(railMetric.w/256.);
        float packedLight = railMetric.w-kind*256.;
        vRail = vec4(railMetric.xy*.01,railMetric.z/256.,kind);
        float row = kind==5. && vRail.z>=2. ? vRail.z-2. : -1.;
        vRailAccess = vec4(mod(packedLight,4.)/3.,floor(packedLight/32.)/7.,
          mod(floor(packedLight/4.),8.)/7.,row);`);
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", RAILING + "\nvoid main() {")
      .replace("#include <opaque_fragment>", `
        outgoingLight = railing(outgoingLight);
        #include <opaque_fragment>`);
  };
}

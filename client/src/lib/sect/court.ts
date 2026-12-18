// Gate plaza. The architectural grid is exactly the second UV set of
// baked.gate_A0.detail.paving: x, z + 1, including the northern landing.
// A dark wet body under a thin film, with glints on the intact rims. Keep
// the rough clay grout dark even where the surrounding flags are burnished.
export const COURT_PARS = /* glsl */ `
uniform sampler2D tCourt;
uniform mat4 uCourtVP;
uniform vec4 uCourtClamp;
uniform float uCourtReflect;
vec3 sectEnvSky(vec3 d, float blur);

// The original glowing trigram bars are four centimetres high. Bed them in
// a fitted, divided bronze race. Its engraved lines and contact shadow are
// at floor height so there is no second, z-fighting disc under the relief.
vec3 courtSeal(vec3 stone, vec2 q, float radius, float light, float bevel, float noise) {
  float d = abs(radius-5.);
  float coverage = 1.-smoothstep(.51-bevel*.45,.51+bevel*.45,d);
  if (coverage<.001) return stone * (1.-.31*exp(-max(.0,d-.51)*13.));
  float theta = atan(q.y,q.x);
  float edge = abs(fract((theta+.19634954)*2.54648+.5)-.5);
  float split = 1.-smoothstep(.0,.009+bevel*.39,edge);
  float rim = smoothstep(.357-bevel*.45,.36+bevel*.45,d);
  float stud = abs(abs(theta*1.27323954)-floor(abs(theta*1.27323954))-.5);
  float inset = 1.-smoothstep(.0,.024+bevel*.21,length(vec2(stud*3.9,d-.438)));
  float line = 1.-smoothstep(.009,.012+bevel*.46,abs(d-.405));
  float occlusion = .42*(1.-smoothstep(.005,.078+bevel,abs(d-.331)));
  float wear = clamp(.49+.24*sin(theta*8.)+2.1*noise,.0,1.);
  float sun = clamp(.48+.48*dot(q/max(.1,radius),normalize(uSectSun.xz))*sign(radius-5.),.0,1.);
  vec3 bronze = mix(vec3(.128,.071,.023),vec3(.051,.068,.049),wear);
  vec3 bed = vec3(.037,.065,.064)*(.51+wear*.71);
  vec3 c = mix(bed, bronze*(.84+sun),rim);
  // Apply contact shadow to the light left by the engraving. At a
  // grazing angle one pixel can cover both grooves and the inner lip.
  c *= (1.-.64*line-.27*split)*(1.-occlusion);
  float gilt = (1.-smoothstep(.008,.032+bevel*.4,abs(d-.479))) * (.61+.39*sun);
  c += vec3(.195,.103,.029)*(gilt+inset);
  c = c * (light+.35) * exp2(noise*1.8) + vec3(.012,.079,.062)*exp(-7.*abs(d-.319));
  return mix(stone*.78,c,coverage);
}

vec3 courtFilm(vec3 color, vec3 p) {
  vec3 v = cameraPosition-p;
  float dist = max(.001,length(v));
  v /= dist;
  float x = abs(p.x);
  float fade = (1.-smoothstep(52.,108.,dist))*uSectDetailOn;
  vec2 edge;
  vec2 id = sectSlab(vSectUv1, edge);
  vec2 cell = sectSlabPos(vSectUv1,id);
  vec3 seed = sectHash3(id+53.);
  vec2 du = fwidth(vSectUv1);
  float width = max(.006, max(du.x,du.y));
  // A chip has a sharp inside edge and a shallower zone of abrasion. Its
  // position varies continuously through a corner, even on adjoining slabs.
  vec3 coarse = texture2D(tSectDetail, p.xz*vec2(.268,.193)+.126).rgb-.5;
  vec3 rim = texture2D(tSectDetail, p.xz*vec2(1.98,1.43)).rgb-.5;
  vec3 field = texture2D(tSectGroundNoise, mat2(.041,-.029,.029,.041)*p.xz+vec2(.44,.07)).bga-.5;
  vec2 grain = texture2D(tSectDetail, mat2(.034,.078,-.078,.034)*p.xz).rb-.5;
  vec3 grain2 = texture2D(tSectDetail, p.xz*vec2(.359,.041)).rgb-.5;
  float splash = .32*coarse.r+.5*coarse.b+.24*rim.r+.44*grain.x+.34*field.z;
  float defects = smoothstep(.052,.243,.7*rim.b+.54*coarse.r-1.07*grain.y);
  float seam = min(edge.x,edge.y);
  float broken = .014+defects*(.026+.041*seed.z);
  float groove = (1.-smoothstep(broken*.6,broken+width*.6,seam)) * broken/(broken+width*.3);
  float lip = 1.-smoothstep(.0,.073+width,seam);
  float band = (1.-smoothstep(.06,.19+width,seam))*.19/(.19+width);

  // Water drips off the three eaves and collects by the upturned corners,
  // on the dark side of the plinths and in low areas beside the lanterns.
  float col = x<8.955 ? 6.7041 : (x<13.05 ? 11.20624 : 14.898);
  float base = length(max(vec2(abs(x-col),abs(p.z-12.))-vec2(.92,.94),.0));
  float lamp = length(vec2(x-8., min(abs(p.z-20.),min(abs(p.z+2.),abs(p.z+14.)))));
  float lion = length(max(abs(vec2(x-10.6,p.z-30.))-1.03,.0));
  float side = min(19.64-x, p.z+23.68);
  if (x<5.65 && p.z< -20.) side = 5.68-x;
  float foot = min(lion,min(max(.0,lamp-.58),base));
  float buried = max(exp(-2.8*foot),exp(-1.94*max(.0,side)));
  float edgeZ = 3.14-.61*smoothstep(6.5,7.9,x)-.53*smoothstep(11.,12.4,x);
  float overhang = 1.-smoothstep(15.6,17.65,x);
  float drop = abs(abs(p.z-12.)-edgeZ+.31*grain.x);
  float drip = exp(-1.11*drop)*overhang;
  float corner = min(abs(x-7.79),min(abs(x-12.33),abs(x-16.14)));
  drip += .62*exp(-1.2*(drop+corner));
  float walk = exp(-.83*abs(x-2.18-.8*grain2.r-.38*sin(.35*p.z)));
  float channel = smoothstep(3.9,8.,x);
  // Water leaves each roof at the open ends of the tiled courses. These
  // are narrow sources. The resulting front spreads through the next
  // joint and around the convex crown of each slab. The channel down
  // the front edge is interrupted where a seat block bears on the stone.
  float outlet = fract((x+.154+.13*grain.x)/.388);
  float strikes = (.69+.31*smoothstep(.05,.41,abs(outlet-.5)));
  float low = smoothstep(-.37,.24,(seed.x-.5)*.47+dot(seed.zy-.5,cell-vec2(.6,.4)));
  float apron = exp(-.73*abs(p.z-15.28+grain.x*1.83))*smoothstep(4.1,5.7,x)*overhang;
  float pool = .01+.082*channel+.58*drip*strikes+.31*buried+.01*walk+.253*apron;
  float hollow = field.y*.22+grain.y*.63+grain2.g*.46+.23*(seed.x-.5);
  float damp = clamp(.13+pool*1.68+hollow*1.2,.0,1.);
  float capillary = exp(-seam/(.028+.123*damp*low));
  float spread = .178*band+.292*capillary+.055*lip;
  float amount = pool+.94*hollow+splash*.81+damp*spread-.112*(1.-low);
  float rain = smoothstep(.112,.613,amount+.086*damp);
  float sheet = smoothstep(.445,.604+width*.93,amount);
  // The lower, partially overtopped edge of individual slabs drinks first.
  float lichen = smoothstep(.33,.70,.18*channel+.54*buried+.18*rain-.18*walk+grain.x+.51*field.z);
  float old = smoothstep(.32,.86,seed.z*.7+field.z+.28*rain);
  float tread = smoothstep(.04,.57,walk+.7*grain2.g-.6*field.y)*(.74+.26*seed.z);
  float bio = lichen*(.06+.53*band+.41*groove);
  float fleck = (rim.b*.52+rim.g*.28+coarse.b*.85+grain2.r*.44);
  vec3 body = color*exp2(.32*(seed.x-.5) + .94*fleck + .47*grain.x - .24*old);
  body *= mix(vec3(1.),vec3(.81,.863,.905),old);
  body *= 1.-.147*buried-.223*rain-.31*sheet-.024*drip;
  body *= mix(vec3(1.),vec3(.51,.62,.37),bio);
  body *= 1.-.28*groove-.17*lip*(.25+.75*old)-.19*band*(.1+.9*bio);
  // Fracture on the lit side of an abraded joint. Fade the chipped edge
  // before the distance at which individual nicks would break into dots.
  vec2 signFace = sign(cell-vec2(.6,.4));
  float face = dot(signFace*uSectSun.xz, edge.x<edge.y ? vec2(1.,0.) : vec2(0.,1.));
  body *= 1.+(.19+.35*defects)*face*max(.0,lip-groove)*.032/(.032+width);
  float sheen = clamp(.164*tread+.23*rain+.76*sheet,.0,1.);
  vec3 reflected = reflect(-v,vec3(.0,1.,.0));
  vec3 sky = mix(uSectPolishSky,sectEnvSky(reflected,.17+.18*(1.-sheen)),.89);
  vec3 reflection = sky;
  if (uCourtReflect > .0) {
    vec4 projected = uCourtVP * vec4(p,1.);
    vec2 q = projected.xy/max(.001,projected.w);
    // A ripple of eroded stone and small changes of slab slope. Water
    // spills into a single, flatter lens as the depression fills up.
    float lod = mix(3.47,.77,sheen);
    vec2 wave = grain*.019 + coarse.rg*.012 + (seed.yx-.5)*.007 + rim.br*.004;
    vec2 meniscus = (1.-smoothstep(.0,.035+width,seam))*signFace*vec2(lessThanEqual(edge,edge.yx));
    vec2 samplePos = clamp(q+wave*(1.-.72*sheet)+.007*meniscus,uCourtClamp.xy,uCourtClamp.zw);
    vec4 sampleColor = textureLod(tCourt,samplePos,lod);
    vec3 scene = sampleColor.rgb*.96 + sky*(1.-sampleColor.a);
    scene = mix(scene,vec3(dot(scene,vec3(.27,.55,.18))),.21);
    reflection = mix(sky,scene,uCourtReflect);
  }
  float fresnel = .043+.88*pow(max(.0,1.-v.y),3.24);
  float film = (1.-.86*groove)*(.041+tread*.17+sheen*.92+sheet*.82);
  vec3 result = mix(body,reflection,clamp(fresnel*film,.0,.594));
  vec2 q = p.xz - vec2(0.,23.);
  float radius = length(q);
  if (abs(radius-5.)<1.1) result = courtSeal(result,q,radius,clamp(color.g*1.9,.17,1.),width,fleck);
  return mix(color,result,fade);
}
`;

export const COURT_APPLY = "outgoingLight = courtFilm(outgoingLight,vSectWorld);\n";

// Use the existing sun map at the top of the inlay. The stone's
// phosphorescence remains in the dark. Its cut edges catch the sunlight.
export const SEAL_PARS = /* glsl */ `
uniform highp sampler2DShadow tCragShadow;
uniform float uCragRamp, uCragShadow;
uniform mat4 uCragMatrix;
uniform vec4 uCragMap;

vec3 courtJade(vec3 c, vec3 p) {
  vec3 facet = cross(dFdx(p),dFdy(p));
  vec3 n = facet/max(1.e-10,length(facet));
  float radius = length(p.xz-vec2(0.,23.));
  float shoulder = 1.-smoothstep(.15,.31,abs(radius-5.));
  float light = .65;
  vec3 v = normalize(cameraPosition-p);
  vec3 q = (uCragMatrix*vec4(p+vec3(0.,.041,0.),1.)).xyz*.5+.5;
  if (uCragRamp*uCragShadow>.0 && all(lessThan(abs(q-.5),vec3(.5)))) {
    float vis = textureGrad(tCragShadow,q-vec3(0.,0.,.115/uCragMap.y),vec2(.0),vec2(.0));
    light = mix(light,vis,uCragRamp);
  }
  float width = max(.002,length(fwidth(p.xz)));
  vec3 jade = texture2D(tFinishScan,p.xz*.67).rgb-.5;
  float pearl = uFinishScan*(jade.r+.67*jade.b);
  float fleck = smoothstep(.054,.21,-pearl);
  float cap = smoothstep(.008,.039,p.y-40.)*(.22+.78*max(.0,n.y));
  float glow = (.186+.292*shoulder+.21*cap)*exp2(1.72*pearl);
  vec3 flux = c/(.59+max(c.r,max(c.g,c.b))*.65);
  vec3 rim = mix(vec3(.058,.066,.043),vec3(.341,.198,.069),light);
  vec3 mineral = flux*vec3(.54,.906,.791)*glow*(1.-.69*fleck);
  mineral += vec3(.132,.217,.157)*(.61+.75*light)*max(n.y,.0)*(.93+pearl);
  float skim = pow(1.-clamp(dot(v,n),.0,1.),3.);
  mineral += vec3(.19,.22,.216)*skim/(1.+width*9.);
  return mix(rim*(1.+pearl),mineral,.22+.78*cap);
}
`;

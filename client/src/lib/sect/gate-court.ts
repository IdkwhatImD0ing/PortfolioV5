/**
 * The gate's horizontal marble, on the exact second UV set used by the
 * live-light pass. Use in place of sectPaving + TERRACE + courtFilm. We
 * still share the moving oblique court view, sky, bronze seal and rock
 * scan. gate-court.mjs makes the surveyed field and fracture profiles.
 */
import { SCAN_PARS } from "./surface-response";

export const GATE_COURT_PARS = SCAN_PARS + /* glsl */ `
// Share the same cuts with the live slope in liveApplyGlsl.
#define GATE_COURT_COURSES
vec3 sectEnvSun(vec3 r, float rough);

float gateCourtFoot(vec2 p) {
  // architecture-geometry.ts. Both tongues extend under the drum stones.
  float x = abs(p.x);
  float centre = x<8.955 ? 6.7041 : (x<13.05 ? 11.20624 : 14.898);
  vec2 q = abs(vec2(x-centre,p.y-12.));
  float base = length(max(q-1.157,.0));
  float toe = length(max(q-vec2(.345,2.3775),.0));
  // Octagon at the floor plane. The first course starts below the paving.
  vec2 l = vec2(abs(x-8.),min(abs(p.y-20.),min(abs(p.y+2.),abs(p.y+14.))));
  float lamp = max(max(l.x,l.y),dot(l,vec2(.70710678)))-.6231;
  return max(.0,min(lamp,min(base,toe)));
}

// A separate circular court was laid before the surrounding rectangular
// flags. The inner and outer rims take 24 and 32 fitted stones. Continue
// inwards in shorter courses, staggering the joints around a single boss.
// Project tangential and radial derivatives directly. Differentiating an
// angle across its branch cut would blur a whole wedge at the west seam.
mat2 gateCourses(vec2 q, float r, out vec2 key, out vec2 pos) {
  if (r<1.) {
    key = vec2(86.,43.);
    pos = q*vec2(.54,.36);
    return mat2(.54,.0,.0,.36);
  }
  vec3 row = r>=5. ? vec3(5.51,6.12,32.) :
             r>=3.85 ? vec3(3.85,4.49,24.) :
             r>=2.93 ? vec3(2.93,3.85,20.) :
             r>=1.98 ? vec3(1.98,2.93,16.) : vec3(1.,1.98,8.);
  vec2 radial = q/r;
  vec2 tangent = vec2(-radial.y,radial.x);
  float a = atan(q.y,q.x)*.1591549431;
  float t = (a+.5)*row.z + (row.z==20. || row.z==32. ? .0 : .5);
  key = vec2(48.+mod(floor(t),row.z),row.z+33.);
  pos = vec2(fract(t)-.5,clamp((r-row.x)/(row.y-row.x),.0,1.)-.5)*vec2(1.2,.8);
  tangent *= .19098593*row.z/r;
  radial *= .8/(row.y-row.x);
  return mat2(tangent.x,radial.x,tangent.y,radial.y);
}

vec3 gateCourt(vec3 c, vec3 p) {
  vec3 incoming = c;
  vec3 v = cameraPosition-p;
  float dist = max(length(v),.001);
  v /= dist;
  vec2 dx = dFdx(vSectUv1), dy = dFdy(vSectUv1);
  vec2 span = abs(dx)+abs(dy);
  float px = max(.003,max(span.x,span.y));
  vec2 edge;
  vec2 id = sectSlab(vSectUv1,edge);
  vec2 local = sectSlabPos(vSectUv1,id)-vec2(.6,.4);
  vec2 seal = p.xz-vec2(0.,23.);
  float radius = length(seal);
  vec2 stoneUV = vSectUv1;
  mat2 frame = mat2(1.,.0,.0,-1.);
  float stonePx = px;
  if (radius<6.12) {
    // Old rectangular joints in the baked gate_A0 field. Across the
    // boss the mean green climbs from 145 to 155 sRGB in 10 cm.
    float border = max(.0,min(edge.x,edge.y));
    c *= 1.+.153*exp2(-border*(13.+154.*border));
    frame = gateCourses(seal,radius,id,local);
    stoneUV = local;
    edge = vec2(.6,.4)-abs(local);
    dx = frame*vec2(dx.x,-dx.y);
    dy = frame*vec2(dy.x,-dy.y);
    span = abs(dx)+abs(dy);
    stonePx = max(.003,max(span.x,span.y));
  }
  vec3 choice = sectHash3(id+29.1);
  vec3 grain = sectHash3(id+43.7);
  const vec2 inv = 1./vec2(896.,1936.);
  // In world metres. The glTF material coordinates after the vertex
  // shader are (x,-z). The top of the survey points to the back stair.
  vec2 fieldUV = (p.xz*15.+vec2(336.5,570.5))*inv;
  float surveyMip = clamp(log2(px*13.),.0,4.);
  vec3 field = textureLod(tFinishScan,fieldUV,surveyMip).rgb;
  float deposition = (field.b*255./128.-1.)*uFinishScan;
  vec3 site = vec3(field.rg*uFinishScan,max(.0,deposition));
  // Different cuts of the joint on each side. Use continuous footprints
  // inside mirrored cells. At most eight texels of the sixteen-texel gutter.
  float tag = floor(16.*grain.x);
  vec2 mirror = step(vec2(.5),grain.yz)*2.-1.;
  vec2 tile = vec2(mod(tag,4.),floor(tag*.25))*vec2(224.,160.);
  vec2 uv = (vec2(112.,1376.)+tile+160.*mirror*local)*inv;
  vec2 grad = mirror*inv*min(160.,8./stonePx);
  vec3 cut = textureGrad(tFinishScan,uv,dx*grad,dy*grad).rgb;
  // Reproject the shallow cut, down to 11 mm, along the sight line.
  // Read only on broken surfaces and use the continuous cell derivatives.
  if (cut.b<.999 && stonePx<.06 && uFinishScan>.0) {
    vec2 dip = (.011*(1.-cut.b)/max(.42,v.y))*(frame*v.xz);
    vec3 lower = textureGrad(tFinishScan,uv-160.*dip*mirror*inv,dx*grad,dy*grad).rgb;
    cut = mix(cut,lower,.54*(1.-smoothstep(.015,.06,stonePx)));
  }
  vec2 debrisUV = (vec2(784.,80.+160.*floor(choice.z*8.))+160.*mirror*local)*inv;
  vec3 crumbs = textureGrad(tFinishScan,debrisUV,dx*grad,dy*grad).rgb;
  float seam = min(edge.x,edge.y);
  float resolve = (1.-smoothstep(.047,.156,stonePx))*uFinishScan;
  // Keep the width-averaged joints when the plate is still loading.
  vec2 d = max(span,.00001);
  vec2 box = max(vec2(.0),min(edge+.5*d,vec2(.009))-max(edge-.5*d,vec2(-.009)))/d;
  float cavity = mix(max(box.x,box.y),1.-cut.b,resolve);
  vec2 slope = ((cut.rg-128./255.)*2.125*mirror*resolve)*frame;

  // One irregular grain per stone, against soil and travel paths that
  // cross many stones. The green channel of the detail scan is grass.
  mat2 direction = mat2(.436,.118,-.072,.317);
  vec2 chip = textureGrad(tSectDetail,direction*stoneUV+grain.yz*5.,
                         direction*dx,direction*dy).rb-.5;
  vec2 pits = texture2D(tSectDetail,mat2(.91,.51,-.51,.91)*p.xz).rb-.5;
  vec2 pore = texture2D(tSectDetail,mat2(.104,.051,-.051,.104)*p.xz).rb-.5;
  vec2 layers = texture2D(tSectDetail,mat2(.138,.034,-.026,.021)*p.xz).rb-.5;
  vec2 dust = texture2D(tSectGroundNoise,mat2(.029,.019,-.019,.029)*p.xz+.41).ba-.5;
  float fleck = 1.19*chip.r+.35*chip.g+.87*pits.r+.34*pore.r+.48*layers.r;
  float grainMask = .72*chip.r+.58*pits.g+.47*pore.r+.36*dust.y;
  // Centuries of wear link the stair, the seal and the lanterns.
  // The upper skin polishes unevenly. It survives in the recessed stone.
  float tread = max(.0,-deposition);
  float track = tread+.51*grainMask+.27*layers.g+.22*dust.y+.25*(choice.z-.5);
  float burnish = smoothstep(.215,.811,track)*(.73+.27*grain.y)
    *(1.-.51*smoothstep(24.,53.,dist));
  float foot = gateCourtFoot(p.xz);
  float tight = exp(-23.*foot);
  float skirt = exp(-3.6*foot);
  float drip = clamp(site.g+.17*grainMask,.0,1.);
  float moist = smoothstep(.08,.95,drip+.26*site.b);
  float depth = site.r+.28*grainMask-.16*cavity;
  float film = smoothstep(.29,.58+.25*px,depth);
  float lip = film*(1.-film)*4.;
  float filth = clamp(site.b*.78+.4*skirt+.28*drip+.32*grainMask,.0,1.);
  float grit = smoothstep(.48,.88,filth+.75*pits.r+.46*pits.g+.44*chip.g);
  float edgeWash = exp(-seam*(8.+10.*grain.z));
  float lichen = smoothstep(.29,.62,.49*filth+.16*moist+.32*dust.x+pore.x+.3*grainMask);
  float joint = clamp(cavity*(.77+.28*choice.x+.25*pits.x),.0,1.);
  float packedSoil = smoothstep(.19,.86,filth+.44*pore.y-.29*tread);
  float grime = lichen*(.091+.48*joint+.32*edgeWash+.31*grit)*(1.-.6*tread);

  // Leave the live sun, sky and shadow proportions in the underlying
  // colour. Consolidate the former three dark outlines into one joint.
  float sun = smoothstep(.057,.32,dot(c,vec3(.44,.42,.14)));
  float age = clamp(.58*choice.z+.4*site.b+.26*moist+.45*dust.x+.79*layers.g-.11*tread,.0,1.);
  vec3 tone = mix(vec3(.956,.928,.887),vec3(.732,.811,.87),choice.y);
  vec3 body = c*tone*exp2(.51*(choice.x-.5)+fleck+.31*dust.y+.25*pore.x-.26*age);
  body *= 1.-(.137+.236*packedSoil)*edgeWash-.14*filth+.034*tread;
  body *= mix(vec3(1.),vec3(.44,.574,.342),clamp(grime,.0,1.));
  body *= 1.-joint*(.66-.27*packedSoil-.11*tread)-.21*grit;
  float light = clamp(dot(slope,uSectSun.xz),-.64,.86);
  body *= 1.+(.27+.67*sun)*light*(1.-.58*joint);
  body *= 1.-.249*moist-.184*film-.057*burnish;
  // Water drags verdigris a short way into the grain at either edge.
  // Relief facing the raised jade catches more of its light.
  float seat = abs(radius-5.);
  if (seat<1.4) {
    vec2 radial = seal/radius*sign(radius-5.);
    float toward = max(.0,-dot(slope,radial));
    float run = exp(-5.37*max(.0,seat-.49));
    float salt = run*smoothstep(-.18,.26,pore.x+grainMask);
    float trim = smoothstep(3.81,3.89,radius)*(1.-smoothstep(6.09,6.15,radius));
    body *= mix(vec3(1.),mix(vec3(.815,.852,.876),vec3(.451,.623,.542),salt),trim);
    body += vec3(.018,.093,.081)*run*(.63+.87*toward)*(1.-.47*joint);
  }

  // Shift the reflected ray in world space, not the sampled image.
  // The worn stone still breaks the reflected shafts. Where a hollow
  // fills right up, its free surface approaches a single level plane.
  vec2 tilt = (choice.xy-.5)*.014+.046*chip+.074*pore+.032*pits+.093*slope;
  vec2 n = tilt*(1.-.81*film)+.059*pits*lip;
  vec3 N = normalize(vec3(n.x,1.,n.y));
  vec3 ray = reflect(-v,N);
  float polish = clamp(.84*burnish+.47*moist+.83*film,.0,1.);
  // A distant, foreshortened pixel gathers a mixture of bare stone,
  // wetted cavities and exposed water. Preserve grit and mortar there.
  float broad = smoothstep(.033,.142,px);
  float rough = .66-.52*polish+.19*broad;
  vec3 sky = mix(uSectPolishSky,sectEnvSky(ray,rough),.97);
  // The sky plate and silk in the oblique pass are display values.
  // Return radiance to the specular lobe before weighting by Fresnel.
  sky *= mix(vec3(1.),vec3(1.68,1.903,2.225),polish*(1.-.51*broad));
  vec3 reflected = sky;
  if (uCourtReflect>.0) {
    vec3 aligned = vec3(-v.x,v.y,-v.z);
    vec4 proj = uCourtVP*vec4(p+(ray-aligned)*(.38*dist),1.);
    vec2 q = clamp(proj.xy/max(.001,proj.w),uCourtClamp.xy,uCourtClamp.zw);
    float lod = mix(3.26,.35,polish);
    vec4 hit = textureLod(tCourt,q,lod);
    vec3 beam = min(vec3(1.45,.94,.57),sectEnvSun(ray,rough))*sun*film;
    float warm = .33*smoothstep(.071,.32,hit.r-hit.g)+1.13*smoothstep(.71,1.48,hit.r);
    vec3 scene = hit.rgb*(1.+warm)+(sky+beam)*(1.-hit.a);
    reflected = mix(sky,scene,uCourtReflect);
  }
  float fresnel = .059+.91*pow(clamp(1.-dot(v,N),.0,1.),3.05);
  float finish = (.063+.91*burnish+.51*moist+1.42*film+.29*lip)*(1.-.96*joint);
  float coverage = mix(.69,.38,broad);
  vec3 result = mix(body,reflected,clamp(fresnel*finish,.0,coverage));
  // Loose aggregate is matte. Coverage and brightness are premultiplied
  // for the tiny pieces to disappear smoothly, instead of sparkling.
  float caught = clamp(.068+.95*filth+.77*grit+.34*edgeWash-.22*burnish,.0,1.);
  float scatter = caught*resolve;
  result *= 1.-scatter*(.67*crumbs.r+.18*crumbs.b);
  result += c*vec3(1.33,1.177,.891)*crumbs.g*scatter;
  result *= 1.-.41*tight-.193*skirt-.145*site.b;
  if (seat<1.48) {
    // The outer flags are cut to fit, with a close joint along the seat.
    float gap = abs(radius-6.12);
    float cutLine = exp(-43.*gap)*.039/(.039+px);
    result *= 1.-.45*cutLine;
    if (seat<.97) {
      float oxide = .69*pits.r+.57*pore.r+.49*layers.r;
      result = courtSeal(result,seal,radius,clamp(c.g*1.9,.17,1.),px,oxide);
    }
  }
  float fade = (1.-smoothstep(56.,112.,dist))*uSectDetailOn;
  return mix(incoming,max(vec3(.0),result),fade);
}
`;

export const GATE_COURT_APPLY = "outgoingLight = gateCourt(outgoingLight,vSectWorld);\n";

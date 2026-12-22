/**
 * The incoming colour already contains the Cycles diffuse, soft visibility,
 * sky transport and lamp bounce. Change the *ratio* of lit to flat texture,
 * then add only local reflections and spill from objects missing at bake time.
 * All distances in metres. Linear display space, before atmospheric extinction.
 */
export const SCAN_PARS = /* glsl */ `
uniform sampler2D tFinishScan;
uniform float uFinishScan;
`;

// The Sun Moon gate uses six shafts and their stone drums, separate from
// the rectangular plinths. Project the reflection onto the terrace, so the
// light band follows the visitor and dies where it runs under the roof.
export const STONE_PARS = /* glsl */ `
uniform sampler2D tDrum;
uniform float uDrum;
vec2 gateFoot(vec3 p) {
  float x = abs(p.x);
  float axis = x < 8.955 ? 6.7041 : (x < 13.05 ? 11.20624 : 14.898);
  return vec2(x-axis, p.z-12.);
}
// The flat top of the original plinth (2.04 m) shows through the square
// opening below the added coping (2.077 m). Continue the socket shadow
// over BOTH surfaces. The bronze lip projects 11 cm beyond its bearing.
// In the chamfer facing back into the socket, return a little of the
// red-gold light that is lost between the coarse vertex lighting samples.
vec3 gateSocket(vec3 c, vec2 q, float h, float up, float bounce) {
  if (h<2.028 || h>2.081 || up<.35) return c;
  float d = max(.0,length(q)-.832);
  float abutment = max(abs(q.x),abs(q.y));
  float seat = smoothstep(.35,.61,up)*(1.-smoothstep(.954,1.036,abutment));
  float contact = exp(-15.4*d);
  float bevel = 1.-smoothstep(.854,.889,abutment);
  float shadow = 1.-smoothstep(.018,.129,dot(c,vec3(.38,.48,.14)));
  float rim = smoothstep(.77,.827,abutment)*(1.-smoothstep(.71,.96,up));
  vec3 amber = vec3(.046,.022,.009)*shadow*bevel*(.34*exp(-5.6*d)+.79*rim);
  return c*(1.-.435*contact*seat) + amber*seat*bounce;
}
// Profiles in arch.paifang and _p_drum_stone. Map across the turned
// lip as well as on the two faces. The B channel records the fraction
// of open sky over 12 horizons on the cut surface (drum-stones.mjs).
vec3 gateDrum(vec3 c, vec3 p, vec3 N, vec2 q, vec3 dx, vec3 dy, float pores) {
  float h = p.y-40.;
  float depth = abs(q.y), radius = abs(q.x);
  vec2 d = vec2(depth-.988,h-1.734);
  vec2 foot = vec2(depth-1.932,h-.969);
  bool bead = length(foot)<.338 && radius<.15;
  if (bead) d=foot;
  float r = length(d);
  float wide = bead ? .332 : .766;
  float band = bead ? .139 : .161;
  vec2 dir = d/max(.001,r);
  float axial = radius/band;
  vec3 n = vec3(0.,dir.y,dir.x*sign(q.y));
  vec3 up = vec3(0.,dir.x,-dir.y*sign(q.y));
  float rim = smoothstep(.71,.95,axial);
  float face = smoothstep(.56,.95,abs(N.x));
  float angle = atan(dir.y,dir.x+.00001);
  // Arc length controls the filters. No seam at the back quadrant.
  float angular = bead ? .47746483 : 1.43239449;
  vec2 bx = vec2(angular*dot(dx,up)/max(.12,r),dx.x/(6.*band));
  vec2 by = vec2(angular*dot(dy,up)/max(.12,r),dy.x/(6.*band));
  vec2 bodyUV = vec2(angle*angular+.5,.83333+clamp(q.x/band,-1.,1.)*.149);
  vec3 wrap = textureGrad(tDrum,bodyUV,bx,by).rgb;
  vec2 rate = vec2(.48*sign(q.y),.32)/wide;
  vec2 st = vec2(.5,.33333) + vec2(.48,.32)*d/wide;
  vec3 front = textureGrad(tDrum,st,dx.zy*rate,dy.zy*rate).rgb;
  vec3 engraving = mix(wrap,front,face);
  vec2 dev = engraving.rg*2.-1.;
  vec3 relief = mix(dev.x*up+dev.y*vec3(sign(p.x),0.,0.),vec3(0.,dev.y,dev.x*sign(q.y)),face);
  float width = max(length(dx),length(dy));
  vec2 grain = vec2(.25*p.x+.41*p.z,.39*h+.08*p.x);
  float iron = (textureGrad(tFinishScan,grain,vec2(.5*dx.z+.25*dx.x,.39*dx.y),vec2(.5*dy.z+.25*dy.x,.39*dy.y)).r-.5)*uFinishScan;
  float exposed = smoothstep(-.12,.19,pores+.71*iron);
  float root = 1.-smoothstep(.957,1.32,depth);
  float carved = uDrum*(.71+.32*exposed)*(.99-smoothstep(.042,.151,width)*.97);
  float height = dot(n,N);
  vec3 curved = mix(N,n,(1.-face)*smoothstep(.69,.93,height)*.69);
  vec3 bore = normalize(curved+relief*carved*.925);
  vec3 lamp = normalize(vec3(-.83,.55,.351));
  float cut = (1.-engraving.b)*carved;
  float edge = dot(lamp,bore-curved);
  float damp = .33*root+.16*rim+.27*(1.-smoothstep(.89,1.58,h));
  float chalk = clamp(.671+iron*1.49+pores*.94-.22*damp,.0,1.);
  vec3 weather = mix(vec3(.391,.42,.345),vec3(1.02,1.04,1.08),chalk);
  float lift = mix(.836,1.05,clamp(.5+.5*bore.y,.0,1.));
  vec3 stone = c*weather*clamp(1.+edge*.88-.89*cut,.19,1.68)*lift;
  return stone;
}
`;

export const GATE_PARS = STONE_PARS + /* glsl */ `
uniform float uTerraceBounce;
float gateReceiving = 0.;
vec3 gateSurface(vec3 c, vec3 p, vec3 N, vec3 V) {
  float h = p.y-40.;
  vec2 q = gateFoot(p);
  float r = length(q);
  vec2 radial = vec2(sign(p.x) * q.x, q.y) / max(.001,r);
  vec2 uv = vec2(atan(radial.y, radial.x+.00001) * .31830989, -h*.14);
  // Angular seam on the far side. Use the metric footprint for mips there too.
  vec2 tangent = vec2(-radial.y,radial.x);
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec2 du = vec2(dot(dx.xz,tangent)*.51,-dx.y*.14);
  vec2 dv = vec2(dot(dy.xz,tangent)*.51,-dy.y*.14);
  vec2 timber = (textureGrad(tFinishScan,uv,du,dv).gb-.5)*uFinishScan;
  vec3 weights = N*N;
  vec2 uvx = vec2(p.z,-p.y), uvz = vec2(p.x,-p.y);
  float stone = dot(weights,vec3(texture2D(tFinishScan,uvx*.262).r,
     texture2D(tFinishScan,p.xz*.262).r,texture2D(tFinishScan,uvz*.262).r));
  float pores = (stone-.5)*uFinishScan;
  float shaft = (1.-smoothstep(.695,.736,r))*smoothstep(2.74,3.22,h)
    * (1.-smoothstep(14.5,17.4,h)) * smoothstep(.45,.9,dot(N.xz,radial));
  float seat = (1.-smoothstep(.23,.24,abs(q.x)))*smoothstep(.848,.94,abs(q.y));
  float base = max((1.-smoothstep(2.02,2.17,h)) * (1.-smoothstep(1.9,2.24,r)),seat*(1.-smoothstep(2.61,2.69,h)));
  float tongue = max(0.,-N.y);
  float side = 1.-abs(N.y);
  // Splash at the water table, dirt inside the rebate under the collar.
  float salt = (1.-smoothstep(.08,.72,h+pores*.66))*side;
  float joint = exp(-abs(h-2.035)*14.) * (1.-smoothstep(.76,1.1,r));
  vec3 block = c*vec3(.79,.83,.86)*exp2(clamp(2.25*pores,-1.15,.68));
  block *= 1.-.51*salt-.33*joint;
  // Ground runoff, marks of the chisel under the lips of the square seat.
  if (base>.0) {
    float edge = max(abs(q.x),abs(q.y));
    float sill = exp(-23.*abs(h-.32))+exp(-24.*abs(h-1.734));
    float still = exp(-9.4*abs(h-.678))*seat;
    float rain = smoothstep(-.126,.153,pores)*smoothstep(.79,.94,edge);
    block *= vec3(.873,.907,.915) * (1.-.23*sill-.363*still-.124*rain*side);
    float lower = length(vec2(abs(q.y)-1.932,h-.969));
    float upper = length(vec2(abs(q.y)-.988,h-1.734));
    if (seat>.0 && ((upper<.875 && h>.889) || lower<.336)) {
      block = gateDrum(block,p,N,q,dx,dy,pores);
    }
  }
  c = mix(c,block,base);
  // Sky visibility falls quickly under the projecting eaves, especially on
  // the inward side. The reflected lacquer strip has a 4% normal reflectance.
  float open = 1.-smoothstep(6.,16.,h);
  float runoff = smoothstep(-.12,.18,timber.x + .45*timber.y)*open;
  vec3 n = normalize(mix(N,vec3(radial.x,0.,radial.y),.89)+vec3(tangent.x,0.,tangent.y)*timber.x*.087);
  float nv = clamp(dot(n,V),0.,1.);
  vec3 R = reflect(-V,n);
  float f = .045+.955*pow(1.-nv,5.);
  float rough = .23+.16*runoff+.09*timber.y;
  float aperture = smoothstep(-.47,.12,R.y+.34)*(.29+.71*open);
  float broad = pow(clamp(dot(R.xz,vec2(-.926,.377)),0.,1.), 3.8);
  float streak = pow(clamp(dot(R.xz,vec2(-.906,.423)),0.,1.), 4./(rough*rough));
  vec3 radiance = mix(vec3(.044,.032,.026), vec3(.34,.386,.423),aperture);
  // Intersect the reflection with the paving. The terrace ends at the
  // stairs. Indoors the canopy masks most of the sunlit sandstone.
  vec2 foot = p.xz + R.xz * (h / max(.035,-R.y));
  float terrace = (1.-smoothstep(12.,20.,abs(foot.x))) * (1.-smoothstep(29.,38.,foot.y))
    * smoothstep(7.,17.,foot.y) * (1.-smoothstep(-.26,.04,R.y));
  radiance = mix(radiance,vec3(.68,.42,.21),terrace);
  radiance += vec3(1.,.73,.48)*(.32*broad+streak*(2.7-4.*rough))*(.25+.75*open);
  float bearing = smoothstep(3.08,3.59,h+.09*timber.x);
  vec3 red = c * vec3(.91,.88,.86) * exp2(.88*timber.x-.35*runoff);
  red = mix(red, radiance, min(f,.36)) * (.54+.46*bearing);
  c = mix(c,red,shaft);
  // A bounded integral of the terrace seen by the lower hemisphere.
  // The six additional fittings and pale step nosings are absent in Cycles.
  float floorView = (.18 + .82*tongue + .28*side) / (1.+.011*h*h);
  float under = smoothstep(1.8,3.5,h) * (1.-smoothstep(19.,24.,h));
  float sunlit = smoothstep(.07,.32,dot(c,vec3(.42,.46,.12)));
  c += (1.-gateReceiving) * uTerraceBounce * vec3(.062,.034,.015) * floorView * under * (1.-sunlit)
     * (.45+2.8*min(c,vec3(.35))) * (1.-.5*joint);
  return gateSocket(c,q,h,N.y,uTerraceBounce);
}
`;

export const GATE_APPLY = /* glsl */ `
  {
    vec3 d = cross(dFdx(vSectWorld),dFdy(vSectWorld));
    outgoingLight = gateSurface(outgoingLight,vSectWorld,d/max(length(d),1e-8),
                                normalize(cameraPosition-vSectWorld));
  }
`;

// Contact remains in world space on Low too. Ambient occlusion in screen
// space alone cannot see a pier just outside the frame.
export const TERRACE = /* glsl */ `
  if (abs(vSectWorld.y-40.) < .5) {
    vec3 p = vSectWorld;
    float x = abs(p.x);
    vec2 q = vec2(x-(x < 8.955 ? 6.7041 : (x < 13.05 ? 11.20624 : 14.898)),p.z-12.);
    vec2 s = abs(q)-vec2(.918,.94);
    float gap = min(length(max(s,0.)),length(max(abs(q-vec2(0.,.97))-vec2(.24,.84),0.)));
    float contact = .53*exp(-gap*9.)+.29*exp(-gap*1.32);
    // Roof corners drip more than the protected centre of the bay.
    float lane = exp(-.4*pow(abs(x-3.26),2.));
    float drip = exp(-1.9*abs(abs(q.y)-3.05)-.38*abs(q.x));
    outgoingLight *= 1.-contact-.19*drip;
    // Reflected light from the inset seal in the actual flagstone.
    float ring = length(p.xz-vec2(0.,23.));
    outgoingLight += vec3(.018,.093,.081)*exp(-2.*abs(ring-4.7));
    outgoingLight *= vec3(.91,.934,.963)+.051*lane;
  }
`;

export function forgeTerrace(live: boolean) {
  return /* glsl */ `
  // On a live material the direct lamps already included occlusion.
  // Only the residual baked share needs a display-light approximation.
  if (uOrbit.y>.0) {
    float baked = ${live ? "1.-sectLiveShare" : "1."};
    if (baked>.001) {
      vec2 blocked = artifactShadow(vSectWorld);
      outgoingLight *= 1.-baked*(vec3(.297,.193,.098)*blocked.x+vec3(.31,.276,.214)*blocked.y);
    }
  } else if (uOrbit.y==.0)
  // The old projected disks remain available on the low tier.
  if (abs(vSectWorld.y-95.) < 1.8 && abs(vSectWorld.x-108.) < 27. && abs(vSectWorld.z+330.) < 22.) {
    float shade = 0.;
    for (int i=0;i<12;i++) {
      vec4 bead = uForgeCasters[i];
      float drop = max(.0,bead.y-vSectWorld.y);
      vec2 q = vSectWorld.xz - bead.xz - vec2(.83,-.27)*drop;
      float pen = .13*drop;
      float r = max(.01,bead.w+pen);
      float coverage = (bead.w/r)*(bead.w/r);
      shade += coverage * exp(-dot(q,q)/(r*r));
    }
    outgoingLight *= 1.-vec3(.51,.46,.38)*min(1.,shade);
  }
`;
}

// Parallax-free radiance from the forge mouth and the formation's braziers.
// Use an extended emitter to prevent singular glints on fine moving edges.
export const FIRE_REFLECTION = /* glsl */ `
    if (abs(vSectWorld.z+330.) < 39. || abs(vSectWorld.z+1195.) < 64.) {
      float forge = step(-700.,vSectWorld.z);
      vec3 local = vSectWorld-vec3(65.,230.5,-1195.);
      vec2 nearRay = local.xz + sR.xz*24.6;
      float a = floor((atan(nearRay.y,nearRay.x+.00001)-.5115)*1.27323954+.5)*.78539816+.5115;
      vec3 bowl = vec3(65.,223.,-1195.) + 24.6*vec3(cos(a),0.,sin(a));
      vec3 source = mix(bowl,vec3(107.68,103.9,-329.77),forge);
      vec3 delta = source-vSectWorld;
      float dsq = dot(delta,delta);
      vec3 l = delta*inversesqrt(max(dsq,.0001));
      float flame = pow(max(0.,min(1.,dot(l,sR))),mix(15.,5.,forge));
      float energy = (1.-smoothstep(28.,38.,sqrt(dsq))) / (1.+dsq*mix(.013,.047,forge));
      outgoingLight += vec3(1.,.285,.046) * energy * (flame*1.42+.18*max(0.,dot(l,sN)));
    }
`;

// The apparent lunar position comes from meta.moon.position. The original
// night key stays in the bake. Only convex, sky-facing edges see this lobe.
export const MOON_EDGE = /* glsl */ `
  {
    vec3 da = dFdx(vSectWorld), db = dFdy(vSectWorld);
    vec3 n = cross(da,db);
    n /= max(1e-8,length(n));
    vec3 l = normalize(vec3(1839.3,1708.2,-5940.5)-vSectWorld);
    vec3 v = normalize(cameraPosition-vSectWorld);
    float rim = pow(1.-clamp(dot(v,n),0.,1.),2.);
    float caught = smoothstep(.13,.78,dot(l,n)) * smoothstep(-.16,.46,n.y);
    float gleam = pow(clamp(dot(l,reflect(-v,n)),0.,1.),11.);
    float L = dot(outgoingLight,vec3(.2126,.7152,.0722));
    float cool = 1.-smoothstep(.01,.12,outgoingLight.r-outgoingLight.b);
    vec3 neutral = mix(outgoingLight,vec3(L)*vec3(.89,.987,1.19),.48);
    outgoingLight = mix(outgoingLight,neutral+vec3(.16,.21,.27)*caught*(.19+rim+.63*gleam),cool);
    // The little outcrop is 40 m nearer than the pavilion. Expose the
    // feathers and the hook of the beak only against open sky.
    float perch = 1.-smoothstep(3.6,6.3,length(vSectWorld-vec3(-5.6,329.,-1456.)));
    float feathers = smoothstep(-.18,.66,n.y+.48*dot(l,n));
    outgoingLight += vec3(.056,.082,.121)*perch*feathers*(.11+.81*rim+.28*gleam);
  }
`;

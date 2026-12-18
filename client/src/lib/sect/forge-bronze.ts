import { gateProbeGlsl } from "./gate-probe";
import { FORGE_FIRE } from "./forge-fire";

/** Supplemental radiance of the great ding. Matched to hotspotforge_5 by
 * prepare.ts. One chart texel per exported corner across both UV seams. */
export const VESSEL_VERTEX = /* glsl */ `
uniform sampler2D tVessel;
uniform float uVessel;
varying vec4 vVesselShape;
varying vec4 vVesselLight;
varying float vVesselClean;
`;

export const VESSEL_DECODE = /* glsl */ `
  vVesselShape = vec4(0.,1.,0.,1.);
  vVesselLight = vec4(1.,1.,.5,.0);
  vVesselClean = 1.;
  if (uVessel>.0 && gl_VertexID<13250) {
    ivec2 chart = ivec2(gl_VertexID%256,gl_VertexID/256);
    vec4 record = texelFetch(tVessel,chart,0);
    vec2 a = record.rg*2.-1.;
    vec3 n = vec3(a,1.-abs(a.x)-abs(a.y));
    if (n.z<.0) n.xy = (1.-abs(a.yx))*(2.*step(vec2(.0),a)-1.);
    vVesselShape = vec4(normalize(n),record.b);
    vVesselClean = record.a;
    vVesselLight = texelFetch(tVessel,chart+ivec2(0,52),0);
  }
`;

export const VESSEL_PARS = /* glsl */ `
uniform sampler2D tGateReflection;
uniform float uGateParallax;
uniform float uVessel;
uniform float uVesselProbe;
uniform float uVesselTime;
uniform float uFireMask;
uniform sampler2D tFireMask;
varying vec4 vVesselShape;
varying vec4 vVesselLight;
varying float vVesselClean;
` + gateProbeGlsl(1) + FORGE_FIRE + /* glsl */ `

vec3 hallReflection(vec3 p, vec3 r, float rough) {
  vec3 sky = sectEnvSky(r,rough);
  if (uVesselProbe<=.0) return sky;
  float level = clamp((p.y-97.1)/2.3,.0,2.9999);
  float i = floor(level);
  vec3 delta = p - vec3(hearth.x,97.1+2.3*i,hearth.z);
  vec3 lo = glossProbe(r,delta,rough,vec2(.0,i*3.));
  delta.y -= 2.3;
  vec3 hi = glossProbe(r,delta,rough,vec2(.0,(i+1.)*3.));
  return mix(sky,mix(lo,hi,smoothstep(.0,1.,fract(level))),uVesselProbe);
}

// Hooves lean out 0.06 rad. Select the nearest axis in the forge frame.
vec2 legAxis(vec2 q) {
  vec2 a = vec2(.8137335,-.5812382);
  vec2 b = vec2(.0965003,.995333);
  vec2 c = -a-b;
  vec2 axis = dot(q,a)>dot(q,b) ? a:b;
  return dot(q,c)>dot(q,axis) ? c:axis;
}

// Reconstruct the faces of the two ears from _arch_wall in props.py.
// Smoothed normals stretched across their long triangular faces used
// to turn each sun reflection into a bright wedge. Give the outside rim
// and the arched opening a rolled edge, with a chased channel behind it.
vec3 handleNormal(vec3 d, vec3 n, float footprint, out vec2 finish) {
  vec2 width = vec2(.5812382,.8137335);
  vec2 front = vec2(.8137335,-.5812382);
  width *= sign(dot(width,d.xz));
  float depth = dot(front,d.xz);
  mat2 lean = mat2(.9928086,-.1197122,.1197122,.9928086);
  vec2 p = transpose(lean)*vec2(dot(width,d.xz)-3.136,d.y-6.36);
  vec2 arch = vec2(p.x,max(.0,p.y-.756));
  float hole = length(arch)-.34;
  vec2 panel = vec2(.6-abs(p.x),1.6-p.y);
  float border = min(panel.x,panel.y);
  vec2 wall = panel.x<panel.y ? vec2(sign(p.x),.0):vec2(.0,1.);
  if (hole<border) wall = -arch/max(.1,length(arch));
  wall = lean*wall;
  vec3 rim = vec3(width.x*wall.x,wall.y,width.y*wall.x);
  vec3 broad = vec3(front.x,.0,front.y)*sign(depth);
  float margin = min(hole,border);
  vec2 roll = max(vec2(.0),vec2(.073)-vec2(margin,.16-abs(depth)));
  vec3 rounded = rim*roll.x + broad*roll.y;
  rounded *= inversesqrt(max(dot(rounded,rounded),1.e-8));
  float blend = smoothstep(6.52,6.61,d.y);
  float grain = 1.-smoothstep(.035,.138,footprint);
  float channel = 1.-smoothstep(.009,.016+.43*footprint,abs(margin-.095));
  finish = vec2(1.-smoothstep(.027,.083,margin),channel*grain)*blend;
  return mix(n,rounded,blend*.947);
}

vec3 castBronze(vec3 original, vec3 p) {
  vec3 d = p-hearth;
  vec3 view = normalize(cameraPosition-p);
  vec3 dx=dFdx(p),dy=dFdy(p);
  vec3 face = cross(dx,dy);
  face *= inversesqrt(max(dot(face,face),1e-12));
  // Preserve a cut at a right-angled flange. Angle-weighted normals
  // elsewhere join the flat planes at the flanks of the wide belly.
  vec3 n = vVesselShape.xyz/max(.02,length(vVesselShape.xyz));
  if (dot(n,face)<.0) n = -n;
  float bend = dot(n,face);
  n = normalize(mix(face,n,smoothstep(.36,.83,bend)));
  float h=d.y, radial=length(d.xz);
  vec2 handle=vec2(.0);
  if (h>6.52) n=handleNormal(d,n,max(length(dx),length(dy)),handle);
  vec3 radialN=vec3(d.x,.0,d.z)/max(.01,radial);
  vec3 edge=vec3(-radialN.z,.0,radialN.x);
  float upper = vVesselLight.b;
  float openAir = clamp(vVesselShape.w,.03,1.);
  float clean = vVesselClean;
  float inward = 1.-smoothstep(2.87,3.21,radial);
  float leg = 1.-smoothstep(2.16,2.51,h);

  // Wrapped relief on the girt between two real cast ribs. Supply the
  // angular derivatives explicitly so there is no mip seam at ±pi.
  float theta = atan(d.z,d.x+1.e-7);
  vec2 uv = vec2(theta*1.909859317+.18,1.-(h-3.64)/1.279);
  vec2 rate = vec2(1.909859317/max(.1,radial),-1./1.279);
  float band = smoothstep(3.57,3.68,h)*(1.-smoothstep(4.89,5.01,h))*
               smoothstep(2.95,3.1,radial);
  // A pair of smaller masks over the knee on each leg. Reuse the same
  // relief sample, with the same physical scale, on these disjoint faces.
  if (h<2.49) {
    vec2 axis = legAxis(d.xz);
    vec2 rel = d.xz-axis*(2.16+.06007*h);
    float width = max(.1,length(rel));
    edge = vec3(-rel.y,.0,rel.x)/width;
    float angle = atan(dot(rel,vec2(-axis.y,axis.x)),dot(axis,rel)+1.e-7);
    uv = vec2(.5+.31830989*angle,1.-(h-1.61)/.74);
    rate = vec2(.31830989/width,-1./.74);
    band = smoothstep(1.57,1.66,h)*(1.-smoothstep(2.31,2.42,h))*
           smoothstep(.21,.79,dot(n.xz,rel)/width);
  }
  band *= uFireMask;
  vec2 slopeX=vec2(dot(edge,dx),dx.y)*rate;
  vec2 slopeY=vec2(dot(edge,dy),dy.y)*rate;
  vec3 chisel=textureGrad(tFireMask,uv,slopeX,slopeY).rgb;
  vec2 slope=(chisel.rg-.5)*band;
  float raised=band*(chisel.b-.32);
  vec3 graven=normalize(n + .96*(vec3(0.,slope.y,0.)-slope.x*edge));

  // Pitting, runoff under ball studs and a lighter alloy on the
  // exposed rims. The oxide layer is a rough dielectric over bronze.
  vec2 q=vec2(.91*d.x+.68*d.z,d.y+.21*d.z-.057*d.x);
  vec2 across=vec2(.69*d.x-.82*d.z,.85*d.y+.31*d.x+.37*d.z);
  vec3 pit=(texture2D(tFinishScan,1.39*q).rgb-.5)*uFinishScan;
  vec3 oxid=(texture2D(tFinishScan,across*.61+vec2(.31,.72)).rgb-.5)*uFinishScan;
  vec3 scale=(texture2D(tFinishScan,q*.205+vec2(.76,.5)).rgb-.5)*uFinishScan;
  vec3 drip=(texture2D(tFinishScan,q*vec2(1.24,.135)).rgb-.5)*uFinishScan;
  float heel=1.-smoothstep(.19,1.17,h);
  float under=smoothstep(2.08,2.46,h)*(1.-smoothstep(2.63,3.66,h))*smoothstep(.12,.67,-n.y);
  float socket=smoothstep(1.53,2.25,h)*(1.-smoothstep(2.31,2.94,h));
  float bloom=1.17*oxid.b+1.33*scale.r+1.46*pit.g+.75*drip.b;
  float concentric=.72*exp(-24.*abs(h-3.60))+.64*exp(-16.*abs(h-4.96))+
                  .88*exp(-16.*abs(h-6.48))+.55*exp(-18.*abs(h-5.625))+
                  .69*exp(-25.*abs(h-.182))+.65*exp(-28.*abs(h-1.59));
  float polish=smoothstep(-.22,.08,.91*oxid.r+.68*drip.g-.72*pit.g);
  float worn=clamp((concentric+1.74*raised+.46*handle.x)*(.54+.71*polish)+
                   .27*max(.0,n.y)+.54*oxid.r,.0,1.);
  float dirt=clamp((1.-clean)*1.93+.47*(1.-openAir)-.46*worn+.59*handle.y,.0,1.);
  // Splash and salts attack the shoes. Dark red copper oxide remains
  // visible around the edge of the thicker blue-green deposits.
  float salts=bloom+.12*dirt-.143*worn+.063*leg+.039*heel+.05*under;
  float verde=smoothstep(.093,.247,salts);
  float fringe=smoothstep(.024,.133,salts)*(1.-verde);
  float soot=smoothstep(5.75,6.45,h+oxid.g)*inward*(1.-smoothstep(6.65,6.8,h));
  float oxide=clamp(.516+.31*dirt+.22*scale.r+.21*pit.r-.431*worn+.59*verde+
                    .26*fringe+.27*soot+.083*leg+.088*under,.052,.993);
  float rough=clamp(.269+.22*oxide+.27*pit.r+.11*verde+.059*leg-.114*worn,.202,.708);
  vec3 metalF=mix(vec3(.419,.254,.131),vec3(.885,.587,.221),worn);
  vec3 patina=mix(vec3(.067,.035,.018),vec3(.108,.023,.011),fringe);
  patina=mix(patina,mix(vec3(.024,.079,.047),vec3(.123,.187,.105),
                      smoothstep(-.121,.164,oxid.g+.73*drip.r+.74*pit.r)),verde);
  patina=mix(patina,vec3(.023,.015,.009),.81*soot);
  patina*=exp2(clamp(2.37*pit.r+1.71*oxid.b+1.15*scale.r,-1.37,.86));
  float shade=clamp(.38+.39*clean+.23*openAir-.56*dirt+.8*raised,.12,1.);
  n=normalize(graven+(.19+.127*verde)*pit+.084*oxid+.053*drip);
  vec3 r=reflect(-view,n);
  float nv=clamp(dot(view,n),.0,1.);
  vec3 f0=mix(metalF,vec3(.049),oxide);
  vec3 F=f0+(max(vec3(.0),vec3(1.-rough)-f0))*pow(1.-nv,5.);
  vec3 sunAxis=vec3(-.94396749,.12186934,.30671363);
  vec3 keyAxis=vec3(-.84739756,.4539905,.27533616);
  vec2 seen=vVesselLight.rg;
  vec3 sunE=vec3(8.728,4.53856,2.00744),keyE=vec3(2.4,1.728,1.2);
  #ifdef SECT_LIVE
    // The rest of the court and the hall are present in the static
    // shadows. Limit them by the traced visibility of the close scrolls.
    seen.x=min(seen.x,mix(1.,sectLiveSunShadow(p+uSectLiveSunDir*uSectLiveLift,n).x,uSectLiveMix));
    seen.y=min(seen.y,mix(1.,sectLiveShadow(p+uSectLiveKeyDir*uSectLiveLift,n).x,uSectLiveMix));
    sunE=mix(sunE,uSectLiveSunE,uSectLiveMix);
    keyE=mix(keyE,uSectLiveKeyE,uSectLiveMix);
  #endif
  vec3 direct=max(.0,dot(n,sunAxis))*seen.x*sunE + max(.0,dot(n,keyAxis))*seen.y*keyE;
  // The legs sit under the overhang. The probe saw a bare court without
  // the vessel. Attenuate its bright paving on the shaded underside.
  float shelter=max(under,.69*socket);
  float paving=(1.-.66*shelter)*(1.-.32*leg);
  vec3 sky=vec3(.39,.53,.72)*upper*(1.-.53*shelter);
  vec3 bounced=vec3(.42,.32,.24)*max(.0,openAir-upper)*paving;
  vec3 rad=patina*oxide*(sky+bounced+direct*.31831);
  // Traced irradiance includes visibility past the rim. Only the ears
  // stand above it, where we can re-evaluate incidence on the rolled edge.
  float heat=vVesselLight.a*vVesselLight.a;
  vec3 fire=vec3(.0);
  if (heat>.0001 || h>6.52) {
    ForgeEmitter flame=forgeEmitter(uVesselTime);
    if (h>6.52) {
      vec3 lamp=flame.center-d;
      float incidence=max(.0,dot(n,normalize(lamp))+.28);
      float facing=4.2*incidence/(4.+dot(lamp,lamp));
      heat=mix(heat,facing,.78*smoothstep(6.52,6.79,h));
    }
    float visible=smoothstep(.0,.142,heat);
    float pulse=1.+.136*sin(dot(d.xz,vec2(1.37,-.75))+2.8*flame.time);
    vec3 coating=patina*oxide+.285*metalF;
    fire=flame.light*(heat*coating*pulse+F*flameImage(flame,d,r,rough)*visible);
  }
  #ifdef SECT_LIVE
    vec3 spec=sectLiveGgx(n,view,sunAxis,rough,f0)*seen.x*sunE+
              sectLiveGgx(n,view,keyAxis,rough,f0)*seen.y*keyE;
    rad+=min(spec,vec3(5.5));
    rad=sectGrade(sectLivePost(rad));
  #else
    rad=1.-exp(-2.16*rad);
    rad+=sectEnvSun(r,rough)*F*seen.x;
  #endif
  vec3 reflectance=hallReflection(p,r,rough)*(.11+.89*openAir)*paving;
  vec3 result=(rad+fire+F*reflectance*1.25)*shade;
  result*=(1.-.35*shelter)*(.43+.57*smoothstep(-.04,.51,h));
  return mix(original,result,uVessel);
}
`;

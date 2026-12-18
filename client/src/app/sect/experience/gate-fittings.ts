import { gateProbeGlsl } from "@/lib/sect/gate-probe";
import { liveParsGlsl } from "@/lib/sect/live";
import { GATE_MEMBERS as g, GATE_OFFSETS as at, GATE_ROWS } from "./gate-member-layout";
import { FOOT_Y, GATE_POSTS } from "./gate-post-geometry";
import { EAVE_FIELD } from "./ridge-soffit";

const fields = /* glsl */ `
varying vec4 vMemberAmbient;
varying vec3 vMemberSun;
varying vec3 vMemberKey;
varying vec2 vBoard;
uniform float uGateMembers;
`;

const memberVertex = fields + /* glsl */ `
uniform sampler2D tGateMembers;
uniform float uGateBounce;
vec3 memberLight(ivec2 p, int layer) {
  vec3 s = texelFetch(tGateMembers, p+ivec2(0,layer*(textureSize(tGateMembers,0).y/4)), 0).rgb;
  return s*s;
}
ivec2 memberAt(int i) {
  return ivec2(i%${g.width},i/${g.width});
}
void readMember(int i) {
  ivec2 p=memberAt(i);
  vec3 sky=4.*memberLight(p,0);
  vMemberAmbient=vec4(sky + (1.5*uGateBounce)*memberLight(p,1),dot(sky,vec3(.33,.55,.12)));
  vMemberSun=memberLight(p,2);
  vMemberKey=memberLight(p,3);
}
`;

// Receivers added after the last corner. The taller screen sits
// inboard. Both motifs keep their own measured surface on each wing.
export const SCREEN_FIT_PARS = fields;
export const SCREEN_FIT_VERTEX = memberVertex + /* glsl */ `
void fitScreen() {
  vMemberAmbient=vec4(.0);
  vMemberSun=vec3(.0);
  vMemberKey=vec3(.0);
  vBoard=vec2(.0);
  if (uGateMembers<=.0) return;
  if (textureSize(tGateMembers,0).y!=${4*GATE_ROWS}) return;
  int i=gl_VertexID;
  #ifdef USE_INSTANCING
    i+=instanceMatrix[3].y>52. ? ${at.screen}+${g.screen}*gl_InstanceID
                               : ${at.lotus}+${g.lotus}*gl_InstanceID;
  #else
    i+=${at.landscape};
  #endif
  readMember(i);
  vBoard.x=1.;
}
`;

// Non-instanced bracket faces and painted boards share the same material.
// A chart coordinate of (1,1) identifies the bracket bank. Every actual
// panel lies inside the four-pixel border, and every other rail uses zero.
export function fittingVertex(collar: boolean) {
  return memberVertex + /* glsl */ `
#ifndef USE_INSTANCING
  attribute vec2 gateChart;
#endif
void fitGate() {
  vMemberAmbient=vec4(.0);
  vMemberSun=vec3(.0);
  vMemberKey=vec3(.0);
  vBoard=vec2(.0);
  if (uGateMembers<=.0) return;
  int i=gl_VertexID;
  int next=-1;
  #ifdef USE_INSTANCING
    ${collar ? `i+=instanceMatrix[3].y>44. ? ${at.neck}+${g.neck}*gl_InstanceID
                                       : ${at.foot}+${g.foot}*gl_InstanceID;`
              : `i+=${at.corner}+${g.corner}*gl_InstanceID; vBoard=vec2(-1.);`}
  #else
    if (i>=${g.bay}) {
      ivec2 pair=ivec2(gateChart*65535.+.5);
      i=pair.x;
      next=pair.y;
    } else if (gateChart.x>.9999) { i+=${at.brackets}; vBoard=vec2(-1.); }
    else vBoard=gateChart;
  #endif
  readMember(i);
  if (next>=0 && next!=i) {
    ivec2 q=memberAt(next);
    vec3 top=4.*memberLight(q,0);
    vec4 around=vec4(top + (1.5*uGateBounce)*memberLight(q,1),dot(top,vec3(.33,.55,.12)));
    vMemberAmbient=mix(vMemberAmbient,around,bay.x);
    vMemberSun=mix(vMemberSun,memberLight(q,2),bay.x);
    vMemberKey=mix(vMemberKey,memberLight(q,3),bay.x);
  }
}
`;
}

function shaft(column: number) {
  const [x, top] = GATE_POSTS[column];
  return `vec2(${x.toFixed(6)},${(40 + top - FOOT_Y).toFixed(4)})`;
}

export const BAY_REFLECTION = /* glsl */ `
uniform sampler2D tGateReflection;
uniform float uGateReflection;
uniform float uGateParallax;
${gateProbeGlsl()}

// The camera passes between two rows of metal bands. Follow a reflection
// around the opening to the next neighbouring post, including across the
// central gap. Use the depth, height and roughness of each local probe.
vec3 bayProbe(vec3 r,vec3 p,float rough,float index,vec2 column) {
  float h=column.y;
  vec3 delta=p-vec3(column.x,${FOOT_Y}+.11*h,12.);
  float level=clamp(delta.y*4./h,.0,3.);
  float i=min(2.,floor(level));
  delta.y-=i*.25*h;
  vec3 lo=glossProbe(r,delta,rough,vec2(index,i*3.));
  delta.y-=.25*h;
  vec3 hi=glossProbe(r,delta,rough,vec2(index,i*3.+3.));
  return mix(lo,hi,smoothstep(.0,1.,level-i));
}
vec3 bayReflection(vec3 r,vec3 p,float rough) {
  const vec2 centre=${shaft(3)}, wing=${shaft(4)}, edge=${shaft(5)};
  float x=abs(p.x);
  bool inner=x<centre.x;
  bool outer=x>wing.x;
  vec2 a=inner?vec2(-centre.x,centre.y):(outer?wing:centre);
  vec2 b=inner?centre:(outer?edge:wing);
  float t=smoothstep(a.x,b.x,x);
  float s=p.x<.0?-1.:1.;
  a.x*=s;
  b.x*=s;
  float first=2.5+s*(inner?-.5:(outer?1.5:.5));
  vec3 reflected = vec3(.0);
  if (t<=.999) reflected=bayProbe(r,p,rough,first,a);
  if (t>=.001) reflected=mix(reflected,bayProbe(r,p,rough,first+s,b),t);
  return reflected;
}
`;

export const FITTING_PARS = fields + liveParsGlsl() + /* glsl */ `
uniform sampler2D tGateBoards;
uniform float uGateBoards;
${BAY_REFLECTION}

vec3 boardLight(vec2 uv,float level,float layer) {
  vec3 v=textureLod(tGateBoards,uv+vec2(0.,layer*.25),level).rgb;
  return v*v;
}
${EAVE_FIELD}

// Each sun or key sample is the fraction of unoccluded, perpendicular
// irradiance delivered to this normal. The colour records transmission
// through the lantern. Remove the cosine for GGX, which includes its own.
vec3 fittedLight(vec3 base,vec3 p,vec3 n,vec3 v,float metal,float grain,
                 float polish,float tarnish,float ao,vec2 fw,vec3 relief) {
  vec3 ambient=vMemberAmbient.rgb, sun=vMemberSun, key=vMemberKey;
  float openSky=vMemberAmbient.w;
  if (vBoard.x>.0) {
    vec2 uv=vBoard*vec2(1.,.25);
    float lod=clamp(log2(max(.01,length(fw*vec2(1.,.25)*vec2(textureSize(tGateBoards,0)))*.63)),.0,2.);
    vec3 sky=4.*boardLight(uv,lod,.0);
    openSky=dot(sky,vec3(.33,.55,.12));
    ambient=sky+(1.5*uGateBounce)*boardLight(uv,lod,1.);
    sun=boardLight(uv,lod,2.);
    key=boardLight(uv,lod,3.);
  }
  // The bearing blocks overlap. Their buried corners can be dark on all
  // four sides, even where the middle of a tenon is exposed to the court.
  // Reconstruct the broad component there from the outer half-metre
  // field. Keep the local sample for direct visibility and contact.
  if (vBoard.x<-.5) {
    vec3 court, outside;
    eaveField(p,uGateBounce,court,outside);
    // An inner shoulder looks back at timber. Only the outward cheeks
    // and the splayed lower cuts have an unobstructed view of the court.
    float down=max(.0,-n.y);
    float exposed=clamp(.5+.5*n.z*(2.*smoothstep(11.53,12.47,p.z)-1.),.0,1.);
    vec3 light=mix(court,outside,clamp(.32+.3*exposed+.48*n.y,.04,.94));
    float weight=smoothstep(.27,.97,ao)*(.38+.31*exposed+.29*down);
    float bevel=.65*down+.29*abs(n.z);
    ambient=mix(ambient,max(ambient,light*(1.+.52*bevel)),weight);
  }
  vec3 direct=(uSectLiveSunE*sun + uSectLiveKeyE*key)*RECIPROCAL_PI;
  float rough=clamp(.703-.301*metal+.37*polish+.22*tarnish,.25,.86);
  vec3 normal=normalize(n + relief + vec3(polish,.69*grain,grain-.39*polish)*(.043+.103*metal));
  vec3 f0=mix(vec3(vBoard.x<-.5 ? .052 : .024),clamp(.72*base+.24*sqrt(base),.0,.91),metal);
  vec3 vs=clamp(sun/max(.036,dot(n,uSectLiveSunDir)),.0,1.);
  vec3 vk=clamp(key/max(.036,dot(n,uSectLiveKeyDir)),.0,1.);
  #ifdef BAY_COLLAR
    // Offset incidence without moving the projected shadow across the lip.
    vec3 sunEdge=vs*max(.0,dot(normal,uSectLiveSunDir));
    vec3 keyEdge=vk*max(.0,dot(normal,uSectLiveKeyDir));
    direct=mix(direct,(uSectLiveSunE*sunEdge+uSectLiveKeyE*keyEdge)*RECIPROCAL_PI,.87);
  #endif
  vec3 incoming=direct + (.25*uSectLiveAmbient)*ambient;
  vec3 diffuse=base * incoming * exp2(grain*1.39) * (1.-.79*metal);
  vec3 spec=sectLiveGgx(normal,v,uSectLiveSunDir,rough,f0)*uSectLiveSunE*vs
           +sectLiveGgx(normal,v,uSectLiveKeyDir,rough,f0)*uSectLiveKeyE*vk;
  // Conserve the visibility of small contact cuts already captured by
  // Cycles. Leave only the very fine relief to the artist's occlusion.
  float crevice=mix(.76,1.,min(ao,1.));
  // Small high-intensity glints average over the footprint of the wood.
  spec/=1.+.78*max(max(spec.r,spec.g),spec.b);
  vec3 c=sectLivePost((diffuse+spec*uSectLiveSpecular)*crevice);
  float nv=clamp(dot(normal,v),.0,1.);
  vec3 r=reflect(-v,normal);
  vec3 reflected=mix(uSectEnvGround,uSectEnvMid,smoothstep(-.26,.5,r.y));
  if (uGateReflection>.0) {
    vec3 local=bayReflection(r,p,rough);
    // The six-post atlas was linearised before the GGX convolution.
    // Convert to this live exposure only once. Leave room for the
    // pavement and sky without driving a polished edge straight to white.
    local *= uSectLiveGain*uSectLiveExposure;
    local /= 1.+.21*max(local.r,max(local.g,local.b));
    reflected=mix(reflected,local,uGateReflection);
  }
  float bend=pow(1.-nv,5.);
  vec3 film=mix(f0,vec3(1.-.64*rough),bend);
  // Holding diffuse bounce at zero must leave the specular path intact.
  float aperture=dot(direct,vec3(.33,.55,.12))+openSky*(.25*uSectLiveAmbient);
  float vis=.26+.74*smoothstep(.025,.258,aperture);
  // A shaded bracket can still reflect the bright pavement. The
  // neighbouring shelter is already in the local probe. Only the
  // immediate recess at the joint attenuates that part of the image.
  float recess=smoothstep(.0,.97,ao);
  float court=(1.-smoothstep(.04,.32,aperture))*uGateReflection;
  vis=mix(vis,.29+.71*recess,court);
  vec3 shine = reflected * film * (.97-.57*rough) * vis * crevice;
  return c + (1.-c)*shine/(1.+.28*shine);
}
`;

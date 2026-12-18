// Original fish from the baked pond mesh. The measured heading of each
// body runs from the taper of the tail to the centre of the eyes. Deform
// that body along a turn in the slow water and bend its apparent position
// through the same small waves that reflect the sky above it.
export const KOI_SWIM = /* glsl */ `
varying vec3 vKoiScale;
vec3 koiPosition(vec3 wp) {
  vec2 p = (wp.xz-poolLip)*poolFrame;
  vKoiScale = vec3(0.);
  if (wp.y > 249.8 || wp.y < 249.57 || distance(p,poolCentre) > 5.) return wp;
  vec4 spine = p.x>.93 ? vec4(2.55,8.93,.989,-.145)
    : p.y<10.24 ? vec4(-2.98,8.42,-.583,-.813)
    : vec4(-.74,12.54,-.383,.924);
  if (distance(p,spine.xy)>.59) return wp;
  float id = p.x>.93 ? 1. : p.y<10.24 ? 2. : 3.;
  vec2 axis = normalize(spine.zw);
  float body = dot(p-spine.xy,axis);
  float flank = dot(p-spine.xy,vec2(-axis.y,axis.x));
  vKoiScale = vec3(body,flank,id);
  vec4 orbit = id<1.5 ? vec4(2.78,11.38,1.62,1.51)
    : id<2.5 ? vec4(-2.94,10.57,1.38,1.89) : vec4(-.44,12.95,1.24,.79);
  float rate = id<1.5 ? .157 : id<2.5 ? -.17 : .196;
  float tick = uKoiTime;
  float t = tick*rate+1.04*id+.13*sin(.54*tick+3.71*id);
  vec2 dir = normalize(orbit.zw*vec2(-sin(t),cos(t)))*sign(rate);
  vec2 centre = orbit.xy+orbit.zw*vec2(cos(t),sin(t));
  float swim = sin(7.1*tick+body*9.42+id*2.9);
  float wiggle = swim*(.008+.117*smoothstep(.12,.45,-body));
  float turn = .21*sign(rate)*body*body;
  vec2 at = centre + 1.19*(dir*body + vec2(-dir.y,dir.x)*(flank+wiggle+turn));
  vec3 world = wp;
  world.xz = poolLip + poolFrame*at;
  world.y += .014*sin(1.42*tick+id);
  float depth = max(.01,249.82-world.y);
  vec3 V = normalize(cameraPosition-world);
  vec3 N = poolNormal(at);
  vec3 T = refract(-V,N,.7502);
  vec2 surface = world.xz - T.xz * depth / max(.28,-T.y);
  float apparent = .03+.39*depth;
  world.xz = surface - V.xz*apparent/max(.13,V.y);
  world.y = 249.82-apparent;
  return world;
}
`;

export const KOI_SCALE = /* glsl */ `
varying vec3 vKoiScale;
vec3 koiPigment(vec3 wp, vec3 face) {
  float id = vKoiScale.z;
  vec2 q = vKoiScale.xy;
  // Warm white, cinnabar, and the small dark flecks on the back.
  float scaleNoise = textureLod(tKoi,q*1.43+id*.31,.66).r;
  float mark = smoothstep(.35,.52,scaleNoise+.17*sin(q.x*24.+id*7.));
  vec3 red = vec3(1.47,.169,.028);
  vec3 gold = vec3(1.67,.74,.17);
  vec3 cream = vec3(1.43,1.32,1.1);
  vec3 pigment = mix(cream,id<1.5 ? gold : red,mark);
  pigment *= 1.-.57*smoothstep(.61,.82,scaleNoise+.12*q.y)*step(1.5,id);
  pigment = mix(pigment,cream,.52*smoothstep(.21,.43,-q.x));
  float light = .39+.48*abs(face.y)+.21*abs(face.x);
  float glint = textureLod(tKoi,wp.xz*.55-uKoiTime*.049,1.5).r;
  return pigment * light * (.45+.74*glint);
}
`;

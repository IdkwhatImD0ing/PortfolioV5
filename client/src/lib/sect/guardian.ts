// Each guardian is a facsimile of the original scan, with a single UV set
// left after atlas baking. Decode the corner normal before interpolation.
// WebGL 2 gl_VertexID follows the original index values across the UV seams.
export const GUARDIAN_VERTEX = /* glsl */ `
uniform sampler2D tGuardian;
uniform float uGuardian;
varying vec3 vCarved;
varying vec2 vCavity;
varying vec3 vIncidence;
vec3 octStone(vec2 t) {
  vec2 a = t*2.-1.;
  vec3 n = vec3(a,1.-abs(a.x)-abs(a.y));
  if (n.z<0.) n.xy = (1.-abs(a.yx)) * (step(vec2(0.),a)*2.-1.);
  return normalize(n);
}
`;

export const GUARDIAN_DECODE = /* glsl */ `
  vCavity = vec2(1.);
  vIncidence = vec3(1.);
  vCarved = vec3(0.,1.,0.);
  if (uGuardian>.0 && gl_VertexID<55476) {
    vec4 d = texelFetch(tGuardian,ivec2(gl_VertexID%256,gl_VertexID/256),0);
    vCarved = octStone(d.rg);
    vCavity = d.ba;
    vIncidence = texelFetch(tGuardian,ivec2(gl_VertexID%256,217+gl_VertexID/256),0).rgb;
  }
`;

export const GUARDIAN_PARS = /* glsl */ `
uniform float uGuardian;
varying vec3 vCarved;
varying vec2 vCavity;
varying vec3 vIncidence;

// World-locked pores, iron deposits, rain streaking and lichen. Modulate
// small-scale albedo by the visibility of the cuts, independently of the
// exposed light-facing surface and the deeper irradiance integral.
vec3 guardian(vec3 original, vec3 p) {
  vec3 n = vCarved / max(length(vCarved),.001);
  vec2 q = vec2(p.x+p.z*.71,p.y-p.z*.34);
  vec3 pore = (texture2D(tFinishScan,q*1.29).rgb-.5)*uFinishScan;
  vec3 grain = (texture2D(tFinishScan,q*.41).rgb-.5)*uFinishScan;
  vec3 longRain = (texture2D(tFinishScan,vec2(p.x-p.z*.82,p.y)*vec2(.92,.11)).rgb-.5)*uFinishScan;
  vec3 large = (texture2D(tFinishScan,vec2(p.x-p.z*.68,p.y)*vec2(.16,.22)).rgb-.5)*uFinishScan;
  vec3 chips = (texture2D(tFinishScan,p.xz*1.79).rgb-.5)*uFinishScan;
  float wet = .36*longRain.b+.78*grain.r+.46*large.g+.53*pore.r;
  float h = p.y-40.;
  float fleck = mix(pore.r, chips.r, n.y*n.y);
  float variation = 1.13*grain.r+1.04*fleck+.86*large.r+.39*longRain.g;
  float weather = smoothstep(-.044,.25,wet+.28*(1.-vCavity.g)+.09*(1.-vCavity.r));
  float fouling = 1.-smoothstep(.02,.69,h+wet*.84);
  float worn = smoothstep(.95,1.,vCavity.g) * (.4+.6*max(.0,n.y));
  vec3 patina = mix(vec3(.301,.295,.278),vec3(.106,.099,.084),weather);
  patina = mix(patina,vec3(.399,.391,.348),.22*worn);
  patina *= mix(vec3(1.),vec3(.42,.47,.32),fouling*.86);
  patina *= exp2(clamp(variation,-.97,.73)) * (.41+.59*vCavity.g);
  vec3 bumped = normalize(n+.128*(grain-pore)+.055*chips);
  vec3 base = original * (.42+.58*vCavity.r) * (.54+.46*vCavity.g);
  base *= exp2(variation) * mix(vec3(.85,.86,.88),vec3(.58,.54,.41),weather+.17*fouling);
  vec3 c = base;
  #ifdef LIT_GUARDIAN
    float mask = 1.-smoothstep(uSectLiveBlend.x,uSectLiveBlend.y,length(p.xz-uSectLiveCentre.xz));
    if (mask*uSectLiveMix>.0) {
      float sun = sectLiveSunShadow(p+uSectLiveSunDir*uSectLiveLift,n).x;
      float key = sectLiveShadow(p+uSectLiveKeyDir*uSectLiveLift,n).x;
      // Resolve cuts narrower than the live texels with the fraction of
      // each finite source visible at this point on the original stone.
      sun = min(sun,vIncidence.r);
      key = min(key,vIncidence.g);
      vec3 direct = sun*uSectLiveSunE*max(.0,dot(uSectLiveSunDir,bumped))
                  + key*uSectLiveKeyE*max(.0,dot(uSectLiveKeyDir,bumped));
      float aperture = clamp(vIncidence.b,.0,vCavity.r);
      vec3 bounce = vec3(.171,.108,.062)*(vCavity.r-aperture);
      vec3 sky = vec3(.128,.166,.233)*aperture;
      vec3 irradiance = (bounce+sky+.009)*(.332*uSectLiveAmbient);
      vec3 value = patina*(direct*.318309886+irradiance);
      vec3 view = normalize(cameraPosition-p);
      vec3 glint = sectLiveGgx(bumped,view,uSectLiveSunDir,.63,vec3(.034))*sun*uSectLiveSunE;
      value += min(glint,value*.57);
      c = mix(base,sectGrade(sectLivePost(value)),mask*uSectLiveMix);
    }
  #endif
  return mix(original,c,uGuardian);
}
`;

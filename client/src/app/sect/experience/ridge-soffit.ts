import type { Material } from "three";
import { gatePostUniforms } from "./gate-radiance";

// The inner arm's cut face is 266 mm deep. Its U runs from -1.5048 to
// +1.5048 over 1.3376 m, so convert to units of that depth before
// turning the stripe around the ends. Both tiers use these coordinates.
export const ARM_BORDER = /* glsl */ `
  if (abs(bay.z-6.)<.25) {
    vec2 q = vec2(1.67084*(1.5048-abs(bay.x)),.5-abs(bay.y-.5));
    float edge = min(min(q.x,q.y),.707107*(q.x+q.y-.171));
    float width = max(.001,max(fw.y,1.67084*fw.x));
    float lip = 1.-smoothstep(.032-.5*width,.032+.5*width,abs(edge-.133));
    float wash = smoothstep(.066-.5*width,.066+.5*width,edge);
    // A narrow pale mineral line, a blue-green wash and a margin of
    // bare ochre next to the bronze bevel. Integrate at long range.
    float farArm = smoothstep(.16,.61,width);
    base = mix(base,vec3(.037,.154,.192),.83*mix(wash,.845,farArm));
    base = mix(base,vec3(.386,.426,.356),mix(lip,.142,farArm));
  }
`;

/** The gate material already addresses the light field and finish maps
 * in world space. Its normal also has to follow the twenty rotations.
 * Share its uniforms, pigment texture and fragment stage unchanged. */
export function cornerMaterial(stock: Material) {
  const mat = stock.clone();
  const key = stock.customProgramCacheKey();
  mat.customProgramCacheKey = () => key+"|turn";
  mat.onBeforeCompile = (shader,renderer)=>{
    stock.onBeforeCompile(shader,renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <worldpos_vertex>", `
      #include <worldpos_vertex>
      #ifdef USE_INSTANCING
        vBayNormal = mat3(modelMatrix)*mat3(instanceMatrix)*normal;
      #endif
    `);
  };
  return mat;
}

// Read the court and outward hemisphere on the open side of each beam.
// The last grid row (59.75 m) is inside some tenons. The next one down
// sees the terrace. At the hips interpolate across the two open slices
// instead of flipping which side of the gate is sampled at z = 12.
export const EAVE_FIELD = /* glsl */ `
  void eaveField(vec3 p, float bounce, out vec3 court, out vec3 outside) {
    vec2 size = vec2(textureSize(tGateTransport,0));
    vec2 texel = 1./size;
    vec2 st = clamp((p.xy-vec2(-15.75,44.25))*2.+vec2(.5,-.52),vec2(.5),vec2(63.5,30.5));
    st.y += size.y-192.;
    float side = smoothstep(11.53,12.47,p.z);
    court = vec3(.0);
    outside = vec3(.0);
    if (side<1.) {
      court = gateLobe(st+vec2(192.,0.),texel,bounce);
      outside = gateLobe(st+vec2(320.,0.),texel,bounce);
    }
    if (side>.0) {
      court = mix(court,gateLobe(st+vec2(192.,160.),texel,bounce),side);
      outside = mix(outside,gateLobe(st+vec2(256.,160.),texel,bounce),side);
    }
  }
`;

const eaves = /* glsl */ `
  float eaveBand(vec3 p) {
    float centre = 1.-smoothstep(.56,1.24,abs(p.y-60.544));
    float inner = 1.-smoothstep(.434,.973,abs(p.y-55.908));
    float outer = 1.-smoothstep(.434,.973,abs(p.y-53.226));
    float x = abs(p.x);
    return centre+smoothstep(5.54,6.56,x)*inner+smoothstep(10.43,11.16,x)*outer;
  }
`;

// A broad reflection in the lacquer of the squared rafters. The existing
// probe lobes give the two colours the rough film sees. Use the local
// lightmap to keep each recess, and leave the direct sun and key alone.
// The diffuse toggle must not extinguish the reflected court.
const coated = /* glsl */ `
  uniform float uGateReflection;
  ${EAVE_FIELD}
  vec3 coatedRafter(vec3 base, vec3 incident, vec3 face, vec3 eye, vec3 p,
                    vec2 fw, float footprint, inout vec3 gloss) {
    vec3 n = face*inversesqrt(max(dot(face,face),1e-18));
    float down = max(.0,-n.y);
    float reveal = max(smoothstep(.36,.94,abs(p.z-12.)),down);
    float band = eaveBand(p)*reveal*(1.-smoothstep(.02,.57,n.y));
    if (band<=.0) return base*incident;
    // The sheltered blue-green paint retains a pale mineral ground.
    // Follow the pigment on the cut faces, leaving the red infill and
    // copper unaltered. The beam scan has no sharp UV seam at the hip.
    vec2 uv = vec2(p.x+.39*p.y,p.z-.32*p.y)*vec2(.56,.24);
    float mip = log2(max(1.,footprint*.43*float(textureSize(tFinishScan,0).x)));
    vec3 marks = (textureLod(tFinishScan,uv,mip).rgb-.5)*uFinishScan;
    float colour = smoothstep(.012,.09,base.g-base.r)*smoothstep(.35,.87,down);
    float wash = band*colour*clamp(.39+.46*marks.g+.19*marks.r,.12,.67);
    vec3 body = mix(base,vec3(.076,.21,.257),wash)*incident;
    if (uGateReflection<=.0) return body;
    vec3 court, outside;
    eaveField(p,1.,court,outside);
    vec3 openLight = incident;
    if (uGateBounce<1.) {
      vec2 size = vec2(textureSize(tGateTransport,0));
      float lod = clamp(log2(max(.01,max(fw.x,fw.y)*size.x*.73)),.0,2.);
      vec2 uv = vec2(vMapUv.x,(vMapUv.y+.75)*size.x/size.y);
      vec3 bounce = textureLod(tGateTransport,uv,lod).rgb;
      openLight += (1.-uGateBounce)*bounce*bounce;
    }
    float open = smoothstep(.004,.068,dot(openLight,vec3(.25,.6,.15)));
    vec3 ray = reflect(-eye,n);
    float facing = clamp(dot(n,eye),.0,1.);
    float sky = smoothstep(-.92,.22,ray.y);
    float exposure = smoothstep(.55,2.22,abs(p.z-12.));
    float film = .058+.319*pow(1.-facing,5.);
    film *= uGateReflection*band*open*(.62+.38*down)*(.89+.11*exposure);
    film *= clamp(1.+.76*marks.b,.67,1.31);
    // Suppress the generic sky sheen here. Keep the measured material
    // colour and do the energy split before the one live view transform.
    gloss.z *= 1.-band*uGateReflection;
    return mix(body,mix(court,outside,sky),film);
  }
`;

// The simpler tier and the transition before the live field binds use
// the baked light and an approximation of the sky and the red shafts.
const under = /* glsl */ `
  {
    vec3 p = vSectWorld;
    vec3 nv = cross(dFdx(p),dFdy(p));
    vec3 n = nv*inversesqrt(max(dot(nv,nv),1e-18));
    float x = abs(p.x);
    float r = abs(p.z-12.);
    float band = eaveBand(p)*(1.-gateReceiving);
    float outcrop = smoothstep(.61,2.48,r);
    float side = smoothstep(.57,.79,abs(n.y));
    float mask = band*(.24+.76*max(.0,-n.y))*(1.-side*step(.01,n.y));
    float dx = min(abs(x-6.89),min(abs(x-11.03),abs(x-15.07)));
    float column = 1./(1.04+.61*dx*dx+.32*r*r);
    vec3 sky = vec3(.21,.37,.485)*(.29+.84*outcrop);
    vec3 red = vec3(.69,.234,.097)*column*(.74+.21*n.z);
    vec3 c = max(outgoingLight,vec3(.0));
    float shadow = 1.-smoothstep(.036,.17,max(c.r,max(c.g,c.b)));
    outgoingLight += (sky+red)*(.004+.235*sqrt(c))*mask*shadow;
  }
`;

/** Only the gate plate stock, including the original fan of rafters.
 * No changes to adjacent roofs, hero joinery or the shared bake. */
export function lightRafters(mat: Material) {
  const previous = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  // The live binding may arrive after the first draw and can be removed
  // on a tier change. Keep the atlas program key in step with that binding.
  mat.customProgramCacheKey = () => key.call(mat)+"|soffit";
  mat.onBeforeCompile = (shader,renderer)=>{
    previous.call(mat,shader,renderer);
    const live = !!shader.uniforms.tGateTransport;
    if (live) shader.uniforms.uGateReflection = gatePostUniforms().uGateReflection;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",eaves+(live ? coated : "")+"\nvoid main() {")
      .replace("lAlb * glow * (.25*uSectLiveAmbient)",
        "coatedRafter(lAlb,glow,lGateFace,lV,vSectWorld,lGateWidth,lFw,sectLiveGloss) * (.25*uSectLiveAmbient)")
      .replace("#include <opaque_fragment>", under+"\n#include <opaque_fragment>");
  };
}

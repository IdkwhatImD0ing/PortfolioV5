import { Mesh, MeshBasicMaterial, type IUniform, type Object3D } from "three";
import { liveParsGlsl } from "@/lib/sect/live";
import { gateProbeGlsl } from "@/lib/sect/gate-probe";
import { SCAN_PARS } from "@/lib/sect/surface-response";
import { finishScan } from "./finish-maps";
import { gatePostGeometry } from "./gate-post-geometry";
import { gatePostUniforms } from "./gate-radiance";
import { ENV_GLSL, patchMaterial, SECT_ENV, SECT_LIVE } from "./materials";

const vertex = /* glsl */ `
  float col = abs(position.x) < 8.955 ? .5 : (abs(position.x)<13.05 ? 1.5 : 2.5);
  float j = 2.5 + sign(position.x)*col;
  vCoat = vec3(uv.x*6.-j,uv.y,j);
  vPostNormal = normal;
`;
const varying = "varying vec3 vCoat; varying vec3 vPostNormal;\n";
const finish = /* glsl */ `
uniform sampler2D tGatePosts;
uniform float uGatePosts;
uniform float uGateLacquer;
uniform float uGateTransport;
uniform float uGateBounce;
uniform sampler2D tGateReflection;
uniform float uGateReflection;
uniform float uGateParallax;

${gateProbeGlsl()}
vec3 postReflection(vec3 r,vec3 p,vec3 n,vec3 coat,float rough) {
  float h = abs(p.x)<8.955 ? 17.94 : (abs(p.x)<13.05 ? 13.14 : 10.50);
  float at = (1.-coat.y-.11)*4.;
  float y = clamp(floor(at),0.,2.);
  vec3 delta = vec3(n.x*.65,(at-y)*h*.25,n.z*.65);
  vec3 lower = glossProbe(r,delta,rough,vec2(coat.z,3.*y));
  delta.y -= h*.25;
  vec3 upper = glossProbe(r,delta,rough,vec2(coat.z,3.*y+3.));
  return mix(lower,upper,smoothstep(0.,1.,at-y));
}

vec3 lacquer(vec3 p, vec3 normalIn, vec3 coat) {
  vec3 v = normalize(cameraPosition-p);
  // Eight pixels of wrapping on either edge of the six angular charts.
  vec2 size = vec2(textureSize(tGatePosts,0));
  float stepU = size.x/6.;
  float stride = 1./(3.+uGateLacquer);
  vec2 tex = vec2((stepU*coat.z + coat.x*(stepU-16.)+8.) / size.x,
                   clamp(coat.y,.005,.995) * stride);
  float lod = clamp(log2(max(.01, length(fwidth(tex)*size)*.63)), 0., 2.6);
  vec3 sky = textureLod(tGatePosts, tex, lod).rgb;
  vec3 indirect = textureLod(tGatePosts, tex+vec2(0.,stride), lod).rgb;
  vec3 direct = textureLod(tGatePosts, tex+vec2(0.,stride*2.), lod).rgb;
  sky *= (1.+3.*uGateLacquer)*sky;
  indirect *= (1.+.5*uGateLacquer)*indirect;
  vec3 sun, key;
  if (uGateLacquer>.5) {
    // Both sources store RGB transmission times the cosine of incidence.
    // Warm transmitted light in a silk shadow survives this reconstruction.
    sun = direct*direct;
    key = textureLod(tGatePosts, tex+vec2(0.,.75), lod).rgb;
    key *= key;
  } else {
    // Original three-band capture. Estimate the two sources from their
    // spectra for a matched comparison with the previous renderer.
    direct *= 4.*direct;
    float fill = clamp((direct.b-.23*direct.r)/.27,0.,direct.r);
    key = vec3(PI*fill/2.4);
    sun = vec3(PI*(direct.r-fill)/8.);
  }

  // Axial timber and a different, isotropic scan for lacquer bloom, pores
  // and abrasion. Anchor the worst of the damage to the two metal seats.
  float x = coat.x * 4.09;
  vec2 st = vec2(x+.36*coat.z,p.y+.77*coat.z);
  vec3 wood = (texture2D(tFinishScan,st*vec2(.73,.166)).rgb-.5)*uFinishScan;
  vec3 flake = (texture2D(tFinishScan,st*vec2(1.75,.86)).rgb-.5)*uFinishScan;
  vec3 scale = (texture2D(tFinishScan,st*vec2(.25,.092)).rgb-.5)*uFinishScan;
  float neck = abs(p.x)<8.955 ? 51.52 : 48.88;
  float seat = min(abs(p.y-43.10),abs(p.y-neck+.55));
  // Chalk clouds and fading from sun + damp, across the grain. Dust
  // gathers under the lip, breaks into drips down the timber, and settles
  // just above the base. Keep the exposed core duller than old varnish.
  vec3 bloom = (texture2D(tFinishScan,mat2(.334,-.129,.089,.251)*st).rgb-.5)*uFinishScan;
  float contact = exp(-7.*seat);
  float streak = smoothstep(.01,.25,wood.g+.84*scale.g);
  float run = streak * (1.-smoothstep(neck-.44,neck,p.y)) * exp(-max(0.,neck-.53-p.y)*.35);
  float moisture = .7*bloom.r+.48*scale.r+.21*wood.r+.32*flake.r;
  float age = smoothstep(-.14,.15, moisture+.24*bloom.b+.074*run);
  float loss = smoothstep(.18,.32, flake.r+.54*bloom.r+.125*contact+.094*run);
  float checking = smoothstep(.18,.28, .49*scale.b+wood.b*.51-.34*flake.g);
  float grain = .66*wood.g+.3*flake.g+.38*scale.g;
  float rough = clamp(.244+.156*age+.119*run+.17*loss+.089*wood.b+.061*checking,.195,.56);
  vec3 tint = mix(vec3(.24,.010,.007),vec3(.285,.018,.012),age);
  tint *= exp2(grain*.50 - .19*run -.42*contact -.073*checking);
  tint = mix(tint,vec3(.094,.027,.009)*exp2(grain*1.82),loss*.73);

  vec3 N = normalize(normalIn);
  vec3 T = vec3(-N.z,0.,N.x);
  vec3 n = normalize(N + T*(wood.g*.062+scale.g*.115+flake.g*.045+bloom.g*.062)
                      + vec3(0.,.038*flake.r+.013*wood.b+.046*bloom.r,0.));
  float nv = clamp(dot(n,v),0.,1.);
  vec3 r = reflect(-v,n);
  vec3 beam = (uSectLiveSunE*sun + uSectLiveKeyE*key)*RECIPROCAL_PI;
  vec3 ambient = (sky + uGateBounce*indirect)*(.25*uSectLiveAmbient);
  // A fraction of the pigment's diffuse return is internally reflected
  // at the air interface, then scattered back out. This small geometric
  // series favours the surviving vermilion over the absorbed channels.
  vec3 pigment = tint/(1.-.56*tint);
  vec3 energy = pigment * (beam + ambient);
  vec3 visible = clamp(sun/max(.052,dot(N,uSectLiveSunDir)),.0,1.);
  // Weathered paint and an intact top coat share a normal, but
  // sanding dulls the reflected lobe long before the pigment is lost.
  // Integrate the finite solar disc and the broader patch of warm sky.
  float varnish = (1.-.84*loss) * (1.-.43*contact) * (1.-.28*age);
  float disc = sqrt(rough*rough+.012);
  vec3 spec = sectLiveGgx(n,v,uSectLiveSunDir,disc,vec3(.043)) * uSectLiveSunE*visible;
  if (uGateLacquer>.5) {
    vec3 across = clamp(key/max(.052,dot(N,uSectLiveKeyDir)),.0,1.);
    spec += sectLiveGgx(n,v,uSectLiveKeyDir,sqrt(rough*rough+.046),vec3(.043)) * uSectLiveKeyE*across;
  }
  float film = varnish * (.051+(.946-.70*rough)*pow(1.-nv,5.));
  vec3 reflection;
  if (uGateReflection >= 1.) {
    reflection = postReflection(r,p,N,coat,rough);
  } else {
    // As the probe streams, approximate the lower hem of the opening
    // with the warm paving and tuck the sky under the projecting roof.
    reflection = sectEnvSky(r,rough);
    vec2 ground = p.xz + r.xz*((p.y-40.)/max(.035,-r.y));
    float court = (1.-smoothstep(13.,19.,abs(ground.x))) * (1.-smoothstep(30.,40.,ground.y))
                  * smoothstep(6.,16.,ground.y) * (1.-smoothstep(-.29,-.015,r.y));
    reflection = mix(reflection, vec3(.71,.43,.24), court);
    reflection *= (.18+.82*smoothstep(.013,.143,sky.g));
    if(uGateReflection>0.) reflection = mix(reflection,postReflection(r,p,N,coat,rough),uGateReflection);
  }
  // The grade of the red pigment includes a saturation adjustment
  // towards its brightest channel. Mixing the probe in there tints
  // the reflected sky red, then clips it altogether in deep shade.
  // Transmit through the coating twice and grade only the substrate.
  energy *= (1.-film) * (1.-.043*varnish);
  energy += varnish*spec/(1.+1.73*spec.r);
  vec3 paint = sectLivePost(energy);
  // Approximate the slope of the neutral AgX response at the operating
  // point of each channel, rolling off the specular shoulder. The
  // measured reflection bypasses the pigment's saturation operation.
  vec3 incident = film * reflection * (uSectLiveGain*uSectLiveExposure);
  vec3 slope = mix(vec3(.96),vec3(.40),smoothstep(vec3(.064),vec3(.49),paint));
  vec3 coatLight = max(vec3(.0),1.-paint)*slope*incident;
  return paint + coatLight/(1.+slope*incident);
}
`;

export function addGatePosts(root: Object3D, highlight?: IUniform<number>) {
  if (typeof window !== "undefined" && /[?&](?:gateLight|gatePosts)=0\b/.test(window.location.search)) return;
  // The baked columns remain immediately below the skins. Blend from
  // those pixels as the actual live gate session fades up. The mirror's
  // live session has a different centre, even if the gate is still drawn.
  const mat = new MeshBasicMaterial({ name: "gate.lacquer", transparent: true });
  patchMaterial(mat, { lit:false, exposure:1, highlight:highlight ?? {value:0} });
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|gateLacquer";
  mat.onBeforeCompile = (shader,renderer) => {
    patch.call(mat,shader,renderer);
    Object.assign(shader.uniforms, SECT_LIVE, SECT_ENV, gatePostUniforms(), finishScan("joinery"));
    shader.vertexShader = varying + shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\n" + vertex);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", varying + SCAN_PARS + liveParsGlsl() + ENV_GLSL + finish + "\nvoid main() {")
      .replace("#include <color_fragment>", `
        float weight = uGatePosts*uGateTransport*uSectLiveMix *
          (1.-smoothstep(uSectLiveBlend.x,uSectLiveBlend.y,length(vSectWorld.xz-uSectLiveCentre.xz)));
        if (weight < .001) discard;
        diffuseColor.a *= weight;
        diffuseColor.rgb = lacquer(vSectWorld,vPostNormal,vCoat);
        #include <color_fragment>`);
  };
  const mesh = new Mesh(gatePostGeometry(), mat);
  mesh.name = "gate.lacquer";
  mesh.matrixAutoUpdate = false;
  root.add(mesh);
}

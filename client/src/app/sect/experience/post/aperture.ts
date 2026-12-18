/**
 * The sky shader already draws the sun, clouds, and the aureole in clear
 * air. SunShaftsEffect accounts for light scattered in the valley. This
 * is the veil in the lens. Meter just the part of the disc the camera
 * sees, before the display curve and the bloom.
 */
import { BlendFunction, Effect } from "postprocessing";
import { Color, Quaternion, Uniform, Vector2, Vector3, type Camera } from "three";

// The three vertices of the existing fullscreen triangle evaluate the
// same small integral. No client readback, second camera, or extra draw.
// Read the composer's own stable depth and incident light. The sky dome
// uses a soft solar limb from cos(theta) .99986 through .99996.
export const METER = /* glsl */ `
uniform highp sampler2D depthBuffer;
#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
uniform vec3 uSource;
uniform vec2 uTan;
uniform vec2 uShift;
uniform float uStrength;
uniform float uVeil;
varying float vAdmitted;
void mainSupport() {
  vAdmitted = 0.;
  if(uSource.z <= .08 || uStrength <= 0. || uVeil < .5) return;
  vec2 centre = .5 + .5*(uSource.xy / (uSource.z*uTan)-uShift);
  vec2 pad = .014 / (uSource.z*uSource.z*uTan);
  if(any(greaterThan(abs(centre-.5), .5+pad))) return;
  vec3 axis = normalize(vec3(uSource.z, 0., -uSource.x));
  vec3 second = cross(uSource,axis);
  float weight = 0.;
  float power = 0.;
  for (int j=-5; j<=5; ++j) for (int i=-5; i<=5; ++i) {
    vec2 off = vec2(float(i),float(j)) / 5.5;
    float r2 = dot(off,off);
    if(r2>=1.) continue;
    float w = 1.-smoothstep(.286,1.,r2);
    weight += w;
    vec3 p = uSource + .016735*(off.x*axis+off.y*second);
    vec2 site = .5 + .5*(p.xy/(p.z*uTan)-uShift);
    vec2 edge = min(site,1.-site);
    float mask = smoothstep(-.004,.007,min(edge.x,edge.y));
    float d = textureLod(depthBuffer,site,0.).r;
    float z = cameraNear/(1.-d*(1.-cameraNear/cameraFar));
    float light = dot(textureLod(inputBuffer,site,0.).rgb,vec3(.2126,.7152,.0722));
    // A passing cloud dims the source even where the sky is visible.
    // A lit near surface, including silk or gold leaf, is not the disc.
    power += w*mask*smoothstep(1300.,3400.,z)*smoothstep(.78,3.3,light);
  }
  vAdmitted = power / max(.01,weight);
}
`;

const HAZE = /* glsl */ `
uniform vec3 uSource;
uniform vec2 uTan;
uniform vec2 uShift;
uniform vec3 uColor;
uniform float uStrength;
uniform float uVeil;
varying float vAdmitted;
void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
  outputColor = inputColor;
  if(uStrength<=0.) return;
  vec3 ray = vec3((uv*2.-1.+uShift)*uTan,1.);
  float c = clamp(dot(normalize(ray),uSource),0.,1.);
  float core = pow(c,10.);
  float wide = c*c*c;
  float glow = .9*core+.35*wide;
  if (uVeil > .5) {
    // Diffuse glare from the bright sky and a tighter core that vanishes
    // behind a roof or a peak. Stray light has no silhouette at the edge
    // of the object which cuts off the sun.
    float disc = (.127*core+.245*pow(c,65.)+.035*wide)*vAdmitted;
    glow = .033*core+.022*wide+disc;
  }
  float l = dot(inputColor.rgb,vec3(.2126,.7152,.0722));
  outputColor.rgb += uColor*(uStrength*glow*(1.-min(l,1.)*.7));
  // A saturated solar image loses chroma before its halo. The display
  // shoulder normally preserves the hue of a lantern or a gilded edge.
  // On the sun it left an orange outline where the halo met the disc.
  if(uVeil > .5 && vAdmitted>.001 && c>.99953) {
    float z=-getViewZ(readDepth(uv))*length(ray);
    float source=smoothstep(.99953,.999895,c)*smoothstep(.62,1.04,l);
    source*=smoothstep(1300.,3400.,z)*smoothstep(.0,.20,vAdmitted);
    vec3 flux=outputColor.rgb;
    float peak=max(max(flux.r,flux.g),flux.b);
    outputColor.rgb=mix(flux,peak*vec3(1.,.991,.962),source);
  }
}
`;

export class SunHazeEffect extends Effect {
  readonly sun: Vector3;
  private readonly inv = new Quaternion();

  constructor(sunDir: Vector3, color: string, strength: number) {
    const mode = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("veil");
    super("SectSunHazeEffect", HAZE, {
      vertexShader: METER,
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([
        ["uSource", new Uniform(new Vector3())],
        ["uTan", new Uniform(new Vector2(1, 1))],
        ["uShift", new Uniform(new Vector2())],
        ["uColor", new Uniform(new Color(color))],
        ["uStrength", new Uniform(strength)],
        ["uVeil", new Uniform(mode === "0" ? 0 : 1)],
      ]),
    });
    this.sun = sunDir.clone().normalize();
  }

  /** Call before the main world's subpixel offset. Includes off-axis portrait framing. */
  updateFromCamera(camera: Camera, aspect: number) {
    const u = this.uniforms, e = camera.projectionMatrix.elements;
    const d = u.get("uSource")!.value as Vector3;
    d.copy(this.sun).applyQuaternion(this.inv.copy(camera.quaternion).invert());
    d.z = -d.z;
    (u.get("uTan")!.value as Vector2).set(e[0] ? 1/e[0] : aspect, e[5] ? 1/e[5] : 1);
    (u.get("uShift")!.value as Vector2).set(e[8],e[9]);
  }
}

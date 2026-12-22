import { MeshBasicMaterial } from "three";
import { cragShadows, CRAG_PARS } from "./crags";
import { finishScan } from "./finish-maps";
import { prepareBakedMaterial, SECT_LIVE, SECT_PULL, type DetailUniforms } from "./materials";

const common = /* glsl */ `
  centroid varying vec4 vBalustrade;
  centroid varying vec4 vBed;
  centroid varying vec4 vOpen;
  centroid varying float vPaving;
`;

const vertex = /* glsl */ `
  attribute vec2 stoneCut;
  attribute vec4 stoneAccess;
  attribute float stonePaving;
  vec3 accessAt(float b) {
    return vec3(mod(b,8.)/7.,floor(b/32.)/7.,mod(floor(b/8.),4.)/3.);
  }
  void dressStone() {
    float post = step(3.5,stoneCut.y);
    float s = clamp(.5+position.x*mix(.6024,6.41,post),0.,1.);
    float h = clamp((position.y-.16)/mix(.715,1.02,post),0.,1.);
    vec3 lower = mix(accessAt(stoneAccess.r),accessAt(stoneAccess.g),s);
    vec3 upper = mix(accessAt(stoneAccess.b),accessAt(stoneAccess.a),s);
    vec3 n = normal;
    float seed = .5;
    #ifdef USE_INSTANCING
      mat3 m = mat3(instanceMatrix);
      n = m*(normal/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
      seed = fract(dot(instanceMatrix[3].xz,vec2(1.1793,2.2397)));
    #endif
    vOpen = vec4(mix(lower,upper,h),seed);
    vBalustrade = vec4(position,stoneCut.y);
    vBed = vec4(normalize(n),stoneCut.x/255.);
    vPaving = mix(mod(stonePaving,16.),floor(stonePaving/16.),smoothstep(-.084,.084,position.z))/15.;
  }
`;

const finish = /* glsl */ `
  uniform float uStoneDay;
  #ifdef CARVED_RAIL
    uniform sampler2D tVein,tWeather,tPanel;
    uniform float uVein,uWeather,uPanel;
  #endif
  vec3 stoneLight(vec3 p) {
    vec3 dx = dFdx(p), dy = dFdy(p);
    vec3 f = cross(dx,dy);
    f *= inversesqrt(max(1.e-23,dot(f,f)));
    float pixel = max(.001,.5*(length(dx)+length(dy)));
    vec4 q = vBalustrade;
    float k = q.w;
    bool turning = (k>.5 && k<2.5) || k>4.5;
    vec3 n = mix(f,vBed.xyz,turning ? .65 : .0);
    n *= inversesqrt(max(.01,dot(n,n)));
    vec4 access = clamp(vOpen,0.,1.);
    vec3 stone = mix(vec3(.374,.37,.348),vec3(.49,.442,.359),access.w);
    float ao = clamp(vBed.w,.1,1.);
    float h = q.y;
    float end = max(0.,1.05-abs(q.x));
    float footing = 1.-smoothstep(.045,.169,h);
    float shade = 1.;
    if (k<1.5) shade -= .35*exp(-end*16.);
    if (k<.5) {
      // The sill stays exposed beside the board, with an occluded seam
      // where they bear on one another. The short vases darken its shelf.
      float socket = max(0.,abs(abs(q.x)-.352)-.065);
      shade *= 1.-.45*exp(-12.*socket-21.*abs(h-.51));
      shade *= 1.-.26*exp(-25.*abs(h-.129));
    }
    float sun = access.x;
    float grain = 0.;
    float grip = step(.5,k)*(1.-step(1.5,k));
    #ifdef CARVED_RAIL
      float near = 1.-smoothstep(.036,.16,pixel);
      vec2 uv = p.xz+vec2(.73,-.86)*p.y;
      vec3 vein = (texture2D(tVein,uv*.63).rgb-.5)*uVein;
      vec3 pores = (texture2D(tVein,uv*2.37).rgb-.5)*uVein;
      vec2 runoff = vec2(.77*p.x-.69*p.z,.11*p.y);
      vec2 rain = (texture2D(tWeather,runoff*.56).ba-.5)*uWeather;
      grain = (1.96*vein.x+1.5*pores.x+.43*rain.y)*(1.-.44*grip);
      // Sediment gathers under the shoulders and by the post sockets.
      // A small setback prevents a stripe the full height of the post.
      float skirt = 1.-smoothstep(.031,.28,h+.42*rain.x+.35*vein.x);
      float wet = .28*skirt + .16*footing;
      if (k<.5) {
        float track = abs(abs(q.x)-.352+.081*rain.y);
        wet += .34*exp(-11.*abs(end-.043+.09*rain.y));
        wet += .19*exp(-14.*track)*smoothstep(.13,.43,h);
      }
      float streak = smoothstep(.015,.245,rain.x-.54*vein.x);
      wet += (.17+.42*skirt)*streak*(1.-smoothstep(.31,.84,h));
      stone *= mix(vec3(1.),vec3(.36,.43,.345),clamp(wet,0.,1.));
      vec3 cut = vec3(vein.g,vein.b,pores.g)*.63;
      vec2 panel = vec2(q.x/2.1+.5,(.472-h)/.326);
      vec2 gx = dFdx(panel), gy = dFdy(panel);
      float outline = min(min(end-.062,h-.161),.433-h);
      float aa = max(.002,pixel*.52);
      if (k<.5 && near>.0) {
        // The same four bas-reliefs as the stair parapets, in a shallow
        // field of their own. Filter from the intact face across the lip.
        float row = min(3.,floor(4.*access.w));
        vec2 chart = vec2(panel.x,(row+clamp(panel.y,.04,.96))*.25);
        vec3 art = textureGrad(tPanel,chart,gx*vec2(1.,.25),gy*vec2(1.,.25)).rgb-.5;
        float inset = smoothstep(-aa,.022+aa,outline);
        float field = uPanel*inset*near*(.72+.11*rain.y-.15*streak);
        float rim = 1.-smoothstep(0.,.015+aa,abs(outline));
        shade *= 1.-.24*rim*near*min(1.,.022/aa);
        shade *= 1.+field*(1.31*art.r-.048);
        cut += field*(cross(n,vec3(0.,1.,0.))*art.g+vec3(0.,art.b,0.))*1.45;
      }
      n += near*(cut-n*dot(cut,n));
      n *= inversesqrt(max(.01,dot(n,n)));
      sun = min(sun,1.-cragUmbra(p,f));
    #endif
    stone *= exp2(clamp(grain,-.94,.64))*(1.-.17*footing);
    vec3 key = vec3(-.8474,.45399,.27534);
    vec3 light = vec3(-.94397,.12187,.30671);
    vec3 sky = vec3(.269,.307,.36)*(.77+.42*n.y)*(.43+.57*access.y);
    vec3 direct = vec3(1.01,.613,.337)*sun*max(.0,dot(n,light));
    direct += vec3(.487,.359,.239)*access.z*max(.0,dot(n,key));
    // Each side has a separate estimate of the pale paving it sees.
    // The undersides of the grips see more than the horizontal tops.
    direct += vec3(.161,.143,.125)*vPaving*(1.-n.y)*(.89+.11*footing);
    // A broader, weaker sheen on the stone polished by hands.
    vec3 eye = normalize(cameraPosition-p);
    float glint = pow(max(.0,dot(reflect(-eye,n),light)),24.);
    float fresnel = pow(clamp(1.-dot(n,eye),.0,1.),4.);
    vec3 worn = (.23+.77*grip)*(.049*fresnel*sky+glint*.098*direct);
    vec3 lit = stone*(sky+uStoneDay*direct)+uStoneDay*worn;
    return sectGrade(max(vec3(0.),lit*ao*shade));
  }
`;

export function balustradeMaterial(detail?: DetailUniforms | null) {
  const mat = new MeshBasicMaterial({ name: "sect.balustrade" });
  prepareBakedMaterial(mat);
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (detail ? "|carved-rail" : "|stone-rail");
  mat.onBeforeCompile = (shader, renderer) => {
    patch.call(mat,shader,renderer);
    shader.uniforms.uStoneDay = SECT_PULL.uSectPullAmount;
    if (detail) {
      const stone = finishScan("stone"), panel = finishScan("causeway");
      Object.assign(shader.uniforms, cragShadows(SECT_LIVE), {
        tVein: stone.tFinishScan, uVein: stone.uFinishScan,
        tPanel: panel.tFinishScan, uPanel: panel.uFinishScan,
        tWeather: detail.tSectGroundNoise, uWeather: detail.uSectDetailOn,
      });
    }
    const shadow = detail ? "#define CARVED_RAIL\n#define CRAG_SHADOW\n" + CRAG_PARS : "";
    shader.vertexShader = common + vertex + shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n dressStone();");
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", common + shadow + finish + "\n void main() {")
      .replace("#include <opaque_fragment>", "outgoingLight=stoneLight(vSectWorld);\n#include <opaque_fragment>");
  };
  return mat;
}

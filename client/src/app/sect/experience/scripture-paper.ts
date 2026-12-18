import { DoubleSide, MeshBasicMaterial } from "three";
import { finishScan } from "./finish-maps";
import { ENV_GLSL, getNoiseTexture, patchMaterial, SECT_ENV, SECT_PULL } from "./materials";

const varying = /* glsl */ `
  varying vec4 vScroll;
  varying vec3 vRollNormal;
`;

const silk = /* glsl */ `
  uniform sampler2D tScrollInk;
  uniform float uScrollInk, uScrollDay;
  #ifdef SCRIPTURE_FIBRES
    uniform sampler2D tFinishScan;
    uniform float uFinishScan;
  #else
    uniform sampler2D tScrollNoise;
  #endif

  float scrollLine(float d, float radius, float pixel) {
    return 1.-smoothstep(radius-.5*pixel,radius+.5*pixel,d);
  }
  vec3 mountedScroll(vec3 base) {
    float day = uScrollDay;
    vec3 n = normalize(vRollNormal);
    float face = gl_FrontFacing ? 1.:-1.;
    n *= face;
    vec3 v = normalize(cameraPosition-vSectWorld);
    vec3 l = uSectEnvSunDir;
    vec3 key = vec3(-.8474,.45399,.27534);
    float incidence = max(.0,dot(n,l));
    float diffuse = max(.0,dot(n,key));
    float nv = max(.0,dot(n,v));
    float tag = vScroll.z;
    float metal = 1.-step(.25,abs(tag-2.));
    float jade = step(13.,tag);
    float page = step(4.,tag)-jade;
    vec2 q = vScroll.xy;
    vec2 fw = fwidth(q);
    float px = max(.001,min(.18,max(fw.x,fw.y)));
    // The weave travels with the original bent page, even as the
    // holder turns. Its reverse carries the same readable inscription.
    vec2 field = q * vec2(face,1.);
    vec2 tc = vec2(.5+field.x/3.168,.5-(field.y-.021)/1.188);
    vec3 text = texture2D(tScrollInk,clamp(tc,.001,.999)).rgb*uScrollInk;
    vec3 selector = 1.-step(vec3(.25),abs(vec3(5.,6.,7.)-tag));
    float ink = dot(text,selector);
    float grain = 0., silk = 0.;
    #ifdef SCRIPTURE_FIBRES
      vec3 a = uFinishScan*(texture2D(tFinishScan,q*vec2(.381,1.03)).rgb-.5);
      vec3 b = uFinishScan*(texture2D(tFinishScan,mat2(.89,1.762,-1.762,.89)*q).rgb-.5);
      grain = a.g+.41*b.r;
      silk = a.b+.63*b.b;
    #else
      grain = texture2D(tScrollNoise,q*vec2(.71,1.83)).r-.5;
      silk = grain*.58;
    #endif
    vec3 sky = mix(vec3(.176,.278,.476),vec3(.332,.427,.532),day)*(.78+.217*n.y);
    vec3 direct = day*(vec3(.61,.439,.219)*incidence+vec3(.691,.592,.487)*diffuse);
    vec3 warm = vec3(1.,.537,.158);
    vec3 result = vec3(.0);
    if (page>.5) {
      // Dyed silk sides and twin narrow borders outside the written
      // field. The cinnabar collector's seal stays in the lower margin.
      vec2 edge = vec2(1.662,.611)-abs(field);
      float d = min(edge.x,edge.y);
      float mount = 1.-smoothstep(-.5*px,.5*px,d);
      float gold = scrollLine(abs(d+.043),.012,px)+.67*scrollLine(abs(d-.01),.006,px);
      float corner = length(abs(field)-vec2(1.714,.658));
      gold = min(1.,gold+.73*scrollLine(abs(corner-.038),.01,px));
      vec2 mark = abs(field-vec2(-1.566,-.461));
      float seal = scrollLine(max(mark.x,mark.y),.075,px);
      float stamp = scrollLine(abs(max(mark.x,mark.y)-.051),.005,px);
      vec3 paper = face>0. ? vec3(.396,.279,.147):vec3(.215,.132,.067);
      float damp = smoothstep(.076,.27,silk+.36*grain);
      paper *= exp2(.94*grain-.236*damp);
      paper *= 1.-.52*(1.-smoothstep(.0,.257,d));
      vec3 brocade = mix(vec3(.028,.084,.069),vec3(.146,.076,.024),.33+.46*silk);
      paper = mix(paper,brocade,mount);
      paper = mix(paper,vec3(.415,.213,.064),gold);
      paper = mix(paper,vec3(.492,.043,.012),seal*(1.-.74*stamp));
      // Transmission lights the thinner fibre field, falling away at
      // the rollers and the fabric outside it. Ink on the sunlit face
      // absorbs light. Gold on the darker reverse stays luminous.
      float through = max(.0,-dot(n,l));
      vec3 lit = sky+direct+warm*(.21+.37*through*day+.21*(1.-day))*(1.-.78*mount);
      vec3 goldLeaf = warm*(.48+.36*through+.48*(1.-day))+vec3(.154,.109,.059);
      float gleam = pow(max(.0,dot(reflect(-v,n),l)),37.);
      goldLeaf += day*gleam*vec3(.376,.252,.098);
      vec3 c = paper*lit;
      c += gold*warm*(.046+.181*gleam);
      vec3 strokes = mix(goldLeaf,vec3(.028,.011,.003),step(.0,face)*day);
      // The mipmapped coverage survives on the fine hair strokes.
      // A thin downstroke covers only a fraction of a visitor pixel.
      float weight = mix(1.,1.79,smoothstep(.003,.024,px));
      result = mix(c,strokes,min(1.,ink*weight));
    } else {
      // Turned rosewood, bronze ferrules and translucent nephrite.
      float rough = .47-.179*metal-.216*jade+.094*silk;
      vec3 r = reflect(-v,n);
      float fresnel = .036+.47*pow(1.-clamp(nv,.0,1.),5.);
      float shine = pow(max(0.,dot(r,l)),49.+53.*metal);
      vec3 env = sectEnvSky(r,rough);
      vec3 glint = env*(fresnel+.29*metal)+vec3(1.,.779,.493)*shine*day*(.52+.62*metal);
      vec3 lacquer = base*exp2(1.16*grain)*(sky+direct);
      vec3 stone = mix(vec3(.034,.153,.126),vec3(.239,.626,.449),
        clamp(.47+2.31*silk+.76*grain,.0,1.));
      stone *= .35+.74*abs(dot(n,l))+.27*n.y;
      stone += vec3(.026,.174,.121)*(.68+.43*nv);
      result = (mix(lacquer,stone,jade)+glint)*vScroll.w;
    }
    return result;
  }
`;

export function paperMaterial(low: boolean) {
  const mat = new MeshBasicMaterial({name:"library.handscroll",vertexColors:true,side:DoubleSide});
  patchMaterial(mat,{lit:false,exposure:1});
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = ()=>key+(low ? "|handscrollLow":"|handscroll");
  mat.onBeforeCompile = (shader,renderer)=>{
    compile.call(mat,shader,renderer);
    const ink = finishScan("scriptureInk");
    Object.assign(shader.uniforms,SECT_ENV,{
      tScrollInk:ink.tFinishScan,uScrollInk:ink.uFinishScan,uScrollDay:SECT_PULL.uSectPullAmount,
    });
    if (low) shader.uniforms.tScrollNoise = {value:getNoiseTexture()};
    else Object.assign(shader.uniforms,finishScan("joinery"));
    shader.vertexShader = "attribute vec4 inlay;\n"+varying+shader.vertexShader
      .replace("#include <project_vertex>",`
        #include <project_vertex>
        vScroll = inlay;
        vRollNormal = normalize(mat3(modelMatrix)*normal);
      `);
    const pars = low ? "":"#define SCRIPTURE_FIBRES\n";
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",varying+pars+ENV_GLSL+silk+"\nvoid main() {")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=mountedScroll(vColor.rgb);");
  };
  return mat;
}

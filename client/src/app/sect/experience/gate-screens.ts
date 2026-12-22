import { InstancedMesh, type IUniform, Mesh, MeshBasicMaterial, type Object3D } from "three";
import { liveParsGlsl } from "@/lib/sect/live";
import { SCAN_PARS } from "@/lib/sect/surface-response";
import { finishScan } from "./finish-maps";
import { BAY_REFLECTION, SCREEN_FIT_PARS, SCREEN_FIT_VERTEX } from "./gate-fittings";
import { gateLandscapeGeometry, gateLandscapeStation } from "./gate-landscape";
import { GATE_BOUNCE_PARS, gateFittingUniforms } from "./gate-radiance";
import { gateScreenPairs } from "./gate-screen-geometry";
import { ENV_GLSL, liveReceiverUniforms, patchMaterial, SECT_ENV } from "./materials";
import { separateLattice } from "./ridge-sites";

const varying = /* glsl */ `
varying vec3 vScreenN;
varying vec4 vScreenFinish;
varying vec2 vScreenXY;
`;
const vertex = /* glsl */ `
  #ifdef USE_INSTANCING
    mat3 frame = mat3(instanceMatrix);
  #else
    mat3 frame = mat3(1.);
  #endif
  vec3 unit = normal / vec3(dot(frame[0],frame[0]),dot(frame[1],frame[1]),dot(frame[2],frame[2]));
  vScreenN = normalize(mat3(modelMatrix)*frame*unit);
  vScreenFinish = vec4(bay.xy/255.,bay.zw);
  #ifdef USE_INSTANCING
    vScreenXY = position.xy;
  #else
    vScreenXY = position.y < -1.32 ? vec2(0.) : position.xy*vec2(1.49/5.76,.66/1.05);
  #endif
`;

const paint = /* glsl */ `
vec3 carvedLeaf(vec3 base, vec3 p) {
  vec3 eye = normalize(cameraPosition-p);
  vec3 normalIn = normalize(vScreenN);
  vec3 n = normalIn;
  vec2 border = vec2(1.49,.66)-abs(vScreenXY);
  float frame = 1.-smoothstep(-.03,.18,min(border.x,border.y));
  float rough = vScreenFinish.x, metal = vScreenFinish.z;
  float ao = vScreenFinish.y * (1.-.32*frame);
  #ifdef SCREEN_DETAIL
    // Slow streaks follow the sash. Short diagonal peening weakens the
    // edge of the gold and exposes the dark red bole at isolated losses.
    vec2 uv = p.xy + vec2(.39,-.71)*p.z;
    vec3 pore = texture2D(tFinishScan,uv*vec2(.52,.219)).rgb-.5;
    vec3 tiny = texture2D(tFinishScan,mat2(1.5,.82,-.82,1.5)*uv).rgb-.5;
    float grain = uFinishScan*(pore.r+.55*tiny.r);
    float oldGold = metal*smoothstep(.31,.47,rough);
    float peel = uFinishScan*smoothstep(.103,.263,-grain+.29*tiny.b+.088*frame+.038*oldGold);
    n = normalize(normalIn + (.09+.206*metal)*uFinishScan*(tiny+.68*pore));
    base *= exp2((1.52+.98*metal)*grain+.74*uFinishScan*pore.g);
    rough = clamp(rough+.34*grain+.162*peel-.033*metal,.22,.72);
    base = mix(base,vec3(.145,.03,.009),metal*peel*.83);
    metal *= 1.-.77*peel;
  #endif

  float nv = clamp(dot(eye,n),.0,1.);
  vec3 reflected = reflect(-eye,n);
  vec3 specular = mix(vec3(.039),mix(base,sqrt(base),.42),metal);
  // The glancing edge of shell cools. A broad lobe keeps the
  // sun and moon legible when the main light falls behind the wood.
  float shell = vScreenFinish.w;
  base *= mix(vec3(1.),mix(vec3(.82,.99,1.12),vec3(.89,.76,1.16),1.-nv),shell);
  specular += shell*base*vec3(.061,.104,.132);
  vec3 film = mix(specular,vec3(1.-.65*rough),pow(1.-nv,5.));
  vec3 sky = vec3(.197,.246,.318)*(.68+.43*abs(n.z));
  vec3 c = base * (.29*metal+(1.-metal))*sky;
  vec3 field = mix(sectEnvSky(reflected,rough),sky,.39+.23*rough);
  c += field*film*(.36+.21*abs(reflected.z));
  #ifdef SCREEN_DETAIL
    float share = uSectLiveMix*uGateTransport *
       (1.-smoothstep(uSectLiveBlend.x,uSectLiveBlend.y,length(p.xz-uSectLiveCentre.xz)));
    if (share>.0) {
      vec3 light, sun, key, direct;
      float recess=1.;
      float opening=1.;
      if (vBoard.x>.5) {
        // Each tooth of the openwork looks out in a different direction.
        // Remove the baked cosine just for the specular lobe.
        light=vMemberAmbient.rgb*(.25*uSectLiveAmbient);
        direct=uSectLiveSunE*vMemberSun + uSectLiveKeyE*vMemberKey;
        sun=uSectLiveSunE*clamp(vMemberSun/max(.045,dot(normalIn,uSectLiveSunDir)),.0,1.);
        key=uSectLiveKeyE*clamp(vMemberKey/max(.045,dot(normalIn,uSectLiveKeyDir)),.0,1.);
        float skyVis=vMemberAmbient.w*(.25*uSectLiveAmbient);
        opening=smoothstep(.001,.14,skyVis);
        recess=.31+.69*smoothstep(.004,.154,skyVis+.13*dot(direct,vec3(.25,.6,.15)));
        // The wire follows individual scallops. Reproject the measured
        // light through the weathered normal only on the metal itself.
        vec3 plane = sun*max(.0,dot(n,uSectLiveSunDir))+key*max(.0,dot(n,uSectLiveKeyDir));
        direct=mix(direct,plane,.74*metal);
      } else {
        // Outside the fitted solve pull the incident field from the open
        // side of the screen. Keep the cast openings for sun and key.
        float front = sign(p.z-12.);
        vec3 bent = normalize(normalIn+vec3(.0,-.16,.32*front));
        light = gateDetailLight(sky,p+vec3(.0,.0,.46*front),bent) * (.25*uSectLiveAmbient);
        sun = uSectLiveSunE * sectLiveSunShadow(p,normalIn).x;
        key = uSectLiveKeyE * sectLiveShadow(p,normalIn).x;
        direct = sun * max(.0,dot(n,uSectLiveSunDir)) + key * max(.0,dot(n,uSectLiveKeyDir));
      }
      vec3 body = base * (light+direct*RECIPROCAL_PI) * (1.-.87*metal);
      vec3 flash = sun * sectLiveGgx(n,eye,uSectLiveSunDir,rough,specular)
                 + key * sectLiveGgx(n,eye,uSectLiveKeyDir,rough,specular);
      if (uGateReflection>.0) {
        field = mix(field,bayReflection(reflected,p,rough),uGateReflection);
      }
      vec3 local = body + flash*uSectLiveSpecular/(1.+.74*flash.r);
      vec3 coat = sectLivePost(local);
      // The court probe contains linear light, like the measured diffuse
      // field. A second pass through the contrast curve buries dim glints
      // in the raised inlay. Keep the same response as the fitted rail.
      if (uGateReflection>.0) {
        field *= uSectLiveGain*uSectLiveExposure;
        field /= 1.+.21*max(field.r,max(field.g,field.b));
      }
      vec3 glint = field*film*recess*(.74-.32*rough);
      #ifndef USE_INSTANCING
        // The picture and its wire backing share a clear varnish. Only
        // exposed patches carry a second, broad lobe from the open sky.
        glint += opening*(.048+.087*shell)*mix(sky,base,.32);
        // In the cinnabar inlay light travels twice through the red
        // coat before leaving the burnished metal underneath.
        float vermilion = (1.-metal)*smoothstep(.1,.32,base.r-2.7*base.g);
        glint = mix(glint*1.39,glint*vec3(1.46,.64,.48)
                + base*vec3(.082,.045,.02)*opening,vermilion);
      #endif
      coat += (1.-coat)*glint/(1.+.39*glint);
      c = mix(c,coat,share);
    }
  #endif
  return c*ao;
}
`;

function screenMaterial(low: boolean, highlight?: IUniform<number>) {
  const mat = new MeshBasicMaterial({ name:"gate.screen", vertexColors:true });
  patchMaterial(mat,{ lit:false,exposure:1,highlight:highlight ?? {value:0} });
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + (low ? "|screenLow" : "|screen");
  mat.onBeforeCompile = (shader,renderer) => {
    prev.call(mat,shader,renderer);
    Object.assign(shader.uniforms,SECT_ENV);
    if (!low) {
      Object.assign(shader.uniforms, liveReceiverUniforms(), gateFittingUniforms(), finishScan("joinery"));
      if (typeof window!=="undefined" && /[?&]screenLight=0\b/.test(window.location.search)) {
        shader.uniforms.uGateMembers={value:0};
      }
    }
    const detail = low ? "" : "\n#define SCREEN_DETAIL\n"+liveParsGlsl()+GATE_BOUNCE_PARS+BAY_REFLECTION+SCAN_PARS+SCREEN_FIT_PARS;
    shader.vertexShader = "attribute vec4 bay;\n"+varying+(low?"":SCREEN_FIT_VERTEX)+shader.vertexShader.replace(
      "#include <project_vertex>", "#include <project_vertex>\n"+vertex+(low?"":"\nfitScreen();"));
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",varying+ENV_GLSL+detail+paint+"\nvoid main() {")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb=carvedLeaf(vColor.rgb,vSectWorld);");
  };
  return mat;
}

export function installGateScreens(root: Object3D, low: boolean, picks?: Mesh[], highlight?: IUniform<number>) {
  if (!picks || (typeof window!=="undefined" && /[?&]fretwork=0\b/.test(window.location.search))) return;
  const plate = picks.find(m=>!Array.isArray(m.material) && m.material.name==="baked.gate_A0"
    && m.geometry.attributes.position?.count===154593);
  if (!plate || !separateLattice(plate,picks)) return;
  const material = screenMaterial(low,highlight);
  for(const {g,matrices,name} of gateScreenPairs(low)) {
    const mesh = new InstancedMesh(g,material,matrices.length);
    mesh.name = name;
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
    mesh.computeBoundingBox();
    g.addEventListener("dispose",()=>mesh.dispose());
    root.add(mesh);
  }
  if (typeof window!=="undefined" && /[?&]tableau=0\b/.test(window.location.search)) return;
  // One extra draw shares the screens' material and all lighting inputs.
  const panel = new Mesh(gateLandscapeGeometry(low),material);
  panel.name = "gate.landscape";
  panel.matrixAutoUpdate = false;
  panel.matrix.copy(gateLandscapeStation());
  root.add(panel);
}

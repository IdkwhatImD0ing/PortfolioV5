import { DoubleSide, Mesh, MeshBasicMaterial, type IUniform, type Object3D } from "three";
import { AGX_PUNCHY_GLSL } from "@/lib/sect/glsl";
import { WORKSHOP_FINISH } from "@/lib/sect/forge-workshop";
import { type Fit, prepareFit } from "./fit";
import { finishScan } from "./finish-maps";
import { patchMaterial } from "./materials";

export const KILN_CASTINGS = "/sect/fx/forge-kilns.glb.gz?v=c93aa475c890";

// Position alone supplies the geometric normal. Adjacent planes keep
// separate vertices where daylight access or the material changes.
const varying = /* glsl */ `
  varying vec3 vKilnWorld;
  varying vec4 vKiln;
  varying vec2 vBeam;
`;

const finish = /* glsl */ `
  uniform sampler2D tFinishScan;
  uniform float uFinishScan;
  uniform float uKilnTime;

  ${AGX_PUNCHY_GLSL}

  float brickSeed(vec2 q) {
    vec3 p = fract(q.xyx * vec3(.1031,.103,.11369));
    p += dot(p,p.yzx+19.19);
    return fract((p.x+p.y)*p.z);
  }

  ${WORKSHOP_FINISH}

  vec3 firing() {
    float id=floor(vKiln.x*255.+.5);
    float ao=vKiln.y, sky=vKiln.z, fire=vKiln.w*vKiln.w;
    vec3 p=vKilnWorld;
    vec3 g=cross(dFdx(p),dFdy(p));
    vec3 n=g*inversesqrt(max(1.e-18,dot(g,g)));
    vec3 v=normalize(cameraPosition-p);
    vec2 rel=p.xz-vec2(115.,-335.);
    mat2 turn=mat2(.5812382,.8137335,.8137335,-.5812382);
    vec3 q=vec3(turn*rel,p.y-95.);
    vec2 dir=turn*n.xz;
    vec3 atKiln = vec3(0.);
    if (id>12.5) {
      atKiln=shopFinish(int(id),p,q,n,v,dir,ao,sky,fire);
    } else {
      bool tower=q.y>32.;
      vec2 center=tower ? vec2(sign(q.x)*10.,39.) : vec2(7.5*floor(q.x/7.5+.5),24.92);
      vec2 offset=q.xy-center;
      vec2 stone=abs(dir.x)>abs(dir.y) ? vec2(offset.y,q.z) : vec2(offset.x,q.z);
      if (abs(n.y)>.73) stone=offset.xy;
      float h=tower ? q.z-25.75 : q.z-2.36;
      vec3 sun=vec3(-.94397,.12187,.30671);
      vec3 key=vec3(-.8474,.45399,.27534);
      float sunN=max(.0,dot(sun,n))*vBeam.x;
      float keyN=max(.0,dot(key,n))*vBeam.y;
      float wave=sin(uKilnTime*5.23+center.x+q.z*.7)+sin(uKilnTime*9.85+q.z*1.79+q.x*3.43);
      float glow=(.94+.074*wave);

      vec3 grain=(texture2D(tFinishScan,mat2(.83,.56,-.56,.83)*stone*.52).rgb-.5)*uFinishScan;
      vec3 grit=(texture2D(tFinishScan,stone*1.64).rgb-.5)*uFinishScan;
      vec3 leak=(texture2D(tFinishScan,stone*vec2(.92,.132)).rgb-.5)*uFinishScan;
      float noise=.7*grain.r+.76*grit.b+.4*leak.g;
      float run=smoothstep(.04,.24,leak.r-.61*grain.b+.07*grit.r);
      float soot=(.11+.09*run+.17*smoothstep(.1,.69,h));
      vec3 tint;
      if (id<.5) tint=vec3(.092,.079,.068);
      else if(id<1.5) tint=vec3(.159,.147,.136);
      else if(id<2.5) tint=vec3(.217,.065,.041);
      else if(id<3.5) tint=vec3(.248,.129,.051);
      else if(id<4.5) tint=vec3(.066,.062,.056);
      else if(id<5.5) tint=vec3(.473,.503,.521);
      else if(id<6.5) tint=vec3(.514,.244,.053);
      else if(id<7.5) tint=vec3(.315,.017,.013);
      else if(id<8.5) tint=vec3(.132,.049,.021);
      else if(id<9.5) tint=vec3(.018,.016,.014);
      else if(id<10.5) tint=vec3(.286,.217,.16);
      else tint=vec3(.061,.019,.015);
      bool brick=id>1.5 && id<2.5;
      bool bronze=id>2.5 && id<6.5;
      float rough=bronze ? (id>4.5 ? .21 : .356) : .784;
      float coverage=clamp(.32+.7*noise+.24*run+.4*(1.-ao),.0,1.);
      if(bronze && id<3.5) tint=mix(tint,vec3(.036,.117,.103),smoothstep(.39,.78,coverage));
      if(bronze) tint*=1.-.26*run;
      vec2 grid=brick ? vec2(.56,.224) : vec2(1.18,.55);
      vec2 course=(stone-vec2(.13,tower ? 3.5:1.5))/grid;
      vec2 fw=max(vec2(.002),fwidth(stone));
      if(id<.5 || brick || id>10.5) {
        course.x+=.47*floor(course.y);
        vec2 seed=floor(course);
        vec2 margin=(.5-abs(fract(course)-.5))*grid;
        float joint=min(margin.x,margin.y);
        float width=max(fw.x,fw.y);
        float keep=.068/(.064+width);
        float seam=1.-smoothstep(.004,.017+.41*width,joint-.009*noise);
        float mark=brickSeed(seed+center);
        float slope=(1.-smoothstep(.017,.061,joint))*(.5-fract(course.y));
        tint*=exp2((mark-.5)*.72+.4*slope*keep)*(1.-.77*seam*keep);
      }
      float streak=tower ? smoothstep(12.1,24.6,q.z) : smoothstep(2.1,3.72,q.z);
      tint*=exp2(1.18*noise)*(1.-.52*run*streak);
      if(!bronze) tint*=1.-soot*streak-.13*streak*streak;

      vec3 incoming=vec3(.203,.273,.357)*sky;
      incoming+=vec3(.061,.031,.018)*ao*(1.-n.y*.48);
      incoming+=vec3(1.,.52,.23)*2.39*sunN+vec3(1.,.72,.5)*.786*keyN;
      float heat=fire*glow;
      float flash=exp(-.65*dot(offset,offset))*exp(-.78*abs(h-.86));
      incoming+=vec3(1.,.217,.032)*(heat*11.+flash*glow*.31);
      float line=clamp(.161+ao*.99,.0,1.);
      vec3 painted=tint*incoming*line;
      if(bronze) {
        vec3 r=reflect(-v,n);
        float power=2./(rough*rough)-2.;
        float peak=vBeam.x*pow(max(.0,dot(r,sun)),power);
        peak+=.42*vBeam.y*pow(max(.0,dot(r,key)),power);
        float pole=pow(1.-clamp(dot(v,n),.0,1.),4.);
        vec3 f0=mix(tint,vec3(.96),pole);
        vec3 reflection=mix(vec3(.168,.076,.022),vec3(.434,.564,.627),smoothstep(.05,.24,r.y));
        painted=painted*.74+f0*(sky*reflection+peak*vec3(1.82,1.19,.63)+heat*vec3(6.,1.3,.026))*line;
      }
      float coal=smoothstep(-.17,.13,noise);
      vec3 hot=vec3(.0);
      if(id>10.5) {
        float bed=id>11.5 ? 1. : 1.-smoothstep(.037,1.76,h);
        float high=.126+.87*bed;
        hot=vec3(4.19,1.16,.183)*high*high*(.337+.76*coal)*glow;
      } else if(id>8.5 && id<9.5) {
        hot=vec3(1.87,.36,.012)*coal*coal*glow;
      }
      atKiln=sectAgxPunchy(2.2974*(painted+hot))+.29*hot;
    }
    return atKiln;
  }
`;

function firedMaterial(time: IUniform<number>) {
  const mat = new MeshBasicMaterial({ name:"sect.forge.kilns", side:DoubleSide, toneMapped:false });
  patchMaterial(mat,{lit:false,exposure:1});
  const patch=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+"|kilns";
  mat.onBeforeCompile=(shader,renderer)=>{
    patch.call(mat,shader,renderer);
    Object.assign(shader.uniforms,finishScan("stone"),{uKilnTime:time});
    shader.vertexShader=varying + "attribute vec4 _kiln;\nattribute vec4 _beam;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", `
        #include <project_vertex>
        vKilnWorld=(modelMatrix*vec4(transformed,1.)).xyz;
        vKiln=_kiln;
        vBeam=_beam.xy;
      `);
    shader.fragmentShader=shader.fragmentShader
      .replace("void main() {",varying+finish+"\nvoid main() {")
      .replace("#include <color_fragment>","#include <color_fragment>\ndiffuseColor.rgb=firing();");
  };
  return mat;
}

/** Prepare all edits first. An older pack, altered mesh or partial download
 * must leave every face of the shipping furnace in place. */
export function installKilns(root:Object3D, pack:Object3D, time:IUniform<number>) {
  const cast=pack.getObjectByName("kilns") as Mesh | undefined;
  if (!cast?.isMesh || !cast.geometry.getAttribute("_kiln") || !cast.geometry.getAttribute("_beam")) return false;
  const cuts=cast.userData.cuts as Fit[] | undefined;
  const additions: Mesh[]=[cast];
  if (!Array.isArray(cuts)) return false;
  if (cuts.length===14) {
    for(const name of ["shopWest","shopEast"]) {
      const shop=pack.getObjectByName(name) as Mesh | undefined;
      if(!shop?.isMesh || !shop.geometry.getAttribute("_kiln") || !shop.geometry.getAttribute("_beam")) return false;
      additions.push(shop);
    }
  } else if (cuts.length!==6) return false;
  const applyFit = prepareFit(root,cuts,name=>name.startsWith("forgebakedA0"));
  if (!applyFit) return false;
  const material=firedMaterial(time);
  for(const piece of additions) {
    if(!Array.isArray(piece.material)) piece.material.dispose();
    piece.material=material;
    piece.name="forge."+piece.name;
    piece.updateMatrix();
    piece.matrixAutoUpdate=false;
  }
  applyFit();
  root.add(...additions);
  return true;
}

/**
 * Formation's chant, runes and two of its braziers were in the next
 * chunk. Show the whole mechanism with its own terrace. When the terrace
 * leaves, give the original faces back to Abode and its distant proxy.
 * See scripts/dial-inlays.mjs for the areas and vertex provenance.
 */
import {
  Color, DoubleSide, Mesh, MeshBasicMaterial,
  type BufferGeometry, type Material, type Object3D,
} from "three";
import { prepareBakedMaterial } from "../materials";
import { currentSpan } from "../joinery-cuts";

export const INLAY_URL="/sect/fx/inlays.glb.gz?v=6f761fe85472";

export function inlaysAvailable(rev?: Record<string,string>) {
  return rev?.["abode.glb.gz"]==="0ccfc99cf150323e" &&
    rev["low/abode.glb.gz"]==="d2caee1e4e147d4c" &&
    rev["backdrop.glb.gz"]==="b9cf5644c6db8fb6" &&
    rev["formation.glb.gz"]==="a0934f203b4a5055" &&
    rev["low/formation.glb.gz"]==="46a4a320a077c606" &&
    !(typeof window!=="undefined" && new URLSearchParams(window.location.search).get("dialInk")==="0");
}

type Cut=readonly [number,number,...number[]];
const cuts:Record<string,Cut>={
  abodebakedA0c7:[28824,25277,3648,4944,6507,16693],
  abodebakedA0glowflame:[910,1158,0,1158],
  abodebakedA0glowformation_rune:[500,476,0,476],
  abodebakedA0glowmolten:[168,198,0,198],
  abodebakedA0glowrune_gold:[1444,864,0,864],
  abodebakedA0surfacemetalc0:[20352,20748,8737,20313],
  abodebakedvcsurfacemetalc0:[41834,33215,7928,17116],
  abodebakedvcsurfacemetalc1:[46878,29348,0,25260],
  proxyabodec3:[25307,26220,24178,24924,24926,24968,25964,26202],
  proxyabodeglow:[88,40,0,40],
};

/** Leave all triangles in each original draw. Put the owned ones at
 * its end once, before upload. Handover needs no buffer change. */
export function reserveInlays(root:Object3D,id:string) {
  if (id!=="abode" && id!=="global") return;
  const found=new Map<BufferGeometry,Cut>();
  root.traverse(o=>{
    const m=o as Mesh;
    if (!m.isMesh || !Object.hasOwn(cuts,m.name)) return;
    const source=cuts[m.name], g=m.geometry;
    if (g.attributes.position.count!==source[0] || !g.index || g.groups.length ||
        g.drawRange.start!==0 || g.drawRange.count<g.index.count) return;
    // The Abode footgate cuts two of the bronze draws first. Recover
    // each range in the remaining stream before moving any triangles.
    const cut:[number,number,...number[]]=[source[0],g.index.count/3];
    for (let i=2;i<source.length;i+=2) {
      const span=currentSpan(g,source[1]*3,source[i]*3,source[i+1]*3);
      if(!span) return;
      cut.push(span.first/3,span.last/3);
    }
    found.set(g,cut);
  });
  if (found.size!==(id==="abode"?8:2)) return;
  const cover=new Map<BufferGeometry,number>();
  for (const [g,cut] of found) {
    const ix=g.index!.array;
    let total=0;
    for(let i=2; i<cut.length; i+=2) total+=3*(cut[i+1]-cut[i]);
    cover.set(g,ix.length-total);
    if (total===ix.length) continue;
    const temp=ix.slice();
    let keep=0, owned=ix.length-total, start=0;
    for(let i=2;i<cut.length;i+=2) {
      const a=3*cut[i], b=3*cut[i+1];
      ix.set(temp.subarray(start,a),keep);
      keep+=a-start;
      ix.set(temp.subarray(a,b),owned);
      owned+=b-a;
      start=b;
    }
    ix.set(temp.subarray(start),keep);
  }
  let last=false;
  return (elsewhere:boolean)=>{
    if (elsewhere===last) return;
    for(const [g,limit] of cover) g.setDrawRange(0,elsewhere?limit:Infinity);
    last=elsewhere;
  };
}

const names=[
  "baked.formation_A0", "baked.formation_A0.glow.flame", "baked.formation_A0.glow.formation_rune",
  "baked.formation_A0.glow.molten", "baked.formation_A0.glow.rune_gold",
  "baked.formation_A0.surface.metal", "baked.vc.surface.metal", "baked.vc.surface.metal",
];
const glows:Record<number,[number, string?]>={
  1:[2,"#ffb060"], 2:[1.6], 3:[2,"#ff9a50"], 4:[1.6,"#ffd08a"],
};
const sizes=[11320,910,500,168,1444,11585,11357,40312];

export function installInlays(terrace:Object3D, supplement:Object3D):boolean {
  const group=new Map<number,Mesh>();
  supplement.traverse(o=>{
    const m=o as Mesh;
    const tag=/^dial-part-([0-7])$/.exec(m.name);
    if(!m.isMesh||Array.isArray(m.material)||!tag) return;
    const n=Number(tag[1]), attr=m.geometry.attributes;
    if (sizes[n]===attr.position.count && attr.color?.count===sizes[n] &&
        attr.color.itemSize===4 && m.geometry.index) group.set(n,m);
  });
  if (group.size!==8) return false;
  const discarded=new Set<Material>();
  for (const [n,m] of group) {
    discarded.add(m.material as Material);
    const mat=new MeshBasicMaterial({name:names[n],vertexColors:true,side:DoubleSide});
    m.geometry.deleteAttribute("_pad");
    mat.userData.baked=true;
    if(n>=5) mat.userData.sectSurface="metal";
    if(glows[n]) {
      const [amount,tint]=glows[n];
      if(tint) mat.color.lerp(new Color(tint),.75);
      mat.color.multiplyScalar(amount);
    }
    prepareBakedMaterial(mat);
    const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey;
    // Atlas colour records store sRGB. The last two pieces retain
    // their original linear vertex colours, including the chant.
    if (n<6) {
      mat.customProgramCacheKey=()=>key.call(mat)+"|inlay_srgb";
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer);
        shader.fragmentShader=shader.fragmentShader.replace(
          "#include <color_fragment>",
          "diffuseColor.rgb*=sRGBTransferEOTF(vec4(vColor.rgb,1.)).rgb;",
        );
      };
    }
    m.material=mat;
  }
  for(const old of discarded) old.dispose();
  terrace.add(supplement);
  return true;
}

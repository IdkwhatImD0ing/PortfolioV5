import { type Mesh, type Object3D, type ShaderMaterial } from "three";
import { distantAbode } from "./moonrise-gallery";
import { distantSummit } from "./moonrise-skyline";
import { distantFit } from "./moonrise-fit";
import { distantGarden } from "./reflect/distant-garden";
import { distantMesh, distantPaint } from "./moonrise-distant";

export interface HorizonOptions {
  proxies?: Map<string,Mesh[]>;
  rev?: Readonly<Record<string,string>>;
  sheetMaterial?: ShaderMaterial;
}

/** The first glimpse of the two buildings is from the formation. Their
 * original reduced meshes lost the columns, the deck and most of the
 * crescent. Replace the corresponding islands in their own visibility
 * groups so the loaded areas and the horizon never draw together. */
export function* distantSanctuary(root: Object3D, low: boolean, opts: HorizonOptions) {
  const { proxies, rev } = opts;
  if (!proxies || rev?.["backdrop.glb.gz"]!=="b9cf5644c6db8fb6") return;
  const apply: (()=>void)[] = [];
  const paint = distantPaint();
  for (const area of ["summit","abode"] as const) {
    const group = proxies.get(area);
    const verified = area==="abode" ? rev["abode.glb.gz"]==="0ccfc99cf150323e":
      rev["summit.glb.gz"]==="d962166b1073acd5";
    if (!group || !verified) continue;
    const cut = yield* distantFit(group,area);
    if (!cut) continue;
    const geometry = area==="summit" ? yield* distantSummit(low):yield* distantAbode(low);
    yield;
    const model = yield* distantMesh(geometry,paint,area);
    apply.push(()=>{
      cut();
      root.add(model);
      group.push(model);
    });
  }
  const garden = yield* distantGarden(root,proxies,low,opts.sheetMaterial);
  if (garden) apply.push(garden);
  if (!apply.length) return;
  return ()=>{ for (const change of apply) change(); };
}
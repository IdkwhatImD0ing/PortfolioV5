import type { Mesh, MeshBasicMaterial, Object3D } from "three";
import { glslFloat as f } from "@/lib/sect/glsl";
import { getNoiseTexture } from "./materials";

export type Outcrop = [x: number, z: number, yaw: number, length: number, height: number, bush: number, bloom?: boolean];

/** The contact term comes from the same tilted footprints as the stones.
 * Restrict each fragment to the beds in its part of the lawn. Include a
 * bed on both sides of a boundary wherever the penumbra crosses it. */
function contacts(beds: readonly Outcrop[]) {
  const zones = (east: boolean, start: number, end: number) => beds.flatMap(([x,z,yaw,r,h]) => {
    const a = r*1.36+.43, b = r*.77+.44;
    const cx = x+.29*h, cz = z-.12*h;
    if ((x>0)!==east || cz+1.5*a<start || cz-1.5*a>end) return [];
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const m = [c/a,-s/b,s/a,c/b].map(f).join(",");
    return `q = mat2(${m}) * (p-vec2(${f(cx)},${f(cz)})); d = min(d,dot(q,q));`;
  }).join("\n");
  const half = (east: boolean) => `
    if (p.y < -15.) { ${zones(east,-60,-15)} }
    else if (p.y < 7.) { ${zones(east,-15,7)} }
    else { ${zones(east,7,60)} }`;
  return /* glsl */ `
float rockFoot(vec2 p) {
  float d = 2.24;
  vec2 q;
  if (p.x > 0.) { ${half(true)} }
  else { ${half(false)} }
  return 1.-smoothstep(.22,2.24,d);
}
`;
}

// Low has neither grass instances nor the terrain detail atlas. Borrow the
// garden's mipmapped, single channel noise for a warm, broken moss layer.
const moss = /* glsl */ `
uniform sampler2D tMeadow;
vec3 meadowMoss(vec3 col, vec3 p) {
  vec2 dx=dFdx(p.xz), dy=dFdy(p.xz);
  float d=distance(p,cameraPosition);
  if (abs(p.y-39.6)>.55 || d>190.) return col;
  // Let the wider clumps displace the two finer fields. At a shallow
  // angle a straight, repeated high octave looks like a row of dots.
  const mat2 m1 = mat2(.216,-.131,.124,.317);
  const mat2 m2 = mat2(.83,.54,-.71,.82);
  float grass = textureGrad(tMeadow,p.xz*.073,.073*dx,.073*dy).r;
  float fern = textureGrad(tMeadow,m1*p.xz+vec2(.61,-.52)*grass,m1*dx,m1*dy).r;
  float seed = textureGrad(tMeadow,m2*p.xz+vec2(fern,grass)*1.31,1.3*m2*dx,1.3*m2*dy).r;
  float turf = .56*grass + .44*fern;
  float soil = smoothstep(.55,.78,turf+.13*(seed-.5));
  float l = dot(col,vec3(.2126,.7152,.0722));
  vec3 tint = mix(col, vec3(1.41,1.08,.63)*l, soil);
  float fleck = .97+.59*(grass-.5)+.78*(fern-.5)+.91*(seed-.5);
  return mix(col,tint*clamp(fleck,.41,1.69),1.-smoothstep(108.,190.,d));
}
`;

/** Only the two matching gate meshes use this ground material. Preserve
 * the original grade, weather, live switches, fog and cache key. */
export function seatOutcrops(root: Object3D, low: boolean, beds: readonly Outcrop[]) {
  const ground = new Set<MeshBasicMaterial>();
  root.traverse(node => {
    const mat = (node as Mesh).material as MeshBasicMaterial | undefined;
    if (mat?.name === "baked.gate_A1.detail.ground" && mat.userData.detail === "ground") ground.add(mat);
  });
  if (!ground.size) return;
  const source = (low ? moss : "") + contacts(beds);
  for (const mat of ground) {
    const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey;
    mat.customProgramCacheKey = () => key.call(mat) + (low ? "|gate-moss" : "|gate-foot");
    mat.onBeforeCompile = (shader,renderer) => {
      patch.call(mat,shader,renderer);
      if (low) shader.uniforms.tMeadow = { value:getNoiseTexture() };
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {",source+"\nvoid main() {")
        .replace("#include <opaque_fragment>",`
          ${low ? "outgoingLight = meadowMoss(outgoingLight,vSectWorld);" : ""}
          if (abs(vSectWorld.y-39.6)<.55) {
            float seat = rockFoot(vSectWorld.xz);
            outgoingLight *= 1.-seat*${low ? "vec3(.68,.62,.53)" : "vec3(.49,.45,.37)"};
          }
          #include <opaque_fragment>`);
    };
  }
}

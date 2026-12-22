import { DataTexture, LinearFilter, LinearMipmapLinearFilter, type Material, Mesh, type Object3D, RedFormat } from "three";
import { gateProbeGlsl } from "@/lib/sect/gate-probe";
import { SCAN_PARS } from "@/lib/sect/surface-response";
import { finishScan } from "./finish-maps";
import { gatePostUniforms } from "./gate-radiance";

// props.plaque, tilted 8° toward the arrival path. The original KaiTi
// contours are inlaid 12 mm into the backing, with a 56 mm raised face.
// Rasterise just those 982 front triangles once to let the gilding shade
// the lacquer at the actual edges of the lettering. No font substitution.
const width = 768, height = 192, density = 160;
const tilt = 8 * Math.PI / 180;
const c = Math.cos(tilt), s = Math.sin(tilt);
const cy = 57.52, cz = 12.5896;

function brushMask(mesh: Mesh) {
  const g = mesh.geometry, ix = g.index?.array, p = g.attributes.position;
  if (!ix || p?.count !== 64034 || !("isInterleavedBufferAttribute" in p) ||
      p.offset || p.data.stride !== 4 || !p.normalized || !(p.array instanceof Int16Array)) return;
  // The ridge cut leaves the letters intact, at a new index offset.
  const first = ix.length === 79206 ? 43632 : ix.length === 210198 ? 167436 : -1;
  if (first < 0) return;
  mesh.updateWorldMatrix(true, false);
  const m = mesh.matrixWorld.elements, scale = 17.546625;
  const frame = [scale,0,0,0, 0,scale,0,0, 0,0,scale,0, 0,52.58515,12,1];
  if (frame.some((v,i)=>Math.abs(v-m[i])>.001)) return;
  const pixels = new Uint8Array(width*height), xy = new Float32Array(6);
  let hash = 0x811c9dc5;
  for (let i = first; i < first+2946; i += 3) {
    for (let j = 0; j < 3; j++) {
      const q = ix[i+j];
      if (q < 51360 || q > 52353) return;
      hash = Math.imul(hash^q,0x1000193);
      for (let k = 0; k < 3; k++) hash = Math.imul(hash^p.array[4*q+k],0x1000193);
      const y = m[5]*p.getY(q)+m[13]-cy, z = m[10]*p.getZ(q)+m[14]-cz;
      xy[2*j] = m[0]*p.getX(q)*density+width*.5-.5;
      xy[2*j+1] = (c*y+s*z)*density+height*.5-.5;
    }
    const ax = xy[0], ay = xy[1], bx = xy[2], by = xy[3], dx = xy[4], dy = xy[5];
    // Half-open scanlines. At least one end of each selected edge
    // is above the scanline, and the other is on or below it.
    const top = Math.max(ay,by,dy);
    for (let y = Math.ceil(Math.min(ay,by,dy)); y < top; y++) {
      const a = (ay>y)!==(by>y) ? ax+(bx-ax)*(y-ay)/(by-ay) : ax+(dx-ax)*(y-ay)/(dy-ay);
      const b = (by>y)!==(dy>y) ? bx+(dx-bx)*(y-by)/(dy-by) : ax+(dx-ax)*(y-ay)/(dy-ay);
      pixels.fill(255,y*width+Math.ceil(Math.min(a,b)),y*width+Math.ceil(Math.max(a,b)));
    }
  }
  if ((hash>>>0) !== 189566551) return;
  const tex = new DataTexture(pixels,width,height,RedFormat);
  tex.name = "gate.inscription";
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const tilted = /* glsl */ `
uniform sampler2D tGateBrush;
const vec3 strokeUp = vec3(.0,${c},${s});
const vec3 strokeFace = vec3(.0,-${s},${c});
vec3 plaqueSpace(vec3 p) {
  vec3 q = p - vec3(.0,${cy},${cz});
  return vec3(q.x,dot(q,strokeUp),dot(q,strokeFace));
}
float brush(vec2 p, float lod) {
  return textureLod(tGateBrush,.5+p/vec2(${width/density},${height/density}),lod).r;
}
`;

const boards = tilted + /* glsl */ `
#ifdef SECT_LIVE
// Project the raised letters all the way from the lip to the timber.
// A disc light cannot resolve the thickness of each slim side stroke
// in the gate's shared shadow map. The mask follows the actual casting.
float strokeShadow(vec2 p, vec3 lamp, float lod) {
  vec2 inset = vec2(lamp.x,dot(lamp,strokeUp)) * (.056/max(.16,dot(lamp,strokeFace)));
  float cover = .0;
  for (int i=1; i<=6; ++i) {
    cover = max(cover,brush(p+inset*(float(i)/6.),lod));
  }
  return 1.-.88*cover;
}
vec3 plaqueTimber(vec3 old, vec3 world, vec2 p, float lod) {
  float activeLight = uGateTransport*uSectLiveMix*(1.-smoothstep(uSectLiveBlend.x,
    uSectLiveBlend.y,length(world.xz-uSectLiveCentre.xz)));
  if (activeLight<=.0) return old;
  // Several UV islands meet diagonally between 月 and 神. Across
  // that seam use the continuous field on the open side of the frame.
  // The z=12.5 m slice lies inside the board, the next is at 13 m.
  vec2 size = vec2(textureSize(tGateTransport,0));
  vec2 st = (world.xy-vec2(-15.75,44.25))*2.+.5;
  st.y += size.y-192.+4.*32.;
  vec3 ambient = gateField(st,1./size,strokeFace)*(.25*uSectLiveAmbient);
  float sun = sectLiveSunShadow(world,strokeFace).x*max(.0,dot(strokeFace,uSectLiveSunDir));
  float key = sectLiveShadow(world,strokeFace).x*max(.0,dot(strokeFace,uSectLiveKeyDir));
  sun *= strokeShadow(p,uSectLiveSunDir,lod);
  key *= strokeShadow(p,uSectLiveKeyDir,max(lod,2.25));
  vec3 direct = (uSectLiveSunE*sun + uSectLiveKeyE*key)*RECIPROCAL_PI;
  // Midpoint of the original indigo lacquer on gate_A0 in linear RGB.
  vec3 indigo = vec3(.0075,.0168,.0467);
  return mix(old,sectGrade(sectLivePost(indigo*(ambient+direct))),activeLight);
}
#endif
vec3 underBrush(vec3 old, vec3 world) {
  vec3 p = plaqueSpace(world);
  vec2 q = vec2(world.x,world.y-57.52);
  vec2 dx = dFdx(p.xy), dy = dFdy(p.xy);
  bool backing = abs(world.z-12.1853)<.001 && abs(q.x)<6.705 && abs(q.y)<1.322;
  bool board = abs(p.x)<2.896 && abs(p.y)<.618 && abs(p.z)<.006;
  if (!board && !backing) return old;
  vec2 uv = p.yx*vec2(.57,.17);
  vec2 du = dx.yx*vec2(.57,.17), dv = dy.yx*vec2(.57,.17);
  vec3 grain = (textureGrad(tFinishScan,uv,du,dv).rgb-.5)*uFinishScan;
  vec3 fine = (textureGrad(tFinishScan,uv*3.9,du*3.9,dv*3.9).rgb-.5)*uFinishScan;
  float timber = .98*grain.g + .46*fine.g + .44*grain.r;
  if (backing) {
    float rim = length(vec2(abs(q.x)-4.662,q.y))-1.;
    float seat = max(abs(q.x)-3.28,abs(q.y)-.99);
    float contact = exp(-14.*max(.0,min(seat,rim)));
    return old*exp2(timber*.91-.57*contact);
  }
  // A broad penumbra just above the gold, where the raised stroke
  // cuts off the court. A tighter one right against the foot of it.
  float lod = clamp(log2(max(.01,${density}.*max(length(dx),length(dy)))),1.4,4.);
  float broad = brush(p.xy+vec2(.013,-.024),max(3.12,lod));
  float nearEdge = brush(p.xy,max(1.83,lod));
  float rim = exp(-18.*max(.0,min(2.894-abs(p.x),.616-abs(p.y))));
  float visibility = (1.-.54*rim)*(1.-.71*nearEdge)*(1.-.58*broad);
  #ifdef SECT_LIVE
    old = plaqueTimber(old,world-p.z*strokeFace,p.xy,lod);
  #endif
  vec3 wood = old*exp2(timber);
  // Thin varnish catches the pale sky in the open parts of the field.
  wood += vec3(.0036,.0044,.0057)*clamp(.89+.92*grain.b+.36*fine.r,.39,1.26);
  return wood*visibility;
}
`;

// The two upper inside probes look out over the terrace at the height
// of the sign. Blend across the bay in world space, through the same
// depth correction and roughness levels used by the adjacent shafts.
const leaf = /* glsl */ `
uniform sampler2D tGateReflection;
uniform float uGateReflection;
uniform float uGateParallax;
${gateProbeGlsl()}
vec3 leafReflection(vec3 p, vec3 r, float rough) {
  vec3 d = p-vec3(-6.7041,58.0084,12.);
  vec3 a = glossProbe(r,d,rough,vec2(2.,9.));
  d.x -= 13.4082;
  vec3 b = glossProbe(r,d,rough,vec2(3.,9.));
  vec3 local = mix(a,b,smoothstep(-6.7041,6.7041,p.x));
  // The sign remains display-referred, while the gate probe stores
  // incident radiance. Fit the neutral departure view on luminance
  // before mixing gold with a display texel from the inscription.
  float y = max(dot(local,vec3(.2126,.7152,.0722)),.0001);
  float t = pow(y,1.22);
  return local * (t/(y*(t+.50)));
}
`;

// Follow the real rolled frame, pressed key-fret and string of pearls.
// Wear concentrates at the exposed crowns. Oxide gathers down inside
// the two recessed channels where the wet backing touches the metal.
const lettering = SCAN_PARS + tilted + leaf + /* glsl */ `
vec3 beatenGold(vec3 old, vec3 world) {
  vec3 p = plaqueSpace(world);
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec2 margin = vec2(3.281,1.003)-abs(p.xy);
  float edge = min(margin.x,margin.y);
  if (edge<-.002 || p.z<-.195 || p.z>.141) return old;
  vec3 face = cross(dx,dy);
  face *= inversesqrt(max(dot(face,face),1.e-24));
  float width = max(length(dx),length(dy));
  float fine = 1.-smoothstep(.009,.045,width);
  vec2 uv = p.xy+p.z*vec2(.64,-.31);
  vec2 du = vec2(dx.x,dot(dx,strokeUp))+dot(dx,strokeFace)*vec2(.64,-.31);
  vec2 dv = vec2(dy.x,dot(dy,strokeUp))+dot(dy,strokeFace)*vec2(.64,-.31);
  float field = (textureGrad(tFinishScan,.39*uv,.39*du,.39*dv).r-.5)*uFinishScan;
  float peen = (textureGrad(tFinishScan,1.47*uv,1.47*du,1.47*dv).r-.5)*uFinishScan;
  vec2 rake = vec2(.61,2.41);
  float brushwork = (textureGrad(tFinishScan,rake*uv,rake*du,rake*dv).r-.5)*uFinishScan;
  float crown = exp(-68.*min(abs(edge-.039),min(abs(edge-.24),abs(edge-.34))));
  float hollow = 1.-smoothstep(.009,.027,abs(edge-.302));
  float groove = max(hollow,exp(-103.*abs(edge-.069)));
  float polish = crown;
  float glyph = step(.422,edge);
  if (glyph>.5) {
    // On the face, recover a common tangent for the long thin triangles
    // and dome the leaf toward the middle of each brushstroke.
    float top = smoothstep(.052,.0557,p.z);
    float lod = clamp(log2(max(.01,${density}.*width)),1.76,3.6);
    vec2 d = vec2(.014,.0);
    vec2 slope = vec2(brush(p.xy+d.xy,lod)-brush(p.xy-d.xy,lod),
                      brush(p.xy+d.yx,lod)-brush(p.xy-d.yx,lod));
    vec3 a = vec3(slope.x,.0,.0)+slope.y*strokeUp;
    face = mix(face,strokeFace-(.069+.115*fine)*a,top);
    groove = 1.-smoothstep(.001,.035,p.z);
    polish = top*min(1.,length(slope));
  }
  float marks = .75*field + .76*peen + .41*brushwork;
  float worn = smoothstep(.103,.296,-marks+.093*groove-.07*polish);
  float crack = smoothstep(.17,.302,-peen-.49*brushwork-.26*field+.056*groove)*fine;
  float rough = clamp(.283+.176*worn+.09*groove-.068*polish+.254*field+.143*peen,.164,.53);
  vec3 n = face+vec3(.224*peen+.139*field,.144*brushwork-.27*field,.067*peen);
  n *= inversesqrt(max(dot(n,n),1.e-18));
  vec3 colour = old;
  if (uGateReflection>.0) {
    vec3 v = normalize(cameraPosition-world);
    vec3 env = leafReflection(world,reflect(-v,n),rough);
    float rim = pow(1.-clamp(dot(v,n),.0,1.),5.);
    vec3 gold = mix(vec3(.968,.615,.213),vec3(.947,.922,.817),rim);
    // Keep the contact of the relief and the dark sides of the strokes.
    float cover = smoothstep(.014,.168,old.g+.29*old.r);
    float body = (.18+.82*cover)*(1.-.31*groove);
    colour = mix(old,gold*env*body,uGateReflection*(.33+.25*glyph+.13*polish));
  }
  colour *= exp2((1.14*marks-.24*worn-.29*groove+.096*polish)*(.48+.52*fine));
  colour = mix(colour,colour*vec3(.475,.711,.658),worn*(.36+.23*groove));
  // The red ground shows through at isolated losses in the leaf.
  return mix(colour,old*vec3(.48,.239,.13),.77*crack);
}
`;

const discs = leaf + /* glsl */ `
vec3 medallion(vec3 old, vec3 world) {
  vec2 q = vec2(abs(world.x)-4.662,world.y-57.52);
  vec2 dx = dFdx(world.xy), dy = dFdy(world.xy);
  float radius = length(q);
  if (radius>1.006 || abs(world.z-12.31)>.16) return old;
  vec3 n = normalize(vCastNormal);
  float tag = vCastDetail.x;
  float lunar = 1.-step(.25,abs(tag-12.));
  float dark = 1.-step(.25,abs(tag-13.));
  float grain = (textureGrad(tFinishScan,world.xy*.82,dx*.82,dy*.82).r-.5)*uFinishScan;
  float wear = (textureGrad(tFinishScan,world.xy*2.4,dx*2.4,dy*2.4).r-.5)*uFinishScan;
  float contact = exp(-38.*abs(radius-.815));
  // Coordinates of the crescent's two arcs in the roundel casting.
  const float size = .76*1.003/1.06;
  vec2 a = q+vec2(.2*size,.0), b = q+vec2(.54*size,.0);
  float outer = .86*size-length(a);
  float inner = length(b)-.74*size;
  if (world.x>.0) {
    float tilt = (inner-outer)/max(.05,inner+outer);
    n.xy += a/max(.04,length(a))*.235*clamp(tilt,-1.,1.)*lunar;
    contact = max(contact,exp(-34.*abs(min(outer,inner))));
  } else {
    contact = max(contact,exp(-36.*abs(radius-.456)));
  }
  if (dark>.5) return old*(1.-.61*contact);
  n = normalize(n+vec3(.168*wear+.175*grain,.23*grain-.125*wear,.0));
  float rim = exp(-49.*abs(radius-.921));
  float loss = smoothstep(.082,.252,-grain-.62*wear-.041*rim);
  float rough = clamp(.24+.129*loss+.19*grain+.142*wear-.052*rim,.169,.51);
  vec3 colour = old;
  if (uGateReflection>.0) {
    vec3 ray = reflect(normalize(world-cameraPosition),n);
    vec3 env = leafReflection(world,ray,rough);
    vec3 tint = mix(vec3(.899,.511,.161),vec3(.847,.89,.97),lunar);
    float seen = smoothstep(.012,.262,old.r);
    colour = mix(old,env*tint*(.18+.82*seen),uGateReflection*uCastDay*(.445+.24*lunar));
  }
  return colour*exp2(.79*grain+.62*wear-.28*loss-.143*contact);
}
`;

const finishes = {
  board: [boards,"underBrush"],
  gold: [lettering,"beatenGold"],
  disc: [discs,"medallion"],
} as const;

function coat(mat: Material, part: keyof typeof finishes, brush: DataTexture) {
  const patch = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  const [source,call] = finishes[part];
  mat.customProgramCacheKey = ()=>key.call(mat)+"|gateInscription-"+part;
  mat.onBeforeCompile = (shader,renderer)=>{
    patch.call(mat,shader,renderer);
    if (part !== "disc") shader.uniforms.tGateBrush = { value: brush };
    if (part === "gold") Object.assign(shader.uniforms,finishScan("joinery"));
    if (part !== "board") {
      const { tGateReflection,uGateReflection,uGateParallax } = gatePostUniforms();
      Object.assign(shader.uniforms,{ tGateReflection,uGateReflection,uGateParallax });
    }
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",source+"\nvoid main() {")
      .replace("#include <opaque_fragment>",
        "outgoingLight = "+call+"(outgoingLight,vSectWorld);\n#include <opaque_fragment>");
  };
}

/** Detail tier only. Apply after the ridge islands have been removed.
 * The originals keep their live bindings, hotspot and picking geometry. */
export function lightGateInscription(root: Object3D) {
  if (typeof window !== "undefined" && /[?&]gateInscription=0\b/.test(window.location.search)) return false;
  let letters: Mesh | undefined, board: Material | undefined;
  root.traverse(o=>{
    if (!(o instanceof Mesh) || Array.isArray(o.material)) return;
    const count = o.geometry.attributes.position?.count;
    if (o.material.name === "baked.gate_A0.surface.metal" && count === 64034) letters = o;
    if (o.material.name === "baked.gate_A0" && count === 154593) board = o.material;
  });
  if (!letters || !board || Array.isArray(letters.material) || "gateBrush" in letters.material) return false;
  const brush = brushMask(letters);
  if (!brush) return false;
  // One owner for the shared texture in collectTextures/disposeObjects.
  Object.assign(letters.material,{ gateBrush:brush });
  coat(letters.material,"gold",brush);
  coat(board,"board",brush);
  const round = root.getObjectByName("gate.ridge.roundels");
  if (round instanceof Mesh && !Array.isArray(round.material) && round.material.name === "gate.imperial.glaze") {
    coat(round.material,"disc",brush);
  }
  return true;
}

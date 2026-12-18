import {
  BufferAttribute, BufferGeometry, Mesh, type MeshBasicMaterial, type Object3D, Sphere,
} from "three";
import book from "@/lib/sect/causeway-flights.json";
import { StairBuilder } from "@/lib/sect/causeway-stairs";
import { SECT_PULL } from "./materials";
import { banks, railReach, stairLamps } from "./moonrise-lights";

// Negative X - Z increases along the entire flight, including the
// S-bend. Look up the near lamp on each rail. Their finite extents
// leave a dark stretch of carved marble even at the tightest bends.
const light = /* glsl */ `
  uniform vec4 uClimbLamp[20];
  uniform float uClimbDay;

  vec3 climbLantern(vec4 source, vec3 p, vec3 n, vec3 reflection, vec3 c, float pixel) {
    vec3 d = p-source.xyz;
    float square = dot(d,d);
    vec3 result = c;
    if (square < ${(railReach*railReach).toFixed(6)}) {
      vec2 arm = vec2(cos(source.w),sin(source.w));
      vec2 local = vec2(dot(d.xz,arm),dot(d.xz,vec2(-arm.y,arm.x)));
      float across = abs(local.x), along = abs(local.y);
      float dist = sqrt(square+.0001);
      vec3 l = -d/dist;
      float direct = max(.0,dot(n,l));
      float facing = pow(max(.0,dot(reflection,l)),17.);
      // The light source is a square of silk, with opaque jade under
      // it. Focus the strongest pool on the few steps facing the silk.
      float reach = 1.-smoothstep(2.28,${railReach},dist);
      float hood = length(local)+.31*min(d.y,.0);
      float opening = smoothstep(.015,.56,hood);
      float shade = 1.-smoothstep(.276,.52,d.y);
      float panel = .24+.76*exp(-1.23*along*along);
      float glow = 10.9*reach*shade*panel*(.21+.79*opening)/(.83+square);
      // Preserve the existing sky visibility and relief in the
      // diffuse response. A broader highlight moves over worn stone.
      vec3 stone = clamp(3.*vColor.rgb,.063,.65);
      float relief = clamp(3.8*c.g/max(.063,stone.g),.21,1.49);
      vec3 diffuse = stone*(.55+.61*relief);
      vec3 copper = vec3(1.,.341,.069);
      vec3 spill = glow*(diffuse*(.218+1.04*direct)+.098*facing*opening);
      result += copper*spill/(1.+.91*spill.r);
      result += vec3(.055,.025,.009)*exp(-3.4*square);
      if (max(across,along)<.247 && abs(d.y)<.192) {
        // The engraved ring and two rails are a cutout surrounding
        // the bright paper. Filter the thin crossbars into the lamp.
        float u = min(across,along);
        float h = abs(d.y);
        float aa = max(.001,.48*pixel);
        float paper = smoothstep(.0-aa,.029+aa,min(.21-u,.194-h));
        float ring = abs(length(vec2(u,d.y))-.099);
        float rail = abs(.132-h);
        float filigree = 1.-smoothstep(.002-aa,.011+aa,min(ring,rail));
        float weave = mix(filigree,.13,smoothstep(.027,.116,pixel));
        float flame = exp(-48.*(u*u+.81*d.y*d.y));
        vec3 gold = mix(vec3(1.37,.386,.064),vec3(3.99,1.933,.594),flame);
        result = mix(vec3(.066,.032,.015),gold,paper*(1.-.79*weave));
      }
    }
    return result;
  }

  vec3 climbLight(vec3 c,vec3 p) {
    vec3 n = normalize(cross(dFdx(p),dFdy(p))+vec3(.0,1.e-9,.0));
    vec3 v = normalize(cameraPosition-p);
    float pixel = .5*(length(dFdx(p))+length(dFdy(p)));
    float climb = smoothstep(1369.,1374.,-p.z)*(1.-uClimbDay);
    vec3 result = c;
    if (climb>.001) {
      vec3 moon = normalize(vec3(1839.3,1708.2,-5940.5)-p);
      vec3 reflection = reflect(-v,n);
      float key = max(.0,dot(moon,n));
      float glint = pow(max(.0,dot(moon,reflection)),28.);
      vec3 silver = vec3(.238,.305,.444)+key*vec3(.223,.329,.494);
      vec3 base = c*silver+vec3(.045,.072,.101)*glint;
      #ifdef CLIMB_MOBILE
        // The low tier uses bare vertex colours in place of the
        // daylight rail finish, so compensate for its higher exposure.
        base *= .523+.153*n.y;
      #endif
      float s = -p.x-p.z;
      int a = int(clamp((s-${banks[0].start})/${banks[0].length},.0,9.));
      int b = int(clamp((s-${banks[1].start})/${banks[1].length},.0,9.));
      vec3 lit = climbLantern(uClimbLamp[a],p,n,reflection,base,pixel);
      lit = climbLantern(uClimbLamp[b+10],p,n,reflection,lit,pixel);
      result = mix(c,lit,climb);
    }
    return result;
  }
`;

function finishClimb(mat: MeshBasicMaterial, table: Float32Array, low: boolean) {
  const compile = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = ()=>key+"|climb";
  mat.onBeforeCompile = function(shader,renderer) {
    compile.call(this,shader,renderer);
    shader.uniforms.uClimbLamp = {value:table};
    shader.uniforms.uClimbDay = SECT_PULL.uSectPullAmount;
    const lightCode = (low ? "#define CLIMB_MOBILE\n":"")+light;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {",lightCode+"\nvoid main() {")
      .replace("#include <opaque_fragment>",`
          outgoingLight = climbLight(outgoingLight,vSectWorld);
          #include <opaque_fragment>`);
  };
}

// Low normally uses the original atlas treads. Give the upper 486 rows
// the same receiver as High, with its vertex colours and no texture reads.
function* upperStair() {
  const flight = book.sections.abode.stairs[1];
  const stone = new StairBuilder(Math.ceil(flight.rows.length*3/64)*35,false);
  yield* stone.flight(flight);
  const data = stone.finish();
  if (!data) return;
  const g = new BufferGeometry();
  g.setIndex(new BufferAttribute(data.index,1));
  g.setAttribute("position",new BufferAttribute(data.position,3));
  g.setAttribute("color",new BufferAttribute(data.color,3,true));
  g.computeBoundingBox();
  g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere());
  return g;
}

/** Only the streamed, measured Abode flight carries the rail lamps.
 * Leave the distant stand-in and the lower approach to the garden alone. */
export function* climbStairs(root: Object3D, low: boolean) {
  const mesh = root.getObjectByName("sect.bridge.abode") as Mesh<BufferGeometry,MeshBasicMaterial> | undefined;
  if (!mesh?.isMesh || !mesh.material.isMeshBasicMaterial) return;
  const lamps = stairLamps();
  if (lamps.length!==19) return;
  const table = new Float32Array(20*4);
  for (const {slot,x,y,z,nx,nz} of lamps) table.set([x,y,z,Math.atan2(nz,nx)],4*slot);
  const treads = low ? yield* upperStair():undefined;
  return ()=>{
    finishClimb(mesh.material,table,low);
    if (treads) {
      const slab = new Mesh(treads,mesh.material);
      slab.matrixAutoUpdate = false;
      slab.name = "sect.moonrise.stair";
      root.add(slab);
    }
  };
}
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Sphere, type Object3D } from "three";
import { cutBedsSliced, SHELF } from "@/lib/sect/causeway-beds";
import { CLEFT, SHRINE } from "@/lib/sect/causeway-spires";
import east from "@/lib/sect/causeway-cleft-light.json";
import { BASIN } from "@/lib/sect/causeway-basin";
import hollow from "@/lib/sect/causeway-basin-light.json";
import { RAVINES } from "@/lib/sect/causeway-ravines";
import { OUTER } from "@/lib/sect/causeway-outer";
import valley from "@/lib/sect/causeway-outer-light.json";
import { paveStones } from "@/lib/sect/causeway-paving";
import { STONES } from "@/lib/sect/causeway-stones";
import { GARDEN } from "@/lib/sect/causeway-garden";
import garden from "@/lib/sect/causeway-garden-light.json";
import ravines from "@/lib/sect/causeway-ravines-light.json";
import { DIVIDE } from "@/lib/sect/causeway-divide";
import { HEADWALL } from "@/lib/sect/causeway-headwall";
import geology from "@/lib/sect/causeway-rock-light.json";
import distant from "@/lib/sect/causeway-spire-light.json";
import crossing from "@/lib/sect/causeway-divide-light.json";
import ascent from "@/lib/sect/causeway-headwall-light.json";
import { backdropTrees, clingingPines } from "./causeway-canopy";
import { forgeCrossing } from "./causeway-chain";
import { templeApproach } from "./causeway-mission";
import { GATE_BEDS, gateSlopes } from "./gate-slopes";
import { surveyedBank } from "./gate-slopes-bank";
import { gateHeights, gateLight } from "./gate-slopes-light";
import { mirrorSkirt } from "./gate-slopes-mirror";
import { RIM, mirrorRim } from "./gate-slopes-rim";
import { rimHigh, rimLow } from "./gate-slopes-rim-light";
import { SADDLE, saddleBackdrop } from "./gate-slopes-saddle";
import { saddleLight } from "./gate-slopes-saddle-light";
import { MESA, mesaCut, seatLanding } from "./mission-mesa";
import { mesaBridge } from "./mission-mesa-bridge";
import { mesaGrain, mesaLight, mesaRoots } from "./mission-mesa-light";
import { retireScrollTree } from "./causeway-scroll";
import { distantCliffs, type CausewayBackdrop } from "./causeway-rims";
import { prepareBakedMaterial, type DetailUniforms } from "./materials";
import { sliceBudget, yieldToBrowser, type SliceOptions } from "./prepare";

const mountains = [...SHRINE,...DIVIDE];

/** The same scan as the nearby rocks, along the thinner, coherent layers
 * of the shrine ridge. Let weak beds cut across each sandstone finger.
 * Gradients follow the unwarped projections without seams at rock joins. */
function bedding(mat: MeshBasicMaterial) {
  const prior = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + "|bedding2";
  mat.onBeforeCompile = (shader, renderer) => {
    prior.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", /* glsl */ `
      #ifdef KARST_SCAN
        float ridgeX = dot(p.xz,vec2(.87,-.49));
        float datum = p.y + dot(p.xz,vec2(.053,-.019));
        vec2 band = vec2(ridgeX*.036, datum*-.135);
        vec2 chasm = vec2(dot(p.xz,vec2(.112,.049)),p.y*-.019);
        vec3 layer = textureGrad(tFinishScan,band+warp*.043,dFdx(band),dFdy(band)).rgb-.5;
        vec3 split = textureGrad(tFinishScan,chasm-warp*.027,dFdx(chasm),dFdy(chasm)).rgb-.5;
        float rift = smoothstep(.045,.18,-.69*split.x-.44*split.y+.12*(seep-.5));
        float weight = (1.-smoothstep(.45,1.36,pixel))*uScanMix*uFinishScan;
        float scrape = .56*layer.z + .43*split.y + 2.62*layer.x + 1.63*split.x;
        float ochre = smoothstep(-.07,.11,layer.x + .23*split.y + .12*(seep-.5));
        outgoingLight *= exp2(weight*clamp(scrape-.69*rift,-1.32,.77));
        outgoingLight *= 1.+weight*ochre*vec3(.24,.047,-.122);
        #ifdef USE_COLOR_ALPHA
        // The split flags were quarried from the same rock. On their
        // upper faces, dampening comes from the joint and the lichen
        // recedes under foot traffic. Project the grain across the top
        // instead of stretching the cliff's vertical seams over it.
        if (vColor.a < .92) {
          vec3 plane = textureGrad(tFinishScan,p.xz*.31+warp*.018,dx.xz*.31,dy.xz*.31).rgb-.5;
          vec3 fleck = textureGrad(tFinishScan,p.zx*1.47+warp*.031,dx.zx*1.47,dy.zx*1.47).rgb-.5;
          vec3 slate = vColor.rgb*mix(vec3(.119,.161,.213),vec3(1.),uKarstDay);
          float flecks = 2.63*plane.r + 1.97*fleck.r + .69*fleck.g + .88*plane.b;
          slate *= exp2(clamp(flecks,-1.19,1.22)*weight);
          bool paved = vColor.a < .5;
          float visible = paved ? .94 : .69*smoothstep(.38,.93,facet.y);
          outgoingLight = mix(outgoingLight,slate,visible);
        }
        #endif
      #endif
      #include <opaque_fragment>
    `);
  };
}

function preparedCliff(scenes: readonly Object3D[], id: string) {
  for (const root of scenes) {
    const rock = root.getObjectByName("bakedcraft" + id + "rock") ?? root.getObjectByName("baked.craft." + id + ".rock");
    if (rock instanceof Mesh) return { root, material: rock.material };
  }
}

/** A separate batch for the low ravine keeps it outside the frustum for
 * almost all the flight. Its single set of caps is identical on all tiers. */
function* dressedRock(
  beds: typeof SHRINE, light: string, low: boolean, shrine: boolean, upper: boolean, grain?: string,
) {
  const raw = yield* cutBedsSliced(beds, low, light.length);
  const shape = beds === RAVINES ? yield* paveStones(raw,STONES)
    : beds === GATE_BEDS ? yield* surveyedBank(raw,gateHeights)
    : beds === MESA ? seatLanding(raw,grain) : raw;
  const { position, index, color } = shape;
  const paving = "pavement" in shape ? Number(shape.pavement) : 0;
  const flags = raw.position.length / 3;
  if (light.length * 3 !== position.length) return;
  const radiance = new Uint8Array(light.length * 4);
  for (let i = 0; i < light.length; i++) {
    if ((i & 2047) === 0) yield;
    const k = light.charCodeAt(i);
    const sky = shrine ? .059 + (k >> 4) * .022 : .045 + (k >> 4) * .023;
    const sun = (k & 15) / 15 * (upper ? .78 : 1);
    radiance[i * 4] = Math.round(color[i * 3] * (sky + (shrine ? 1.48 : 1.26) * sun));
    radiance[i * 4 + 1] = Math.round(color[i * 3 + 1] * (1.09 * sky + (shrine ? .92 : .81) * sun));
    radiance[i * 4 + 2] = Math.round(color[i * 3 + 2] * ((shrine ? 1.15 : 1.19) * sky + .46 * sun));
    // Alpha is unused on this opaque material. Mark the edge of the
    // landing and the flags for horizontal projection within the batch.
    radiance[i * 4 + 3] = i < paving && i >= flags ? 80
      : beds === RAVINES && position[i * 3] < -96 && i < flags ? 191 : 255;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("color", new BufferAttribute(radiance, 4, true));
  g.setIndex(new BufferAttribute(index, 1));
  g.computeBoundingBox();
  // The bank occupies a diagonal under the flight. Its box includes two
  // empty corners, so measure a tighter sphere on this smaller batch.
  if (beds === GATE_BEDS) {
    // The bank is broad at the head, narrow below. The centre of the
    // measured enclosing sphere lies under the downhill end of the rock.
    g.boundingSphere = new Sphere();
    g.boundingSphere.center.set(0,-6,79);
    g.boundingSphere.radius = 58.5;
  } else if (beds === BASIN || beds === RAVINES || beds === OUTER) g.computeBoundingSphere();
  else g.boundingSphere = g.boundingBox!.getBoundingSphere(new Sphere());
  yield;
  return g;
}

function* rockyShore(
  scenes: readonly Object3D[], id: string, low: boolean, detail?: DetailUniforms | null,
  backdrop?: CausewayBackdrop,
) {
  if (id === "forge") return yield* forgeCrossing(scenes, low, backdrop?.rev, detail);
  if (id === "mission" && scenes[0]) {
    const walk = yield* templeApproach(scenes[0],backdrop?.rev?.["mission.glb.gz"],detail);
    mesaCut(scenes[0],id,backdrop?.rev)?.();
    return walk;
  }
  if (id === "scroll") {
    if (backdrop?.rev?.["scroll.glb.gz"]!==garden.revision) return;
    const cliff=preparedCliff(scenes,id);
    if (!cliff) return;
    const g=yield* dressedRock(GARDEN,atob(garden.light),true,false,false);
    if (!g) return;
    const stone=new Mesh(g,cliff.material);
    stone.name="sect.causeway.garden";
    stone.matrixAutoUpdate=false;
    cliff.root.add(stone);
    const hanging=cliff.root.getObjectByName("bakedcraftscroll")??cliff.root.getObjectByName("baked.craft.scroll");
    if (hanging instanceof Mesh) retireScrollTree(hanging);
    return stone;
  }
  // The inclined peak straddles three chunks. Draw it once with the backdrop
  // to avoid a silhouette change when either of those areas becomes visible.
  if (id !== "gate" && id !== "mirror" && id !== "global") return;
  const shrine = id === "global";
  const upper = id === "mirror";
  if (upper && backdrop?.rev?.["mirror.glb.gz"] !== ascent.ridge.mirror) return;
  const cliff = shrine ? null : preparedCliff(scenes,id);
  if (!shrine && !cliff) return;
  const root = cliff?.root ?? scenes[0];
  if (!root) return;
  const samples = shrine ? distant.shrine : upper ? ascent.ridge : geology.shelf;
  let beds = shrine ? mountains : upper ? HEADWALL : SHELF;
  let light = atob(low ? samples.low : samples.detail);
  if (shrine) light += atob(low ? crossing.shrine.low : crossing.shrine.detail);
  if (shrine && saddleBackdrop(backdrop?.rev)) {
    beds = [...beds,...SADDLE];
    light += atob(saddleLight);
  }
  if (upper && mirrorRim(backdrop?.rev)) {
    beds = [...beds,...RIM];
    light += atob(low ? rimLow : rimHigh);
  }
  const g = yield* dressedRock(beds, light, low, shrine, upper);
  if (!g) return;
  const foot = id === "gate" && gateSlopes(scenes)
    && (yield* dressedRock(GATE_BEDS,atob(gateLight),true,false,false));
  const basin = shrine && backdrop?.rev?.["arena.glb.gz"] === hollow.arena;
  const opposingBank = basin && (yield* dressedRock(BASIN, atob(hollow.light), true, true, false));
  const scarp = basin && ravines.arena === hollow.arena
    && (yield* dressedRock(RAVINES, atob(ravines.light), true, true, false));
  const fold = shrine && backdrop?.rev?.["backdrop.glb.gz"] === valley.revision
    && (yield* dressedRock(OUTER, atob(valley.light), true, true, true));
  const cleft = shrine && backdrop?.rev?.["gate.glb.gz"] === east.gate
    && backdrop?.rev?.["forge.glb.gz"] === east.forge
    && (yield* dressedRock(CLEFT, atob(east.light), true, true, false));
  const cut = shrine && mesaCut(root, "global", backdrop?.rev);
  const mesa = cut && (yield* dressedRock(MESA, atob(mesaLight), true, true, false, low ? mesaGrain : undefined));
  const atlas = shrine && backdropTrees(scenes);
  if (shrine && backdrop) yield* distantCliffs(root, backdrop, detail);
  const finishMirror = shrine && backdrop ? yield* mirrorSkirt(root,backdrop) : undefined;
  // Each root is nine bytes, so its base64 stream needs no padding.
  const grove = atlas && (yield* clingingPines(
    distant.shrine.roots + crossing.shrine.roots + (opposingBank ? hollow.roots : "")
    + (scarp ? ravines.roots : "") + (fold ? valley.roots : "") + (cleft ? east.roots : "")
    + (mesa ? mesaRoots : ""), low, atlas,
  ));
  const span = mesa && (yield* mesaBridge());

  // The near shelf shares its original cliff's split-rock and lichen scans.
  // The shrine needs the same sandstone program and night grade, with no
  // area-specific textures. Both enter the normal warm-up and disposal.
  const material = cliff?.material ?? new MeshBasicMaterial({ name: "baked.craft.shrine.rock", vertexColors: true });
  if (shrine) {
    material.userData.detail = "rock";
    material.userData.baked = true;
    prepareBakedMaterial(material, detail);
    if (detail) bedding(material);
  }
  const mesh = new Mesh(g, material);
  mesh.name = shrine ? "sect.causeway.shrine" : upper ? "sect.causeway.headwall" : "sect.causeway.shelf";
  mesh.matrixAutoUpdate = false;
  root.add(mesh);
  if (foot) {
    const bank = new Mesh(foot,material);
    bank.name = "sect.causeway.gateSlopes";
    bank.matrixAutoUpdate = false;
    root.add(bank);
  }
  if (opposingBank) {
    const bank = new Mesh(opposingBank, material);
    bank.name = "sect.causeway.basin";
    bank.matrixAutoUpdate = false;
    root.add(bank);
  }
  if (scarp) {
    const bank = new Mesh(scarp, material);
    bank.name = "sect.causeway.ravines";
    bank.matrixAutoUpdate = false;
    root.add(bank);
  }
  if (fold) {
    const bank = new Mesh(fold, material);
    bank.name = "sect.causeway.outer";
    bank.matrixAutoUpdate = false;
    root.add(bank);
  }
  if (cleft) {
    const bank = new Mesh(cleft, material);
    bank.name = "sect.causeway.cleft";
    bank.matrixAutoUpdate = false;
    root.add(bank);
  }
  if (mesa && cut) {
    const bank = new Mesh(mesa, material);
    bank.name = "sect.causeway.mesa";
    bank.matrixAutoUpdate = false;
    cut();
    root.add(bank);
    if (span) root.add(span);
  }
  finishMirror?.();
  if (grove) root.add(grove);
  return mesh;
}

export async function addCausewayRocksSliced(
  scenes: readonly Object3D[], id: string, low: boolean, detail?: DetailUniforms | null, slice: SliceOptions = {},
  backdrop?: CausewayBackdrop,
) {
  if (slice.signal?.aborted || !["global","gate","forge","mirror","scroll","mission"].includes(id)) return;
  const now = slice.now ?? (() => performance.now());
  const budget = sliceBudget(slice.budgetMs);
  const pause = slice.pause ?? yieldToBrowser;
  const steps = rockyShore(scenes, id, low, detail, backdrop);
  for (;;) {
    const deadline = now() + budget();
    do {
      const step = steps.next();
      if (step.done) return step.value;
    } while (now() < deadline);
    await pause();
    if (slice.signal?.aborted) return;
  }
}

/** What the old scene's machine check finds: WebGL 2, and the tier to start on. */
import { chooseTier, isAppleGpu } from "@/lib/sect/runtime";
import type { Probe } from "./scene-view";

export function probeWebGl(): Probe {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    // Without DecompressionStream (Safari before 16.4) the scene files cannot be unpacked: the page
    // view, rather than a 24 MB download that then fails.
    if (!gl || typeof DecompressionStream === "undefined") return { ok: false, tier: "low", coarse };
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    // Firefox and Safari answer RENDERER with the real GPU; Chrome still needs the extension.
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String((dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const nav = navigator as Navigator & { deviceMemory?: number };
    return {
      ok: true,
      coarse,
      appleGpu: isAppleGpu(renderer),
      tier: chooseTier({
        coarsePointer: coarse,
        deviceMemory: nav.deviceMemory,
        hardwareConcurrency: nav.hardwareConcurrency,
        maxTextureSize,
        renderer,
      }),
    };
  } catch {
    return { ok: false, tier: "low", coarse };
  }
}

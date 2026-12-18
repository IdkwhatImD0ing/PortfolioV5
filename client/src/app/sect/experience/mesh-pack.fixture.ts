import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";

// An LFS pointer still identifies the exact bytes of the compressed pack.
// Missing files and malformed packs should fail their tests, not skip them.
function pointerHash(path: string) {
  if (statSync(path).size > 1024) return undefined;
  const pointer = readFileSync(path, "utf8");
  return /^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\noid sha256:([a-f0-9]{64})\r?\nsize \d+\r?\n?$/.exec(pointer)?.[1];
}

export function isMeshPointer(pack: string) {
  return pointerHash("public/sect/" + pack + ".glb.gz") !== undefined;
}

export function meshPackHash(path: string) {
  return pointerHash(path) ?? createHash("sha256").update(readFileSync(path)).digest("hex");
}

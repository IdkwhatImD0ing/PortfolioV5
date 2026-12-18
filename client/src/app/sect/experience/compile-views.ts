import { Group, type Material, type Mesh, type Object3D } from "three";

/**
 * compileAsync submits the entire traversal synchronously. Several finished
 * downloads can reach it on the same frame as the camera comes to rest.
 * Let visible scenery warm in small groups while the original still draws.
 * A group visits the actual meshes without moving them between parents.
 * Keep every instancing, colour and skinning variant, including hidden ones.
 */
export function* compileGroups(root: Object3D, width = 5) {
  const parts = new Map<Material | Material[], Object3D[]>();
  root.traverse(o => {
    const m = (o as Mesh).material;
    if (!m) return;
    const rows = parts.get(m);
    if (rows) rows.push(o);
    else parts.set(m,[o]);
  });
  if (parts.size <= width) {
    if (parts.size) yield root;
    return;
  }
  const lights: Object3D[] = [];
  root.traverseVisible(o => { if ((o as Object3D & { isLight?: boolean }).isLight) lights.push(o); });
  const list = [...parts.values()];
  for (let i = 0; i < list.length; i += width) {
    const slice = list.slice(i, i + width);
    const view = new Group();
    view.traverse = visit => { for (const rows of slice) for (const o of rows) visit(o); };
    view.traverseVisible = visit => { for (const o of lights) visit(o); };
    yield view;
  }
}

type Submit = (root: Object3D) => Promise<unknown>;
const next = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

/** Submit and restore the render target within the same task. Only the
 * previous batch's links can delay this one. Abandoned sets stop here. */
export async function compileViews(
  roots: readonly Object3D[], covered: boolean, alive: () => boolean, submit: Submit, pause = next,
): Promise<void> {
  if (covered) {
    await Promise.all(roots.map(submit));
    return;
  }
  for (const root of roots) {
    for (const view of compileGroups(root)) {
      await pause();
      if (!alive()) return;
      await submit(view);
      if (!alive()) return;
    }
  }
}

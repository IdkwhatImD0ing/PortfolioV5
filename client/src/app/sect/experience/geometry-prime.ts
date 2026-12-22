import {
  Mesh, MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderTarget, type BufferGeometry,
  type InterleavedBufferAttribute, type Object3D, type WebGLRenderer,
} from "three";

// The loader can put many small meshes in the same interleaved buffer.
// Count that buffer only once, just as three's attribute cache will.
export function geometryBatches(roots: readonly Object3D[], limit = 4 * 1024 * 1024): BufferGeometry[][] {
  const seen = new Set<object>();
  const batches: BufferGeometry[][] = [];
  let bytes = 0;
  for (const root of roots) root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !mesh.geometry || seen.has(mesh.geometry)) return;
    const g = mesh.geometry;
    seen.add(g);
    let extra = 0;
    for (const a of [...Object.values(g.attributes), g.index]) {
      if (!a) continue;
      const buffer = (a as InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as InterleavedBufferAttribute).data : a;
      if (seen.has(buffer)) continue;
      seen.add(buffer);
      extra += buffer.array?.byteLength ?? 0;
    }
    if (extra === 0) return;
    if (!batches.length || bytes + extra > limit) {
      batches.push([]);
      bytes = 0;
    }
    batches[batches.length - 1].push(g);
    bytes += extra;
  });
  return batches;
}

/**
 * WebGLRenderer.compileAsync only prepares programs. The first render normally
 * uploads every vertex and index in the area together. Run that first binding
 * in small groups through the upload queue. A zero-count draw registers both
 * buffers with three (including their normal disposal and onUpload callbacks)
 * without rasterising any triangles. No other scene or its transforms change.
 */
export class GeometryPrimer {
  private readonly stage = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly material = new MeshBasicMaterial({ fog: false });
  private readonly target = new WebGLRenderTarget(1, 1, { depthBuffer: false });

  upload(gl: WebGLRenderer, batch: BufferGeometry[]): void {
    const target = gl.getRenderTarget();
    const face = gl.getActiveCubeFace();
    const mip = gl.getActiveMipmapLevel();
    const sort = gl.sortObjects;
    const ranges = batch.map(g => g.drawRange);
    try {
      // No culling or sorting. Both could trigger a bounding-sphere scan.
      gl.sortObjects = false;
      for (const g of batch) {
        const mesh = new Mesh(g, this.material);
        mesh.frustumCulled = false;
        this.stage.add(mesh);
        g.drawRange = { start: 0, count: 0 };
      }
      gl.setRenderTarget(this.target);
      gl.render(this.stage, this.camera);
    } finally {
      for (let i = 0; i < batch.length; i++) batch[i].drawRange = ranges[i];
      this.stage.clear();
      gl.sortObjects = sort;
      gl.setRenderTarget(target, face, mip);
    }
  }

  dispose(): void {
    this.material.dispose();
    this.target.dispose();
  }
}

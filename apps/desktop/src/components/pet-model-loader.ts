import { Group } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type PetModelSource = { url: string } | { json: string; buffers: readonly string[] };

/** PET packaging only: retain authored node names, hierarchy and transforms.
 * Large individual parts use glTF's standard external buffers, not sliced meshes.
 * URLs come from explicit new URL(...) dependencies so dev and production agree.
 */
export async function loadPetModelGroup(sources: readonly PetModelSource[]): Promise<Group> {
  const group = new Group();
  try {
    // Sequential loading bounds peak decode memory for the dense castings.
    for (const source of sources) {
      const loader = new GLTFLoader();
      if ("url" in source) {
        group.add((await loader.loadAsync(source.url)).scene);
      } else {
        const document = JSON.parse(source.json);
        if (document.buffers?.length !== source.buffers.length) throw new Error("PET buffer count mismatch");
        document.buffers = document.buffers.map((buffer: { byteLength: number }, i: number) => ({
          ...buffer, uri: source.buffers[i],
        }));
        group.add((await loader.parseAsync(JSON.stringify(document), "")).scene);
      }
    }
    group.updateMatrixWorld(true);
    return group;
  } catch (error) {
    // Failed partial groups must not leak when the scene cache retries a load.
    group.traverse(object => {
      const mesh = object as import("three").Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
    });
    throw error;
  }
}

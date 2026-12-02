import * as THREE from 'three';

const TEX_KEYS = ['map', 'emissiveMap', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap'] as const;

/** free GPU resources of a material and the textures it owns (a disposed texture is re-uploaded automatically if it is ever reused) */
export function disposeMaterial(m: THREE.Material) {
  for (const k of TEX_KEYS) {
    const t = (m as unknown as Record<string, THREE.Texture | null | undefined>)[k];
    if (t && t.isTexture) t.dispose();
  }
  m.dispose();
}

export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mt = m.material as THREE.Material | THREE.Material[] | undefined;
    if (mt) (Array.isArray(mt) ? mt : [mt]).forEach(disposeMaterial);
    const sp = o as THREE.Sprite;
    if (sp.isSprite && sp.material) disposeMaterial(sp.material);
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
  });
}

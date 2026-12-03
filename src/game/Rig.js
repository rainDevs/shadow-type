import * as THREE from 'three'
import { JOINTS } from './clips.js'
import { RIG_LAYOUT } from './rigLayout.js'

export class Rig {
  constructor(textures) {
    this.root = new THREE.Group()
    this.joints = {}
    this.meshes = {}
    JOINTS.forEach((j, i) => {
      const { pivot, size, anchor } = RIG_LAYOUT[j]
      const g = new THREE.Group()
      g.position.set(pivot[0], pivot[1], 0)
      const material = new THREE.MeshBasicMaterial({ map: textures[j], transparent: true, toneMapped: false })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), material)
      mesh.position.set((0.5 - anchor[0]) * size[0], (0.5 - anchor[1]) * size[1], 0)
      mesh.renderOrder = i
      g.add(mesh)
      this.joints[j] = g
      this.meshes[j] = mesh
    })
    // second pass: parents may come later in JOINTS order
    JOINTS.forEach((j) => (RIG_LAYOUT[j].parent ? this.joints[RIG_LAYOUT[j].parent] : this.root).add(this.joints[j]))
  }

  applyPose(pose) {
    for (const j of JOINTS) this.joints[j].rotation.z = pose[j]
    this.root.position.set(pose.bodyX, pose.bodyY, 0)
  }

  setFlash(v) {
    for (const j of JOINTS) this.meshes[j].material.color.setScalar(1 + 2 * v)
  }

  // Textures are shared between fighters and owned by the cache, so only geometry and materials go.
  dispose() {
    for (const j of JOINTS) {
      this.meshes[j].geometry.dispose()
      this.meshes[j].material.dispose()
    }
  }
}

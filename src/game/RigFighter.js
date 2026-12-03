import * as THREE from 'three'
import { JOINTS, CLIPS, sampleClip } from './clips.js'
import { partUrl } from './rigLayout.js'
import { Rig } from './Rig.js'

export const GROUND_Y = 87
const HIT_HEIGHT = 95
const FLASH_FADE_PER_S = 2.5
const cache = new Map()

export class RigFighter {
  constructor({ side, heroId, textures }) {
    this.side = side
    this.heroId = heroId
    this.rig = new Rig(textures)
    this.root = new THREE.Group()
    this.root.add(this.rig.root)
    this.root.scale.x = side === 'cpu' ? -1 : 1
    this.root.position.y = GROUND_Y
    this.flash = 0
    this.reset()
  }

  static loadTextures(heroId) {
    if (!cache.has(heroId)) {
      const loader = new THREE.TextureLoader()
      cache.set(heroId, Promise.all(JOINTS.map(async (j) => {
        const t = await loader.loadAsync(partUrl(heroId, j))
        t.colorSpace = THREE.SRGBColorSpace
        return [j, t]
      })).then(Object.fromEntries))
    }
    return cache.get(heroId)
  }

  play(clip, next = 'idle') {
    this.clip = clip
    this.next = next
    this.time = 0
  }

  playDash() { this.play('run', 'run') }
  playAttack(damage) { this.play(damage >= 10 ? 'attack1' : 'attack2') }
  playHit() { this.play('hurt') }
  playDefeat() { this.play('death', 'death') }
  playVictoryPose() { this.play('jumpAttack', 'win') }

  reset() {
    this.play('idle', 'idle')
    this.flash = 0
    this.rig.setFlash(0)
    this.rig.applyPose(sampleClip(CLIPS.idle, 0))
  }

  showFlash(strength) { this.flash = strength; this.rig.setFlash(strength) }
  hitPoint() { return { x: this.root.position.x, y: this.root.position.y + HIT_HEIGHT } }
  setBasePosition(x, y) { this.root.position.set(x, y, 0) }

  update(deltaMS, paused) {
    if (paused) return
    this.time += deltaMS
    const c = CLIPS[this.clip]
    if (!c.loop && this.time >= c.duration) {
      if (this.next === this.clip) this.time = c.duration // death holds its last frame
      else this.play(this.next, this.next)
    }
    this.rig.applyPose(sampleClip(CLIPS[this.clip], this.time))
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - (deltaMS / 1000) * FLASH_FADE_PER_S)
      this.rig.setFlash(this.flash)
    }
  }
}

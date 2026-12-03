// ArenaGame: three.js arena. React talks to it only through the public API
// (playerAttack/cpuAttack -> Promise, victory/defeat/win, reset, setPaused, destroy).
// This half is the renderer-free simulation; init/render/stage come with the renderer.
// World units are pixels, y-up.

import * as THREE from 'three'
import { RigFighter, GROUND_Y } from './RigFighter.js'
import { Fx } from './Fx.js'
import { attackTimeline } from './timeline.js'
import { heroGlow } from '../data/heroes.js'
import { isMobilePlatform } from '../utils/platform.js'

export const ARENA_WIDTH = 1280
export const ARENA_HEIGHT = 720
const PLAYER_HOME = { x: 300, y: GROUND_Y }
const CPU_HOME = { x: 980, y: GROUND_Y }
const TOUCH_GAP = 125
const KNOCKBACK = 26
// Camera distance at which the z=0 plane spans exactly 1280x720 with fov 30.
const CAMERA_D = 360 / Math.tan(THREE.MathUtils.degToRad(15))

// Pixel sparkles drifting down: hero light tones.
const SPARKLES = [0xf489f6, 0xfda216, 0x0feffb]
// Ember vents along the ground slab (same as the old Background.js).
const EMBER_VENTS = [300, 640, 980]
const EMBER_COLOR = 0xe59b6a

export class ArenaGame {
  constructor({ reducedMotion = false, playerHero = 'hero-1', cpuHero = 'hero-2' } = {}) {
    this.reducedMotion = reducedMotion
    this.playerHero = playerHero
    this.cpuHero = cpuHero
    this.renderer = null
    this.destroyed = false
    this.paused = false
    this.busy = false
    this.tweens = []
    this.runId = 0
    this.ambientTimer = 0
    this.sparkleTimer = 200
    this.sparkleColor = 0
    this.emberTimer = 0
    this.shootTimer = 2500
    this.winFx = null
    this.playerGlow = heroGlow(playerHero)
    this.cpuGlow = heroGlow(cpuHero)
    this.isMobile = isMobilePlatform()
    // Mobile: slower ember cadence to cut steady-state particle churn.
    this.emberInterval = this.isMobile ? 440 : 220
    this.ambientInterval = 350
    this.sparkleInterval = 550
  }

  buildScene({ playerTextures, cpuTextures }) {
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(30, ARENA_WIDTH / ARENA_HEIGHT, 1, 10000)
    this.cameraBase = new THREE.Vector3(ARENA_WIDTH / 2, ARENA_HEIGHT / 2, CAMERA_D)
    this.camera.position.copy(this.cameraBase)
    this.camera.lookAt(ARENA_WIDTH / 2, ARENA_HEIGHT / 2, 0)

    this.player = new RigFighter({ side: 'player', heroId: this.playerHero, textures: playerTextures })
    this.player.setBasePosition(PLAYER_HOME.x, PLAYER_HOME.y)
    this.cpu = new RigFighter({ side: 'cpu', heroId: this.cpuHero, textures: cpuTextures })
    this.cpu.setBasePosition(CPU_HOME.x, CPU_HOME.y)
    this.fx = new Fx({ maxParticles: this.isMobile ? 130 : 400 })
    this.scene.add(this.player.root, this.cpu.root, this.fx.root)
  }

  // --- main loop -------------------------------------------------------------
  step(deltaMS) {
    if (this.destroyed || this.paused || !this.player) return

    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i]
      tw.elapsed += deltaMS
      const k = Math.min(1, tw.elapsed / tw.duration)
      tw.update(k)
      if (k >= 1) {
        this.tweens.splice(i, 1)
        tw.resolve()
      }
    }

    this.player.update(deltaMS, false)
    this.cpu.update(deltaMS, false)

    // Shooting star every few seconds (skipped in reduced motion).
    this.shootTimer -= deltaMS
    if (this.shootTimer <= 0) {
      this.shootTimer = 4000 + Math.random() * 5000
      if (!this.reducedMotion) this.shootStar()
    }

    // Ambient motes in each hero's glow colour.
    this.ambientTimer -= deltaMS
    if (this.ambientTimer <= 0) {
      this.ambientTimer = this.ambientInterval
      const playerSide = Math.random() < 0.5
      this.fx.ambient(
        playerSide ? PLAYER_HOME.x : CPU_HOME.x,
        GROUND_Y + 60 + Math.random() * 160,
        playerSide ? this.playerGlow : this.cpuGlow,
      )
    }

    // Drifting sparkles in rotating hero light tones (skipped in reduced motion).
    this.sparkleTimer -= deltaMS
    if (this.sparkleTimer <= 0) {
      this.sparkleTimer = this.sparkleInterval
      if (!this.reducedMotion) {
        const color = SPARKLES[this.sparkleColor % SPARKLES.length]
        this.sparkleColor += 1
        this.fx.petal(Math.random() * ARENA_WIDTH, ARENA_HEIGHT + 12 + Math.random() * 120, color)
      }
    }

    // Warm grit rising from the ground slab.
    this.emberTimer -= deltaMS
    if (this.emberTimer <= 0) {
      this.emberTimer = this.emberInterval
      const vx = EMBER_VENTS[Math.floor(Math.random() * EMBER_VENTS.length)]
      this.fx.ambient(vx + (Math.random() - 0.5) * 50, GROUND_Y - 10, EMBER_COLOR)
    }

    // Winner celebration sparkles (set on victory/defeat, cleared on reset).
    if (this.winFx) {
      this.winFx.t -= deltaMS
      if (this.winFx.t <= 0) {
        this.winFx.t = 350
        const { fighter, color } = this.winFx
        this.fx.burst(
          fighter.root.position.x + (Math.random() - 0.5) * 90,
          fighter.root.position.y + 116 + (Math.random() - 0.5) * 60,
          { color, count: this.isMobile ? 4 : 8, speed: 170, size: 3, life: 0.7, gravity: -60 },
        )
      }
    }

    this.fx.update(deltaMS)
  }

  render() {
    if (!this.renderer) return
  }

  tween(duration, update) {
    if (this.destroyed) return Promise.resolve()
    return new Promise((resolve) => {
      this.tweens.push({ elapsed: 0, duration, update, resolve })
    })
  }

  wait(ms) {
    return this.tween(ms, () => {})
  }

  cancelTweens() {
    for (const tw of this.tweens.splice(0)) tw.resolve()
  }

  // --- effects ---------------------------------------------------------------
  // Shooting star: a short-lived particle trail streaking down-left.
  shootStar() {
    const sx = 250 + Math.random() * 850
    const sy = ARENA_HEIGHT - 40 - Math.random() * 160
    return this.tween(550, (k) => {
      this.fx.burst(sx - 0.92 * 240 * k, sy - 0.39 * 240 * k, {
        color: 0x0feffb, count: 1, speed: 0, size: 2.5, life: 0.25, gravity: 0,
      })
    })
  }

  // Offsets the camera (not the world) so the stage layers parallax.
  shake(strength = 10) {
    if (this.reducedMotion || strength <= 0 || this.destroyed || !this.camera) return Promise.resolve()
    return this.tween(350, (k) => {
      const decay = 1 - k
      this.camera.position.set(
        this.cameraBase.x + (Math.random() - 0.5) * 2 * strength * decay,
        this.cameraBase.y + (Math.random() - 0.5) * 2 * strength * decay,
        this.cameraBase.z,
      )
      if (k >= 1) this.camera.position.copy(this.cameraBase)
    })
  }

  impact(x, y, color, big = false) {
    if (this.destroyed || !this.fx) return
    // Mobile halves burst counts to stay under the particle cap.
    const main = big ? (this.isMobile ? 30 : 60) : this.isMobile ? 15 : 30
    const white = this.isMobile ? 5 : 10
    this.fx.burst(x, y, { color, count: main, speed: big ? 460 : 320, size: big ? 5 : 4 })
    this.fx.burst(x, y, { color: 0xffffff, count: white, speed: 200, size: 3, life: 0.4 })
  }

  // --- combat sequences ------------------------------------------------------
  // Attacker closes to touching distance, strikes (slash, impact, shake,
  // damage number), knocks the defender back, then both return home.
  async attack(attacker, defender, glow, dir, damage) {
    if (!this.player || this.destroyed || this.busy) return
    this.busy = true
    const run = this.runId
    const aborted = () => this.destroyed || this.runId !== run
    try {
      const t = attackTimeline(damage ?? 0, this.reducedMotion)
      const a = attacker.root.position
      const d = defender.root.position
      const fromX = a.x
      const touchX = d.x - dir * TOUCH_GAP
      attacker.playDash()
      await this.tween(t.dash, (k) => { a.x = fromX + (touchX - fromX) * k })
      if (aborted()) return
      attacker.playAttack(damage)
      const target = defender.hitPoint()
      const dx = d.x
      this.fx.slash(target.x, target.y, glow, t.heavy, dir, this.reducedMotion)
      this.impact(target.x, target.y, glow, false)
      this.shake(t.heavy ? 12 : 8)
      defender.playHit()
      defender.showFlash(t.heavy ? 1 : 0.7)
      this.fx.damageText(dx, target.y + 70, `-${damage}`, 0xffffff)
      // Hit-stop: frozen beat on impact so the strike registers.
      await this.wait(t.hitStop)
      if (aborted()) return
      await this.tween(t.knockback, (k) => { d.x = dx + dir * k * KNOCKBACK })
      if (aborted()) return
      await this.tween(t.recover, (k) => {
        d.x = dx + dir * KNOCKBACK * (1 - k)
        a.x = touchX + (fromX - touchX) * k
      })
      if (aborted()) return
      d.x = dx
      a.x = fromX
    } finally {
      // A reset may have started a new run; don't clear its busy flag.
      if (this.runId === run) this.busy = false
    }
  }

  playerAttack({ damage }) {
    return this.attack(this.player, this.cpu, this.playerGlow, 1, damage)
  }

  cpuAttack({ damage }) {
    return this.attack(this.cpu, this.player, this.cpuGlow, -1, damage)
  }

  finish(winner, loser, color) {
    if (this.destroyed || !this.player) return
    loser.playDefeat()
    winner.playVictoryPose()
    this.winFx = { fighter: winner, color, t: 0 }
    this.impact(loser.root.position.x, loser.hitPoint().y, color, true)
    this.shake(12)
  }

  victory() { this.finish(this.player, this.cpu, this.playerGlow) }
  defeat() { this.finish(this.cpu, this.player, this.cpuGlow) }

  // PVP aliases: left side is always you on your screen, right is the foe.
  leftAttack(opts) { return this.playerAttack(opts) }
  rightAttack(opts) { return this.cpuAttack(opts) }

  win(side) {
    if (side === 1) return this.defeat()
    return this.victory()
  }

  reset() {
    this.runId += 1
    this.cancelTweens()
    this.winFx = null
    this.fx?.clear()
    this.camera?.position.copy(this.cameraBase)
    this.player?.reset()
    this.cpu?.reset()
    this.player?.setBasePosition(PLAYER_HOME.x, PLAYER_HOME.y)
    this.cpu?.setBasePosition(CPU_HOME.x, CPU_HOME.y)
    this.busy = false
  }

  setPaused(paused) {
    this.paused = paused
  }

  destroy() {
    this.destroyed = true
    this.runId += 1
    this.cancelTweens()
    this.fx?.dispose()
    this.fx = null
  }
}

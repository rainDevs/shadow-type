import * as THREE from 'three'

// All Fx times are ms, world units are pixels, y-up. Gravity > 0 pulls down.
const MAX_DT_S = 0.05

// Browser-only default: crisp outlined pixel-font text on a canvas.
export function canvasTextTexture(text, color) {
  const font = "700 15px 'Press Start 2P', ui-monospace, Menlo, Consolas, monospace"
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(text).width) + 12
  canvas.height = 15 + 12
  ctx.font = font // resizing resets context state
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineWidth = 5
  ctx.strokeStyle = '#000'
  ctx.fillStyle = `#${new THREE.Color(color).getHexString()}`
  ctx.strokeText(text, canvas.width / 2, canvas.height / 2)
  ctx.fillText(text, canvas.width / 2, canvas.height / 2)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// Square pixel points; alpha is baked into colour (additive, so black is invisible).
const pointsMaterial = () => new THREE.ShaderMaterial({
  // scale = drawing-buffer height / 2 so `size` is in world px at z=0 (Task 5 sets it).
  uniforms: { scale: { value: 360 } },
  vertexShader: `
    attribute float size;
    attribute vec3 color;
    uniform float scale;
    varying vec3 vColor;
    void main() {
      vColor = color;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = size * 2.0 * projectionMatrix[1][1] * scale / -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    varying vec3 vColor;
    void main() { gl_FragColor = vec4(vColor, 1.0); }`,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  transparent: true,
  toneMapped: false,
})

export class Fx {
  constructor({ maxParticles, textFactory = canvasTextTexture }) {
    this.maxParticles = maxParticles
    this.textFactory = textFactory
    this.root = new THREE.Group()
    this.particles = []
    this.effects = []
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxParticles * 3), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(maxParticles * 3), 3))
    geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(maxParticles), 1))
    geo.setDrawRange(0, 0)
    this.points = new THREE.Points(geo, pointsMaterial())
    this.points.frustumCulled = false
    this.root.add(this.points)
  }

  get count() { return this.particles.length }

  // Over capacity, the oldest particle is recycled.
  emit(p) {
    if (this.particles.length >= this.maxParticles) this.particles.shift()
    p.age = 0
    p.sway ??= 0
    p.swayPhase ??= 0
    p.color = new THREE.Color(p.color)
    this.particles.push(p)
  }

  burst(x, y, { color = 0x22d3ee, count = 24, speed = 320, life = 0.6, size = 4, gravity = 500 } = {}) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const vel = speed * (0.35 + Math.random() * 0.85)
      this.emit({
        x, y, color, gravity, alpha: 1,
        vx: Math.cos(angle) * vel,
        vy: Math.sin(angle) * vel + speed * 0.35,
        life: life * (0.6 + Math.random() * 0.7),
        size: size * (0.6 + Math.random() * 0.8),
      })
    }
  }

  // Slow mote drifting upward.
  ambient(x, y, color) {
    this.emit({
      x: x + (Math.random() - 0.5) * 60, y, color, gravity: -8, alpha: 0.7,
      vx: (Math.random() - 0.5) * 24,
      vy: 14 + Math.random() * 26,
      life: 2.5 + Math.random() * 2,
      size: 1.5 + Math.random() * 2,
    })
  }

  // Falling sparkle with a gentle sideways sway.
  petal(x, y, color) {
    this.emit({
      x, y, color, gravity: 2, alpha: 0.85,
      vx: -12 - Math.random() * 18,
      vy: -(26 + Math.random() * 30),
      life: 4 + Math.random() * 3,
      sway: 22 + Math.random() * 20,
      swayPhase: Math.random() * Math.PI * 2,
      size: 2 + Math.random() * 2.2,
    })
  }

  // Timed mesh effect: update(k) each frame, removed and resolved at k = 1.
  effect(obj, duration, update) {
    this.root.add(obj)
    return new Promise((resolve) => {
      this.effects.push({ obj, duration, update, elapsed: 0, resolve })
      update(0)
    })
  }

  // Tapered crescent that sweeps on over the first 45% and then fades.
  // Player (dir +1) sweeps clockwise down the right; CPU (dir -1) mirrors it.
  slash(x, y, color, big = false, dir = 1, reducedMotion = false) {
    const r = big ? 78 : 58
    const w = big ? 7 : 5
    const S = dir >= 0 ? Math.PI * 0.75 : Math.PI * 0.25
    const E = dir >= 0 ? -Math.PI * 0.2 : Math.PI * 1.2
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    })
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat)
    mesh.position.set(x, y, 0)
    const duration = reducedMotion ? 120 : big ? 300 : 260
    return this.effect(mesh, duration, (k) => {
      const sweep = 1 - (1 - Math.min(1, k / 0.45)) ** 2
      const end = S + (E - S) * sweep
      const len = Math.max(1e-3, Math.abs(end - S))
      const geo = new THREE.RingGeometry(r - w, r + w, 24, 1, Math.min(S, end), len)
      // Taper: wide tail at S down to 30% width at the tip.
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i)
        const a = Math.atan2(vy, vx)
        let d = Math.abs(a - S) % (Math.PI * 2)
        if (d > Math.PI) d = Math.PI * 2 - d
        const taper = 1 - 0.7 * Math.min(1, d / Math.abs(E - S))
        const rad = r + (Math.hypot(vx, vy) - r) * taper
        pos.setXY(i, Math.cos(a) * rad, Math.sin(a) * rad)
      }
      mesh.geometry.dispose()
      mesh.geometry = geo
      mat.opacity = Math.max(0, k < 0.4 ? 1 : 1 - (k - 0.4) / 0.6)
      mesh.scale.setScalar(1 + k * 0.05)
      mesh.rotation.z = dir * 0.08 * (1 - k)
    })
  }

  // Rises 70px over 1000ms, alpha 1 - k².
  damageText(x, y, text, color) {
    const map = this.textFactory(text, color)
    const mat = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
    const sprite = new THREE.Sprite(mat)
    sprite.scale.set(map.image?.width ?? 1, map.image?.height ?? 1, 1)
    return this.effect(sprite, 1000, (k) => {
      sprite.position.set(x, y + k * 70, 0)
      mat.opacity = 1 - k * k
    })
  }

  removeEffect(e) {
    this.root.remove(e.obj)
    e.obj.geometry?.dispose()
    e.obj.material.map?.dispose()
    e.obj.material.dispose()
    e.resolve()
  }

  update(deltaMS) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i]
      e.elapsed += deltaMS
      const k = Math.min(1, e.elapsed / e.duration)
      e.update(k)
      if (k >= 1) {
        this.effects.splice(i, 1)
        this.removeEffect(e)
      }
    }

    const dt = Math.min(deltaMS / 1000, MAX_DT_S)
    this.particles = this.particles.filter((p) => (p.age += dt) < p.life)
    const geo = this.points.geometry
    const pos = geo.attributes.position.array
    const col = geo.attributes.color.array
    const size = geo.attributes.size.array
    this.particles.forEach((p, i) => {
      p.vy -= p.gravity * dt
      p.x += (p.vx + Math.sin(p.age * 2.4 + p.swayPhase) * p.sway) * dt
      p.y += p.vy * dt
      const a = p.alpha * (1 - p.age / p.life)
      pos[i * 3] = p.x
      pos[i * 3 + 1] = p.y
      pos[i * 3 + 2] = 0
      col[i * 3] = p.color.r * a
      col[i * 3 + 1] = p.color.g * a
      col[i * 3 + 2] = p.color.b * a
      size[i] = p.size
    })
    geo.setDrawRange(0, this.particles.length)
    geo.attributes.position.needsUpdate = true
    geo.attributes.color.needsUpdate = true
    geo.attributes.size.needsUpdate = true
  }

  // Drops particles and ends every effect (their promises resolve).
  clear() {
    this.particles.length = 0
    this.points.geometry.setDrawRange(0, 0)
    for (const e of this.effects.splice(0)) this.removeEffect(e)
  }

  dispose() {
    this.clear()
    this.points.geometry.dispose()
    this.points.material.dispose()
  }
}

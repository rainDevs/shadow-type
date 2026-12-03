# Three.js Arena Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the PixiJS pixel-art arena with a three.js arena: paper-doll rigged heroes (generated SVG placeholder parts), a parallax stage, bloom glow and new FX. The arena API stays identical for React, and the HUD is restyled to match.

**Architecture:** `ArenaGame` (three.js) is a drop-in for `PixiGame`. Simulation (`step(ms)`: tweens, fighters, fx) is separate from rendering (`render()`), so combat sequencing is unit-testable in Node without WebGL. Heroes are `Rig`s of 8 textured planes on pivot groups, driven by keyframe clips shared by all heroes. A generator script writes every SVG asset (hero parts, portraits, stage layers) from `HERO_THEME`.

**Tech Stack:** three (new dep; post-processing from `three/examples/jsm`), React 19, Vite 8, Node 24 built-in test runner (`node --test`, no new test dep).

**Spec:** `docs/superpowers/specs/2026-12-03-three-arena-design.md`

## Global Constraints

- Only new dependency: `three`. Tests use `node --test`; add `"test": "node --test tests/"` to `package.json`.
- Public API unchanged: `new ArenaGame({ reducedMotion, playerHero, cpuHero })`, `init(container): Promise` (rejects when WebGL is unavailable, so the screens' existing `setRendererFailed(true)` path shows), `playerAttack({damage})`, `cpuAttack({damage})` (Promises), `victory()`, `defeat()`, `leftAttack`, `rightAttack`, `win(side)`, `reset()`, `setPaused(bool)`, `destroy()`, exports `ARENA_WIDTH = 1280`, `ARENA_HEIGHT = 720`.
- Attack timing, in ms and each multiplied by `step = reducedMotion ? 0.4 : 1`: dash 380, hit-stop 220 if damage >= 10 else 160, knockback 260 (26px), recover 340. Heavy attack = `damage >= 10`.
- An attack call while another runs returns immediately (`busy` guard). `reset()`/`destroy()` resolve every pending tween promise.
- World units are pixels, **y-up**: ground top `GROUND_Y = 87` (old 633 in y-down), `PLAYER_HOME.x = 300`, `CPU_HOME.x = 980`, `TOUCH_GAP = 125`, fighter about 190px tall, hit point about 95px above the feet.
- Keep: tab-hide/`pagehide` loop stop, DPR cap `getCappedDPR(2, 2)`, mobile `powerPreference: 'low-power'`, 60fps cap on mobile, particle caps 130 mobile / 400 desktop, canvas class `arena-canvas` with `style.width='100%'; style.height='auto'`.
- Bloom: `UnrealBloomPass` at half resolution, strength 0.8, radius 0.4, threshold 0.75. Mobile (`isMobilePlatform()`): no composer, plain `renderer.render`. `reducedMotion`: strength 0.5.
- Hero names and theme colours come from `src/data/heroes.js` `HEROES` / `HERO_THEME`, unchanged.

## Review Focus

1. **Remount mid-attack** (React StrictMode double-effect, rematch, hero change): `destroy()`/`reset()` during an attack must resolve the awaited promise and leave no tween running. Test in Task 4.
2. **Same hero on both sides** (`playerHero === cpuHero`, possible online): the hit flash on one fighter must not flash the other, because the materials are per fighter and not shared. Test in Task 3.
3. **Pause during an attack**: nothing advances while paused, and the attack completes after resume. Test in Task 4.
4. **WebGL missing or context lost**: `init` rejects, and `webglcontextlost` stops the loop without throwing. Browser check in Task 5.
5. **Overlapping attacks** (online opponent strikes while your strike plays): the second call returns at once, and positions end at home. Test in Task 4.

---

### Task 1: Clips, sampler and attack timeline (pure)

**Files:**
- Modify: `package.json` (add `three` dependency, `test` script)
- Create: `src/game/clips.js`, `src/game/timeline.js`
- Test: `tests/clips.test.js`, `tests/timeline.test.js`

**Interfaces:**
- Produces: `JOINTS = ['legB','armB','cape','torso','legF','head','armF','weapon']` (also back-to-front draw order); `CLIPS: Record<'idle'|'run'|'attack1'|'attack2'|'jumpAttack'|'hurt'|'death'|'win', Clip>`, where `Clip = { duration: number, loop: boolean, keys: Array<{ t: number /*0..1*/, pose: Partial<Pose> }> }` and `Pose = Record<Joint, number /*radians*/> & { bodyX: number, bodyY: number }`. `sampleClip(clip, ms): Pose`, where missing joints are 0 and interpolation is smoothstep between neighbouring keys. A loop clip wraps `ms % duration`; a non-loop clip clamps to the last key.
- Produces: `attackTimeline(damage: number, reducedMotion: boolean) => { dash, hitStop, knockback, recover, total, heavy }`, with values from Global Constraints.

- [ ] **Step 1: `npm install three`, add `"test": "node --test tests/"`, and in `eslint.config.js` add a block `{ files: ['tests/**', 'scripts/**'], languageOptions: { globals: globals.node } }`.** The existing config only declares browser globals.
- [ ] **Step 2: Write failing tests**

```js
// tests/clips.test.js
import test from 'node:test'; import assert from 'node:assert/strict';
import { CLIPS, JOINTS, sampleClip } from '../src/game/clips.js';
test('every clip has keys at t=0 and t=1 and valid joints', () => {
  for (const [name, c] of Object.entries(CLIPS)) {
    assert.equal(c.keys[0].t, 0, name); assert.equal(c.keys.at(-1).t, 1, name);
    for (const k of c.keys) for (const j of Object.keys(k.pose))
      assert.ok(JOINTS.includes(j) || j === 'bodyX' || j === 'bodyY', `${name}.${j}`);
  }
});
test('durations match old sprite clips', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(CLIPS).map(([n, c]) => [n, [c.duration, c.loop]])), {
    idle: [500, true], run: [430, true], attack1: [333, false], attack2: [333, false],
    jumpAttack: [500, false], hurt: [285, false], death: [800, false], win: [500, true] });
});
test('sampler: start equals first key, loop wraps, non-loop clamps', () => {
  const c = { duration: 100, loop: true, keys: [{ t: 0, pose: { head: 0 } }, { t: 1, pose: { head: 1 } }] };
  assert.equal(sampleClip(c, 0).head, 0);
  assert.equal(sampleClip(c, 50).head, 0.5);            // smoothstep(0.5) = 0.5
  assert.equal(sampleClip(c, 150).head, 0.5);           // wraps
  assert.equal(sampleClip({ ...c, loop: false }, 999).head, 1);
  assert.equal(sampleClip(c, 0).torso, 0);              // missing joint -> 0
});
```

```js
// tests/timeline.test.js
import test from 'node:test'; import assert from 'node:assert/strict';
import { attackTimeline } from '../src/game/timeline.js';
test('light, heavy, reduced motion', () => {
  assert.deepEqual(attackTimeline(9, false), { dash: 380, hitStop: 160, knockback: 260, recover: 340, total: 1140, heavy: false });
  assert.deepEqual(attackTimeline(10, false), { dash: 380, hitStop: 220, knockback: 260, recover: 340, total: 1200, heavy: true });
  assert.equal(attackTimeline(10, true).total, 480);
});
```

- [ ] **Step 3: Run `npm test`.** Expected: FAIL, modules not found.
- [ ] **Step 4: Implement `clips.js` and `timeline.js`.** Pose sketches: the attack clips wind the `armF`/`weapon` back by about -2.2 rad at t=0.3, then swing to +1.4 rad at t=0.5. attack1 also lunges the torso (`bodyX` +18). attack2 is a quicker, smaller arc. `hurt` leans the torso back by -0.35 rad. `death` falls to torso -1.5 with `bodyY` -60. `win` is a raised weapon with a small bounce. `run` alternates legs by ±0.6.
- [ ] **Step 5: Run `npm test`.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(arena): keyframe clips, sampler and attack timeline`

### Task 2: Rig layout and SVG asset generator

**Files:**
- Create: `src/game/rigLayout.js`, `scripts/generate-arena-art.mjs`, output `public/parts/<heroId>/<joint>.svg`, `public/parts/<heroId>/portrait.svg`, `public/stage/{sky,far,mid,ground,fore}.svg`
- Modify: `package.json` (script `"gen:art": "node scripts/generate-arena-art.mjs"`)
- Test: `tests/art.test.js`

**Interfaces:**
- Produces: `RIG_LAYOUT: Record<Joint, { parent: Joint|null, pivot: [x,y] /*in parent space, px, y-up, feet origin*/, size: [w,h], anchor: [ax,ay] /*0..1 inside image*/ }>`. Parents: torso→null, head/armF/armB/cape→torso, weapon→armF, legF/legB→null (hip). `partUrl(heroId, joint) => '/parts/<heroId>/<joint>.svg'`, `stageUrl(layer) => '/stage/<layer>.svg'`, `STAGE_LAYERS = ['sky','far','mid','ground','fore']`.
- Produces from the script, as named exports so tests import them without writing files: `partSvg(heroId, joint): string`, `portraitSvg(heroId): string`, `stageSvg(layer): string`. Each SVG's width and height are `2 × size` for crisp rasterising. Parts are flat shapes in `primary`, shaded in `deep`, with a 3px `light` rim stroke on the lit (left-top) edge and a dark outline (`SHARED.ink`). Hero variants: mane shape on `head`, weapon (hero-1 sabre, hero-2 axe, hero-3 claw blade). The script writes files only when run directly (`import.meta.url === pathToFileURL(process.argv[1]).href`).
- Portrait: head plus shoulders, 128×128, used by the HUD and character select (Task 6).

- [ ] **Step 1: Write failing test `tests/art.test.js`.** For every `heroId` in `HERO_IDS` and every joint in `JOINTS`, `partSvg` starts with `<svg`, contains the hero's `HERO_THEME[id].primary` (case-insensitive), and has `width="${2*size[0]}"`. Every `RIG_LAYOUT` parent is `null` or a joint. Following parents from any joint reaches `null` in 3 steps or fewer, so there are no cycles. Part outputs for `hero-1` and `hero-2` differ for `head` and `weapon`. `stageSvg` returns `<svg` for each `STAGE_LAYERS` entry.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `rigLayout.js` and the generator.** Stage art direction: dark navy night (`#04193f`) with a big glowing moon on `sky`, ridges on `far`, ruined pillars on `mid`, a stone slab on `ground` whose top edge sits at y=87 of the 720 frame, and grass/rocks on `fore`. Bright accents (moon, vents, rims) use near-white tones so bloom picks them up.
- [ ] **Step 4: Run `npm test`, then `npm run gen:art`.** Expected: PASS, and 8×3 parts, 3 portraits and 5 stage files are written. Open one hero's parts in a browser to sanity-check the silhouette.
- [ ] **Step 5: Commit** `feat(arena): rig layout and generated placeholder art`, including the generated SVGs.

### Task 3: Rig and Fighter (three.js, renderer-free)

**Files:**
- Create: `src/game/Rig.js`, replace `src/game/Fighter.js` (old Pixi version is deleted in Task 7, so write the new one to `src/game/RigFighter.js` and rename in Task 7)
- Test: `tests/fighter.test.js`

**Interfaces:**
- Consumes: `RIG_LAYOUT`, `JOINTS`, `CLIPS`, `sampleClip`.
- Produces: `class Rig { constructor(textures: Record<Joint, THREE.Texture>); root: THREE.Group; joints: Record<Joint, THREE.Group>; meshes: Record<Joint, THREE.Mesh>; applyPose(pose: Pose): void; setFlash(v: number /*0..1*/): void; dispose(): void }`. Each mesh gets its **own** `MeshBasicMaterial({ map, transparent: true, toneMapped: false })`. Flash sets `material.color.setScalar(1 + 2*v)`, which pushes the part above the bloom threshold. Render order follows the `JOINTS` order.
- Produces: `class RigFighter { constructor({ side: 'player'|'cpu', heroId, textures }); root: THREE.Group /*x = position, y = GROUND_Y*/; rig: Rig; clip: string; playDash(); playAttack(damage); playHit(); playDefeat(); playVictoryPose() /*jumpAttack once, then win loop*/; reset(); showFlash(strength); hitPoint(): {x, y}; setBasePosition(x, y); update(deltaMS: number, paused: boolean) }`. `cpu` faces left via `root.scale.x = -1`. `playAttack` picks `attack1` when `damage >= 10`, else `attack2`. One-shot clips return to `idle` when done, except `death`, which holds. `update` advances clip time unless paused, applies the sampled pose and fades the flash at 2.5/s. `static loadTextures(heroId): Promise<Record<Joint, Texture>>` uses `TextureLoader.loadAsync(partUrl(...))` with `colorSpace = SRGBColorSpace`, cached per heroId.

- [ ] **Step 1: Write failing tests** with stub textures `new THREE.Texture()`:
  - `playAttack(12).clip === 'attack1'`; `playAttack(5).clip === 'attack2'`.
  - After `playHit()` then `update(400, false)`, the clip is `'idle'`. After `playDefeat()` then `update(5000, false)`, the clip is `'death'`.
  - `playVictoryPose()` then `update(600, false)` (jumpAttack's duration is 500) gives `clip === 'win'`.
  - `update(100, true)` leaves the joint rotations unchanged.
  - **Review Focus 2:** two fighters built from the *same* textures object. `a.showFlash(1)` gives `a.rig.meshes.torso.material.color.r > 1` and `b`'s is `=== 1`.
  - A `cpu` fighter has `root.scale.x === -1`. `hitPoint().y` is within 87+80..87+110.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `Rig.js` and `RigFighter.js`.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(arena): paper-doll rig and fighter`

### Task 4: ArenaGame simulation (tweens, combat, Fx), renderer-free

**Files:**
- Create: `src/game/ArenaGame.js`, `src/game/Fx.js`
- Test: `tests/arena.test.js`

**Interfaces:**
- Consumes: `RigFighter`, `attackTimeline`.
- Produces: `class Fx { constructor({ maxParticles, textFactory = canvasTextTexture }); root: THREE.Group; burst(x, y, { color, count, speed, size, life, gravity }); slash(x, y, color, big, dir): Promise; damageText(x, y, text, color): Promise; ambient(x, y, color); update(dt); clear(); dispose() }`. Particles use one `THREE.Points` with additive blending and a fixed-size buffer of `maxParticles`. A burst over capacity drops the oldest particles. The slash is a tapered `RingGeometry` arc mesh, additive, revealed by updating `thetaLength` over the first 45% and then faded (same as today's `slash` timings: 300 big / 260 light / 120 reduced motion). `textFactory(text, color) => THREE.Texture` is injected so tests pass a stub. Damage text font is `'Press Start 2P'`, it rises 70px over 1000ms, and its alpha is `1 - k²`.
- Produces: `ArenaGame` with the public API from Global Constraints plus `buildScene({ playerTextures, cpuTextures }): void` (sync: scene, fighters, fx; no renderer), `step(deltaMS): void` (tweens, fighters, fx, ambient spawners, shake; does nothing when `paused`), `render(): void` (no-op without a renderer), `tween(ms, update): Promise`, `wait(ms)`. Tweens resolve on `reset()`/`destroy()`. Shake offsets the camera, not the world, at 350ms decaying (strength 12 heavy / 8 light, skipped in reduced motion). Camera sway is what produces the depth parallax in Task 5. Combat sequences mirror `PixiGame.playerAttack`/`cpuAttack` step for step, using `attackTimeline` durations, plus `victory`/`defeat`/`win` with winner sparkles every 350ms.

- [ ] **Step 1: Write failing tests** with `buildScene` called with stub textures, `Fx` given `textFactory: () => new THREE.Texture()`, and an async helper `run(game, ms)` that loops `game.step(16); await new Promise(setImmediate);`. The yield lets each `await tween(...)` continuation queue the next tween. Each tween overshoots by up to one frame, so pin bounds rather than exact totals:
  - `playerAttack({damage: 12})` is still pending after `run(1200 - 16)` and resolved after `run` of a further 64ms. The player ends at x=300 and the CPU at x=980.
  - **Review Focus 5:** calling `cpuAttack` while `playerAttack` is pending returns a promise that is already resolved, and both fighters end at home.
  - **Review Focus 1:** `reset()` mid-dash resolves the pending attack promise, `game.tweens.length === 0`, and the fighters are at home.
  - **Review Focus 3:** `setPaused(true)` mid-attack, then `run(5000)`, leaves the attack pending and the positions unchanged. `setPaused(false)` plus `run(1200)` resolves it.
  - The particle count never exceeds `maxParticles` after 50 bursts of 60.
- [ ] **Step 2: Run `npm test`.** Expected: FAIL.
- [ ] **Step 3: Implement `Fx.js` and the simulation half of `ArenaGame.js`.**
- [ ] **Step 4: Run `npm test`.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(arena): ArenaGame combat simulation and fx`

### Task 5: Rendering, stage, bloom, and the screens switch over

**Files:**
- Create: `src/game/Stage.js`
- Modify: `src/game/ArenaGame.js` (`init`, `render`, `setPaused`, `destroy`), `src/components/BattleScreen.jsx:5,53`, `src/components/ArenaBattleScreen.jsx:6,123` (import and construct `ArenaGame` instead of `PixiGame`; nothing else changes)

**Interfaces:**
- Produces: `buildStage(textures: Record<Layer, Texture>): { root: THREE.Group, update(dt) }`. Camera: `PerspectiveCamera(fov 30)` at `(640, 360, d)` with `d = 360 / Math.tan(15°)`, looking at `(640, 360, 0)`. The z=0 plane then maps to 1280×720 pixels exactly, and fighters and fx live at z=0. Layer z values: sky −2400, far −1200, mid −500, ground 0 (slab), fore +150. Each plane is scaled by `(d − z)/d` so it fills the frame, plus 8% overscan for camera sway. `fore` and the slow drift of `far`/`mid` (8 and 14 px/s, wrapping) give motion, and camera shake gives true parallax.
- `init(container)`: if `WebGLRenderer` throws or `getContext` is null, reject. Load the hero and stage textures, call `buildScene`, append the canvas, run the loop via `renderer.setAnimationLoop((t) => { step(dt); render(); })`. Add listeners for `visibilitychange`, `pagehide` and `webglcontextlost` that stop the loop. On mobile, frames are skipped above 60fps. `setPaused` stops or starts the animation loop. After every `await` in `init`, `if (this.destroyed) return`, as `PixiGame` does. StrictMode destroys the first instance mid-load, and it must never append a canvas or start a loop. `destroy()` disposes the renderer, composer and materials, calls `renderer.forceContextLoss()` (browsers cap live WebGL contexts at about 16), removes the canvas and listeners, and keeps the texture cache, as today.

- [ ] **Step 1: Implement `Stage.js` and the render half of `ArenaGame`, and swap both screens to `ArenaGame`.**
- [ ] **Step 2: Run `npm test && npm run lint && npm run build`.** Expected: all pass.
- [ ] **Step 3: Browser check** (`npm run dev`, chrome-devtools, desktop 1280×800 and mobile emulation 390×844): solo battle. Type until both heavy and light strikes have landed for both sides. Get a victory and a defeat, use the pause menu mid-strike, then rematch. Expect a visible bloom glow on hits and the moon, parallax on shake, and no console errors. Then do 10+ rematches and hero changes in dev (StrictMode). Expect exactly one `.arena-canvas` in the DOM and no "Too many active WebGL contexts" warning. Online arena: open two tabs with `npm run arena-server` and land a strike from each side. **Review Focus 4:** in devtools run `document.querySelector('.arena-canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()`. Expect no uncaught error. Then reload with WebGL disabled (`--disable-webgl` profile, or emulate by making `init` throw temporarily) and expect the screen's renderer-failed message.
- [ ] **Step 4: Commit** `feat(arena): three.js renderer, parallax stage, bloom; screens use ArenaGame`

### Task 6: HUD restyle and portraits

**Files:**
- Modify: `src/data/heroes.js` (add `heroPortraitUrl(heroId) => '/parts/<id>/portrait.svg'`; remove `heroSpriteUrl`, `HERO_SHEETS`, `FRAME_W`, `FRAME_H`, `HERO_SCALE` and the CraftPix header comment), `src/components/BattleHUD.jsx:20`, `src/components/CharacterSelector.jsx` (use `heroPortraitUrl`; drop the strip preload effect), `src/index.css` (`.hero-preview` strip animations at about lines 365-415 become a CSS bob, scaled up when selected and disabled under reduced motion; `.hud-portrait img` stops using strip cropping; health bars get a hero-coloured gradient fill with an outer glow (`box-shadow` in `--hero`), a pulse when health is low, and a delayed white "damage trail" layer behind the fill; the turn timer gets a glowing ring)

- [ ] **Step 1: Make the changes.** Any remaining reference to `heroSpriteUrl` is a build error, so `npm run build` catches misses.
- [ ] **Step 2: Run `npm run lint && npm run build`, then a browser check** of character select, solo HUD and arena HUD at desktop and mobile sizes, plus `data-reduced-motion='true'`. Expect portraits to show for all 3 heroes, no strip artefacts, and keyboard focus on hero cards still visible.
- [ ] **Step 3: Commit** `feat(ui): glow HUD and rig portraits`

### Task 7: Remove Pixi and the pixel sprites

**Files:**
- Delete: `src/game/PixiGame.js`, `src/game/Fighter.js` (old), `src/game/Background.js`, `src/game/ParticleManager.js`, `public/sprites/hero-*.png`
- Rename: `src/game/RigFighter.js` → `src/game/Fighter.js` (export `Fighter`; update imports and tests)
- Modify: `package.json` (`npm uninstall pixi.js`), `public/sw.js` (`CACHE = 'shadow-type-v2'` so old sprites leave the cache; comment "sprites" → "art"), `src/main.jsx:6` comment, `src/hooks/useTypingGame.js` and `src/net/useNetGame.js` comments that say "Pixi" → "arena"

- [ ] **Step 1: Make the changes.** Then search the repo for `pixi`, case-insensitive, outside `docs/`; expect no hits.
- [ ] **Step 2: Run `npm test && npm run lint && npm run build`.** Expected: pass. The bundle no longer contains pixi.
- [ ] **Step 3: Quick browser re-check** of a solo battle, then an offline reload (devtools Offline) after one visit. Expect the arena art to load from the cache.
- [ ] **Step 4: Commit** `chore: remove PixiJS and pixel sprites`

# Three.js Arena: paper-doll heroes, depth and glow

Status: draft, awaiting approval.

## Intent
Make the battle arena (solo `BattleScreen` and online `ArenaBattleScreen`) look like a modern 2D PVP game, with more depth and glow than the current flat pixel-art PixiJS scene. Rendering moves to three.js. Heroes become new art (rough placeholders for now), animated as skeleton paper-dolls.

## Goals
- Layered stage with parallax depth (sky, far, mid, ground, foreground).
- Glow: bloom post-processing, rim light on fighters, glowing slashes/impacts/damage numbers.
- Three heroes (PINK BLADE, EMBER FANG, TIDE CLAW) keep names and theme colours (`src/data/heroes.js`) but get new rigged art.
- Full clip set per hero: idle, run, attack1 (heavy, >=10 dmg), attack2 (light), jump attack, hurt, death, win.
- HUD restyled in React/CSS to match (glowing bars, impact numbers, turn timer).
- Real art can replace placeholders later by overwriting part files, with no code change.

## Non-goals
- Final-quality character art. Placeholders are rough on purpose.
- Changing combat, typing, scoring or netcode. React still owns all game logic.
- Moving the HUD or typing input into WebGL.
- 3D models, physics or a camera that moves in 3D (the camera is fixed and orthographic or near-orthographic; depth comes from layers).

## Anti-goals (failure even if it "works")
- Mobile/PWA frame rate or battery noticeably worse than today.
- Placeholder art so crude it reads as a bug.
- Any change in when strikes land: `useTypingGame` awaits the attack promise, so timing must stay equivalent.

## Constraints
- Public arena API stays identical so `BattleScreen`, `ArenaBattleScreen` and `useTypingGame` do not change: `init(container)`, `playerAttack({damage})`, `cpuAttack({damage})` (Promises), `victory()`, `defeat()`, `leftAttack/rightAttack`, `win(side)`, `reset()`, `setPaused(bool)`, `destroy()`, `ARENA_WIDTH/HEIGHT`. Constructor takes `{reducedMotion, playerHero, cpuHero}`.
- Honour `reducedMotion`, tab hide/`pagehide` ticker stop, DPR cap, mobile low-power mode (existing behaviour in `PixiGame.js`).
- Canvas stays 1280x720 logical, CSS-scaled (`.arena-mount canvas`).
- Offline PWA: new art files must be precached by `public/sw.js`.
- Only new dependency: `three`. Post-processing comes from `three/examples/jsm` (included in the package).

## Approaches considered
1. **Procedural puppets (code-only shapes).** Smallest, no art files, but real art can't be dropped in without rewriting characters.
2. **Paper-doll rigs (chosen).** Each hero is about 8 image parts on pivots; shared clips drive all heroes. Placeholders are generated SVG; real art replaces files.
3. **Generated sprite sheets.** Keeps today's pipeline but frames are inconsistent and hard to improve.
Renderer alternative (keep Pixi, restyle only) was rejected by the user: they want three.js for depth and glow.

## Design

### Module layout (replaces `src/game/*` Pixi code)
- `ArenaGame.js`: replaces `PixiGame.js`; same API. Owns `WebGLRenderer`, scene, orthographic camera, `EffectComposer` (RenderPass, UnrealBloomPass, OutputPass), ticker loop, tween helper, shake, pause.
- `Rig.js` + `Fighter.js`: a `Fighter` owns a `Group` of part meshes on pivot `Group`s (hip, torso, head, upper/lower arms, legs, weapon, cape). `Clips.js` holds keyframe tables (joint rotations and offsets over time) shared by all heroes. Same fighter methods as today (`playDash/playAttack/playHit/playDefeat/playVictoryPose/reset/hitPoint`).
- `Stage.js`: replaces `Background.js`; parallax layers as textured planes at different z, with drift; keeps ember vents and moon concepts as glowing particles.
- `Fx.js`: replaces `ParticleManager.js` and the slash/impact/damage-text code: additive-blended instanced particles, slash arcs, impact flashes, damage numbers as canvas-texture sprites.
- `art/` (generated): `public/parts/<hero>/<part>.svg` plus a script `scripts/generate-parts.cjs` (like the existing `gen:warrior`) that writes placeholder SVGs from `HERO_THEME` colours. Parts are loaded as textures by rasterising SVG at load time.

### Data flow
React calls `game.playerAttack({damage})` -> `ArenaGame` plays dash, attack clip (heavy vs light by damage), impact FX, shake, then resolves. Unchanged contract for `useTypingGame`.

### HUD
`BattleHUD`, `TypingChallenge`, etc. stay React. Restyle in `index.css` with glow tokens drawn from `HERO_THEME`. No logic changes.

### Performance and fallback
- Bloom at half resolution; off or reduced on mobile (`isMobilePlatform`) and when `reducedMotion`.
- Particle count caps carried over (130 mobile / 400 desktop).
- If WebGL context creation fails, show the existing error path of the screens (screens already tolerate a missing arena; confirm in plan).

### Migration
Build the new arena behind the same API, switch both screens' import in one change, verify, then delete `PixiGame.js`, `Fighter` (old), `Background.js`, `ParticleManager.js`, `public/sprites/`, the `pixi.js` dependency and the old sprite precache entries.

## Left to the builder
Exact keyframes and timings (aim: strike lands at about the same moment as today), placeholder art style (rough, stylized, readable silhouettes, hero colours), camera/projection details, bloom strengths, parallax layer count, the HUD visual details.

## My calls (not discussed; check these)
- HUD stays React/CSS (not WebGL).
- Old Pixi code, pixel sprites and `pixi.js` are deleted after the swap rather than kept as a fallback.
- Placeholder parts generated by a script as SVG; the three heroes share one body template and differ by colour and a few shape variants (mane, weapon).
- No automated visual tests; verification is by running the app in the browser (solo and online arena, desktop and mobile viewport) and `npm run build`/`npm run lint`.

import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { HERO_IDS, HERO_THEME, SHARED } from '../src/data/heroes.js'
import { JOINTS } from '../src/game/clips.js'
import { RIG_LAYOUT, STAGE_LAYERS } from '../src/game/rigLayout.js'

const svg = (w, h, body, defs = '', scale = 2) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}">${defs}${body}</svg>`

// Flat shape: fill, deep shade on the right/bottom half, light rim on the left/top edge, ink outline.
let uid = 0
function shape(d, { fill, deep, light, w, h, dark = 0, noShade = false }) {
  const n = ++uid
  return (
    `<clipPath id="s${n}"><path d="M0 0H${w * 0.55}L${w * 0.2} ${h}H0Z"/></clipPath>` +
    `<clipPath id="r${n}"><path d="M${w * 0.5} 0H${w}V${h}H${w * 0.2}Z"/></clipPath>` +
    `<path d="${d}" fill="${fill}" stroke="${SHARED.ink}" stroke-width="3" stroke-linejoin="round"/>` +
    (noShade ? '' : `<path d="${d}" fill="${deep}" opacity="0.55" clip-path="url(#r${n})"/>`) +
    (dark ? `<path d="${d}" fill="${SHARED.ink}" opacity="${dark}"/>` : '') +
    `<path d="${d}" fill="none" stroke="${light}" stroke-width="3" stroke-linejoin="round" clip-path="url(#s${n})"/>`
  )
}

const WOOD = '#6b4226'
const MANE = {
  'hero-1': 'M30 20 L3 7 L12 20 L3 28 L12 32 L7 44 L26 36 Z',
  'hero-2': 'M10 40 L4 22 L12 26 L10 4 L20 18 L26 2 L30 18 L40 10 L38 28 L36 40 Z',
  'hero-3': 'M34 10 Q8 2 2 30 Q0 44 8 47 Q8 34 18 30 L36 36 Z',
}
const FACE = 'M22 14 Q40 12 42 28 Q40 42 28 42 Q20 40 20 30 Z'

function headBody(id, t, w = 48, h = 48) {
  const o = { deep: t.deep, light: t.light, w, h }
  return (
    shape(MANE[id], { ...o, fill: t.primary }) +
    shape(FACE, { ...o, fill: SHARED.skin, noShade: true }) +
    `<rect x="33" y="22" width="6" height="4" fill="${SHARED.ink}"/><rect x="34" y="22" width="2" height="2" fill="${SHARED.paper}"/>`
  )
}

function weaponBody(id, t, o) {
  const steel = { ...o, fill: SHARED.steel }
  if (id === 'hero-2') {
    return (
      shape('M12 2 H18 V82 H12 Z', { ...o, fill: WOOD }) +
      shape('M17 12 Q28 10 28 28 Q28 46 17 44 Z', steel) +
      shape('M11 52 H19 V60 H11 Z', { ...o, fill: t.primary })
    )
  }
  if (id === 'hero-3') {
    return (
      shape('M12 2 H18 V16 H12 Z', { ...o, fill: t.primary }) +
      shape('M12 14 Q0 44 14 82 Q16 52 20 42 Q24 28 18 14 Z', steel) +
      shape('M18 24 Q28 44 22 66 Q20 48 16 36 Z', { ...o, fill: SHARED.paper })
    )
  }
  return (
    shape('M13 2 H17 V16 H13 Z', { ...o, fill: WOOD }) +
    shape('M5 12 H25 V17 H5 Z', { ...o, fill: t.primary }) +
    shape('M12 17 H18 L17 76 L15 83 L13 76 Z', steel)
  )
}

const SHAPES = {
  legB: (o, dark = 0.35) => shape('M5 2 H18 L19 62 L22 74 Q24 82 18 82 H3 L4 72 L5 60 Z', { ...o, fill: o.fill, dark }),
  legF: (o) => SHAPES.legB(o, 0),
  armB: (o, dark = 0.35) =>
    shape('M5 2 H17 L19 46 Q20 62 11 62 Q2 62 3 46 Z', { ...o, dark }) +
    `<circle cx="11" cy="56" r="6" fill="${SHARED.skin}" stroke="${SHARED.ink}" stroke-width="3"/>`,
  armF: (o) => SHAPES.armB(o, 0),
  cape: (o) =>
    shape('M30 2 H38 L34 60 L28 78 L18 66 L8 78 L2 50 Z', { ...o, fill: o.deep }) +
    `<path d="M30 6 H35 L32 56 L26 70 Z" fill="${o.fill}"/>`,
  torso: (o) =>
    shape('M10 2 H46 L52 20 L48 66 H8 L4 20 Z', o) +
    `<rect x="6" y="50" width="44" height="8" fill="${SHARED.ink}"/><rect x="24" y="49" width="8" height="10" fill="${o.light}"/>` +
    `<circle cx="28" cy="28" r="7" fill="${o.light}" stroke="${SHARED.ink}" stroke-width="3"/>`,
}

export function partSvg(heroId, joint) {
  uid = 0
  const t = HERO_THEME[heroId]
  const [w, h] = RIG_LAYOUT[joint].size
  const o = { fill: t.primary, deep: t.deep, light: t.light, w, h }
  const body =
    joint === 'head' ? headBody(heroId, t) : joint === 'weapon' ? weaponBody(heroId, t, o) : SHAPES[joint](o)
  return svg(w, h, body)
}

export function portraitSvg(heroId) {
  uid = 0
  const t = HERO_THEME[heroId]
  const o = { fill: t.primary, deep: t.deep, light: t.light, w: 128, h: 128 }
  const body =
    `<rect width="128" height="128" fill="${SHARED.ink}"/><circle cx="64" cy="70" r="52" fill="${t.deep}" opacity="0.6"/>` +
    shape('M10 128 Q14 94 44 90 H84 Q114 94 118 128 Z', o) +
    `<g transform="translate(26 6) scale(1.6)">${headBody(heroId, t)}</g>`
  return svg(128, 128, body, '', 1)
}

const W = 1280
const H = 720
const GROUND_TOP = H - 87 // slab top edge: 87px above the bottom of the frame
const NAVY = '#04193f'
const BRIGHT = '#fcfefe'

const stage = (body, defs = '') => svg(W, H, body, defs, 1)

const STAGE = {
  sky: () =>
    stage(
      `<rect width="${W}" height="${H}" fill="url(#g)"/>` +
        Array.from({ length: 60 }, (_, i) => {
          const h = (i * 2654435761 + 12345) >>> 0 // small deterministic hash
          return `<circle cx="${h % W}" cy="${(h >>> 11) % 380}" r="${1 + (i % 3) * 0.6}" fill="${BRIGHT}" opacity="${0.85 + (i % 4) * 0.05}"/>`
        }).join('') +
        `<circle cx="900" cy="190" r="150" fill="${BRIGHT}" opacity="0.12"/><circle cx="900" cy="190" r="100" fill="${BRIGHT}"/>` +
        `<circle cx="870" cy="170" r="16" fill="#c9d6ee"/><circle cx="925" cy="215" r="22" fill="#c9d6ee"/><circle cx="915" cy="150" r="9" fill="#c9d6ee"/>`,
      `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020c20"/><stop offset="1" stop-color="${NAVY}"/></linearGradient>`,
    ),
  far: () =>
    stage(
      `<path d="M0 ${GROUND_TOP} V420 L120 340 L230 410 L360 300 L480 400 L610 330 L740 420 L880 320 L1010 410 L1140 340 L1280 400 V${GROUND_TOP} Z" fill="#0a2a5c" stroke="#2a5aa8" stroke-width="3"/>` +
        `<path d="M0 ${GROUND_TOP} V480 L160 430 L300 490 L450 440 L600 500 L780 450 L940 500 L1100 440 L1280 490 V${GROUND_TOP} Z" fill="#082252"/>`,
    ),
  mid: () =>
    stage(
      [120, 420, 760, 1100]
        .map((x, i) => {
          const top = 300 + (i % 2) * 70
          return (
            `<path d="M${x} ${GROUND_TOP + 10} V${top + 20} L${x + 14} ${top} L${x + 30} ${top + 18} L${x + 52} ${top - 6} L${x + 60} ${top + 22} V${GROUND_TOP + 10} Z" fill="#0d2f66" stroke="${NAVY}" stroke-width="4" stroke-linejoin="round"/>` +
            `<path d="M${x + 2} ${GROUND_TOP} V${top + 22}" stroke="#f0f6ff" stroke-width="4"/>` +
            `<rect x="${x + 6}" y="${top + 60}" width="48" height="6" fill="${NAVY}" opacity="0.5"/><rect x="${x + 6}" y="${top + 120}" width="48" height="6" fill="${NAVY}" opacity="0.5"/>`
          )
        })
        .join(''),
    ),
  ground: () =>
    stage(
      `<rect x="0" y="${GROUND_TOP}" width="${W}" height="87" fill="#13356e"/>` +
        `<rect x="0" y="${GROUND_TOP}" width="${W}" height="6" fill="#fcfefe"/>` +
        `<rect x="0" y="${GROUND_TOP + 6}" width="${W}" height="14" fill="#0d2a5c"/>` +
        Array.from({ length: 8 }, (_, i) => `<path d="M${i * 160 + 20} ${GROUND_TOP + 20} V${H}" stroke="${NAVY}" stroke-width="4"/>`).join('') +
        `<path d="M0 ${GROUND_TOP + 52} H${W}" stroke="${NAVY}" stroke-width="4"/>` +
        [200, 640, 1080].map((x) => `<ellipse cx="${x + 30}" cy="${GROUND_TOP + 8}" rx="60" ry="14" fill="#ff7a1a" opacity="0.4"/><rect x="${x}" y="${GROUND_TOP + 4}" width="60" height="7" rx="3" fill="#fff3d6"/><rect x="${x + 12}" y="${GROUND_TOP + 5}" width="36" height="4" fill="#ffb347"/>`).join(''),
    ),
  fore: () =>
    stage(
      Array.from({ length: 48 }, (_, i) => {
        const x = i * 27 + (i % 3) * 5
        const hgt = 22 + (i % 5) * 9
        return `<path d="M${x} ${H} L${x + 6} ${H - hgt} L${x + 12} ${H}Z" fill="${i % 2 ? '#0a2a5c' : '#04193f'}"/>`
      }).join('') +
        `<path d="M60 ${H} Q70 ${H - 38} 120 ${H - 30} Q150 ${H - 20} 160 ${H}Z" fill="#0d2f66" stroke="${NAVY}" stroke-width="4"/>` +
        `<path d="M1040 ${H} Q1060 ${H - 46} 1110 ${H - 40} Q1160 ${H - 30} 1170 ${H}Z" fill="#0d2f66" stroke="${NAVY}" stroke-width="4"/>`,
    ),
}

export const stageSvg = (layer) => {
  uid = 0
  return STAGE[layer]()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = (p, s) => {
    mkdirSync(new URL(`../public/${p.split('/').slice(0, -1).join('/')}/`, import.meta.url), { recursive: true })
    writeFileSync(new URL(`../public/${p}`, import.meta.url), s)
  }
  for (const id of HERO_IDS) {
    for (const j of JOINTS) out(`parts/${id}/${j}.svg`, partSvg(id, j))
    out(`parts/${id}/portrait.svg`, portraitSvg(id))
  }
  for (const l of STAGE_LAYERS) out(`stage/${l}.svg`, stageSvg(l))
  console.log('arena art written')
}

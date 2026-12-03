// Paper-doll rig. World units are px, y-up, origin at the fighter's feet, +x faces the enemy.
// pivot: joint position in the parent's space, relative to the parent's pivot (legs/torso: world).
// size: part image size in px. anchor: pivot inside the image, [ax from left, ay from BOTTOM] (0..1).
export const RIG_LAYOUT = {
  legB: { parent: null, pivot: [-6, 80], size: [26, 84], anchor: [0.5, 0.952] },
  armB: { parent: 'torso', pivot: [-8, 58], size: [22, 64], anchor: [0.5, 0.9] },
  cape: { parent: 'torso', pivot: [-10, 60], size: [40, 80], anchor: [0.85, 0.95] },
  torso: { parent: null, pivot: [0, 80], size: [56, 70], anchor: [0.5, 0.1] },
  legF: { parent: null, pivot: [8, 80], size: [26, 84], anchor: [0.5, 0.952] },
  head: { parent: 'torso', pivot: [2, 62], size: [48, 48], anchor: [0.5, 0.12] },
  armF: { parent: 'torso', pivot: [8, 58], size: [22, 64], anchor: [0.5, 0.9] },
  weapon: { parent: 'armF', pivot: [0, -54], size: [30, 84], anchor: [0.5, 0.85] },
}

export const STAGE_LAYERS = ['sky', 'far', 'mid', 'ground', 'fore']

export const partUrl = (heroId, joint) => `/parts/${heroId}/${joint}.svg`
export const stageUrl = (layer) => `/stage/${layer}.svg`

import { scaleFor } from '../scaling.js';
import { log } from '../logger.js';

/**
 * Spell / AoE area scaling.
 *
 * dnd5e places areas as scene regions. It fires `dnd5e.preCreateMeasuredTemplate`
 * with the shapes it is about to place, sized in scene units, and builds the
 * placement preview from whatever is left there. Multiplying at that point
 * means no libWrapper, no core patch, and no persisted change to the item: the
 * area is simply born large, preview included.
 */
export function registerTemplateScaling() {
  Hooks.on('dnd5e.preCreateMeasuredTemplate', (activity, placementConfig) => {
    // Areas are placed on the scene the user is looking at, which is the scene
    // whose scale should govern them.
    const multiplier = scaleFor(canvas?.scene, 'templates');
    if (multiplier === 1) return;

    for (const shape of placementConfig?.shapes ?? []) scaleSize(shape, multiplier);

    log.debug(`scaled area x${multiplier}`, { activity: activity?.name, shapes: placementConfig?.shapes });
  });

  // dnd5e also records the area's dimensions in the region's flags, taken from
  // the activity rather than from the shapes above. Keep that record true to
  // what was actually placed.
  Hooks.on('dnd5e.createMeasuredTemplate', (activity, regionData) => {
    const multiplier = scaleFor(canvas?.scene, 'templates');
    if (multiplier === 1) return;
    for (const region of regionData ?? []) scaleSize(region.flags?.dnd5e?.dimensions, multiplier);
  });
}

function scaleSize(target, multiplier) {
  if (!target) return;
  for (const key of ['size', 'width', 'height']) {
    if (typeof target[key] === 'number' && Number.isFinite(target[key])) target[key] *= multiplier;
  }
}

import { MODULE_ID } from '../constants.js';
import { scaleFor } from '../scaling.js';
import { scaleFields, isScaledValue } from '../scale-util.js';
import { log } from '../logger.js';

/**
 * Attack range and melee reach scaling.
 *
 * Unlike areas, there is no hook for this. Core dnd5e does not enforce range at
 * all — `range.value` is a display label — and enforcement comes from midi-qol,
 * whose public `checkActivityRange` is a bundled copy of its internal binding,
 * so wrapping it never sees Midi's own workflow calls.
 *
 * What every consumer agrees on is the prepared data, which lives in two places:
 *
 *   - `RangeField.prepareData` resolves the range of every activity and spell.
 *     dnd5e invokes it as `RangeField.prepareData.call(this, ...)`, a property
 *     lookup on the class at each call, which libWrapper can intercept.
 *   - A weapon's own range never passes through RangeField. Its attack copies
 *     it, but weapon cards, range labels, and Midi's range check all read it
 *     from the weapon, so it has to be scaled there as well.
 *
 * The weapon is scaled *after* its activities are prepared. Any earlier and
 * they would copy the scaled numbers and scale them a second time.
 *
 * KNOWN LIMITATION: derived data is client-global, not per-scene. Scaling is
 * resolved against the scene you are *viewing*. Open an actor sheet while
 * looking at a scaled scene and its ranges read scaled even if that token
 * stands elsewhere. Midi's checks are unaffected — those run on the scene the
 * attack happens on — but sheet display can mislead. Fixing it properly would
 * mean per-token derived data, which dnd5e does not support.
 */

const FIELD_TARGET = 'dnd5e.dataModels.shared.RangeField.prepareData';
const WEAPON_TARGET = 'dnd5e.dataModels.item.WeaponData.prototype.prepareFinalData';

export function registerRangeScaling() {
  if (!globalThis.libWrapper) {
    log.warn('libWrapper not found — range and reach scaling disabled (areas still work)');
    return false;
  }

  register(FIELD_TARGET, (model, [, labels]) => scaleField(model, labels));
  register(WEAPON_TARGET, model => scaleWeapon(model));

  log.info('range scaling active');
  return true;
}

export function unregisterRangeScaling() {
  if (!globalThis.libWrapper) return;
  libWrapper.unregister(MODULE_ID, FIELD_TARGET, false);
  libWrapper.unregister(MODULE_ID, WEAPON_TARGET, false);
}

function register(target, scale) {
  libWrapper.register(MODULE_ID, target, function (wrapped, ...args) {
    // Let dnd5e resolve formulas and build labels normally first; there is
    // nothing to scale until the numbers actually exist.
    const result = wrapped(...args);

    try {
      scale(this, args);
    } catch (err) {
      // Data preparation runs constantly. A throw here would break every sheet
      // in the world, so scaling failure must degrade to unscaled values.
      log.error('range scaling failed; leaving values unscaled', err);
    }

    return result;
  }, 'WRAPPER');
}

function multipliers() {
  const scene = canvas?.scene;
  return { ranged: scaleFor(scene, 'rangedAttacks'), reach: scaleFor(scene, 'meleeReach') };
}

/* -------------------------------------------- */
/*  Activities and spells                       */
/* -------------------------------------------- */

function scaleField(model, labels) {
  const range = model?.range;
  if (!range?.scalar) return; // non-scalar units (touch/self/any) have no distance

  const { ranged, reach } = multipliers();
  if (ranged === 1 && reach === 1) return;

  // An item that casts a spell copies the range from its cached copy of that
  // spell, which may already have been prepared, and so scaled, by then.
  if (isScaledValue(model.cachedSpell?.system?.range, 'value', range.value)) return;

  // scaleFields is idempotent: preparation can run more than once without a
  // reset in between, and plain multiplication would compound each time.
  scaleFields(range, ['reach'], reach);
  scaleFields(range, ['value', 'long'], isReachOnly(model) ? reach : ranged);

  rebuildFieldLabels(range, labels);
}

/**
 * dnd5e copies a melee weapon's reach into its activities' `range.value` before
 * the range is prepared, so the number alone no longer says which kind it is.
 * The weapon still does: a reach and no range of its own.
 */
function isReachOnly(model) {
  if (model.range.override || model.isRider) return false;
  const source = (model.cachedSpell ?? model.item)?.system?.range;
  return Boolean(source?.reach) && !source.value && !source.long;
}

/**
 * The labels were formatted from the pre-scaling numbers inside the wrapped
 * call, so they have to be rebuilt. Calling the original again is not an option
 * — it would re-evaluate the formula and discard the scaling.
 *
 * dnd5e leaves a label alone if something set it first, so only replace the
 * ones that came from this range.
 */
function rebuildFieldLabels(range, labels) {
  const before = { ...range.labels };
  const after = dnd5e.dataModels.shared.RangeField.getLabels({ range });
  range.labels = Object.assign(range.labels ?? {}, after);

  if (!labels) return;
  if (labels.range === before.simple) labels.range = after.simple;
  if (labels.rangeParts === before.html) labels.rangeParts = after.html;
  if (labels.description?.range === before.description) labels.description.range = after.description;
}

/* -------------------------------------------- */
/*  Weapons                                     */
/* -------------------------------------------- */

function scaleWeapon(model) {
  const range = model?.range;
  if (!range) return;

  const { ranged, reach } = multipliers();
  if (ranged === 1 && reach === 1) return;

  scaleFields(range, ['reach'], reach);
  scaleFields(range, ['value', 'long'], ranged);

  // Same formats as WeaponData#prepareFinalData, refreshing only what it built.
  const labels = model.parent?.labels;
  if (!labels) return;
  const { formatLength, formatNumber, defaultUnits } = dnd5e.utils;
  const units = range.units ?? defaultUnits('length');
  if (labels.range) {
    labels.range = !range.long || (range.long === range.value)
      ? formatLength(range.value, units)
      : `${formatNumber(range.value)}/${formatLength(range.long, units)}`;
  }
  if (labels.reach) {
    labels.reach = game.i18n.format('DND5E.RANGE.Formatted.Reach', { reach: formatLength(range.reach, units) });
  }
}

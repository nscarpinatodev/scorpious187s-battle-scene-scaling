import { MODULE_ID, SETTING_DEBUG } from './constants.js';
import { makeLogger } from './lib.js';

/**
 * Console logging, through the family's shared logger (scorpious187s-lib).
 *
 * Debug lines follow this module's debug setting. The read is guarded, so
 * preparation code can log before settings are registered.
 *
 * Keep scale-util.js free of this file: tools/check.mjs imports it on CI,
 * where the library is not checked out alongside.
 */
const base = makeLogger(MODULE_ID, undefined, { debugSetting: SETTING_DEBUG });

export const log = {
  info: base.log,
  warn: base.warn,
  error: base.error,
  debug: (...args) => base.debug('[debug]', ...args),
};

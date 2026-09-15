import { MODULE_ID, SETTING_DEBUG } from './constants.js';

/**
 * Console logging.
 *
 * Deliberately self-contained. scorpious187s-lib is a hard requirement, but
 * only so its update notifier discovers this module — that happens by author
 * metadata, with no code on this side. Borrowing the library's logger factory
 * would add a runtime coupling the module does not otherwise have, for a prefix
 * identical to the one below.
 */
const PREFIX = `${MODULE_ID} |`;

/** Guarded: preparation code logs before settings are registered. */
function debugEnabled() {
  try {
    return game.settings.get(MODULE_ID, SETTING_DEBUG) === true;
  } catch {
    return false;
  }
}

export const log = {
  info: (...args) => console.log(PREFIX, ...args),
  warn: (...args) => console.warn(PREFIX, ...args),
  error: (...args) => console.error(PREFIX, ...args),
  debug: (...args) => {
    if (debugEnabled()) console.log(PREFIX, '[debug]', ...args);
  },
};

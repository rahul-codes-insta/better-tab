// What a backup file (Settings → Backup) carries, and what it may restore.
//
// Some keys stay on this computer: sign-ins and tokens (pinterest:, gitlab:, jira:, gacc:) and
// the updater's own records (upd:). Export leaves them out, and import refuses them, because a
// backup is just a file someone can hand you: one that set upd:last could point "Update now" at
// files from anywhere.

const LOCAL_ONLY = /^(pinterest|gitlab|jira|gacc|upd):/;

/** True for a key that never leaves this computer, and is never restored from a file. */
export const isLocalOnly = (key) => LOCAL_ONLY.test(key);

/** The part of a backup file that can be restored: the main state, and saved data with a
    prefix (icon:, watch:, wx:, gh: …) that isn't local-only. Anything else is dropped. */
export function restorable(data) {
  const out = {};
  for (const [k, v] of Object.entries(data || {})) {
    if (k === 'state' || (k.includes(':') && !isLocalOnly(k))) out[k] = v;
  }
  return out;
}

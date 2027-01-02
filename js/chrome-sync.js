// Chrome sync: a copy of your setup in chrome.storage.sync, to restore on another computer.
// It holds about 100 KB, at most 8 KB per item and counted in bytes, so the setup is split into pieces.
const PIECE = 3500, MOST = 90000; // bytes
const area = () => {
  const sync = typeof chrome !== 'undefined' && chrome.storage?.sync;
  if (!sync) throw new Error('Chrome sync isn’t available here');
  return sync;
};

/** Any value as { 'bt:n', 'bt:at', 'bt:0', 'bt:1', … }. Throws when it's too big. */
export function toPieces(data, at = Date.now()) {
  // Only plain ASCII, so a piece's length is its size in bytes: é becomes \u00e9.
  const json = JSON.stringify(data).replace(/[^\x20-\x7e]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const out = { 'bt:at': at };
  let n = 0, size = 0;
  for (let i = 0; i < json.length; i += PIECE) {
    const piece = json.slice(i, i + PIECE);
    size += JSON.stringify(piece).length; // Chrome counts it as JSON, where every " takes two
    out[`bt:${n++}`] = piece;
  }
  out['bt:n'] = n;
  if (size > MOST) throw new Error(`Your setup is too big for Chrome sync (${Math.round(size / 1000)} KB of about ${MOST / 1000} KB).`);
  return out;
}
/** The value back, as { data, at }, or null when nothing was saved. */
export function fromPieces(all) {
  const n = Number(all['bt:n']);
  if (!n) return null;
  const pieces = Array.from({ length: n }, (_, i) => all[`bt:${i}`]);
  if (!pieces.every((p) => typeof p === 'string')) throw new Error('The copy in Chrome sync is incomplete. Try again in a minute.');
  return { data: JSON.parse(pieces.join('')), at: Number(all['bt:at']) || 0 };
}

export async function syncPush(data) {
  const sync = area(), pieces = toPieces(data);
  await sync.set(pieces);
  const old = Object.keys(await sync.get(null)).filter((k) => /^bt:\d+$/.test(k) && !(k in pieces));
  if (old.length) await sync.remove(old);
}
export const syncPull = async () => fromPieces(await area().get(null));
/** When it was last saved, or 0. */
export async function syncedAt() {
  try { return Number((await area().get('bt:at'))['bt:at']) || 0; } catch { return 0; }
}

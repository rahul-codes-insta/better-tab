// Small pure pieces of the page's logic, kept apart so they can be tested in Node (tests/logic.test.mjs).

/** `ids` in the saved order. Ones the saved order doesn't know go right after the one they normally follow. */
export function inOrder(ids, saved) {
  const out = [...new Set(Array.isArray(saved) ? saved : [])].filter((id) => ids.includes(id));
  ids.forEach((id, i) => {
    if (!out.includes(id)) out.splice(i ? out.indexOf(ids[i - 1]) + 1 : 0, 0, id);
  });
  return out;
}

/** `all` with the ones in `moved` put in that order; the rest keep their places. */
export function reorderSome(all, moved) {
  const next = moved.filter((id) => all.includes(id));
  return all.map((id) => (next.includes(id) ? null : id)).map((id) => id ?? next.shift());
}

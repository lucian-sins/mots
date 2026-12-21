/** Small helpers for handling DOM mutations in batches. */

/**
 * Of a set of added nodes, those that are not inside another one of them: scanning the outer node
 * already covers what is inside it, so the inner ones need no scan of their own.
 */
export function outermost<T extends { contains(other: T): boolean }>(nodes: Iterable<T>): T[] {
  const all = [...nodes];
  return all.filter((node) => !all.some((other) => other !== node && other.contains(node)));
}

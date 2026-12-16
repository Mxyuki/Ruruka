/** A copy of `items` where the item at `fromIndex` now sits at `toIndex`, the others shifted. */
export function moveItem<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  const moved = [...items];
  const [item] = moved.splice(fromIndex, 1);
  if (item === undefined) return moved;
  moved.splice(toIndex, 0, item);
  return moved;
}

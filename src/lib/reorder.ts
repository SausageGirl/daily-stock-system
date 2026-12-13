export function moveRow<T>(rows: T[], index: number, direction: -1 | 1): T[] | null {
  const target = index + direction;
  if (target < 0 || target >= rows.length) return null;
  const next = rows.slice();
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

export function sortOrders(length: number): number[] {
  return Array.from({ length }, (_, index) => (index + 1) * 10);
}

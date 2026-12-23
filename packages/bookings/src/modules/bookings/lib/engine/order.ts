export function compareText(first: string, second: string): number {
  if (first < second) return -1
  return first > second ? 1 : 0
}

/** Never render a response calculated for a different selected business date. */
export function currentAsOf<T extends { asOf: string }>(result: T | null, selectedDate: string): T | null {
  return result?.asOf === selectedDate ? result : null;
}

/** Trading day 0 is Monday 4 January 2027. Weekends are skipped. */
const START = Date.UTC(2027, 0, 4);
const DAY_MS = 86_400_000;

export function dayToDate(day: number): Date {
  const week = Math.floor(day / 5);
  const weekday = day - week * 5;
  return new Date(START + (week * 7 + weekday) * DAY_MS);
}

export function formatDate(day: number, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }): string {
  return dayToDate(day).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
}

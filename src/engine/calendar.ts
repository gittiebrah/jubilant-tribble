/** Trading day 0 is Monday 4 January 2027. Weekends are skipped. */
const START = Date.UTC(2027, 0, 4);
const DAY_MS = 86_400_000;

/**
 * The tutorial shows only day numbers, never a month or year, so the story of
 * KitKoin's founding stays timeless. While this is on, every date reads "Day N".
 */
let dayNumbersOnly = false;

export function setDayNumbersOnly(on: boolean): void {
  dayNumbersOnly = on;
}

export function dayNumbersShown(): boolean {
  return dayNumbersOnly;
}

/** "Day 1" is the player's first day. Older days just read "Earlier". */
export function dayLabel(day: number): string {
  return day >= 0 ? `Day ${day + 1}` : 'Earlier';
}

export function dayToDate(day: number): Date {
  const week = Math.floor(day / 5);
  const weekday = day - week * 5;
  return new Date(START + (week * 7 + weekday) * DAY_MS);
}

export function formatDate(day: number, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }): string {
  if (dayNumbersOnly) return dayLabel(day);
  return dayToDate(day).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
}

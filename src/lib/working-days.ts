/**
 * Working-day math for leave requests (mirrors server/src/lib/request-rules.ts).
 * Working days are Monday to Friday; dates are "YYYY-MM-DD" calendar-date keys.
 */

const toUtcDate = (dateKey: string): Date => new Date(`${dateKey.slice(0, 10)}T00:00:00Z`);

const isWorkingDay = (date: Date): boolean => date.getUTCDay() !== 0 && date.getUTCDay() !== 6;

/** Working days from start to end, both inclusive (0 when the range is invalid). */
export const countWorkingDays = (startKey: string, endKey: string): number => {
  const date = toUtcDate(startKey);
  const end = toUtcDate(endKey);
  if (Number.isNaN(date.getTime()) || Number.isNaN(end.getTime())) {
    return 0;
  }

  let count = 0;
  while (date <= end) {
    if (isWorkingDay(date)) {
      count += 1;
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return count;
};

/** The date on which a leave of `workingDays` working days starting on `startKey` ends. */
export const addWorkingDays = (startKey: string, workingDays: number): string => {
  const date = toUtcDate(startKey);
  let remaining = workingDays - (isWorkingDay(date) ? 1 : 0);
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isWorkingDay(date)) {
      remaining -= 1;
    }
  }

  return date.toISOString().slice(0, 10);
};

import { RequestStatus } from '../../../types';
import type {
  AttendanceStatTotals,
  EmployeeAttendanceEntry,
  EmployeeRequestRecord,
  RequestStatTotals,
  TeachingAttendanceSessionTotals,
} from './employeePortalTypes';

const SHIFT_START_MINUTES: Record<string, number> = {
  Morning: 8 * 60,
  Mid: 9 * 60,
  Night: 22 * 60,
  Flexible: 10 * 60,
};

const SHIFT_REQUIRED_MINUTES = 8 * 60;

const toDate = (value: string): Date => new Date(value);

const toMinutes = (date: Date): number => date.getHours() * 60 + date.getMinutes();

export const toMonthKey = (isoDateOrDateTime: string): string => {
  const date = toDate(isoDateOrDateTime);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

export const getCurrentMonthKey = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

export const formatDateLabel = (isoDate: string): string => {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(toDate(isoDate));
};

export const formatTimeLabel = (isoDateTime: string | null): string => {
  if (!isoDateTime) {
    return '--';
  }

  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(toDate(isoDateTime));
};

export const formatDateTimeLabel = (isoDateTime: string): string => {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(toDate(isoDateTime));
};

export const minutesBetween = (startIso: string, endIso: string): number => {
  const start = toDate(startIso).getTime();
  const end = toDate(endIso).getTime();
  return Math.max(0, Math.round((end - start) / 60000));
};

export const computeWorkMinutes = (entry: EmployeeAttendanceEntry): number => {
  if (entry.mode !== 'DAILY') {
    return 0;
  }

  if (!entry.timeIn || !entry.timeOut) {
    return 0;
  }

  return minutesBetween(entry.timeIn, entry.timeOut);
};

export const computeLateMinutes = (entry: EmployeeAttendanceEntry): number => {
  if (entry.mode !== 'DAILY') {
    return 0;
  }

  if (!entry.timeIn) {
    return 0;
  }

  const expected = SHIFT_START_MINUTES[entry.shift ?? 'Morning'] ?? SHIFT_START_MINUTES.Morning;
  return Math.max(0, toMinutes(toDate(entry.timeIn)) - expected);
};

export const computeUndertimeMinutes = (entry: EmployeeAttendanceEntry): number => {
  const workMinutes = computeWorkMinutes(entry);
  return Math.max(0, SHIFT_REQUIRED_MINUTES - workMinutes);
};

export const getAttendanceStats = (entries: EmployeeAttendanceEntry[]): AttendanceStatTotals => {
  return entries.reduce<AttendanceStatTotals>(
    (acc, entry) => {
      acc.totalWorkMinutes += computeWorkMinutes(entry);
      acc.totalLateMinutes += computeLateMinutes(entry);
      acc.totalUndertimeMinutes += computeUndertimeMinutes(entry);
      return acc;
    },
    {
      totalWorkMinutes: 0,
      totalLateMinutes: 0,
      totalUndertimeMinutes: 0,
    },
  );
};

export const formatDurationHms = (minutes: number): string => {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00`;
};

export const filterAttendanceByMonth = (
  entries: EmployeeAttendanceEntry[],
  monthKey: string,
): EmployeeAttendanceEntry[] => {
  return entries
    .filter((entry) => toMonthKey(entry.date) === monthKey)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
};

export const getTeachingAttendanceSessionStats = (
  entries: EmployeeAttendanceEntry[],
): TeachingAttendanceSessionTotals => {
  return entries.reduce<TeachingAttendanceSessionTotals>(
    (acc, entry) => {
      if (entry.mode !== 'TEACHING_SESSION') {
        return acc;
      }

      acc.totalSessions += 1;

      if (entry.status === 'PRESENT') {
        acc.present += 1;
      }

      if (entry.status === 'LATE') {
        acc.late += 1;
        acc.appealable += 1;
      }

      if (entry.status === 'ABSENT') {
        acc.absent += 1;
        acc.appealable += 1;
      }

      if (entry.status === 'EXCUSED') {
        acc.excused += 1;
      }

      return acc;
    },
    {
      totalSessions: 0,
      present: 0,
      late: 0,
      absent: 0,
      excused: 0,
      appealable: 0,
    },
  );
};

/** Which part of a working day an approved leave covers. */
export type LeaveDayCoverage = 'WHOLE' | 'AM' | 'PM';

export interface LeaveDayInfo {
  coverage: LeaveDayCoverage;
  /** APPROVED when any leave on the day is approved, otherwise PENDING. */
  status: RequestStatus;
}

/**
 * Working days ("YYYY-MM-DD") covered by the employee's leaves with one of `statuses`.
 * Weekends are skipped because they never count toward a leave.
 */
export const getLeaveDays = (
  requests: EmployeeRequestRecord[],
  statuses: RequestStatus[],
): Map<string, LeaveDayInfo> => {
  const leaveDays = new Map<string, LeaveDayInfo>();

  requests
    .filter((request) => request.type === 'leave' && statuses.includes(request.status))
    .forEach((request) => {
      const startKey = String(request.fields.startDate || request.scheduleFrom || '').slice(0, 10);
      const endKey = String(request.fields.endDate || request.scheduleTo || startKey).slice(0, 10);
      const date = new Date(`${startKey}T00:00:00Z`);
      const end = new Date(`${endKey}T00:00:00Z`);
      if (Number.isNaN(date.getTime()) || Number.isNaN(end.getTime())) {
        return;
      }

      const coverageLabel = String(request.fields.leaveCoverage ?? '');
      const coverage: LeaveDayCoverage = coverageLabel === 'Half Day (AM)'
        ? 'AM'
        : coverageLabel === 'Half Day (PM)'
          ? 'PM'
          : 'WHOLE';

      for (; date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
        const day = date.getUTCDay();
        if (day === 0 || day === 6) {
          continue;
        }

        const dateKey = date.toISOString().slice(0, 10);
        const existing = leaveDays.get(dateKey);
        leaveDays.set(dateKey, {
          // Two half-day leaves on the same date cover the whole day.
          coverage: existing && existing.coverage !== coverage ? 'WHOLE' : coverage,
          status: existing?.status === RequestStatus.APPROVED ? RequestStatus.APPROVED : request.status,
        });
      }
    });

  return leaveDays;
};

/** Working days covered by approved leave, for showing sessions as On Leave. */
export const getApprovedLeaveDays = (requests: EmployeeRequestRecord[]): Map<string, LeaveDayCoverage> =>
  new Map(
    Array.from(getLeaveDays(requests, [RequestStatus.APPROVED]), ([dateKey, info]) => [dateKey, info.coverage]),
  );

export const filterRequestsByMonthAndType = (
  requests: EmployeeRequestRecord[],
  monthKey: string,
  requestType?: EmployeeRequestRecord['type'],
): EmployeeRequestRecord[] => {
  return requests
    .filter((request) => toMonthKey(request.submittedAt) === monthKey)
    .filter((request) => (requestType ? request.type === requestType : true));
};

export const filterRequestsBySearch = (
  requests: EmployeeRequestRecord[],
  query: string,
): EmployeeRequestRecord[] => {
  const term = query.trim().toLowerCase();
  if (!term) {
    return requests;
  }

  return requests.filter((request) => {
    const fieldText = Object.values(request.fields)
      .flatMap((value) => {
        if (Array.isArray(value)) {
          return value;
        }
        if (value === null) {
          return [];
        }
        return [String(value)];
      })
      .join(' ')
      .toLowerCase();

    return (
      request.summary.toLowerCase().includes(term) ||
      request.type.replace('_', ' ').includes(term) ||
      fieldText.includes(term)
    );
  });
};

export const getRequestStats = (requests: EmployeeRequestRecord[]): RequestStatTotals => {
  return requests.reduce<RequestStatTotals>(
    (acc, request) => {
      acc.total += 1;
      if (request.status === RequestStatus.APPROVED) {
        acc.approved += 1;
      }
      if (request.status === RequestStatus.PENDING) {
        acc.pending += 1;
      }
      if (request.status === RequestStatus.REJECTED) {
        acc.rejected += 1;
      }
      return acc;
    },
    {
      total: 0,
      approved: 0,
      pending: 0,
      rejected: 0,
    },
  );
};

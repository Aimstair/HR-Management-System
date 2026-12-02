export type MemoStatus = 'Upcoming' | 'Sent';

export type MemoType =
  | 'Internal Memo'
  | 'Policy Memo'
  | 'Disciplinary Memo'
  | 'Memorandum Circular'
  | 'Meeting Memo';

export type RecipientType = 'All' | 'Campus' | 'School' | 'Department' | 'Employees';

export type TimeFilter = 'day' | 'week' | 'month' | 'year' | 'range';

export interface MemoRecipient {
  id: string;
  name: string;
  type: RecipientType;
  position?: string;
  avatarUrl?: string;
  meta?: string;
}

export interface MemoAcknowledge {
  id: string;
  employeeId?: string;
  name: string;
  position: string;
  avatarUrl?: string;
  acknowledgedAt: string;
}

export interface MemoRecipientStatus {
  id: string;
  name: string;
  position: string;
  avatarUrl?: string;
  /** Null until the recipient acknowledges the memo. */
  acknowledgedAt: string | null;
}

/** How many of a memo's recipients have acknowledged it (computed by the API). */
export interface MemoAcknowledgementSummary {
  acknowledged: number;
  total: number;
  /** Every recipient's status when there are 20 or fewer, null when there are more. */
  recipients?: MemoRecipientStatus[] | null;
}

export interface MemoItem {
  id: string;
  memoType: MemoType;
  to: MemoRecipient[];
  agenda: string;
  content: string;
  attachments: string[];
  dateCreated: string;
  effectiveDate: string;
  status: MemoStatus;
  acknowledgements: MemoAcknowledge[];
  /** HR portal only; null for informational memos, which need no acknowledgement. */
  acknowledgementSummary?: MemoAcknowledgementSummary | null;
  /** Set by the API from the memo type; see ACKNOWLEDGEMENT_REQUIRED_MEMO_TYPES. */
  requiresAcknowledgement?: boolean;
}

export interface MemoFilterState {
  search: string;
  status: 'all' | MemoStatus;
  timeFilter: TimeFilter;
  selectedMonth: string;
  selectedYear: string;
  rangeStart: string;
  rangeEnd: string;
}

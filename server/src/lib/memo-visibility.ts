import type { Memo, Prisma } from '@prisma/client';
import { prisma } from './prisma.js';
import type { AuthTokenPayload } from '../types/auth.js';
import { getScopedSchoolId } from './scope-filters.js';

/**
 * Memos an HR account may see: head HR sees everything, campus HR sees memos
 * addressed to its campus (or anything inside it) plus organization-wide memos.
 */
export const getAdminMemoWhere = (auth: AuthTokenPayload): Prisma.MemoWhereInput => {
  if (auth.role === 'ROLE_HEAD_HR') {
    return {};
  }

  return {
    OR: [
      { campusId: getScopedSchoolId(auth) },
      { scopeType: 'GLOBAL', campusId: null },
    ],
  };
};

/** Employees an HR account may count on a memo: campus HR only its own campus's employees. */
export const getAdminEmployeeScope = (auth: AuthTokenPayload): Prisma.UserWhereInput => {
  if (auth.role === 'ROLE_HEAD_HR') {
    return {};
  }

  return { schoolId: getScopedSchoolId(auth) };
};

/**
 * Acknowledgements an HR account may see on a memo: campus HR only sees its own
 * campus's employees (relevant for organization-wide memos).
 */
export const getAdminAcknowledgementWhere = (
  auth: AuthTokenPayload,
): Prisma.MemoAcknowledgementWhereInput => {
  if (auth.role === 'ROLE_HEAD_HR') {
    return {};
  }

  return { employee: getAdminEmployeeScope(auth) };
};

/**
 * Memos a user may see and acknowledge in the employee portal. A memo reaches the
 * user when it is addressed to them directly, or when it is a group memo
 * (no individual recipient) for the whole organization, their campus, one of
 * their schools, or their department.
 */
export const getEmployeeMemoWhere = async (userId: string): Promise<Prisma.MemoWhereInput> => {
  const user = await prisma.user.findUnique({
    where: { userId },
    select: {
      schoolId: true,
      departmentId: true,
      departmentModel: { select: { schoolId: true } },
      teachingAssignments: { select: { schoolId: true } },
    },
  });

  const directMemo: Prisma.MemoWhereInput = { recipientEmployeeId: userId };
  if (!user) {
    return directMemo;
  }

  const schoolIds = Array.from(
    new Set(
      [user.departmentModel?.schoolId, ...user.teachingAssignments.map((row) => row.schoolId)].filter(
        (id): id is string => Boolean(id),
      ),
    ),
  );

  const groupMemo = (where: Prisma.MemoWhereInput): Prisma.MemoWhereInput => ({
    recipientEmployeeId: null,
    ...where,
  });

  const audiences: Prisma.MemoWhereInput[] = [
    directMemo,
    groupMemo({ scopeType: 'GLOBAL', campusId: null, schoolId: null, departmentId: null }),
  ];

  if (user.schoolId) {
    // Campus-wide memos, including campus HR's "All" memos.
    audiences.push(groupMemo({ campusId: user.schoolId, schoolId: null, departmentId: null }));
  }

  if (schoolIds.length > 0) {
    audiences.push(groupMemo({ schoolId: { in: schoolIds }, departmentId: null }));
  }

  if (user.departmentId) {
    audiences.push(groupMemo({ departmentId: user.departmentId }));
  }

  return { OR: audiences };
};

type MemoAudienceFields = Pick<
  Memo,
  'memoId' | 'recipientEmployeeId' | 'scopeType' | 'campusId' | 'schoolId' | 'departmentId'
>;

/**
 * Active employees a memo is addressed to: the inverse of getEmployeeMemoWhere above,
 * so keep the two in sync.
 */
export const getMemoAudienceWhere = (memo: MemoAudienceFields): Prisma.UserWhereInput => {
  const employees: Prisma.UserWhereInput = { role: 'ROLE_EMPLOYEE', isActive: true };

  if (memo.recipientEmployeeId) {
    return { ...employees, userId: memo.recipientEmployeeId };
  }

  if (memo.departmentId) {
    return { ...employees, departmentId: memo.departmentId };
  }

  if (memo.schoolId) {
    return {
      ...employees,
      OR: [
        { departmentModel: { schoolId: memo.schoolId } },
        { teachingAssignments: { some: { schoolId: memo.schoolId } } },
      ],
    };
  }

  if (memo.campusId) {
    return { ...employees, schoolId: memo.campusId };
  }

  return memo.scopeType === 'GLOBAL' ? employees : { userId: { in: [] } };
};

/** Memos with at most this many recipients list each recipient's acknowledgement status for HR. */
export const MEMO_RECIPIENT_LIST_LIMIT = 20;

export interface MemoRecipientStatus {
  id: string;
  name: string;
  position: string;
  avatarUrl?: string;
  acknowledgedAt: string | null;
}

/**
 * "N of M acknowledged" for a memo: M is the memo's audience (narrowed by `scope`, e.g.
 * campus HR's campus) and N is how many of them have acknowledged it. With
 * `includeRecipients`, `recipients` lists everyone's status when M is at most
 * MEMO_RECIPIENT_LIST_LIMIT and is null when M is larger.
 */
export const getMemoAcknowledgementSummary = async (
  memo: MemoAudienceFields,
  { scope = {}, includeRecipients = false }: { scope?: Prisma.UserWhereInput; includeRecipients?: boolean } = {},
): Promise<{ acknowledged: number; total: number; recipients?: MemoRecipientStatus[] | null }> => {
  const audience: Prisma.UserWhereInput = { AND: [getMemoAudienceWhere(memo), scope] };
  const [total, acknowledged] = await Promise.all([
    prisma.user.count({ where: audience }),
    prisma.user.count({
      where: { AND: [audience, { memoAcknowledgements: { some: { memoId: memo.memoId } } }] },
    }),
  ]);

  if (!includeRecipients) {
    return { acknowledged, total };
  }

  if (total > MEMO_RECIPIENT_LIST_LIMIT) {
    return { acknowledged, total, recipients: null };
  }

  const recipients = await prisma.user.findMany({
    where: audience,
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: {
      userId: true,
      firstName: true,
      lastName: true,
      position: true,
      profileImage: true,
      memoAcknowledgements: { where: { memoId: memo.memoId }, select: { acknowledgedAt: true } },
    },
  });

  return {
    acknowledged,
    total,
    recipients: recipients.map((recipient) => ({
      id: recipient.userId,
      name: `${recipient.firstName} ${recipient.lastName}`.trim(),
      position: recipient.position ?? 'Unassigned',
      avatarUrl: recipient.profileImage ?? undefined,
      acknowledgedAt: recipient.memoAcknowledgements[0]?.acknowledgedAt.toISOString() ?? null,
    })),
  };
};

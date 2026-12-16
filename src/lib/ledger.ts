import type {
  ActivityItem,
  BalanceSummary,
  Expense,
  ExpenseSplit,
  Loan,
  PairwiseDebt,
  RoomMember,
  RoommateNetStanding,
  Settlement,
} from '../types/roomsplit';

const toPaise = (rupees: number): number => Math.round(rupees * 100);
const fromPaise = (paise: number): number => Math.round(paise) / 100;

/**
 * Splits `amount` equally across `participantIds` ONLY, distributing any leftover
 * paise deterministically across the first N participants so the sum matches exact amount.
 */
export function calculateEqualSplits(amount: number, participantIds: string[]): ExpenseSplit[] {
  const uniqueIds = Array.from(new Set(participantIds.filter(Boolean)));
  const totalPaise = toPaise(amount);
  if (uniqueIds.length === 0 || totalPaise <= 0 || !Number.isFinite(amount)) {
    return [];
  }

  const count = uniqueIds.length;
  const basePaise = Math.floor(totalPaise / count);
  const remainder = totalPaise % count;

  return uniqueIds.map((memberId, index) => ({
    memberId,
    amount: fromPaise(basePaise + (index < remainder ? 1 : 0)),
  }));
}

/**
 * Computes exact pairwise balances across consumption-only expenses, recorded settlements,
 * and active loans (net of partial repayments).
 */
export function computeBalances(
  members: RoomMember[],
  expenses: Expense[],
  settlements: Settlement[],
  loans: Loan[],
  currentMemberId: string,
): BalanceSummary {
  const memberIds = new Set(members.map((m) => m.id));
  // Directed matrices in integer paise: map[from][to] = amount `from` owes `to`
  const expGross = new Map<string, Map<string, number>>();
  const loanGross = new Map<string, Map<string, number>>();

  const addEdge = (matrix: Map<string, Map<string, number>>, from: string, to: string, paise: number) => {
    if (!from || !to || from === to || paise === 0) return;
    if (!matrix.has(from)) matrix.set(from, new Map());
    const row = matrix.get(from)!;
    row.set(to, (row.get(to) ?? 0) + paise);
  };

  // 1. Consumption-only expense splits
  for (const exp of expenses) {
    if (!memberIds.has(exp.payerMemberId)) continue;
    const splits =
      exp.splits && exp.splits.length > 0
        ? exp.splits
        : calculateEqualSplits(exp.amount, exp.participantIds);

    for (const split of splits) {
      if (!memberIds.has(split.memberId)) continue;
      if (split.memberId !== exp.payerMemberId) {
        addEdge(expGross, split.memberId, exp.payerMemberId, toPaise(split.amount));
      }
    }
  }

  // 2. Settlements reduce expense/global obligation from `from` to `to`
  for (const st of settlements) {
    if (!memberIds.has(st.fromMemberId) || !memberIds.has(st.toMemberId)) continue;
    // Paying `to` reduces `from -> to` (equivalent to `to -> from` credit)
    addEdge(expGross, st.toMemberId, st.fromMemberId, toPaise(st.amount));
  }

  // 3. Loans & Borrows (minus partial repayments)
  for (const loan of loans) {
    if (!memberIds.has(loan.lenderMemberId) || !memberIds.has(loan.borrowerMemberId)) continue;
    if (loan.status === 'settled') continue;
    const totalPaise = toPaise(loan.amount);
    const repaidFromList = (loan.repayments ?? []).reduce((sum, r) => sum + toPaise(r.amount), 0);
    const repaidPaise = Math.max(toPaise(loan.repaidAmount ?? 0), repaidFromList);
    const remainingPaise = Math.max(0, totalPaise - repaidPaise);
    if (remainingPaise > 0) {
      addEdge(loanGross, loan.borrowerMemberId, loan.lenderMemberId, remainingPaise);
    }
  }

  const getDirected = (matrix: Map<string, Map<string, number>>, from: string, to: string) =>
    matrix.get(from)?.get(to) ?? 0;

  const pairwiseDebts: PairwiseDebt[] = [];
  const memberList = members;

  for (let i = 0; i < memberList.length; i++) {
    for (let j = i + 1; j < memberList.length; j++) {
      const a = memberList[i].id;
      const b = memberList[j].id;

      const expNetAB = getDirected(expGross, a, b) - getDirected(expGross, b, a);
      const loanNetAB = getDirected(loanGross, a, b) - getDirected(loanGross, b, a);
      const totalNetAB = expNetAB + loanNetAB;

      if (totalNetAB > 0) {
        pairwiseDebts.push({
          fromMemberId: a,
          toMemberId: b,
          amount: fromPaise(totalNetAB),
          expenseComponent: fromPaise(expNetAB),
          loanComponent: fromPaise(loanNetAB),
        });
      } else if (totalNetAB < 0) {
        pairwiseDebts.push({
          fromMemberId: b,
          toMemberId: a,
          amount: fromPaise(-totalNetAB),
          expenseComponent: fromPaise(-expNetAB),
          loanComponent: fromPaise(-loanNetAB),
        });
      }
    }
  }

  pairwiseDebts.sort((a, b) => b.amount - a.amount);

  let totalYouOwePaise = 0;
  let totalOwedToYouPaise = 0;
  let pendingSettlementsCount = 0;

  for (const debt of pairwiseDebts) {
    if (debt.amount > 0) pendingSettlementsCount++;
    if (debt.fromMemberId === currentMemberId) {
      totalYouOwePaise += toPaise(debt.amount);
    } else if (debt.toMemberId === currentMemberId) {
      totalOwedToYouPaise += toPaise(debt.amount);
    }
  }

  const roommateStandings: RoommateNetStanding[] = memberList
    .filter((m) => m.id !== currentMemberId)
    .map((member) => {
      const theyOweMe = pairwiseDebts.find(
        (d) => d.fromMemberId === member.id && d.toMemberId === currentMemberId,
      );
      if (theyOweMe) {
        return {
          member,
          netAmount: theyOweMe.amount,
          expenseNet: theyOweMe.expenseComponent,
          loanNet: theyOweMe.loanComponent,
        };
      }
      const iOweThem = pairwiseDebts.find(
        (d) => d.fromMemberId === currentMemberId && d.toMemberId === member.id,
      );
      if (iOweThem) {
        return {
          member,
          netAmount: -iOweThem.amount,
          expenseNet: -iOweThem.expenseComponent,
          loanNet: -iOweThem.loanComponent,
        };
      }
      return {
        member,
        netAmount: 0,
        expenseNet: 0,
        loanNet: 0,
      };
    })
    .sort((a, b) => Math.abs(b.netAmount) - Math.abs(a.netAmount));

  const totalYouOwe = fromPaise(totalYouOwePaise);
  const totalOwedToYou = fromPaise(totalOwedToYouPaise);
  const netBalance = fromPaise(totalOwedToYouPaise - totalYouOwePaise);

  return {
    totalYouOwe,
    totalOwedToYou,
    netBalance,
    pendingSettlementsCount,
    pairwiseDebts,
    roommateStandings,
  };
}

export function computeMonthlySpend(expenses: Expense[], yearMonth: string): number {
  const totalPaise = expenses
    .filter((e) => e.date.startsWith(yearMonth))
    .reduce((sum, e) => sum + toPaise(e.amount), 0);
  return fromPaise(totalPaise);
}

export function buildActivityFeed(
  expenses: Expense[],
  loans: Loan[],
  settlements: Settlement[],
): ActivityItem[] {
  const items: ActivityItem[] = [
    ...expenses.map((data) => ({
      kind: 'expense' as const,
      id: data.id,
      date: data.date,
      createdAt: data.createdAt,
      data,
    })),
    ...loans.map((data) => ({
      kind: 'loan' as const,
      id: data.id,
      date: data.date,
      createdAt: data.createdAt,
      data,
    })),
    ...settlements.map((data) => ({
      kind: 'settlement' as const,
      id: data.id,
      date: data.date,
      createdAt: data.createdAt,
      data,
    })),
  ];

  return items.sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function canCancelExpense(
  expense: Pick<Expense, 'createdBy'>,
  actor: { isDemoMode: boolean; currentMemberId: string; currentUid?: string },
): boolean {
  if (!expense.createdBy) return false;
  if (actor.isDemoMode) {
    return (
      expense.createdBy === actor.currentMemberId ||
      Boolean(actor.currentUid && expense.createdBy === actor.currentUid)
    );
  }
  return Boolean(actor.currentUid && expense.createdBy === actor.currentUid);
}

export function formatCurrency(amount: number, currencySymbol = '₹'): string {
  const abs = Math.abs(amount);
  const hasDecimals = Math.round(abs * 100) % 100 !== 0;
  const formatted = abs.toLocaleString('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? '-' : ''}${currencySymbol}${formatted}`;
}

export type UpiProvider = 'default' | 'gpay' | 'phonepe' | 'paytm' | 'bhim';

export function buildUpiDeepLink(params: {
  upiId: string;
  recipientName: string;
  amount: number;
  note?: string;
  provider?: UpiProvider;
}): string {
  const cleanAmount = Math.max(0.01, params.amount).toFixed(2);
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: params.recipientName.trim(),
    am: cleanAmount,
    cu: 'INR',
    tn: (params.note || 'RoomSplit settlement').slice(0, 60),
  }).toString();

  switch (params.provider) {
    case 'gpay':
      return `tez://upi/pay?${query}`;
    case 'phonepe':
      return `phonepe://pay?${query}`;
    case 'paytm':
      return `paytmmp://pay?${query}`;
    case 'bhim':
      return `bhim://upi/pay?${query}`;
    default:
      return `upi://pay?${query}`;
  }
}

const escapeCsvCell = (value: string): string => {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

export function exportRecordsToCsv(
  items: ActivityItem[],
  memberMap: Map<string, RoomMember>,
  currencySymbol = '₹',
): string {
  const headers = [
    'Date',
    'Type',
    'Title / Reason',
    'Category',
    'Paid / Lent By',
    'Consumers / Borrower',
    `Total (${currencySymbol})`,
    'Exact Splits',
    'Status',
  ];

  const rows = items.map((item) => {
    if (item.kind === 'expense') {
      const e = item.data;
      const payer = memberMap.get(e.payerMemberId)?.name ?? 'Unknown';
      const consumers = e.participantIds
        .map((id) => memberMap.get(id)?.name ?? 'Unknown')
        .join('; ');
      const splitDetails = e.splits
        .map((s) => `${memberMap.get(s.memberId)?.name ?? 'Unknown'}: ${currencySymbol}${s.amount.toFixed(2)}`)
        .join(' | ');
      return [
        e.date,
        'Expense',
        e.title,
        e.category,
        payer,
        consumers,
        e.amount.toFixed(2),
        splitDetails,
        'Split Recorded',
      ];
    }
    if (item.kind === 'loan') {
      const l = item.data;
      const lender = memberMap.get(l.lenderMemberId)?.name ?? 'Unknown';
      const borrower = memberMap.get(l.borrowerMemberId)?.name ?? 'Unknown';
      const remaining = Math.max(0, l.amount - l.repaidAmount);
      return [
        l.date,
        'Loan',
        l.reason || 'Personal Loan',
        'Loan',
        lender,
        borrower,
        l.amount.toFixed(2),
        `Repaid: ${currencySymbol}${l.repaidAmount.toFixed(2)} | Due: ${currencySymbol}${remaining.toFixed(2)}`,
        l.status,
      ];
    }
    const s = item.data;
    const from = memberMap.get(s.fromMemberId)?.name ?? 'Unknown';
    const to = memberMap.get(s.toMemberId)?.name ?? 'Unknown';
    return [
      s.date,
      'Settlement',
      s.note || 'UPI Settlement',
      'Settlement',
      from,
      to,
      s.amount.toFixed(2),
      `${from} -> ${to}: ${currencySymbol}${s.amount.toFixed(2)}`,
      'settled',
    ];
  });

  return [headers, ...rows]
    .map((row) => row.map((cell) => escapeCsvCell(String(cell))).join(','))
    .join('\n');
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

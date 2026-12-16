export type ExpenseCategory =
  | 'Grocery'
  | 'Vegetables'
  | 'Non-Veg'
  | 'Dairy'
  | 'Snacks'
  | 'Household'
  | 'Bill'
  | 'Other';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Grocery',
  'Vegetables',
  'Non-Veg',
  'Dairy',
  'Snacks',
  'Household',
  'Bill',
  'Other',
];

export interface RoomMember {
  id: string;
  uid?: string | null;
  name: string;
  upiId?: string;
  avatarColor: string;
  role: 'admin' | 'member';
  joinedAt: string;
}

export interface Room {
  id: string;
  name: string;
  currency: string;
  inviteCode: string;
  photoUrl?: string;
  createdBy: string;
  memberUids: string[];
  createdAt: string;
}

export interface ExpenseSplit {
  memberId: string;
  amount: number;
}

export interface Expense {
  id: string;
  roomId: string;
  payerMemberId: string;
  amount: number;
  title: string;
  category: ExpenseCategory;
  date: string; // YYYY-MM-DD
  photoUrl?: string;
  participantIds: string[];
  splits: ExpenseSplit[];
  createdBy: string;
  createdAt: string;
}

export interface Settlement {
  id: string;
  roomId: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
  upiApp?: string;
  createdBy: string;
  createdAt: string;
}

export interface LoanRepayment {
  id: string;
  amount: number;
  date: string;
  note?: string;
  createdBy: string;
}

export type LoanStatus = 'pending' | 'partial' | 'settled';

export interface Loan {
  id: string;
  roomId: string;
  lenderMemberId: string;
  borrowerMemberId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  reason?: string;
  status: LoanStatus;
  repaidAmount: number;
  repayments: LoanRepayment[];
  createdBy: string;
  createdAt: string;
}

export interface PairwiseDebt {
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  expenseComponent: number;
  loanComponent: number;
}

export interface RoommateNetStanding {
  member: RoomMember;
  /** Positive = they owe current user. Negative = current user owes them. */
  netAmount: number;
  expenseNet: number;
  loanNet: number;
}

export interface BalanceSummary {
  totalYouOwe: number;
  totalOwedToYou: number;
  netBalance: number;
  pendingSettlementsCount: number;
  pairwiseDebts: PairwiseDebt[];
  roommateStandings: RoommateNetStanding[];
}

export type ActivityItem =
  | { kind: 'expense'; id: string; date: string; createdAt: string; data: Expense }
  | { kind: 'loan'; id: string; date: string; createdAt: string; data: Loan }
  | { kind: 'settlement'; id: string; date: string; createdAt: string; data: Settlement };

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildActivityFeed,
  buildUpiDeepLink,
  calculateEqualSplits,
  canCancelExpense,
  computeBalances,
  computeMonthlySpend,
  exportRecordsToCsv,
} from './ledger';
import type { Expense, Loan, RoomMember, Settlement } from '../types/roomsplit';

const members: RoomMember[] = [
  { id: 'm1', name: 'Aarav', upiId: 'aarav@okicici', avatarColor: '#14B8A6', role: 'admin', joinedAt: '2026-01-01' },
  { id: 'm2', name: 'Priya', upiId: 'priya@ybl', avatarColor: '#8B5CF6', role: 'member', joinedAt: '2026-01-01' },
  { id: 'm3', name: 'Rohan', upiId: 'rohan@paytm', avatarColor: '#F59E0B', role: 'member', joinedAt: '2026-01-01' },
  { id: 'm4', name: 'Sneha', upiId: 'sneha@okaxis', avatarColor: '#EC4899', role: 'member', joinedAt: '2026-01-01' },
];

test('calculateEqualSplits splits only among selected participants with exact paise rounding', () => {
  const splits = calculateEqualSplits(100, ['m1', 'm2', 'm3']);
  assert.equal(splits.length, 3);
  assert.deepEqual(
    splits.map((s) => s.amount),
    [33.34, 33.33, 33.33],
  );
  const sum = splits.reduce((acc, s) => acc + Math.round(s.amount * 100), 0);
  assert.equal(sum, 10000);
});

test('consumption-only expense does not charge non-consuming roommates', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      roomId: 'r1',
      payerMemberId: 'm1', // Aarav paid ₹600
      amount: 600,
      title: 'Chicken & Masala',
      category: 'Non-Veg',
      date: '2026-12-10',
      participantIds: ['m1', 'm2'], // Only Aarav and Priya ate it
      splits: calculateEqualSplits(600, ['m1', 'm2']),
      createdBy: 'm1',
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];

  const summary = computeBalances(members, expenses, [], [], 'm1');
  assert.equal(summary.totalOwedToYou, 300);
  assert.equal(summary.totalYouOwe, 0);
  assert.equal(summary.netBalance, 300);

  const priya = summary.roommateStandings.find((s) => s.member.id === 'm2');
  const rohan = summary.roommateStandings.find((s) => s.member.id === 'm3');
  const sneha = summary.roommateStandings.find((s) => s.member.id === 'm4');
  assert.equal(priya?.netAmount, 300);
  assert.equal(rohan?.netAmount, 0);
  assert.equal(sneha?.netAmount, 0);
});

test('partial settlement and loans combine accurately into global pairwise balances', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      roomId: 'r1',
      payerMemberId: 'm2', // Priya paid ₹800 for Aarav & Priya
      amount: 800,
      title: 'Groceries',
      category: 'Grocery',
      date: '2026-12-10',
      participantIds: ['m1', 'm2'],
      splits: calculateEqualSplits(800, ['m1', 'm2']),
      createdBy: 'm2',
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];

  // Aarav pays ₹150 partial settlement to Priya -> Aarav still owes ₹250 from expenses
  const settlements: Settlement[] = [
    {
      id: 's1',
      roomId: 'r1',
      fromMemberId: 'm1',
      toMemberId: 'm2',
      amount: 150,
      date: '2026-12-11',
      createdBy: 'm1',
      createdAt: '2026-12-11T12:00:00Z',
    },
  ];

  // Priya borrowed ₹1,000 from Aarav, repaid ₹400 -> Priya owes Aarav ₹600 on loan
  const loans: Loan[] = [
    {
      id: 'l1',
      roomId: 'r1',
      lenderMemberId: 'm1',
      borrowerMemberId: 'm2',
      amount: 1000,
      date: '2026-12-09',
      reason: 'Cab & train ticket',
      status: 'partial',
      repaidAmount: 400,
      repayments: [
        { id: 'r1', amount: 400, date: '2026-12-10', createdBy: 'm2' },
      ],
      createdBy: 'm1',
      createdAt: '2026-12-09T09:00:00Z',
    },
  ];

  // Net: Priya owes Aarav ₹600 (loan) - ₹250 (expense) = ₹350
  const summary = computeBalances(members, expenses, settlements, loans, 'm1');
  assert.equal(summary.totalOwedToYou, 350);
  assert.equal(summary.totalYouOwe, 0);
  assert.equal(summary.netBalance, 350);

  const priya = summary.roommateStandings.find((s) => s.member.id === 'm2');
  assert.equal(priya?.netAmount, 350);
  assert.equal(priya?.expenseNet, -250);
  assert.equal(priya?.loanNet, 600);
});

test('only the person who added an expense can cancel it, and removing adapts all calculations', () => {
  const expByAarav: Expense = {
    id: 'e-mistake',
    roomId: 'r1',
    payerMemberId: 'm2', // Even if logged with Priya as payer, Aarav added it
    amount: 900,
    title: 'Mistaken duplicate order',
    category: 'Snacks',
    date: '2026-12-16',
    participantIds: ['m1', 'm2', 'm3'],
    splits: calculateEqualSplits(900, ['m1', 'm2', 'm3']),
    createdBy: 'uid-aarav',
    createdAt: '2026-12-16T05:00:00Z',
  };

  assert.equal(
    canCancelExpense(expByAarav, { isDemoMode: false, currentMemberId: 'm1', currentUid: 'uid-aarav' }),
    true,
  );
  assert.equal(
    canCancelExpense(expByAarav, { isDemoMode: false, currentMemberId: 'm2', currentUid: 'uid-priya' }),
    false,
  );
  assert.equal(
    canCancelExpense(
      { createdBy: 'm2' },
      { isDemoMode: true, currentMemberId: 'm1' },
    ),
    false,
  );
  assert.equal(
    canCancelExpense(
      { createdBy: 'm2' },
      { isDemoMode: true, currentMemberId: 'm2' },
    ),
    true,
  );

  const baseExpense: Expense = {
    id: 'e-keep',
    roomId: 'r1',
    payerMemberId: 'm1',
    amount: 400,
    title: 'Milk & Bread',
    category: 'Grocery',
    date: '2026-12-15',
    participantIds: ['m1', 'm2'],
    splits: calculateEqualSplits(400, ['m1', 'm2']),
    createdBy: 'uid-aarav',
    createdAt: '2026-12-15T10:00:00Z',
  };

  const withMistake = [expByAarav, baseExpense];
  const beforeCancel = computeBalances(members, withMistake, [], [], 'm1');
  assert.equal(computeMonthlySpend(withMistake, '2026-12'), 1300);
  assert.equal(beforeCancel.netBalance, -100); // +200 from baseExpense - 300 owed to Priya on expByAarav

  // After Aarav cancels expByAarav
  const afterList = withMistake.filter((e) => e.id !== 'e-mistake');
  const afterCancel = computeBalances(members, afterList, [], [], 'm1');
  assert.equal(computeMonthlySpend(afterList, '2026-12'), 400);
  assert.equal(afterCancel.netBalance, 200);
  assert.equal(afterCancel.totalOwedToYou, 200);
  assert.equal(afterCancel.totalYouOwe, 0);
  assert.equal(buildActivityFeed(afterList, [], []).length, 1);
});

test('buildUpiDeepLink formats INR deep link cleanly', () => {
  const url = buildUpiDeepLink({
    upiId: 'priya@ybl',
    recipientName: 'Priya Sharma',
    amount: 245.5,
    note: 'December groceries',
    provider: 'gpay',
  });
  assert.ok(url.startsWith('tez://upi/pay?'));
  assert.ok(url.includes('pa=priya%40ybl'));
  assert.ok(url.includes('am=245.50'));
  assert.ok(url.includes('cu=INR'));
});

test('exportRecordsToCsv escapes commas and formula prefixes safely', () => {
  const csv = exportRecordsToCsv(
    [
      {
        kind: 'expense',
        id: 'e1',
        date: '2026-12-12',
        createdAt: '2026-12-12T10:00:00Z',
        data: {
          id: 'e1',
          roomId: 'r1',
          payerMemberId: 'm1',
          amount: 480,
          title: '=Tomatoes, onions & chicken',
          category: 'Non-Veg',
          date: '2026-12-12',
          participantIds: ['m1', 'm2'],
          splits: calculateEqualSplits(480, ['m1', 'm2']),
          createdBy: 'm1',
          createdAt: '2026-12-12T10:00:00Z',
        },
      },
    ],
    new Map(members.map((m) => [m.id, m])),
  );

  assert.ok(csv.includes('"\'=Tomatoes, onions & chicken"'));
  assert.ok(csv.includes('Aarav: ₹240.00 | Priya: ₹240.00'));
});

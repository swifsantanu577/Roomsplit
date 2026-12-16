import type { Expense, Loan, Room, RoomMember, Settlement } from '../types/roomsplit';
import { calculateEqualSplits } from './ledger';

export const ROOM_COVER_ASSET = '/src/assets/images/room_cover_apartment_1797408637757.jpg';

export const AVATAR_PALETTE = [
  '#14B8A6',
  '#8B5CF6',
  '#38BDF8',
  '#F59E0B',
  '#EC4899',
  '#10B981',
  '#6366F1',
  '#F97316',
];

const todayIso = () => new Date().toISOString().slice(0, 10);
const daysAgoIso = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};

export interface DemoState {
  rooms: Room[];
  activeRoomId: string;
  currentMemberIdByRoom: Record<string, string>;
  membersByRoom: Record<string, RoomMember[]>;
  expensesByRoom: Record<string, Expense[]>;
  settlementsByRoom: Record<string, Settlement[]>;
  loansByRoom: Record<string, Loan[]>;
}

export function createInitialDemoState(): DemoState {
  const roomId = 'demo-koramangala-4bhk';
  const secondRoomId = 'demo-goa-weekend';

  const membersRoom1: RoomMember[] = [
    {
      id: 'mem-aarav',
      uid: 'demo-user',
      name: 'Aarav (You)',
      upiId: 'aarav.mehta@okicici',
      avatarColor: '#14B8A6',
      role: 'admin',
      joinedAt: daysAgoIso(30),
    },
    {
      id: 'mem-priya',
      name: 'Priya Nair',
      upiId: 'priya.nair@ybl',
      avatarColor: '#8B5CF6',
      role: 'member',
      joinedAt: daysAgoIso(29),
    },
    {
      id: 'mem-rohan',
      name: 'Rohan Verma',
      upiId: 'rohan.verma@paytm',
      avatarColor: '#F59E0B',
      role: 'member',
      joinedAt: daysAgoIso(28),
    },
    {
      id: 'mem-sneha',
      name: 'Sneha Kulkarni',
      upiId: 'sneha.k@okaxis',
      avatarColor: '#EC4899',
      role: 'member',
      joinedAt: daysAgoIso(25),
    },
  ];

  const expensesRoom1: Expense[] = [
    {
      id: 'exp-1',
      roomId,
      payerMemberId: 'mem-aarav',
      amount: 640,
      title: 'Tomatoes, onions & chicken',
      category: 'Non-Veg',
      date: todayIso(),
      participantIds: ['mem-aarav', 'mem-rohan'], // Only Aarav and Rohan eat non-veg!
      splits: calculateEqualSplits(640, ['mem-aarav', 'mem-rohan']),
      createdBy: 'mem-aarav',
      createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    },
    {
      id: 'exp-2',
      roomId,
      payerMemberId: 'mem-priya',
      amount: 2400,
      title: 'BESCOM Electricity & Wi-Fi',
      category: 'Bill',
      date: daysAgoIso(1),
      participantIds: ['mem-aarav', 'mem-priya', 'mem-rohan', 'mem-sneha'],
      splits: calculateEqualSplits(2400, ['mem-aarav', 'mem-priya', 'mem-rohan', 'mem-sneha']),
      createdBy: 'mem-priya',
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: 'exp-3',
      roomId,
      payerMemberId: 'mem-sneha',
      amount: 330,
      title: 'Nandini Milk, Paneer & Curd',
      category: 'Dairy',
      date: daysAgoIso(2),
      participantIds: ['mem-priya', 'mem-sneha', 'mem-aarav'], // Rohan is lactose-free
      splits: calculateEqualSplits(330, ['mem-priya', 'mem-sneha', 'mem-aarav']),
      createdBy: 'mem-sneha',
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: 'exp-4',
      roomId,
      payerMemberId: 'mem-aarav',
      amount: 450,
      title: 'Zepto Fresh Vegetables & Coriander',
      category: 'Vegetables',
      date: daysAgoIso(4),
      participantIds: ['mem-aarav', 'mem-priya', 'mem-sneha'],
      splits: calculateEqualSplits(450, ['mem-aarav', 'mem-priya', 'mem-sneha']),
      createdBy: 'mem-aarav',
      createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    },
    {
      id: 'exp-5',
      roomId,
      payerMemberId: 'mem-rohan',
      amount: 520,
      title: 'Vim Gel, Garbage Bags & Tissue',
      category: 'Household',
      date: daysAgoIso(6),
      participantIds: ['mem-aarav', 'mem-priya', 'mem-rohan', 'mem-sneha'],
      splits: calculateEqualSplits(520, ['mem-aarav', 'mem-priya', 'mem-rohan', 'mem-sneha']),
      createdBy: 'mem-rohan',
      createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
    },
  ];

  const loansRoom1: Loan[] = [
    {
      id: 'loan-1',
      roomId,
      lenderMemberId: 'mem-aarav',
      borrowerMemberId: 'mem-rohan',
      amount: 1500,
      date: daysAgoIso(3),
      reason: 'Tatkal train ticket to Pune',
      status: 'partial',
      repaidAmount: 500,
      repayments: [
        {
          id: 'rep-1',
          amount: 500,
          date: daysAgoIso(1),
          note: 'First UPI transfer',
          createdBy: 'mem-rohan',
        },
      ],
      createdBy: 'mem-aarav',
      createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
      id: 'loan-2',
      roomId,
      lenderMemberId: 'mem-priya',
      borrowerMemberId: 'mem-aarav',
      amount: 400,
      date: daysAgoIso(5),
      reason: 'Cash for maid salary split',
      status: 'pending',
      repaidAmount: 0,
      repayments: [],
      createdBy: 'mem-priya',
      createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    },
  ];

  const settlementsRoom1: Settlement[] = [
    {
      id: 'set-1',
      roomId,
      fromMemberId: 'mem-sneha',
      toMemberId: 'mem-aarav',
      amount: 150,
      date: daysAgoIso(1),
      note: 'Partial settle via GPay',
      upiApp: 'gpay',
      createdBy: 'mem-sneha',
      createdAt: new Date(Date.now() - 86400000 * 1.2).toISOString(),
    },
  ];

  const membersRoom2: RoomMember[] = [
    {
      id: 'mem2-aarav',
      uid: 'demo-user',
      name: 'Aarav (You)',
      upiId: 'aarav.mehta@okicici',
      avatarColor: '#14B8A6',
      role: 'admin',
      joinedAt: daysAgoIso(15),
    },
    {
      id: 'mem2-kabir',
      name: 'Kabir Rao',
      upiId: 'kabir.rao@ybl',
      avatarColor: '#38BDF8',
      role: 'member',
      joinedAt: daysAgoIso(15),
    },
  ];

  const expensesRoom2: Expense[] = [
    {
      id: 'exp2-1',
      roomId: secondRoomId,
      payerMemberId: 'mem2-kabir',
      amount: 1800,
      title: 'Scooter Rental & Fuel',
      category: 'Other',
      date: daysAgoIso(10),
      participantIds: ['mem2-aarav', 'mem2-kabir'],
      splits: calculateEqualSplits(1800, ['mem2-aarav', 'mem2-kabir']),
      createdBy: 'mem2-kabir',
      createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    },
  ];

  return {
    rooms: [
      {
        id: roomId,
        name: 'Koramangala 4BHK',
        currency: '₹',
        inviteCode: 'KRM402',
        photoUrl: ROOM_COVER_ASSET,
        createdBy: 'demo-user',
        memberUids: ['demo-user'],
        createdAt: daysAgoIso(30),
      },
      {
        id: secondRoomId,
        name: 'Goa Roadtrip Flat',
        currency: '₹',
        inviteCode: 'GOA819',
        photoUrl: ROOM_COVER_ASSET,
        createdBy: 'demo-user',
        memberUids: ['demo-user'],
        createdAt: daysAgoIso(15),
      },
    ],
    activeRoomId: roomId,
    currentMemberIdByRoom: {
      [roomId]: 'mem-aarav',
      [secondRoomId]: 'mem2-aarav',
    },
    membersByRoom: {
      [roomId]: membersRoom1,
      [secondRoomId]: membersRoom2,
    },
    expensesByRoom: {
      [roomId]: expensesRoom1,
      [secondRoomId]: expensesRoom2,
    },
    settlementsByRoom: {
      [roomId]: settlementsRoom1,
      [secondRoomId]: [],
    },
    loansByRoom: {
      [roomId]: loansRoom1,
      [secondRoomId]: [],
    },
  };
}

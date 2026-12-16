import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { calculateEqualSplits, generateInviteCode } from './ledger';
import { AVATAR_PALETTE, ROOM_COVER_ASSET } from './demoData';
import type {
  Expense,
  ExpenseCategory,
  Loan,
  LoanRepayment,
  Room,
  RoomMember,
  Settlement,
} from '../types/roomsplit';

function toIsoDate(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function isTransientOfflineError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('offline') || msg.includes('unavailable');
}

export async function ensureUserProfile(user: User): Promise<{ activeRoomId?: string; upiId?: string }> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email?.split('@')[0] || 'Roommate').slice(0, 80);
    const email = (user.email || 'user@roomsplit.app').slice(0, 254);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        upiId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {};
    }
    const data = snap.data();
    return {
      activeRoomId: typeof data.activeRoomId === 'string' ? data.activeRoomId : undefined,
      upiId: typeof data.upiId === 'string' ? data.upiId : undefined,
    };
  } catch (err) {
    if (isTransientOfflineError(err)) {
      return {};
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateActiveRoomForUser(uid: string, roomId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeRoomId: roomId.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isTransientOfflineError(err)) {
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeUserRooms(
  uid: string,
  onData: (rooms: Room[]) => void,
): Unsubscribe {
  const path = 'rooms';
  const q = query(
    collection(db, path),
    where('memberUids', 'array-contains', uid),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const confirmedDocs = snap.docs.filter((d) => !d.metadata.hasPendingWrites);
      if (snap.docs.length > 0 && confirmedDocs.length === 0) {
        return;
      }
      const rooms: Room[] = confirmedDocs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? 'Shared Flat'),
            currency: String(data.currency ?? '₹'),
            inviteCode: String(data.inviteCode ?? ''),
            photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
            createdBy: String(data.createdBy ?? ''),
            memberUids: Array.isArray(data.memberUids) ? data.memberUids.map(String) : [],
            createdAt: toIsoDate(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(rooms);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeRoomData(
  roomId: string,
  callbacks: {
    onMembers: (members: RoomMember[]) => void;
    onExpenses: (expenses: Expense[]) => void;
    onSettlements: (settlements: Settlement[]) => void;
    onLoans: (loans: Loan[]) => void;
  },
): Unsubscribe {
  const membersPath = `rooms/${roomId}/members`;
  const expensesPath = `rooms/${roomId}/expenses`;
  const settlementsPath = `rooms/${roomId}/settlements`;
  const loansPath = `rooms/${roomId}/loans`;

  const unsubMembers = onSnapshot(
    query(collection(db, membersPath), limit(20)),
    (snap) => {
      callbacks.onMembers(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            uid: typeof data.uid === 'string' ? data.uid : null,
            name: String(data.name ?? 'Member'),
            upiId: typeof data.upiId === 'string' ? data.upiId : '',
            avatarColor: String(data.avatarColor ?? '#14B8A6'),
            role: data.role === 'admin' ? 'admin' : 'member',
            joinedAt: toIsoDate(data.joinedAt),
          };
        }),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, membersPath),
  );

  const unsubExpenses = onSnapshot(
    query(collection(db, expensesPath), orderBy('date', 'desc'), limit(200)),
    (snap) => {
      callbacks.onExpenses(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            roomId: String(data.roomId ?? roomId),
            payerMemberId: String(data.payerMemberId ?? ''),
            amount: Number(data.amount ?? 0),
            title: String(data.title ?? ''),
            category: (data.category as ExpenseCategory) ?? 'Other',
            date: String(data.date ?? ''),
            photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
            participantIds: Array.isArray(data.participantIds)
              ? data.participantIds.map(String)
              : [],
            splits: Array.isArray(data.splits)
              ? data.splits.map((s: Record<string, unknown>) => ({
                  memberId: String(s.memberId ?? ''),
                  amount: Number(s.amount ?? 0),
                }))
              : [],
            createdBy: String(data.createdBy ?? ''),
            createdAt: toIsoDate(data.createdAt),
          };
        }),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, expensesPath),
  );

  const unsubSettlements = onSnapshot(
    query(collection(db, settlementsPath), orderBy('date', 'desc'), limit(200)),
    (snap) => {
      callbacks.onSettlements(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            roomId: String(data.roomId ?? roomId),
            fromMemberId: String(data.fromMemberId ?? ''),
            toMemberId: String(data.toMemberId ?? ''),
            amount: Number(data.amount ?? 0),
            date: String(data.date ?? ''),
            note: typeof data.note === 'string' ? data.note : undefined,
            upiApp: typeof data.upiApp === 'string' ? data.upiApp : undefined,
            createdBy: String(data.createdBy ?? ''),
            createdAt: toIsoDate(data.createdAt),
          };
        }),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, settlementsPath),
  );

  const unsubLoans = onSnapshot(
    query(collection(db, loansPath), orderBy('date', 'desc'), limit(200)),
    (snap) => {
      callbacks.onLoans(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            roomId: String(data.roomId ?? roomId),
            lenderMemberId: String(data.lenderMemberId ?? ''),
            borrowerMemberId: String(data.borrowerMemberId ?? ''),
            amount: Number(data.amount ?? 0),
            date: String(data.date ?? ''),
            reason: typeof data.reason === 'string' ? data.reason : undefined,
            status: (data.status as Loan['status']) ?? 'pending',
            repaidAmount: Number(data.repaidAmount ?? 0),
            repayments: Array.isArray(data.repayments)
              ? data.repayments.map((r: Record<string, unknown>) => ({
                  id: String(r.id ?? ''),
                  amount: Number(r.amount ?? 0),
                  date: String(r.date ?? ''),
                  note: typeof r.note === 'string' ? r.note : undefined,
                  createdBy: String(r.createdBy ?? ''),
                }))
              : [],
            createdBy: String(data.createdBy ?? ''),
            createdAt: toIsoDate(data.createdAt),
          };
        }),
      );
    },
    (error) => handleFirestoreError(error, OperationType.LIST, loansPath),
  );

  return () => {
    unsubMembers();
    unsubExpenses();
    unsubSettlements();
    unsubLoans();
  };
}

export async function createRoomInFirestore(params: {
  user: User;
  roomName: string;
  currency: string;
  creatorName: string;
  creatorUpiId?: string;
}): Promise<string> {
  const roomRef = doc(collection(db, 'rooms'));
  const roomId = roomRef.id;
  const inviteCode = generateInviteCode();
  const safeName = params.roomName.trim().slice(0, 80);
  const safeCreatorName = params.creatorName.trim().slice(0, 60) || 'Me';
  const safeCurrency = (params.currency.trim() || '₹').slice(0, 6);

  try {
    const batch = writeBatch(db);
    batch.set(roomRef, {
      name: safeName,
      currency: safeCurrency,
      inviteCode,
      photoUrl: ROOM_COVER_ASSET,
      createdBy: params.user.uid,
      memberUids: [params.user.uid],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'roomInvites', inviteCode), {
      roomId,
      roomName: safeName,
      createdBy: params.user.uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    await setDoc(doc(db, 'rooms', roomId, 'members', params.user.uid), {
      uid: params.user.uid,
      name: safeCreatorName,
      upiId: (params.creatorUpiId || '').trim().slice(0, 100),
      avatarColor: AVATAR_PALETTE[0],
      role: 'admin',
      joinedAt: serverTimestamp(),
    });
    await updateActiveRoomForUser(params.user.uid, roomId);
    return roomId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}`);
  }
}

export async function joinRoomByInviteCode(params: {
  user: User;
  inviteCode: string;
  memberName: string;
  upiId?: string;
}): Promise<string> {
  const cleanCode = params.inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleanCode) throw new Error('Please enter a valid 6-character invite code.');
  const invitePath = `roomInvites/${cleanCode}`;
  let roomId = '';
  try {
    const inviteSnap = await getDoc(doc(db, 'roomInvites', cleanCode));
    if (!inviteSnap.exists()) {
      throw new Error('Invite code not found. Double-check the 6-character code.');
    }
    roomId = String(inviteSnap.data().roomId);
  } catch (err) {
    if (err instanceof Error && err.message.includes('Invite code not found')) throw err;
    handleFirestoreError(err, OperationType.GET, invitePath);
  }

  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      memberUids: arrayUnion(params.user.uid),
      updatedAt: serverTimestamp(),
    });
    const memberRef = doc(db, 'rooms', roomId, 'members', params.user.uid);
    const existingMember = await getDoc(memberRef);
    if (!existingMember.exists()) {
      await setDoc(memberRef, {
        uid: params.user.uid,
        name: (params.memberName.trim() || 'Roommate').slice(0, 60),
        upiId: (params.upiId || '').trim().slice(0, 100),
        avatarColor: AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)],
        role: 'member',
        joinedAt: serverTimestamp(),
      });
    }
    await updateActiveRoomForUser(params.user.uid, roomId);
    return roomId;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function addMemberToRoom(params: {
  roomId: string;
  name: string;
  upiId?: string;
  colorIndex: number;
}): Promise<void> {
  const ref = doc(collection(db, 'rooms', params.roomId, 'members'));
  const path = `rooms/${params.roomId}/members/${ref.id}`;
  try {
    await setDoc(ref, {
      uid: null,
      name: params.name.trim().slice(0, 60),
      upiId: (params.upiId || '').trim().slice(0, 100),
      avatarColor: AVATAR_PALETTE[params.colorIndex % AVATAR_PALETTE.length],
      role: 'member',
      joinedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMemberInRoom(params: {
  roomId: string;
  memberId: string;
  name: string;
  upiId?: string;
}): Promise<void> {
  const path = `rooms/${params.roomId}/members/${params.memberId}`;
  try {
    await updateDoc(doc(db, 'rooms', params.roomId, 'members', params.memberId), {
      name: params.name.trim().slice(0, 60),
      upiId: (params.upiId || '').trim().slice(0, 100),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeMemberFromRoom(roomId: string, memberId: string): Promise<void> {
  const path = `rooms/${roomId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'members', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function leaveRoomInFirestore(params: {
  uid: string;
  room: Room;
  nextActiveRoomId?: string;
}): Promise<void> {
  const { uid, room, nextActiveRoomId = '' } = params;
  const roomPath = `rooms/${room.id}`;

  try {
    // Delete member record(s) belonging to this uid while still a member of the room
    const membersSnap = await getDocs(
      query(collection(db, 'rooms', room.id, 'members'), where('uid', '==', uid), limit(5)),
    );
    const deletePromises = membersSnap.docs.map((d) => deleteDoc(d.ref));
    if (!membersSnap.docs.some((d) => d.id === uid)) {
      deletePromises.push(deleteDoc(doc(db, 'rooms', room.id, 'members', uid)).catch(() => undefined));
    }
    await Promise.all(deletePromises);

    const remainingUids = room.memberUids.filter((id) => id !== uid);
    if (remainingUids.length === 0) {
      if (room.inviteCode) {
        await deleteDoc(doc(db, 'roomInvites', room.inviteCode)).catch(() => undefined);
      }
      await deleteDoc(doc(db, 'rooms', room.id));
    } else {
      const updates: Record<string, unknown> = {
        memberUids: arrayRemove(uid),
        updatedAt: serverTimestamp(),
      };
      if (room.createdBy === uid) {
        updates.createdBy = remainingUids[0];
      }
      await updateDoc(doc(db, 'rooms', room.id), updates);
    }

    await updateActiveRoomForUser(uid, nextActiveRoomId).catch(() => undefined);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, roomPath);
  }
}

export async function updateRoomSettingsInFirestore(params: {
  roomId: string;
  name: string;
  currency: string;
  photoUrl?: string;
}): Promise<void> {
  const path = `rooms/${params.roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', params.roomId), {
      name: params.name.trim().slice(0, 80),
      currency: (params.currency.trim() || '₹').slice(0, 6),
      photoUrl: (params.photoUrl || ROOM_COVER_ASSET).slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addExpenseToFirestore(params: {
  roomId: string;
  uid: string;
  payerMemberId: string;
  amount: number;
  title: string;
  category: ExpenseCategory;
  date: string;
  photoUrl?: string;
  participantIds: string[];
}): Promise<void> {
  const ref = doc(collection(db, 'rooms', params.roomId, 'expenses'));
  const path = `rooms/${params.roomId}/expenses/${ref.id}`;
  const splits = calculateEqualSplits(params.amount, params.participantIds);
  const payload: Record<string, unknown> = {
    roomId: params.roomId,
    payerMemberId: params.payerMemberId,
    amount: Number(params.amount.toFixed(2)),
    title: params.title.trim().slice(0, 140),
    category: params.category,
    date: params.date.slice(0, 20),
    participantIds: params.participantIds.slice(0, 12),
    splits,
    createdBy: params.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.photoUrl && params.photoUrl.length <= 150000) {
    payload.photoUrl = params.photoUrl;
  }
  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteExpenseFromFirestore(roomId: string, expenseId: string): Promise<void> {
  const path = `rooms/${roomId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'expenses', expenseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addSettlementToFirestore(params: {
  roomId: string;
  uid: string;
  fromMemberId: string;
  toMemberId: string;
  amount: number;
  date: string;
  note?: string;
  upiApp?: string;
}): Promise<void> {
  const ref = doc(collection(db, 'rooms', params.roomId, 'settlements'));
  const path = `rooms/${params.roomId}/settlements/${ref.id}`;
  try {
    await setDoc(ref, {
      roomId: params.roomId,
      fromMemberId: params.fromMemberId,
      toMemberId: params.toMemberId,
      amount: Number(params.amount.toFixed(2)),
      date: params.date.slice(0, 20),
      note: (params.note || 'UPI Settlement').trim().slice(0, 160),
      upiApp: (params.upiApp || 'upi').slice(0, 30),
      createdBy: params.uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addLoanToFirestore(params: {
  roomId: string;
  uid: string;
  lenderMemberId: string;
  borrowerMemberId: string;
  amount: number;
  date: string;
  reason?: string;
}): Promise<void> {
  const ref = doc(collection(db, 'rooms', params.roomId, 'loans'));
  const path = `rooms/${params.roomId}/loans/${ref.id}`;
  try {
    await setDoc(ref, {
      roomId: params.roomId,
      lenderMemberId: params.lenderMemberId,
      borrowerMemberId: params.borrowerMemberId,
      amount: Number(params.amount.toFixed(2)),
      date: params.date.slice(0, 20),
      reason: (params.reason || '').trim().slice(0, 160),
      status: 'pending',
      repaidAmount: 0,
      repayments: [],
      createdBy: params.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function recordLoanRepaymentInFirestore(params: {
  roomId: string;
  loan: Loan;
  uid: string;
  amount: number;
  date: string;
  note?: string;
}): Promise<void> {
  const path = `rooms/${params.roomId}/loans/${params.loan.id}`;
  const remaining = Math.max(0, params.loan.amount - params.loan.repaidAmount);
  const applied = Math.min(remaining, Number(params.amount.toFixed(2)));
  if (applied <= 0) return;

  const newRepaid = Number((params.loan.repaidAmount + applied).toFixed(2));
  const newStatus: Loan['status'] =
    newRepaid >= params.loan.amount - 0.005 ? 'settled' : 'partial';
  const repayment: LoanRepayment = {
    id: `rep-${Date.now()}`,
    amount: applied,
    date: params.date.slice(0, 20),
    note: (params.note || 'UPI repayment').trim().slice(0, 120),
    createdBy: params.uid,
  };

  try {
    await updateDoc(doc(db, 'rooms', params.roomId, 'loans', params.loan.id), {
      repaidAmount: Math.min(params.loan.amount, newRepaid),
      status: newStatus,
      repayments: [...params.loan.repayments, repayment].slice(-50),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

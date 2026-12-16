import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ChevronDown,
  Clock,
  DoorOpen,
  HandCoins,
  Home,
  LayoutDashboard,
  LogOut,
  Plus,
  Scale,
  Users,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { AddExpenseModal } from './components/AddExpenseModal';
import { AuthOnboarding } from './components/AuthOnboarding';
import { BalancesView } from './components/BalancesView';
import { BrandLogo } from './components/BrandLogo';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { LoansView } from './components/LoansView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { RoomManagementView } from './components/RoomManagementView';
import { RoomsModal } from './components/RoomsModal';
import { Button } from './components/ui/primitives';
import { UpiPayModal, type UpiPaymentTarget } from './components/UpiPayModal';
import { AVATAR_PALETTE, createInitialDemoState, ROOM_COVER_ASSET, type DemoState } from './lib/demoData';
import { auth, logOut, signInWithEmail, signInWithGoogle, signUpWithEmail } from './lib/firebase';
import {
  addExpenseToFirestore,
  addLoanToFirestore,
  addMemberToRoom,
  addSettlementToFirestore,
  createRoomInFirestore,
  deleteExpenseFromFirestore,
  ensureUserProfile,
  joinRoomByInviteCode,
  leaveRoomInFirestore,
  recordLoanRepaymentInFirestore,
  removeMemberFromRoom,
  subscribeRoomData,
  subscribeUserRooms,
  updateActiveRoomForUser,
  updateMemberInRoom,
  updateRoomSettingsInFirestore,
} from './lib/firestoreStore';
import {
  buildActivityFeed,
  calculateEqualSplits,
  canCancelExpense,
  computeBalances,
  computeMonthlySpend,
  formatCurrency,
  generateInviteCode,
  type UpiProvider,
} from './lib/ledger';
import type {
  Expense,
  ExpenseCategory,
  Loan,
  Room,
  RoomMember,
  Settlement,
} from './types/roomsplit';

type ActiveTab = 'dashboard' | 'balances' | 'loans' | 'history' | 'room';

const DEMO_STORAGE_KEY = 'roomsplit_demo_state_v1';
const DEMO_ACTIVE_KEY = 'roomsplit_demo_active_v1';
const ACTIVE_ROOM_KEY_PREFIX = 'roomsplit_active_room_';

function getSavedActiveRoom(uid: string): string {
  try {
    return localStorage.getItem(`${ACTIVE_ROOM_KEY_PREFIX}${uid}`) || '';
  } catch {
    return '';
  }
}

function saveActiveRoomLocally(uid: string, roomId: string): void {
  try {
    if (roomId) {
      localStorage.setItem(`${ACTIVE_ROOM_KEY_PREFIX}${uid}`, roomId);
    } else {
      localStorage.removeItem(`${ACTIVE_ROOM_KEY_PREFIX}${uid}`);
    }
  } catch {
    // ignore storage quota
  }
}

function loadDemoState(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed && Array.isArray(parsed.rooms) && parsed.rooms.length > 0 && parsed.activeRoomId) {
        return parsed;
      }
    }
  } catch {
    // ignore invalid storage
  }
  return createInitialDemoState();
}

function RoomSplitApp() {
  const searchParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const autostart = searchParams.get('autostart') === '1';
  const initialJoinCode = (searchParams.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    if (autostart) return true;
    try {
      return localStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [demoState, setDemoState] = useState<DemoState>(() => loadDemoState());

  // Firestore synced state
  const [fbRooms, setFbRooms] = useState<Room[]>([]);
  const [fbActiveRoomId, setFbActiveRoomId] = useState<string>('');
  const [fbMembers, setFbMembers] = useState<RoomMember[]>([]);
  const [fbExpenses, setFbExpenses] = useState<Expense[]>([]);
  const [fbSettlements, setFbSettlements] = useState<Settlement[]>([]);
  const [fbLoans, setFbLoans] = useState<Loan[]>([]);
  const [fbRoomsLoaded, setFbRoomsLoaded] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [roomsModalOpen, setRoomsModalOpen] = useState(false);
  const [upiTarget, setUpiTarget] = useState<UpiPaymentTarget | null>(null);

  const enterDemoMode = () => {
    try {
      localStorage.setItem(DEMO_ACTIVE_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setIsDemoMode(true);
  };

  const exitDemoMode = () => {
    try {
      localStorage.removeItem(DEMO_ACTIVE_KEY);
    } catch {
      // ignore storage errors
    }
    setIsDemoMode(false);
  };

  // Save demo state deterministically
  useEffect(() => {
    if (isDemoMode) {
      try {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoState));
      } catch {
        // ignore quota issues
      }
    }
  }, [demoState, isDemoMode]);

  // Firebase Auth listener (await authStateReady so persisted sessions resolve before first screen)
  useEffect(() => {
    let mounted = true;
    let unsub: (() => void) | undefined;

    (async () => {
      try {
        await auth.authStateReady();
      } catch {
        // continue with listener
      }
      if (!mounted) return;

      unsub = onAuthStateChanged(auth, async (nextUser) => {
        if (!mounted) return;
        setUser(nextUser);
        setAuthReady(true);
        if (nextUser) {
          exitDemoMode();
          const cachedRoom = getSavedActiveRoom(nextUser.uid);
          if (cachedRoom) {
            setFbActiveRoomId((prev) => prev || cachedRoom);
          }
          try {
            const profile = await ensureUserProfile(nextUser);
            const targetRoom = profile.activeRoomId || cachedRoom;
            if (targetRoom) {
              setFbActiveRoomId(targetRoom);
              saveActiveRoomLocally(nextUser.uid, targetRoom);
            }
          } catch {
            // handled via handleFirestoreError if fatal
          }
        } else {
          setFbRooms([]);
          setFbActiveRoomId('');
          setFbRoomsLoaded(false);
        }
      });
    })();

    return () => {
      mounted = false;
      unsub?.();
    };
  }, []);

  // Subscribe to user's rooms when authenticated
  useEffect(() => {
    if (!authReady || !user || isDemoMode) return;
    const unsub = subscribeUserRooms(user.uid, (rooms) => {
      setFbRooms(rooms);
      setFbRoomsLoaded(true);
      setFbActiveRoomId((prev) => {
        const cached = getSavedActiveRoom(user.uid);
        if (prev && rooms.some((r) => r.id === prev)) return prev;
        if (cached && rooms.some((r) => r.id === cached)) return cached;
        const fallback = rooms[0]?.id ?? '';
        saveActiveRoomLocally(user.uid, fallback);
        return fallback;
      });
    });
    return unsub;
  }, [authReady, user, isDemoMode]);

  const isConfirmedActiveRoom =
    fbRoomsLoaded && Boolean(fbActiveRoomId) && fbRooms.some((r) => r.id === fbActiveRoomId);

  // Subscribe to active room subcollections only after server-confirmed room membership
  useEffect(() => {
    if (!authReady || !user || isDemoMode || !isConfirmedActiveRoom) return;
    return subscribeRoomData(fbActiveRoomId, {
      onMembers: setFbMembers,
      onExpenses: setFbExpenses,
      onSettlements: setFbSettlements,
      onLoans: setFbLoans,
    });
  }, [authReady, user, isDemoMode, isConfirmedActiveRoom, fbActiveRoomId]);

  const rooms = isDemoMode ? demoState.rooms : fbRooms;
  const activeRoomId = isDemoMode ? demoState.activeRoomId : fbActiveRoomId;
  const activeRoom = rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null;

  const members = isDemoMode
    ? demoState.membersByRoom[activeRoom?.id ?? ''] ?? []
    : fbMembers;
  const expenses = isDemoMode
    ? demoState.expensesByRoom[activeRoom?.id ?? ''] ?? []
    : fbExpenses;
  const settlements = isDemoMode
    ? demoState.settlementsByRoom[activeRoom?.id ?? ''] ?? []
    : fbSettlements;
  const loans = isDemoMode
    ? demoState.loansByRoom[activeRoom?.id ?? ''] ?? []
    : fbLoans;

  const currentMember = useMemo<RoomMember>(() => {
    if (isDemoMode && activeRoom) {
      const targetId = demoState.currentMemberIdByRoom[activeRoom.id];
      return (
        members.find((m) => m.id === targetId) ??
        members[0] ?? {
          id: 'mem-aarav',
          name: 'You',
          avatarColor: '#14B8A6',
          role: 'admin',
          joinedAt: '',
        }
      );
    }
    if (user) {
      return (
        members.find((m) => m.uid === user.uid || m.id === user.uid) ??
        members[0] ?? {
          id: user.uid,
          uid: user.uid,
          name: user.displayName || user.email?.split('@')[0] || 'You',
          avatarColor: '#14B8A6',
          role: 'admin',
          joinedAt: '',
        }
      );
    }
    return {
      id: 'guest',
      name: 'You',
      avatarColor: '#14B8A6',
      role: 'admin',
      joinedAt: '',
    };
  }, [isDemoMode, activeRoom, demoState.currentMemberIdByRoom, members, user]);

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const balanceSummary = useMemo(
    () => computeBalances(members, expenses, settlements, loans, currentMember.id),
    [members, expenses, settlements, loans, currentMember.id],
  );

  const currentYearMonth = new Date().toISOString().slice(0, 7);
  const monthlySpend = useMemo(
    () => computeMonthlySpend(expenses, currentYearMonth),
    [expenses, currentYearMonth],
  );

  const activeLoansTotal = useMemo(
    () =>
      loans
        .filter((l) => l.status !== 'settled')
        .reduce((sum, l) => sum + Math.max(0, l.amount - l.repaidAmount), 0),
    [loans],
  );

  const activities = useMemo(
    () => buildActivityFeed(expenses, loans, settlements),
    [expenses, loans, settlements],
  );

  // Loading state while auth initializes
  if (!authReady && !isDemoMode) {
    return (
      <div className="min-h-screen roomsplit-backdrop flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <BrandLogo />
          <p className="text-xs text-zinc-400">Loading your workspace...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated view
  if (!user && !isDemoMode) {
    return (
      <AuthOnboarding
        mode="auth"
        initialInviteCode={initialJoinCode}
        onGoogleSignIn={async () => {
          await signInWithGoogle();
          toast.success('Signed in with Google');
        }}
        onEmailAuth={async ({ isSignUp, name, email, password }) => {
          if (isSignUp) {
            await signUpWithEmail(name, email, password);
            toast.success('Account created. Check your email for verification link.');
          } else {
            await signInWithEmail(email, password);
            toast.success('Welcome back');
          }
        }}
        onEnterDemo={() => {
          enterDemoMode();
          toast.success('Entered Koramangala 4BHK demo room');
        }}
        onCreateRoom={async () => undefined}
        onJoinRoom={async () => undefined}
      />
    );
  }

  // Signed-in user with no rooms yet -> Room onboarding
  if (user && !isDemoMode && fbRoomsLoaded && rooms.length === 0) {
    return (
      <AuthOnboarding
        mode="room-setup"
        initialInviteCode={initialJoinCode}
        userDisplayName={user.displayName || user.email?.split('@')[0] || ''}
        onGoogleSignIn={async () => undefined}
        onEmailAuth={async () => undefined}
        onEnterDemo={() => enterDemoMode()}
        onCreateRoom={async ({ roomName, memberName, upiId }) => {
          const roomId = await createRoomInFirestore({
            user,
            roomName,
            currency: '₹',
            creatorName: memberName,
            creatorUpiId: upiId,
          });
          saveActiveRoomLocally(user.uid, roomId);
          setFbActiveRoomId(roomId);
          toast.success(`Created ${roomName}`);
        }}
        onJoinRoom={async ({ inviteCode, memberName, upiId }) => {
          const roomId = await joinRoomByInviteCode({
            user,
            inviteCode,
            memberName,
            upiId,
          });
          saveActiveRoomLocally(user.uid, roomId);
          setFbActiveRoomId(roomId);
          toast.success('Joined room');
        }}
        onSignOut={() => logOut()}
      />
    );
  }

  if (!activeRoom) {
    return (
      <div className="min-h-screen roomsplit-backdrop flex items-center justify-center p-6">
        <div className="space-y-3 text-center">
          <BrandLogo />
          <p className="text-xs text-zinc-400">Syncing room ledger...</p>
        </div>
      </div>
    );
  }

  const currency = activeRoom.currency || '₹';

  // Handlers supporting both Firestore & Demo Mode seamlessly
  const handleSaveExpense = async (payload: {
    payerMemberId: string;
    amount: number;
    title: string;
    category: ExpenseCategory;
    date: string;
    photoUrl?: string;
    participantIds: string[];
  }) => {
    if (isDemoMode) {
      const splits = calculateEqualSplits(payload.amount, payload.participantIds);
      const newExpense: Expense = {
        id: `exp-${Date.now()}`,
        roomId: activeRoom.id,
        payerMemberId: payload.payerMemberId,
        amount: Number(payload.amount.toFixed(2)),
        title: payload.title,
        category: payload.category,
        date: payload.date,
        photoUrl: payload.photoUrl,
        participantIds: payload.participantIds,
        splits,
        createdBy: currentMember.id,
        createdAt: new Date().toISOString(),
      };
      setDemoState((prev) => ({
        ...prev,
        expensesByRoom: {
          ...prev.expensesByRoom,
          [activeRoom.id]: [newExpense, ...(prev.expensesByRoom[activeRoom.id] ?? [])],
        },
      }));
      toast.success(
        `Added ${payload.title} · Split ${formatCurrency(splits[0]?.amount ?? 0, currency)} each among ${payload.participantIds.length}`,
      );
      return;
    }

    if (!user) return;
    await addExpenseToFirestore({
      roomId: activeRoom.id,
      uid: user.uid,
      ...payload,
    });
    toast.success(`Expense saved (${formatCurrency(payload.amount, currency)})`);
  };

  const canCurrentUserCancelExpense = (expense: Expense) =>
    canCancelExpense(expense, {
      isDemoMode,
      currentMemberId: currentMember.id,
      currentUid: user?.uid,
    });

  const handleDeleteExpense = async (expenseId: string) => {
    const target = expenses.find((e) => e.id === expenseId);
    if (!target) return;
    if (!canCurrentUserCancelExpense(target)) {
      toast.error('Only the person who added this expense can cancel it.');
      return;
    }

    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        expensesByRoom: {
          ...prev.expensesByRoom,
          [activeRoom.id]: (prev.expensesByRoom[activeRoom.id] ?? []).filter(
            (e) => e.id !== expenseId,
          ),
        },
      }));
      toast.success('Expense cancelled — balances updated');
      return;
    }
    await deleteExpenseFromFirestore(activeRoom.id, expenseId);
    toast.success('Expense cancelled — balances updated');
  };

  const handleConfirmUpiPayment = async (params: {
    target: UpiPaymentTarget;
    amount: number;
    note: string;
    upiApp: UpiProvider;
    updatedUpiId?: string;
  }) => {
    const today = new Date().toISOString().slice(0, 10);

    if (isDemoMode) {
      setDemoState((prev) => {
        const next = { ...prev };
        if (params.updatedUpiId !== undefined) {
          next.membersByRoom = {
            ...prev.membersByRoom,
            [activeRoom.id]: (prev.membersByRoom[activeRoom.id] ?? []).map((m) =>
              m.id === params.target.toMember.id ? { ...m, upiId: params.updatedUpiId } : m,
            ),
          };
        }

        if (params.target.mode === 'loan' && params.target.loanId) {
          next.loansByRoom = {
            ...prev.loansByRoom,
            [activeRoom.id]: (prev.loansByRoom[activeRoom.id] ?? []).map((loan) => {
              if (loan.id !== params.target.loanId) return loan;
              const newRepaid = Math.min(
                loan.amount,
                Number((loan.repaidAmount + params.amount).toFixed(2)),
              );
              return {
                ...loan,
                repaidAmount: newRepaid,
                status: newRepaid >= loan.amount - 0.005 ? 'settled' : 'partial',
                repayments: [
                  ...loan.repayments,
                  {
                    id: `rep-${Date.now()}`,
                    amount: params.amount,
                    date: today,
                    note: params.note,
                    createdBy: currentMember.id,
                  },
                ],
              };
            }),
          };
        } else {
          const settlement: Settlement = {
            id: `set-${Date.now()}`,
            roomId: activeRoom.id,
            fromMemberId: params.target.fromMember.id,
            toMemberId: params.target.toMember.id,
            amount: params.amount,
            date: today,
            note: params.note,
            upiApp: params.upiApp,
            createdBy: currentMember.id,
            createdAt: new Date().toISOString(),
          };
          next.settlementsByRoom = {
            ...prev.settlementsByRoom,
            [activeRoom.id]: [settlement, ...(prev.settlementsByRoom[activeRoom.id] ?? [])],
          };
        }
        return next;
      });
      toast.success(`Recorded ${formatCurrency(params.amount, currency)} payment`);
      return;
    }

    if (!user) return;
    if (params.updatedUpiId !== undefined) {
      await updateMemberInRoom({
        roomId: activeRoom.id,
        memberId: params.target.toMember.id,
        name: params.target.toMember.name,
        upiId: params.updatedUpiId,
      });
    }

    if (params.target.mode === 'loan' && params.target.loanId) {
      const targetLoan = loans.find((l) => l.id === params.target.loanId);
      if (targetLoan) {
        await recordLoanRepaymentInFirestore({
          roomId: activeRoom.id,
          loan: targetLoan,
          uid: user.uid,
          amount: params.amount,
          date: today,
          note: params.note,
        });
      }
    } else {
      await addSettlementToFirestore({
        roomId: activeRoom.id,
        uid: user.uid,
        fromMemberId: params.target.fromMember.id,
        toMemberId: params.target.toMember.id,
        amount: params.amount,
        date: today,
        note: params.note,
        upiApp: params.upiApp,
      });
    }
    toast.success(`Recorded ${formatCurrency(params.amount, currency)} payment`);
  };

  const handleAddLoan = async (payload: {
    lenderMemberId: string;
    borrowerMemberId: string;
    amount: number;
    date: string;
    reason?: string;
  }) => {
    if (isDemoMode) {
      const newLoan: Loan = {
        id: `loan-${Date.now()}`,
        roomId: activeRoom.id,
        lenderMemberId: payload.lenderMemberId,
        borrowerMemberId: payload.borrowerMemberId,
        amount: Number(payload.amount.toFixed(2)),
        date: payload.date,
        reason: payload.reason,
        status: 'pending',
        repaidAmount: 0,
        repayments: [],
        createdBy: currentMember.id,
        createdAt: new Date().toISOString(),
      };
      setDemoState((prev) => ({
        ...prev,
        loansByRoom: {
          ...prev.loansByRoom,
          [activeRoom.id]: [newLoan, ...(prev.loansByRoom[activeRoom.id] ?? [])],
        },
      }));
      toast.success(`Loan of ${formatCurrency(payload.amount, currency)} recorded`);
      return;
    }

    if (!user) return;
    await addLoanToFirestore({
      roomId: activeRoom.id,
      uid: user.uid,
      ...payload,
    });
    toast.success(`Loan of ${formatCurrency(payload.amount, currency)} recorded`);
  };

  const handleMarkLoanSettled = async (loan: Loan) => {
    const remaining = Math.max(0, loan.amount - loan.repaidAmount);
    if (remaining <= 0) return;
    const today = new Date().toISOString().slice(0, 10);

    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        loansByRoom: {
          ...prev.loansByRoom,
          [activeRoom.id]: (prev.loansByRoom[activeRoom.id] ?? []).map((item) =>
            item.id === loan.id
              ? {
                  ...item,
                  repaidAmount: item.amount,
                  status: 'settled',
                  repayments: [
                    ...item.repayments,
                    {
                      id: `rep-${Date.now()}`,
                      amount: remaining,
                      date: today,
                      note: 'Marked settled',
                      createdBy: currentMember.id,
                    },
                  ],
                }
              : item,
          ),
        },
      }));
      toast.success('Loan marked as settled');
      return;
    }

    if (!user) return;
    await recordLoanRepaymentInFirestore({
      roomId: activeRoom.id,
      loan,
      uid: user.uid,
      amount: remaining,
      date: today,
      note: 'Marked settled',
    });
    toast.success('Loan marked as settled');
  };

  const handleCreateRoom = async ({ name, currency: curr }: { name: string; currency: string }) => {
    if (isDemoMode) {
      const id = `demo-room-${Date.now()}`;
      const memberId = `mem-${Date.now()}`;
      const newRoom: Room = {
        id,
        name,
        currency: curr,
        inviteCode: generateInviteCode(),
        photoUrl: ROOM_COVER_ASSET,
        createdBy: 'demo-user',
        memberUids: ['demo-user'],
        createdAt: new Date().toISOString().slice(0, 10),
      };
      const newMember: RoomMember = {
        id: memberId,
        uid: 'demo-user',
        name: currentMember.name,
        upiId: currentMember.upiId,
        avatarColor: AVATAR_PALETTE[0],
        role: 'admin',
        joinedAt: new Date().toISOString().slice(0, 10),
      };
      setDemoState((prev) => ({
        ...prev,
        rooms: [...prev.rooms, newRoom],
        activeRoomId: id,
        currentMemberIdByRoom: { ...prev.currentMemberIdByRoom, [id]: memberId },
        membersByRoom: { ...prev.membersByRoom, [id]: [newMember] },
        expensesByRoom: { ...prev.expensesByRoom, [id]: [] },
        settlementsByRoom: { ...prev.settlementsByRoom, [id]: [] },
        loansByRoom: { ...prev.loansByRoom, [id]: [] },
      }));
      toast.success(`Created ${name}`);
      return;
    }
    if (!user) return;
    const roomId = await createRoomInFirestore({
      user,
      roomName: name,
      currency: curr,
      creatorName: currentMember.name,
      creatorUpiId: currentMember.upiId,
    });
    saveActiveRoomLocally(user.uid, roomId);
    setFbActiveRoomId(roomId);
    toast.success(`Created ${name}`);
  };

  const handleJoinRoom = async (code: string) => {
    if (!user || isDemoMode) return;
    const roomId = await joinRoomByInviteCode({
      user,
      inviteCode: code,
      memberName: user.displayName || user.email?.split('@')[0] || 'Roommate',
    });
    saveActiveRoomLocally(user.uid, roomId);
    setFbActiveRoomId(roomId);
    toast.success('Joined room');
  };

  const handleSelectAndEnterRoom = async (roomId: string) => {
    if (isDemoMode) {
      setDemoState((prev) => ({ ...prev, activeRoomId: roomId }));
    } else if (user) {
      saveActiveRoomLocally(user.uid, roomId);
      setFbActiveRoomId(roomId);
      await updateActiveRoomForUser(user.uid, roomId).catch(() => undefined);
    }
    setActiveTab('dashboard');
  };

  const handleLeaveRoom = async (room: Room) => {
    const remaining = rooms.filter((r) => r.id !== room.id);
    const nextRoomId = remaining[0]?.id ?? '';

    if (isDemoMode) {
      if (remaining.length === 0) {
        const fresh = createInitialDemoState();
        setDemoState(fresh);
        toast.success(`Left "${room.name}". Restored sample rooms.`);
        return;
      }
      setDemoState((prev) => {
        const nextMembers = { ...prev.membersByRoom };
        const nextExpenses = { ...prev.expensesByRoom };
        const nextSettlements = { ...prev.settlementsByRoom };
        const nextLoans = { ...prev.loansByRoom };
        const nextCurrentMember = { ...prev.currentMemberIdByRoom };
        delete nextMembers[room.id];
        delete nextExpenses[room.id];
        delete nextSettlements[room.id];
        delete nextLoans[room.id];
        delete nextCurrentMember[room.id];
        return {
          ...prev,
          rooms: remaining,
          activeRoomId: prev.activeRoomId === room.id ? nextRoomId : prev.activeRoomId,
          membersByRoom: nextMembers,
          expensesByRoom: nextExpenses,
          settlementsByRoom: nextSettlements,
          loansByRoom: nextLoans,
          currentMemberIdByRoom: nextCurrentMember,
        };
      });
      toast.success(`Left "${room.name}"`);
      return;
    }

    if (!user) return;
    await leaveRoomInFirestore({
      uid: user.uid,
      room,
      nextActiveRoomId: nextRoomId,
    });
    saveActiveRoomLocally(user.uid, nextRoomId);
    if (fbActiveRoomId === room.id) {
      setFbActiveRoomId(nextRoomId);
    }
    toast.success(`Left "${room.name}"`);
  };

  const handleAddMember = async ({ name, upiId }: { name: string; upiId?: string }) => {
    if (isDemoMode) {
      const newMember: RoomMember = {
        id: `mem-${Date.now()}`,
        name,
        upiId: upiId || '',
        avatarColor: AVATAR_PALETTE[members.length % AVATAR_PALETTE.length],
        role: 'member',
        joinedAt: new Date().toISOString().slice(0, 10),
      };
      setDemoState((prev) => ({
        ...prev,
        membersByRoom: {
          ...prev.membersByRoom,
          [activeRoom.id]: [...(prev.membersByRoom[activeRoom.id] ?? []), newMember],
        },
      }));
      return;
    }
    await addMemberToRoom({
      roomId: activeRoom.id,
      name,
      upiId,
      colorIndex: members.length,
    });
  };

  const handleUpdateMember = async ({
    memberId,
    name,
    upiId,
  }: {
    memberId: string;
    name: string;
    upiId?: string;
  }) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        membersByRoom: {
          ...prev.membersByRoom,
          [activeRoom.id]: (prev.membersByRoom[activeRoom.id] ?? []).map((m) =>
            m.id === memberId ? { ...m, name, upiId: upiId || '' } : m,
          ),
        },
      }));
      return;
    }
    await updateMemberInRoom({ roomId: activeRoom.id, memberId, name, upiId });
  };

  const handleRemoveMember = async (memberId: string) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        membersByRoom: {
          ...prev.membersByRoom,
          [activeRoom.id]: (prev.membersByRoom[activeRoom.id] ?? []).filter(
            (m) => m.id !== memberId,
          ),
        },
      }));
      toast.success('Removed roommate');
      return;
    }
    await removeMemberFromRoom(activeRoom.id, memberId);
    toast.success('Removed roommate');
  };

  const handleUpdateRoomSettings = async (params: {
    name: string;
    currency: string;
    photoUrl?: string;
  }) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        rooms: prev.rooms.map((r) => (r.id === activeRoom.id ? { ...r, ...params } : r)),
      }));
      return;
    }
    await updateRoomSettingsInFirestore({ roomId: activeRoom.id, ...params });
  };

  const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'balances', label: 'Balances', icon: Scale },
    { id: 'loans', label: 'Loans', icon: HandCoins },
    { id: 'history', label: 'History', icon: Clock },
    { id: 'room', label: 'Room', icon: Users },
  ];

  return (
    <div className="min-h-screen roomsplit-backdrop text-zinc-100 pb-28 md:pb-24">
      {/* Top Navigation Bar (Strict 3-zone contract on desktop, compact 48px on mobile) */}
      <header className="sticky top-0 z-30 h-12 md:h-16 border-b border-white/[0.08] bg-[#07090E]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-8">
          {/* Zone 1: Brand Wordmark only */}
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-lg shrink-0"
            aria-label="RoomSplit Home"
          >
            <BrandLogo />
          </button>

          {/* Zone 2: Concise single-line nav links (desktop) */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {active ? (
                    <span className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-teal-400 rounded-full" />
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Room switcher, Install & session action */}
          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="px-2.5 sm:px-3"
              onClick={() => setRoomsModalOpen(true)}
              aria-label={`Switch rooms (${rooms.length} available)`}
            >
              <DoorOpen className="h-3.5 w-3.5 text-teal-400 shrink-0" />
              <span className="hidden sm:inline max-w-[140px] truncate">{activeRoom.name}</span>
              <span className="sm:hidden">Rooms</span>
              <span className="font-mono-num text-xs text-teal-300">({rooms.length})</span>
              <ChevronDown className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            </Button>
            <PWAInstallButton variant="compact" />
            {isDemoMode ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => exitDemoMode()}
                aria-label="Sign In"
              >
                <Home className="h-3.5 w-3.5 text-teal-400" />
                <span className="hidden sm:inline">Sign In</span>
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => logOut()}
                aria-label="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {activeTab === 'dashboard' ? (
          <DashboardView
            currency={currency}
            roomName={activeRoom.name}
            roomCount={rooms.length}
            currentMember={currentMember}
            memberMap={memberMap}
            summary={balanceSummary}
            monthlySpend={monthlySpend}
            activeLoansTotal={activeLoansTotal}
            recentActivity={activities}
            canCancelExpense={canCurrentUserCancelExpense}
            onDeleteExpense={handleDeleteExpense}
            onOpenPayModal={(standing) =>
              setUpiTarget({
                mode: 'settlement',
                fromMember: currentMember,
                toMember: standing.member,
                maxAmount: Math.abs(standing.netAmount),
                defaultNote: `RoomSplit settle for ${activeRoom.name}`,
              })
            }
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenRoomsHub={() => setRoomsModalOpen(true)}
            onAddExpense={() => setAddExpenseOpen(true)}
          />
        ) : null}

        {activeTab === 'balances' ? (
          <BalancesView
            currency={currency}
            currentMember={currentMember}
            memberMap={memberMap}
            summary={balanceSummary}
            settlements={settlements}
            onPayPair={(target) => setUpiTarget(target)}
          />
        ) : null}

        {activeTab === 'loans' ? (
          <LoansView
            currency={currency}
            members={members}
            currentMember={currentMember}
            memberMap={memberMap}
            loans={loans}
            onAddLoan={handleAddLoan}
            onRepayLoanViaUpi={(target) => setUpiTarget(target)}
            onMarkLoanSettled={handleMarkLoanSettled}
          />
        ) : null}

        {activeTab === 'history' ? (
          <HistoryView
            currency={currency}
            members={members}
            memberMap={memberMap}
            activities={activities}
            canCancelExpense={canCurrentUserCancelExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        ) : null}

        {activeTab === 'room' ? (
          <RoomManagementView
            rooms={rooms}
            activeRoom={activeRoom}
            members={members}
            currentMember={currentMember}
            currentUid={user?.uid}
            isDemoMode={isDemoMode}
            onSelectRoom={handleSelectAndEnterRoom}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onLeaveRoom={handleLeaveRoom}
            onAddMember={handleAddMember}
            onUpdateMember={handleUpdateMember}
            onRemoveMember={handleRemoveMember}
            onUpdateRoomSettings={handleUpdateRoomSettings}
            onSwitchDemoViewer={
              isDemoMode
                ? (memberId) =>
                    setDemoState((prev) => ({
                      ...prev,
                      currentMemberIdByRoom: {
                        ...prev.currentMemberIdByRoom,
                        [activeRoom.id]: memberId,
                      },
                    }))
                : undefined
            }
          />
        ) : null}
      </main>

      {/* Always-visible Floating "+ Add Expense" CTA */}
      <button
        type="button"
        onClick={() => setAddExpenseOpen(true)}
        className="fixed bottom-[68px] md:bottom-6 right-4 md:right-7 z-30 min-h-[44px] md:min-h-[48px] px-4 md:px-5 py-2.5 md:py-3 rounded-2xl bg-teal-400 hover:bg-teal-300 text-zinc-950 font-display font-bold text-sm shadow-xl shadow-teal-500/25 flex items-center gap-2 transition-transform active:scale-[0.97] cursor-pointer whitespace-nowrap"
      >
        <Plus className="h-4 w-4 stroke-[2.5]" />
        <span>Add Expense</span>
      </button>

      {/* Mobile Bottom Tab Bar (56px height; combined top+bottom = 104px <= 12.3% of 844px viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-[#090C13]/95 backdrop-blur-xl border-t border-white/[0.08] grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-1 cursor-pointer ${
                active ? 'text-teal-400' : 'text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <AddExpenseModal
        open={addExpenseOpen}
        onOpenChange={setAddExpenseOpen}
        members={members}
        currentMemberId={currentMember.id}
        currency={currency}
        onSaveExpense={handleSaveExpense}
      />

      <UpiPayModal
        target={upiTarget}
        onClose={() => setUpiTarget(null)}
        currency={currency}
        onConfirmPayment={handleConfirmUpiPayment}
      />

      <RoomsModal
        open={roomsModalOpen}
        onOpenChange={setRoomsModalOpen}
        rooms={rooms}
        activeRoomId={activeRoom.id}
        currentUid={user?.uid}
        isDemoMode={isDemoMode}
        onEnterRoom={handleSelectAndEnterRoom}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onLeaveRoom={handleLeaveRoom}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Toaster theme="dark" position="top-center" richColors />
      <RoomSplitApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}

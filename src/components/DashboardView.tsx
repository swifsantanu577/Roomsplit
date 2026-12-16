import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  DoorOpen,
  HandCoins,
  Receipt,
  Scale,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, GlassCard, ProgressBar } from './ui/primitives';
import { formatCurrency } from '../lib/ledger';
import type {
  ActivityItem,
  BalanceSummary,
  Expense,
  RoomMember,
  RoommateNetStanding,
} from '../types/roomsplit';

interface DashboardViewProps {
  currency: string;
  roomName: string;
  roomCount: number;
  currentMember: RoomMember;
  memberMap: Map<string, RoomMember>;
  summary: BalanceSummary;
  monthlySpend: number;
  activeLoansTotal: number;
  recentActivity: ActivityItem[];
  canCancelExpense: (expense: Expense) => boolean;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onOpenPayModal: (standing: RoommateNetStanding) => void;
  onNavigateTab: (tab: 'balances' | 'loans' | 'history' | 'room') => void;
  onOpenRoomsHub: () => void;
  onAddExpense: () => void;
}

export function DashboardView({
  currency,
  roomName,
  roomCount,
  currentMember,
  memberMap,
  summary,
  monthlySpend,
  activeLoansTotal,
  recentActivity,
  canCancelExpense,
  onDeleteExpense,
  onOpenPayModal,
  onNavigateTab,
  onOpenRoomsHub,
  onAddExpense,
}: DashboardViewProps) {
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  const handleConfirmCancel = async (expenseId: string) => {
    setCancelingId(expenseId);
    try {
      await onDeleteExpense(expenseId);
      setConfirmCancelId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel expense');
    } finally {
      setCancelingId(null);
    }
  };
  const maxFlow = Math.max(summary.totalOwedToYou, summary.totalYouOwe, 1);
  const owedToYouPct = (summary.totalOwedToYou / maxFlow) * 100;
  const youOwePct = (summary.totalYouOwe / maxFlow) * 100;

  const netStatusLabel =
    summary.netBalance > 0.01
      ? 'You are owed overall'
      : summary.netBalance < -0.01
      ? 'You owe overall'
      : 'All settled up';

  const netToneClass =
    summary.netBalance > 0.01
      ? 'text-teal-300'
      : summary.netBalance < -0.01
      ? 'text-rose-400'
      : 'text-zinc-200';

  const handleRemind = async (standing: RoommateNetStanding) => {
    const upiLine = currentMember.upiId ? ` on UPI ${currentMember.upiId}` : '';
    const text = `Hey ${standing.member.name}, quick RoomSplit update for ${roomName}: your current balance is ${formatCurrency(standing.netAmount, currency)}. You can settle${upiLine}.`;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Copied reminder for ${standing.member.name}`);
    } catch {
      toast.success(`Reminder ready for ${standing.member.name}: ${formatCurrency(standing.netAmount, currency)}`);
    }
  };

  const yourPendingCount = summary.roommateStandings.filter(
    (s) => Math.abs(s.netAmount) > 0.01,
  ).length;
  const totalExpenseNet = summary.roommateStandings.reduce((acc, s) => acc + s.expenseNet, 0);
  const totalLoanNet = summary.roommateStandings.reduce((acc, s) => acc + s.loanNet, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-5"
    >
      {/* Hero Balance + Quick Summary Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <GlassCard className="lg:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <p className="text-xs font-medium text-zinc-400">
                  Your Balance · {roomName}
                </p>
                <button
                  type="button"
                  onClick={onOpenRoomsHub}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-300 hover:text-teal-200 cursor-pointer"
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  <span>
                    {roomCount} {roomCount === 1 ? 'Room' : 'Rooms'} · Switch
                  </span>
                </button>
              </div>
              <div className="flex items-baseline gap-3 flex-wrap">
                <h1 className={`font-display font-mono-num text-4xl sm:text-5xl font-bold tracking-tight ${netToneClass}`}>
                  {summary.netBalance > 0 ? '+' : ''}
                  {formatCurrency(summary.netBalance, currency)}
                </h1>
                <span className="text-sm font-medium text-zinc-300">{netStatusLabel}</span>
              </div>
              <p className="text-xs text-zinc-400 pt-1">
                Expenses net{' '}
                <span className="font-mono-num text-zinc-200 font-medium">
                  {totalExpenseNet > 0 ? '+' : ''}
                  {formatCurrency(totalExpenseNet, currency)}
                </span>{' '}
                · Loans net{' '}
                <span className="font-mono-num text-zinc-200 font-medium">
                  {totalLoanNet > 0 ? '+' : ''}
                  {formatCurrency(totalLoanNet, currency)}
                </span>
              </p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => onNavigateTab('balances')}>
              <Scale className="h-3.5 w-3.5 text-teal-400" />
              <span>Settle Up</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/[0.06]">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <ArrowDownLeft className="h-3.5 w-3.5 text-teal-400" />
                  You are owed
                </span>
                <span className="font-mono-num font-semibold text-teal-300">
                  {formatCurrency(summary.totalOwedToYou, currency)}
                </span>
              </div>
              <ProgressBar value={owedToYouPct} indicatorClassName="bg-teal-400" />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-zinc-400">
                  <ArrowUpRight className="h-3.5 w-3.5 text-rose-400" />
                  You owe
                </span>
                <span className="font-mono-num font-semibold text-rose-300">
                  {formatCurrency(summary.totalYouOwe, currency)}
                </span>
              </div>
              <ProgressBar value={youOwePct} indicatorClassName="bg-rose-400" />
            </div>
          </div>
        </GlassCard>

        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
          <GlassCard className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-xs text-zinc-400">Room spend this month</p>
              <p className="font-mono-num text-xl font-bold text-white">
                {formatCurrency(monthlySpend, currency)}
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-teal-500/12 border border-teal-400/20 flex items-center justify-center text-teal-300 shrink-0">
              <Receipt className="h-4 w-4" />
            </div>
          </GlassCard>

          <GlassCard className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-xs text-zinc-400">Pending settlements</p>
              <p className="font-mono-num text-xl font-bold text-white">
                {yourPendingCount}{' '}
                <span className="text-xs font-sans font-normal text-zinc-400">
                  ({summary.pendingSettlementsCount} room pairs)
                </span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center text-violet-300 shrink-0">
              <Wallet className="h-4 w-4" />
            </div>
          </GlassCard>

          <GlassCard className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-xs text-zinc-400">Active loans balance</p>
              <p className="font-mono-num text-xl font-bold text-white">
                {formatCurrency(activeLoansTotal, currency)}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Go to Loans and Borrows"
              onClick={() => onNavigateTab('loans')}
              className="bg-white/[0.04] border border-white/[0.08] h-10 w-10"
            >
              <HandCoins className="h-4 w-4 text-violet-300" />
            </Button>
          </GlassCard>
        </div>
      </div>

      {/* Roommates Standings + Recent Activity Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Roommates List */}
        <GlassCard className="lg:col-span-6 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Roommates</h2>
              <p className="text-xs text-zinc-400">
                Expenses + loans combined per flatmate
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('balances')}
              className="text-xs font-semibold text-teal-400 hover:text-teal-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>All pairs</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {summary.roommateStandings.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-zinc-400">
                No other roommates in this room yet.
              </p>
              <Button variant="secondary" size="sm" onClick={() => onNavigateTab('room')}>
                Invite or Add Roommates
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {summary.roommateStandings.map((standing) => {
                const { member, netAmount, expenseNet, loanNet } = standing;
                const owesYou = netAmount > 0.01;
                const youOwe = netAmount < -0.01;

                return (
                  <div
                    key={member.id}
                    className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold text-zinc-950 shrink-0"
                        style={{ backgroundColor: member.avatarColor }}
                      >
                        {member.name.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">{member.name}</p>
                        <p className="text-xs text-zinc-400 truncate">
                          {owesYou ? (
                            <span className="text-teal-300 font-medium">
                              Owes you {formatCurrency(netAmount, currency)}
                            </span>
                          ) : youOwe ? (
                            <span className="text-rose-400 font-medium">
                              You owe them {formatCurrency(Math.abs(netAmount), currency)}
                            </span>
                          ) : (
                            <span>Settled up</span>
                          )}
                          {(Math.abs(expenseNet) > 0 || Math.abs(loanNet) > 0) ? (
                            <span className="text-zinc-500">
                              {' '}· Exp {formatCurrency(expenseNet, currency)} · Loan {formatCurrency(loanNet, currency)}
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {youOwe ? (
                        <Button
                          size="sm"
                          variant="violet"
                          onClick={() => onOpenPayModal(standing)}
                          aria-label={`Pay ${member.name}`}
                        >
                          Pay now
                        </Button>
                      ) : owesYou ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleRemind(standing)}
                          aria-label={`Remind ${member.name}`}
                        >
                          <Bell className="h-3.5 w-3.5" />
                          <span>Remind</span>
                        </Button>
                      ) : (
                        <span className="text-xs font-medium text-zinc-500 px-2">Even</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>

        {/* Recent Activity Feed (last 5) */}
        <GlassCard className="lg:col-span-6 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Recent Activity</h2>
              <p className="text-xs text-zinc-400">
                Latest 5 expenses, loans & settlements
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('history')}
              className="text-xs font-semibold text-teal-400 hover:text-teal-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>Full history</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentActivity.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-zinc-400">
                No expenses or loans logged yet.
              </p>
              <Button size="sm" onClick={onAddExpense}>
                Add First Expense
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {recentActivity.slice(0, 5).map((item) => {
                if (item.kind === 'expense') {
                  const e = item.data;
                  const payer = memberMap.get(e.payerMemberId)?.name ?? 'Roommate';
                  const mySplit = e.splits.find((s) => s.memberId === currentMember.id);
                  const canCancel = canCancelExpense(e);
                  const isConfirming = confirmCancelId === e.id;
                  const isCanceling = cancelingId === e.id;

                  return (
                    <div key={item.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-white truncate">{e.title}</p>
                          <p className="text-xs text-zinc-400">
                            {e.date} · {e.category} · Paid by {payer} · Split {e.participantIds.length}/{memberMap.size}
                          </p>
                        </div>
                        <div className="text-right shrink-0 flex flex-col items-end gap-1">
                          <p className="font-mono-num text-sm font-bold text-white">
                            {formatCurrency(e.amount, currency)}
                          </p>
                          <p className="font-mono-num text-[11px] text-zinc-400">
                            {mySplit ? `Your share ${formatCurrency(mySplit.amount, currency)}` : 'Not in split'}
                          </p>
                          {canCancel && !isConfirming ? (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(e.id)}
                              aria-label={`Cancel expense ${e.title}`}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-400 hover:text-rose-300 px-2 py-0.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Cancel</span>
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {canCancel && isConfirming ? (
                        <div className="rounded-xl bg-rose-500/10 border border-rose-400/25 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-rose-200">
                            Cancel this expense? Balances will recalculate immediately.
                          </p>
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={isCanceling}
                              onClick={() => setConfirmCancelId(null)}
                            >
                              Keep
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={isCanceling}
                              onClick={() => handleConfirmCancel(e.id)}
                            >
                              {isCanceling ? 'Cancelling...' : 'Confirm Cancel'}
                            </Button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                }

                if (item.kind === 'loan') {
                  const l = item.data;
                  const lender = memberMap.get(l.lenderMemberId)?.name ?? 'Roommate';
                  const borrower = memberMap.get(l.borrowerMemberId)?.name ?? 'Roommate';
                  return (
                    <div key={item.id} className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-violet-200 truncate">
                          {l.reason || `${borrower} borrowed from ${lender}`}
                        </p>
                        <p className="text-xs text-zinc-400">
                          {l.date} · Loan · {lender} → {borrower} · {l.status}
                        </p>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <p className="font-mono-num text-sm font-bold text-violet-300">
                          {formatCurrency(l.amount, currency)}
                        </p>
                        <p className="font-mono-num text-[11px] text-zinc-400">
                          Due {formatCurrency(Math.max(0, l.amount - l.repaidAmount), currency)}
                        </p>
                      </div>
                    </div>
                  );
                }

                const s = item.data;
                const from = memberMap.get(s.fromMemberId)?.name ?? 'Roommate';
                const to = memberMap.get(s.toMemberId)?.name ?? 'Roommate';
                return (
                  <div key={item.id} className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-teal-200 truncate">
                        {from} settled with {to}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {s.date} · Settlement{s.note ? ` · ${s.note}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-num text-sm font-bold text-teal-300">
                        {formatCurrency(s.amount, currency)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>
      </div>
    </motion.div>
  );
}

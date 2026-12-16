import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, HandCoins, Plus, Smartphone } from 'lucide-react';
import { Button, GlassCard, Input, ProgressBar, SelectField } from './ui/primitives';
import { formatCurrency } from '../lib/ledger';
import type { Loan, RoomMember } from '../types/roomsplit';
import type { UpiPaymentTarget } from './UpiPayModal';

interface LoansViewProps {
  currency: string;
  members: RoomMember[];
  currentMember: RoomMember;
  memberMap: Map<string, RoomMember>;
  loans: Loan[];
  onAddLoan: (payload: {
    lenderMemberId: string;
    borrowerMemberId: string;
    amount: number;
    date: string;
    reason?: string;
  }) => Promise<void>;
  onRepayLoanViaUpi: (target: UpiPaymentTarget) => void;
  onMarkLoanSettled: (loan: Loan) => Promise<void>;
}

export function LoansView({
  currency,
  members,
  currentMember,
  memberMap,
  loans,
  onAddLoan,
  onRepayLoanViaUpi,
  onMarkLoanSettled,
}: LoansViewProps) {
  const otherMembers = useMemo(
    () => members.filter((m) => m.id !== currentMember.id),
    [members, currentMember.id],
  );

  const [direction, setDirection] = useState<'borrowed_from' | 'lent_to'>('lent_to');
  const [otherMemberId, setOtherMemberId] = useState(otherMembers[0]?.id ?? '');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const effectiveOtherId = otherMembers.some((m) => m.id === otherMemberId)
    ? otherMemberId
    : otherMembers[0]?.id ?? '';

  const activeLoans = loans.filter((l) => l.status !== 'settled');
  const settledLoans = loans.filter((l) => l.status === 'settled');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const numericAmount = Number(amountInput);
    if (!effectiveOtherId) {
      setError('Add at least one other roommate first.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a loan amount greater than 0.');
      return;
    }
    const lenderMemberId = direction === 'lent_to' ? currentMember.id : effectiveOtherId;
    const borrowerMemberId = direction === 'lent_to' ? effectiveOtherId : currentMember.id;

    setSaving(true);
    try {
      await onAddLoan({
        lenderMemberId,
        borrowerMemberId,
        amount: numericAmount,
        date,
        reason: reason.trim() || undefined,
      });
      setAmountInput('');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record loan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <div>
        <h1 className="font-display text-2xl font-bold text-white">Loans & Borrows</h1>
        <p className="text-sm text-zinc-400">
          Direct cash transfers or personal borrows. Automatically factored into your room balances.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* New Loan Form */}
        <GlassCard className="lg:col-span-5 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center text-violet-300">
              <HandCoins className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-white">Record Loan / Borrow</h2>
              <p className="text-xs text-zinc-400">Added directly to global balances</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setDirection('lent_to')}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  direction === 'lent_to'
                    ? 'bg-teal-400 text-zinc-950'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                X borrowed from me
              </button>
              <button
                type="button"
                onClick={() => setDirection('borrowed_from')}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  direction === 'borrowed_from'
                    ? 'bg-violet-500 text-white'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                I borrowed from X
              </button>
            </div>

            <div>
              <label htmlFor="loan-person" className="block text-xs font-medium text-zinc-400 mb-1.5">
                {direction === 'lent_to' ? 'Who borrowed from you?' : 'Who did you borrow from?'}
              </label>
              <SelectField
                id="loan-person"
                value={effectiveOtherId}
                onChange={(e) => setOtherMemberId(e.target.value)}
                disabled={otherMembers.length === 0}
              >
                {otherMembers.length === 0 ? (
                  <option value="">No other roommates yet</option>
                ) : (
                  otherMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))
                )}
              </SelectField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="loan-amount" className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Amount ({currency})
                </label>
                <Input
                  id="loan-amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="1"
                  placeholder="1000"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="font-mono-num font-semibold"
                />
              </div>

              <div>
                <label htmlFor="loan-date" className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Date
                </label>
                <Input
                  id="loan-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label htmlFor="loan-reason" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Reason (optional)
              </label>
              <Input
                id="loan-reason"
                type="text"
                maxLength={160}
                placeholder="e.g., Cab fare, metro recharge, medical"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>

            {error ? (
              <p role="alert" className="text-xs font-medium text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            ) : null}

            <Button type="submit" className="w-full" disabled={saving || otherMembers.length === 0}>
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Recording...' : 'Record Loan'}</span>
            </Button>
          </form>
        </GlassCard>

        {/* Active & Settled Loans */}
        <div className="lg:col-span-7 space-y-5">
          <GlassCard className="p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-white">
              Active Loans ({activeLoans.length})
            </h2>

            {activeLoans.length === 0 ? (
              <div className="py-8 text-center space-y-1.5">
                <p className="text-sm font-medium text-zinc-300">No pending loans</p>
                <p className="text-xs text-zinc-500">
                  Any money borrowed or lent between roommates shows up here.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeLoans.map((loan) => {
                  const lender = memberMap.get(loan.lenderMemberId);
                  const borrower = memberMap.get(loan.borrowerMemberId);
                  if (!lender || !borrower) return null;
                  const remaining = Math.max(0, loan.amount - loan.repaidAmount);
                  const pct = (loan.repaidAmount / Math.max(loan.amount, 1)) * 100;
                  const youBorrowed = borrower.id === currentMember.id;

                  return (
                    <div
                      key={loan.id}
                      className="rounded-2xl bg-white/[0.02] border border-white/[0.07] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-white">
                            {borrower.name} borrowed from {lender.name}
                          </p>
                          <p className="text-xs text-zinc-400">
                            {loan.date}
                            {loan.reason ? ` · ${loan.reason}` : ''}
                            {` · Status: ${loan.status}`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono-num text-lg font-bold text-white">
                            {formatCurrency(remaining, currency)}
                          </p>
                          <p className="font-mono-num text-[11px] text-zinc-400">
                            of {formatCurrency(loan.amount, currency)}
                          </p>
                        </div>
                      </div>

                      <ProgressBar
                        value={pct}
                        indicatorClassName={youBorrowed ? 'bg-violet-400' : 'bg-teal-400'}
                      />

                      {loan.repayments.length > 0 ? (
                        <div className="text-xs text-zinc-400 space-y-1 pt-1">
                          {loan.repayments.map((rep) => (
                            <div key={rep.id} className="flex items-center justify-between">
                              <span>Repayment · {rep.date}{rep.note ? ` · ${rep.note}` : ''}</span>
                              <span className="font-mono-num text-teal-300">
                                -{formatCurrency(rep.amount, currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => onMarkLoanSettled(loan)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-teal-400" />
                          <span>Mark as Settled</span>
                        </Button>
                        <Button
                          size="sm"
                          variant={youBorrowed ? 'violet' : 'primary'}
                          onClick={() =>
                            onRepayLoanViaUpi({
                              mode: 'loan',
                              loanId: loan.id,
                              fromMember: borrower,
                              toMember: lender,
                              maxAmount: remaining,
                              defaultNote: loan.reason
                                ? `Loan repay: ${loan.reason}`
                                : 'RoomSplit loan repayment',
                            })
                          }
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          <span>{youBorrowed ? 'Repay via UPI' : 'Record Repayment'}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassCard>

          {settledLoans.length > 0 ? (
            <GlassCard className="p-5 sm:p-6 space-y-3">
              <h2 className="font-display text-sm font-bold text-zinc-300">
                Settled Loans ({settledLoans.length})
              </h2>
              <div className="divide-y divide-white/[0.06]">
                {settledLoans.map((loan) => {
                  const lender = memberMap.get(loan.lenderMemberId)?.name ?? 'Member';
                  const borrower = memberMap.get(loan.borrowerMemberId)?.name ?? 'Member';
                  return (
                    <div key={loan.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-zinc-200 font-medium truncate">
                          {borrower} → {lender}{loan.reason ? ` · ${loan.reason}` : ''}
                        </p>
                        <p className="text-zinc-500">{loan.date} · Settled</p>
                      </div>
                      <span className="font-mono-num text-zinc-400 shrink-0">
                        {formatCurrency(loan.amount, currency)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}

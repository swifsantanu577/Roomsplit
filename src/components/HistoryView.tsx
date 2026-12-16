import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, ChevronUp, Download, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, GlassCard, Input, SelectField } from './ui/primitives';
import { exportRecordsToCsv, formatCurrency } from '../lib/ledger';
import {
  EXPENSE_CATEGORIES,
  type ActivityItem,
  type Expense,
  type RoomMember,
} from '../types/roomsplit';

interface HistoryViewProps {
  currency: string;
  members: RoomMember[];
  memberMap: Map<string, RoomMember>;
  activities: ActivityItem[];
  canCancelExpense: (expense: Expense) => boolean;
  onDeleteExpense: (expenseId: string) => Promise<void>;
}

export function HistoryView({
  currency,
  members,
  memberMap,
  activities,
  canCancelExpense,
  onDeleteExpense,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [personFilter, setPersonFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'settled'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  const resolveCreatorName = (createdBy: string) =>
    members.find((m) => m.uid === createdBy || m.id === createdBy)?.name ?? 'another roommate';

  const handleConfirmCancel = async (expenseId: string) => {
    setCancelingId(expenseId);
    try {
      await onDeleteExpense(expenseId);
      setConfirmCancelId(null);
      if (expandedId === expenseId) setExpandedId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel expense');
    } finally {
      setCancelingId(null);
    }
  };

  const availableMonths = useMemo(() => {
    const months = new Set<string>();
    for (const item of activities) {
      if (item.date.length >= 7) months.add(item.date.slice(0, 7));
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [activities]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((item) => {
      if (monthFilter !== 'all' && !item.date.startsWith(monthFilter)) return false;

      if (categoryFilter !== 'all') {
        if (categoryFilter === 'Loan' && item.kind !== 'loan') return false;
        if (categoryFilter === 'Settlement' && item.kind !== 'settlement') return false;
        if (
          categoryFilter !== 'Loan' &&
          categoryFilter !== 'Settlement' &&
          (item.kind !== 'expense' || item.data.category !== categoryFilter)
        ) {
          return false;
        }
      }

      if (personFilter !== 'all') {
        if (item.kind === 'expense') {
          if (
            item.data.payerMemberId !== personFilter &&
            !item.data.participantIds.includes(personFilter)
          ) {
            return false;
          }
        } else if (item.kind === 'loan') {
          if (
            item.data.lenderMemberId !== personFilter &&
            item.data.borrowerMemberId !== personFilter
          ) {
            return false;
          }
        } else {
          if (
            item.data.fromMemberId !== personFilter &&
            item.data.toMemberId !== personFilter
          ) {
            return false;
          }
        }
      }

      if (statusFilter !== 'all') {
        if (item.kind === 'loan') {
          if (statusFilter === 'settled' && item.data.status !== 'settled') return false;
          if (statusFilter === 'pending' && item.data.status === 'settled') return false;
        } else if (item.kind === 'settlement') {
          if (statusFilter === 'pending') return false;
        } else {
          if (statusFilter === 'settled') return false;
        }
      }

      if (q) {
        if (item.kind === 'expense') {
          const payer = memberMap.get(item.data.payerMemberId)?.name ?? '';
          const haystack = `${item.data.title} ${item.data.category} ${payer}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        } else if (item.kind === 'loan') {
          const lender = memberMap.get(item.data.lenderMemberId)?.name ?? '';
          const borrower = memberMap.get(item.data.borrowerMemberId)?.name ?? '';
          const haystack = `${item.data.reason ?? ''} ${lender} ${borrower}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        } else {
          const from = memberMap.get(item.data.fromMemberId)?.name ?? '';
          const to = memberMap.get(item.data.toMemberId)?.name ?? '';
          const haystack = `${item.data.note ?? ''} ${from} ${to}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
      }

      return true;
    });
  }, [activities, search, monthFilter, categoryFilter, personFilter, statusFilter, memberMap]);

  const handleExportCsv = () => {
    const csv = exportRecordsToCsv(filtered, memberMap, currency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `roomsplit-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} records to CSV`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">History & Records</h1>
          <p className="text-sm text-zinc-400">
            Complete audit trail of every expense, exact consumer split, loan, and settlement.
          </p>
        </div>
        <Button variant="secondary" onClick={handleExportCsv} disabled={filtered.length === 0}>
          <Download className="h-4 w-4 text-teal-400" />
          <span>Export CSV</span>
        </Button>
      </div>

      {/* Filter Bar */}
      <GlassCard className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="h-4 w-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            aria-label="Search history"
            placeholder="Search items or people..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <SelectField
          aria-label="Filter by month"
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
        >
          <option value="all">All months</option>
          {availableMonths.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </SelectField>

        <SelectField
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="all">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value="Loan">Loan</option>
          <option value="Settlement">Settlement</option>
        </SelectField>

        <SelectField
          aria-label="Filter by person"
          value={personFilter}
          onChange={(e) => setPersonFilter(e.target.value)}
        >
          <option value="all">All roommates</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </SelectField>

        <SelectField
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | 'settled')}
        >
          <option value="all">All statuses</option>
          <option value="pending">Pending / Active</option>
          <option value="settled">Settled</option>
        </SelectField>
      </GlassCard>

      {/* Records List */}
      <GlassCard className="p-5 sm:p-6">
        {filtered.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-zinc-200">No matching records</p>
            <p className="text-xs text-zinc-500">
              Try clearing a filter or adding a new expense or loan.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {filtered.map((item) => {
              const isExpanded = expandedId === item.id;

              if (item.kind === 'expense') {
                const e = item.data;
                const payer = memberMap.get(e.payerMemberId)?.name ?? 'Member';
                const consumerNames = e.participantIds
                  .map((id) => memberMap.get(id)?.name ?? 'Member')
                  .join(', ');
                const canCancel = canCancelExpense(e);
                const creatorName = resolveCreatorName(e.createdBy);
                const isConfirming = confirmCancelId === e.id;
                const isCanceling = cancelingId === e.id;

                return (
                  <div key={item.id} className="py-4 first:pt-1 last:pb-1 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-white">{e.title}</p>
                        <p className="text-xs text-zinc-400">
                          {e.date} · {e.category} · Paid by {payer} · Ate/used: {consumerNames}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <span className="font-mono-num text-sm font-bold text-white">
                          {formatCurrency(e.amount, currency)}
                        </span>
                        {canCancel && !isConfirming ? (
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(e.id)}
                            aria-label={`Cancel expense ${e.title}`}
                            className="min-h-[34px] px-2.5 rounded-xl inline-flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Cancel</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label={`Toggle split details for ${e.title}`}
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
                        >
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {canCancel && isConfirming ? (
                      <div className="rounded-xl bg-rose-500/10 border border-rose-400/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-rose-200">
                          Cancel this expense? Balances and monthly spend will update immediately.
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

                    {isExpanded ? (
                      <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                          <span>Exact split per consumer ({e.splits.length})</span>
                          {canCancel ? (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(e.id)}
                              className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Cancel expense</span>
                            </button>
                          ) : (
                            <span className="text-zinc-500">
                              Added by {creatorName} · Only the creator can cancel
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {e.splits.map((s) => (
                            <div
                              key={s.memberId}
                              className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-white/[0.03]"
                            >
                              <span className="text-zinc-200">
                                {memberMap.get(s.memberId)?.name ?? 'Roommate'}
                                {s.memberId === e.payerMemberId ? ' (Payer)' : ''}
                              </span>
                              <span className="font-mono-num font-semibold text-teal-300">
                                {formatCurrency(s.amount, currency)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {e.photoUrl ? (
                          <div>
                            <p className="text-xs text-zinc-400 mb-1.5">Attached Bill Photo</p>
                            <img
                              src={e.photoUrl}
                              alt={`Receipt for ${e.title}`}
                              className="max-h-48 rounded-xl border border-white/10 object-contain"
                            />
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                );
              }

              if (item.kind === 'loan') {
                const l = item.data;
                const lender = memberMap.get(l.lenderMemberId)?.name ?? 'Member';
                const borrower = memberMap.get(l.borrowerMemberId)?.name ?? 'Member';
                return (
                  <div key={item.id} className="py-4 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-sm font-semibold text-violet-200">
                        Loan: {borrower} borrowed from {lender}
                      </p>
                      <p className="text-xs text-zinc-400">
                        {l.date} · {l.reason || 'Personal loan'} · Status: {l.status} · Repaid{' '}
                        {formatCurrency(l.repaidAmount, currency)}
                      </p>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-violet-300 shrink-0">
                      {formatCurrency(l.amount, currency)}
                    </span>
                  </div>
                );
              }

              const s = item.data;
              const from = memberMap.get(s.fromMemberId)?.name ?? 'Member';
              const to = memberMap.get(s.toMemberId)?.name ?? 'Member';
              return (
                <div key={item.id} className="py-4 first:pt-1 last:pb-1 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold text-teal-200">
                      Settlement: {from} paid {to}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {s.date} · {s.upiApp ? s.upiApp.toUpperCase() : 'UPI'} · {s.note || 'Settled'}
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-bold text-teal-300 shrink-0">
                    {formatCurrency(s.amount, currency)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </motion.div>
  );
}

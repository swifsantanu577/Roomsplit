import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Smartphone } from 'lucide-react';
import { Button, GlassCard } from './ui/primitives';
import { formatCurrency } from '../lib/ledger';
import type { BalanceSummary, RoomMember, Settlement } from '../types/roomsplit';
import type { UpiPaymentTarget } from './UpiPayModal';

interface BalancesViewProps {
  currency: string;
  currentMember: RoomMember;
  memberMap: Map<string, RoomMember>;
  summary: BalanceSummary;
  settlements: Settlement[];
  onPayPair: (target: UpiPaymentTarget) => void;
}

export function BalancesView({
  currency,
  currentMember,
  memberMap,
  summary,
  settlements,
  onPayPair,
}: BalancesViewProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Balances & Settlements</h1>
          <p className="text-sm text-zinc-400">
            Exact pairwise breakdown combining consumption splits, loans, and partial UPI settlements.
          </p>
        </div>
      </div>

      <GlassCard className="p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-white">Active Pairwise Debts</h2>

        {summary.pairwiseDebts.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <CheckCircle2 className="h-9 w-9 text-teal-400 mx-auto" />
            <p className="text-base font-semibold text-white">Everyone is completely settled up</p>
            <p className="text-xs text-zinc-400">
              No pending debts across expenses or loans right now.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {summary.pairwiseDebts.map((debt) => {
              const from = memberMap.get(debt.fromMemberId);
              const to = memberMap.get(debt.toMemberId);
              if (!from || !to) return null;
              const isYouPaying = from.id === currentMember.id;
              const isYouReceiving = to.id === currentMember.id;

              return (
                <div
                  key={`${from.id}-${to.id}`}
                  className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-10 w-10 rounded-full flex items-center justify-center text-sm font-bold text-zinc-950 shrink-0"
                      style={{ backgroundColor: from.avatarColor }}
                    >
                      {from.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap text-sm font-semibold text-white">
                        <span className={isYouPaying ? 'text-rose-300' : ''}>{from.name}</span>
                        <ArrowRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                        <span className={isYouReceiving ? 'text-teal-300' : ''}>{to.name}</span>
                      </div>
                      <p className="text-xs text-zinc-400">
                        Expenses {formatCurrency(debt.expenseComponent, currency)} · Loans{' '}
                        {formatCurrency(debt.loanComponent, currency)}
                        {to.upiId ? ` · UPI: ${to.upiId}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span className="font-mono-num text-lg font-bold text-white">
                      {formatCurrency(debt.amount, currency)}
                    </span>
                    <Button
                      size="sm"
                      variant={isYouPaying ? 'primary' : 'secondary'}
                      onClick={() =>
                        onPayPair({
                          mode: 'settlement',
                          fromMember: from,
                          toMember: to,
                          maxAmount: debt.amount,
                          defaultNote: `RoomSplit settle: ${from.name} to ${to.name}`,
                        })
                      }
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>{isYouPaying ? 'Pay now' : 'Record Pay'}</span>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>

      <GlassCard className="p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-white">Recorded Settlements</h2>
        {settlements.length === 0 ? (
          <p className="text-sm text-zinc-400 py-4">No settlements recorded yet.</p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {settlements.map((st) => {
              const from = memberMap.get(st.fromMemberId)?.name ?? 'Member';
              const to = memberMap.get(st.toMemberId)?.name ?? 'Member';
              return (
                <div key={st.id} className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      {from} paid {to}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {st.date}
                      {st.upiApp ? ` · ${st.upiApp.toUpperCase()}` : ''}
                      {st.note ? ` · ${st.note}` : ''}
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-semibold text-teal-300 shrink-0">
                    {formatCurrency(st.amount, currency)}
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

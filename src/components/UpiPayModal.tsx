import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, IndianRupee, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Dialog, DialogContent, Input } from './ui/primitives';
import { buildUpiDeepLink, formatCurrency, type UpiProvider } from '../lib/ledger';
import type { RoomMember } from '../types/roomsplit';

export interface UpiPaymentTarget {
  mode: 'settlement' | 'loan';
  fromMember: RoomMember;
  toMember: RoomMember;
  maxAmount: number;
  defaultNote: string;
  loanId?: string;
}

interface UpiPayModalProps {
  target: UpiPaymentTarget | null;
  onClose: () => void;
  currency: string;
  onConfirmPayment: (params: {
    target: UpiPaymentTarget;
    amount: number;
    note: string;
    upiApp: UpiProvider;
    updatedUpiId?: string;
  }) => Promise<void>;
}

const UPI_APPS: { id: UpiProvider; label: string }[] = [
  { id: 'gpay', label: 'GPay' },
  { id: 'phonepe', label: 'PhonePe' },
  { id: 'paytm', label: 'Paytm' },
  { id: 'bhim', label: 'BHIM' },
  { id: 'default', label: 'Any UPI App' },
];

export function UpiPayModal({
  target,
  onClose,
  currency,
  onConfirmPayment,
}: UpiPayModalProps) {
  const [amountInput, setAmountInput] = useState('');
  const [upiId, setUpiId] = useState('');
  const [note, setNote] = useState('');
  const [selectedApp, setSelectedApp] = useState<UpiProvider>('gpay');
  const [saving, setSaving] = useState(false);
  const [successAmount, setSuccessAmount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (target) {
      setAmountInput(target.maxAmount.toFixed(2).replace(/\.00$/, ''));
      setUpiId(target.toMember.upiId || '');
      setNote(target.defaultNote);
      setSelectedApp('gpay');
      setSuccessAmount(null);
      setError(null);
    }
  }, [target]);

  if (!target) return null;

  const numericAmount = Number(amountInput);
  const isValidAmount =
    Number.isFinite(numericAmount) && numericAmount > 0 && numericAmount <= target.maxAmount + 0.01;

  const effectiveUpiId = upiId.trim() || `${target.toMember.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@upi`;
  const upiHref = buildUpiDeepLink({
    upiId: effectiveUpiId,
    recipientName: target.toMember.name,
    amount: isValidAmount ? numericAmount : target.maxAmount,
    note,
    provider: selectedApp,
  });

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(effectiveUpiId);
      toast.success(`Copied UPI ID: ${effectiveUpiId}`);
    } catch {
      toast.error('Could not copy UPI ID');
    }
  };

  const handleMarkPaid = async () => {
    setError(null);
    if (!isValidAmount) {
      setError(`Enter an amount between ${currency}1 and ${formatCurrency(target.maxAmount, currency)}.`);
      return;
    }
    setSaving(true);
    try {
      await onConfirmPayment({
        target,
        amount: Math.min(target.maxAmount, Number(numericAmount.toFixed(2))),
        note: note.trim() || target.defaultNote,
        upiApp: selectedApp,
        updatedUpiId: upiId.trim() !== (target.toMember.upiId || '') ? upiId.trim() : undefined,
      });
      setSuccessAmount(Math.min(target.maxAmount, Number(numericAmount.toFixed(2))));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={successAmount !== null ? 'Payment Recorded' : `Pay ${target.toMember.name}`}
        description={
          successAmount !== null
            ? 'Balances have been updated across the room.'
            : `Total due: ${formatCurrency(target.maxAmount, currency)}. Supports full or partial UPI payment.`
        }
      >
        {successAmount !== null ? (
          <div className="py-4 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-full bg-teal-500/15 border border-teal-400/35 flex items-center justify-center text-teal-400">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <div className="space-y-1">
              <p className="font-mono-num text-2xl font-bold text-white">
                {formatCurrency(successAmount, currency)}
              </p>
              <p className="text-sm text-zinc-400">
                Recorded to {target.toMember.name} · Remaining due:{' '}
                <span className="font-mono-num text-zinc-200 font-semibold">
                  {formatCurrency(Math.max(0, target.maxAmount - successAmount), currency)}
                </span>
              </p>
            </div>
            <Button onClick={onClose} className="w-full">
              Done
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="upi-pay-amount" className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Amount to Pay ({currency})
                </label>
                <div className="relative">
                  <IndianRupee className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input
                    id="upi-pay-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="1"
                    max={target.maxAmount}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="pl-9 font-mono-num text-base font-semibold"
                  />
                </div>
                {numericAmount > 0 && numericAmount < target.maxAmount ? (
                  <p className="mt-1 text-xs text-violet-300">
                    Partial payment · {formatCurrency(target.maxAmount - numericAmount, currency)} will remain
                  </p>
                ) : null}
              </div>

              <div>
                <label htmlFor="upi-recipient-id" className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Recipient UPI ID
                </label>
                <div className="flex gap-1.5">
                  <Input
                    id="upi-recipient-id"
                    type="text"
                    placeholder="name@okicici"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="font-mono-num text-xs"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    aria-label="Copy UPI ID"
                    onClick={handleCopyUpi}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="upi-note" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Payment Note
              </label>
              <Input
                id="upi-note"
                type="text"
                maxLength={120}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-400">Choose UPI App Deep Link</p>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {UPI_APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedApp(app.id)}
                    className={`min-h-[42px] px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedApp === app.id
                        ? 'bg-violet-500/20 border-violet-400/60 text-violet-200'
                        : 'bg-white/[0.03] border-white/[0.08] text-zinc-300 hover:bg-white/[0.07]'
                    }`}
                  >
                    {app.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-teal-400" />
                  Step 1: Open UPI app to pay
                </span>
                <span className="font-mono-num text-zinc-300">{effectiveUpiId}</span>
              </div>
              <a
                href={upiHref}
                className="w-full min-h-[44px] rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <span>Open {UPI_APPS.find((a) => a.id === selectedApp)?.label} ({formatCurrency(isValidAmount ? numericAmount : target.maxAmount, currency)})</span>
                <ExternalLink className="h-4 w-4" />
              </a>
              <p className="text-[11px] text-zinc-500 break-all font-mono-num">
                {upiHref}
              </p>
            </div>

            {error ? (
              <p role="alert" className="text-xs font-medium text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                {error}
              </p>
            ) : null}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-1">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="button" onClick={handleMarkPaid} disabled={saving}>
                {saving ? 'Recording...' : 'I Paid — Record Settlement'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

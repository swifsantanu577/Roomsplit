import React, { useEffect, useMemo, useState } from 'react';
import { Camera, CheckSquare, Square, Trash2 } from 'lucide-react';
import { Button, Dialog, DialogContent, Input, SelectField } from './ui/primitives';
import { calculateEqualSplits, formatCurrency } from '../lib/ledger';
import { EXPENSE_CATEGORIES, type ExpenseCategory, type RoomMember } from '../types/roomsplit';

interface AddExpenseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: RoomMember[];
  currentMemberId: string;
  currency: string;
  onSaveExpense: (payload: {
    payerMemberId: string;
    amount: number;
    title: string;
    category: ExpenseCategory;
    date: string;
    photoUrl?: string;
    participantIds: string[];
  }) => Promise<void>;
}

async function compressReceiptImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export function AddExpenseModal({
  open,
  onOpenChange,
  members,
  currentMemberId,
  currency,
  onSaveExpense,
}: AddExpenseModalProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [payerId, setPayerId] = useState(currentMemberId);
  const [amountInput, setAmountInput] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Grocery');
  const [date, setDate] = useState(today);
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setPayerId(currentMemberId || members[0]?.id || '');
      setAmountInput('');
      setTitle('');
      setCategory('Grocery');
      setDate(new Date().toISOString().slice(0, 10));
      setParticipantIds(members.map((m) => m.id));
      setPhotoUrl(undefined);
      setError(null);
    }
  }, [open, currentMemberId, members]);

  const numericAmount = Number(amountInput);
  const liveSplits = useMemo(() => {
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || participantIds.length === 0) {
      return [];
    }
    return calculateEqualSplits(numericAmount, participantIds);
  }, [numericAmount, participantIds]);

  const toggleParticipant = (memberId: string) => {
    setParticipantIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    );
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file);
      if (compressed.length > 140000) {
        setError('Receipt image is too large even after compression. Try a smaller photo.');
        return;
      }
      setPhotoUrl(compressed);
      setError(null);
    } catch {
      setError('Could not read the selected image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!payerId) {
      setError('Select who paid for this expense.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }
    if (!title.trim()) {
      setError('Enter a short description of what was bought.');
      return;
    }
    if (participantIds.length === 0) {
      setError('Select at least one roommate who will eat or use this item.');
      return;
    }

    setSaving(true);
    try {
      await onSaveExpense({
        payerMemberId: payerId,
        amount: numericAmount,
        title: title.trim(),
        category,
        date,
        photoUrl,
        participantIds,
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const perPersonSample = liveSplits[0]?.amount ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Add Expense"
        description="Split strictly among the roommates who actually ate or used this item."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="expense-payer" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Who paid?
              </label>
              <SelectField
                id="expense-payer"
                value={payerId}
                onChange={(e) => setPayerId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </SelectField>
            </div>

            <div>
              <label htmlFor="expense-amount" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Amount ({currency})
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 font-mono-num text-sm">
                  {currency}
                </span>
                <Input
                  id="expense-amount"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="1"
                  placeholder="480"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="pl-8 font-mono-num text-base font-semibold"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="expense-title" className="block text-xs font-medium text-zinc-400 mb-1.5">
              What was bought?
            </label>
            <Input
              id="expense-title"
              type="text"
              maxLength={140}
              placeholder="e.g., Tomatoes, onions & chicken"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="expense-category" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Category
              </label>
              <SelectField
                id="expense-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </SelectField>
            </div>

            <div>
              <label htmlFor="expense-date" className="block text-xs font-medium text-zinc-400 mb-1.5">
                Date
              </label>
              <Input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          {/* Consumption-only consumer selector */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-white">Who will eat / use this?</p>
                <p className="text-xs text-zinc-400">
                  Uncheck anyone who didn&apos;t share this item.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setParticipantIds(members.map((m) => m.id))}
                  className="text-xs font-medium text-teal-400 hover:text-teal-300 px-2 py-1 rounded-lg hover:bg-white/[0.05] cursor-pointer whitespace-nowrap"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setParticipantIds([])}
                  className="text-xs font-medium text-zinc-400 hover:text-zinc-200 px-2 py-1 rounded-lg hover:bg-white/[0.05] cursor-pointer whitespace-nowrap"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {members.map((member) => {
                const checked = participantIds.includes(member.id);
                return (
                  <button
                    key={member.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleParticipant(member.id)}
                    className={`min-h-[44px] flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 border text-left transition-colors cursor-pointer ${
                      checked
                        ? 'bg-teal-500/12 border-teal-400/45 text-white'
                        : 'bg-white/[0.02] border-white/[0.07] text-zinc-400 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-6 w-6 rounded-full flex items-center justify-center text-[11px] font-bold text-zinc-950 shrink-0"
                        style={{ backgroundColor: member.avatarColor }}
                      >
                        {member.name.charAt(0).toUpperCase()}
                      </span>
                      <span className="text-sm font-medium truncate">{member.name}</span>
                    </span>
                    {checked ? (
                      <CheckSquare className="h-4 w-4 text-teal-400 shrink-0" />
                    ) : (
                      <Square className="h-4 w-4 text-zinc-600 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
              <span className="text-zinc-400">
                Splitting among {participantIds.length} of {members.length} roommates
              </span>
              <span className="font-mono-num font-semibold text-teal-300">
                {liveSplits.length > 0
                  ? `${formatCurrency(perPersonSample, currency)} / person`
                  : 'Enter amount & consumers'}
              </span>
            </div>
          </div>

          {/* Optional Bill Photo */}
          <div className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.02] border border-white/[0.07] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Camera className="h-4 w-4 text-zinc-400 shrink-0" />
              <span className="text-xs text-zinc-300 truncate">
                {photoUrl ? 'Bill photo attached' : 'Attach bill / receipt photo (optional)'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {photoUrl ? (
                <>
                  <img
                    src={photoUrl}
                    alt="Receipt preview"
                    className="h-8 w-8 rounded-lg object-cover border border-white/10"
                  />
                  <button
                    type="button"
                    aria-label="Remove bill photo"
                    onClick={() => setPhotoUrl(undefined)}
                    className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <label className="text-xs font-semibold text-teal-400 hover:text-teal-300 px-2.5 py-1.5 rounded-lg bg-white/[0.05] cursor-pointer">
                  Upload
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-xs font-medium text-rose-400 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Expense'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

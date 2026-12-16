import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRight,
  DoorOpen,
  KeyRound,
  LogOut,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ROOM_COVER_ASSET } from '../lib/demoData';
import type { Room } from '../types/roomsplit';
import { Button, Input } from './ui/primitives';

interface RoomsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rooms: Room[];
  activeRoomId: string;
  currentUid?: string;
  isDemoMode: boolean;
  onEnterRoom: (roomId: string) => Promise<void>;
  onCreateRoom: (params: { name: string; currency: string }) => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  onLeaveRoom: (room: Room) => Promise<void>;
}

export function RoomsModal({
  open,
  onOpenChange,
  rooms,
  activeRoomId,
  currentUid,
  isDemoMode,
  onEnterRoom,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
}: RoomsModalProps) {
  const [newRoomName, setNewRoomName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmLeaveId, setConfirmLeaveId] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);

  const isCreatedByMe = (room: Room) =>
    isDemoMode ? room.createdBy === 'demo-user' : Boolean(currentUid && room.createdBy === currentUid);

  const createdCount = rooms.filter(isCreatedByMe).length;
  const joinedCount = Math.max(0, rooms.length - createdCount);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) {
      toast.error('Enter a room name.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateRoom({ name: newRoomName.trim(), currency: '₹' });
      setNewRoomName('');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) {
      toast.error('Enter a 6-character invite code.');
      return;
    }
    setSubmitting(true);
    try {
      await onJoinRoom(joinCode.trim().toUpperCase());
      setJoinCode('');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not join room');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmLeave = async (room: Room) => {
    setLeavingId(room.id);
    try {
      await onLeaveRoom(room);
      setConfirmLeaveId(null);
      if (rooms.length <= 1) {
        onOpenChange(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not leave room');
    } finally {
      setLeavingId(null);
    }
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirmLeaveId(null);
        onOpenChange(next);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[94vw] max-w-2xl max-h-[88vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#0D111A] p-5 sm:p-6 shadow-2xl focus:outline-none space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-teal-400/15 border border-teal-400/30 flex items-center justify-center shrink-0">
                <Users className="h-5 w-5 text-teal-400" />
              </div>
              <div>
                <Dialog.Title className="font-display text-lg font-bold text-white">
                  My Rooms ({rooms.length})
                </Dialog.Title>
                <Dialog.Description className="text-xs text-zinc-400">
                  {createdCount} created by you · {joinedCount} joined · Pick a room to enter or manage
                </Dialog.Description>
              </div>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close rooms switcher"
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </Dialog.Close>
          </div>

          {/* Room Cards */}
          <div className="space-y-2.5">
            {rooms.length === 0 ? (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 text-center text-sm text-zinc-400">
                You are not inside any rooms yet. Create one or join with an invite code below.
              </div>
            ) : (
              rooms.map((room) => {
                const isActive = room.id === activeRoomId;
                const owner = isCreatedByMe(room);
                const confirming = confirmLeaveId === room.id;
                const memberCount = room.memberUids.length;
                const isLastMember = memberCount <= 1;

                return (
                  <div
                    key={room.id}
                    className={`rounded-xl border p-3.5 transition-colors space-y-3 ${
                      isActive
                        ? 'bg-teal-500/10 border-teal-400/45'
                        : 'bg-white/[0.025] border-white/[0.08] hover:bg-white/[0.045]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={room.photoUrl || ROOM_COVER_ASSET}
                          alt={room.name}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-lg object-cover border border-white/10 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-semibold text-white truncate">{room.name}</p>
                            {isActive ? (
                              <span className="text-[11px] font-semibold text-teal-300">
                                · Active Room
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-zinc-400 font-mono-num">
                            {owner ? 'Created by you' : 'Joined'} · Code {room.inviteCode} · {room.currency}
                            {!isDemoMode ? ` · ${memberCount} ${memberCount === 1 ? 'member' : 'members'}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <Button
                          type="button"
                          size="sm"
                          variant={isActive ? 'secondary' : 'primary'}
                          onClick={async () => {
                            await onEnterRoom(room.id);
                            onOpenChange(false);
                          }}
                        >
                          <DoorOpen className="h-3.5 w-3.5" />
                          <span>{isActive ? 'View' : 'Enter Room'}</span>
                          {!isActive ? <ArrowRight className="h-3.5 w-3.5" /> : null}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-rose-300 hover:text-rose-200 hover:bg-rose-500/10"
                          onClick={() => setConfirmLeaveId(confirming ? null : room.id)}
                          aria-label={`Leave ${room.name}`}
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Leave</span>
                        </Button>
                      </div>
                    </div>

                    {confirming ? (
                      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs text-rose-200 leading-relaxed">
                          {isLastMember
                            ? `You are the only member in "${room.name}". Leaving will remove this room.`
                            : owner
                            ? `Leave "${room.name}"? Ownership will transfer to another member in the room.`
                            : `Leave "${room.name}"? You can rejoin anytime using code ${room.inviteCode}.`}
                        </p>
                        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmLeaveId(null)}
                            disabled={leavingId === room.id}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            onClick={() => handleConfirmLeave(room)}
                            disabled={leavingId === room.id}
                          >
                            {leavingId === room.id ? 'Leaving...' : 'Confirm Leave'}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          {/* Quick Create & Join */}
          <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
            <form onSubmit={handleCreate} className="flex gap-2">
              <Input
                aria-label="Create new room name"
                placeholder="Create a new room (e.g., HSR 2BHK)..."
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={submitting} className="shrink-0">
                <Plus className="h-4 w-4" />
                <span>Create</span>
              </Button>
            </form>

            {!isDemoMode ? (
              <form onSubmit={handleJoin} className="flex gap-2">
                <Input
                  aria-label="Join with 6-character code"
                  placeholder="Join via 6-character code..."
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={10}
                  className="font-mono-num uppercase"
                />
                <Button type="submit" variant="violet" disabled={submitting} className="shrink-0">
                  <KeyRound className="h-4 w-4" />
                  <span>Join</span>
                </Button>
              </form>
            ) : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

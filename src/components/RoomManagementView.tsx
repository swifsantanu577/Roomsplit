import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, DoorOpen, Link2, LogOut, Plus, Settings, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button, GlassCard, Input, SelectField } from './ui/primitives';
import { PWAInstallButton } from './PWAInstallButton';
import { ROOM_COVER_ASSET } from '../lib/demoData';
import type { Room, RoomMember } from '../types/roomsplit';

interface RoomManagementViewProps {
  rooms: Room[];
  activeRoom: Room;
  members: RoomMember[];
  currentMember: RoomMember;
  currentUid?: string;
  isDemoMode: boolean;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: (params: { name: string; currency: string }) => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  onLeaveRoom: (room: Room) => Promise<void>;
  onAddMember: (params: { name: string; upiId?: string }) => Promise<void>;
  onUpdateMember: (params: { memberId: string; name: string; upiId?: string }) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onUpdateRoomSettings: (params: { name: string; currency: string; photoUrl?: string }) => Promise<void>;
  onSwitchDemoViewer?: (memberId: string) => void;
}

export function RoomManagementView({
  rooms,
  activeRoom,
  members,
  currentMember,
  currentUid,
  isDemoMode,
  onSelectRoom,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onAddMember,
  onUpdateMember,
  onRemoveMember,
  onUpdateRoomSettings,
  onSwitchDemoViewer,
}: RoomManagementViewProps) {
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberUpi, setNewMemberUpi] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUpi, setEditUpi] = useState('');

  const [roomName, setRoomName] = useState(activeRoom.name);
  const [roomCurrency, setRoomCurrency] = useState(activeRoom.currency || '₹');
  const [roomPhoto, setRoomPhoto] = useState(activeRoom.photoUrl || ROOM_COVER_ASSET);

  const [newRoomName, setNewRoomName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmLeaveRoomId, setConfirmLeaveRoomId] = useState<string | null>(null);
  const [leavingRoomId, setLeavingRoomId] = useState<string | null>(null);

  useEffect(() => {
    setRoomName(activeRoom.name);
    setRoomCurrency(activeRoom.currency || '₹');
    setRoomPhoto(activeRoom.photoUrl || ROOM_COVER_ASSET);
  }, [activeRoom.id, activeRoom.name, activeRoom.currency, activeRoom.photoUrl]);

  const isCreatedByMe = (room: Room) =>
    isDemoMode ? room.createdBy === 'demo-user' : Boolean(currentUid && room.createdBy === currentUid);

  const createdCount = rooms.filter(isCreatedByMe).length;
  const joinedCount = Math.max(0, rooms.length - createdCount);

  const inviteUrl = `${window.location.origin}/?join=${activeRoom.inviteCode}`;

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      toast.error(`Could not copy ${label.toLowerCase()}`);
    }
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) {
      toast.error('Enter the roommate name.');
      return;
    }
    setAddingMember(true);
    try {
      await onAddMember({ name: newMemberName.trim(), upiId: newMemberUpi.trim() });
      setNewMemberName('');
      setNewMemberUpi('');
      toast.success('Roommate added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add member');
    } finally {
      setAddingMember(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) {
      toast.error('Room name cannot be empty.');
      return;
    }
    try {
      await onUpdateRoomSettings({
        name: roomName.trim(),
        currency: roomCurrency,
        photoUrl: roomPhoto.trim() || ROOM_COVER_ASSET,
      });
      toast.success('Room settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update room');
    }
  };

  const handleCreateNewRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) {
      toast.error('Enter a room name.');
      return;
    }
    try {
      await onCreateRoom({ name: newRoomName.trim(), currency: '₹' });
      setNewRoomName('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create room');
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) {
      toast.error('Enter a 6-character invite code.');
      return;
    }
    try {
      await onJoinRoom(joinCode.trim().toUpperCase());
      setJoinCode('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not join room');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="space-y-6"
    >
      {/* Active Room Cover + Invite Banner */}
      <GlassCard className="overflow-hidden">
        <div className="relative h-44 sm:h-52 w-full">
          <img
            src={activeRoom.photoUrl || ROOM_COVER_ASSET}
            alt={activeRoom.name}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090B11] via-[#090B11]/65 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-teal-300">
                Active Room · {members.length} roommates · Currency {activeRoom.currency}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {activeRoom.name}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="px-3.5 py-2 rounded-xl bg-black/60 backdrop-blur-md border border-white/15 flex items-center gap-2.5">
                <span className="text-xs text-zinc-400">Code</span>
                <span className="font-mono-num text-sm font-bold tracking-wider text-teal-300">
                  {activeRoom.inviteCode}
                </span>
                <button
                  type="button"
                  aria-label="Copy invite code"
                  onClick={() => handleCopy(activeRoom.inviteCode, 'Invite code')}
                  className="text-zinc-300 hover:text-white cursor-pointer"
                >
                  {copiedCode ? <Check className="h-4 w-4 text-teal-400" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => handleCopy(inviteUrl, 'Invite link')}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Copy Invite Link</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="bg-black/60 backdrop-blur-md border border-rose-500/30 text-rose-300 hover:text-rose-200 hover:bg-rose-500/15"
                onClick={() =>
                  setConfirmLeaveRoomId((prev) =>
                    prev === activeRoom.id ? null : activeRoom.id,
                  )
                }
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Leave Room</span>
              </Button>
            </div>
          </div>
        </div>
        {confirmLeaveRoomId === activeRoom.id ? (
          <div className="px-5 py-3.5 border-t border-rose-500/25 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-rose-200">
              {activeRoom.memberUids.length <= 1
                ? `You are the only member in "${activeRoom.name}". Leaving will remove this room.`
                : isCreatedByMe(activeRoom)
                ? `Leave "${activeRoom.name}"? Ownership will transfer to another member in this room.`
                : `Leave "${activeRoom.name}"? You can rejoin anytime using code ${activeRoom.inviteCode}.`}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setConfirmLeaveRoomId(null)}
                disabled={leavingRoomId === activeRoom.id}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={leavingRoomId === activeRoom.id}
                onClick={async () => {
                  setLeavingRoomId(activeRoom.id);
                  try {
                    await onLeaveRoom(activeRoom);
                    setConfirmLeaveRoomId(null);
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Failed to leave room');
                  } finally {
                    setLeavingRoomId(null);
                  }
                }}
              >
                {leavingRoomId === activeRoom.id ? 'Leaving...' : 'Confirm Leave'}
              </Button>
            </div>
          </div>
        ) : null}
      </GlassCard>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Members Management */}
        <GlassCard className="lg:col-span-7 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="h-5 w-5 text-teal-400" />
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Roommates ({members.length})
                </h2>
                <p className="text-xs text-zinc-400">
                  Add flatmates and their UPI IDs for one-tap GPay / PhonePe settlements.
                </p>
              </div>
            </div>

            {isDemoMode && onSwitchDemoViewer ? (
              <div className="flex items-center gap-2">
                <label htmlFor="demo-viewer" className="text-xs text-zinc-400 whitespace-nowrap">
                  View as:
                </label>
                <SelectField
                  id="demo-viewer"
                  value={currentMember.id}
                  onChange={(e) => onSwitchDemoViewer(e.target.value)}
                  className="min-h-[38px] py-1 text-xs w-auto"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </SelectField>
              </div>
            ) : null}
          </div>

          <form onSubmit={handleAddMemberSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <Input
              aria-label="New roommate name"
              placeholder="Roommate name (e.g., Kabir)"
              value={newMemberName}
              onChange={(e) => setNewMemberName(e.target.value)}
              className="sm:col-span-5"
            />
            <Input
              aria-label="New roommate UPI ID"
              placeholder="UPI ID (optional, e.g., kabir@okaxis)"
              value={newMemberUpi}
              onChange={(e) => setNewMemberUpi(e.target.value)}
              className="sm:col-span-5 font-mono-num text-xs"
            />
            <Button type="submit" disabled={addingMember} className="sm:col-span-2">
              <UserPlus className="h-4 w-4" />
              <span>Add</span>
            </Button>
          </form>

          <div className="divide-y divide-white/[0.06]">
            {members.map((member) => {
              const isEditing = editingMemberId === member.id;
              return (
                <div key={member.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2">
                  {isEditing ? (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <Input
                        aria-label={`Edit name for ${member.name}`}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="sm:col-span-4"
                      />
                      <Input
                        aria-label={`Edit UPI ID for ${member.name}`}
                        placeholder="name@upi"
                        value={editUpi}
                        onChange={(e) => setEditUpi(e.target.value)}
                        className="sm:col-span-5 font-mono-num text-xs"
                      />
                      <div className="sm:col-span-3 flex items-center gap-1.5 justify-end">
                        <Button
                          size="sm"
                          onClick={async () => {
                            await onUpdateMember({
                              memberId: member.id,
                              name: editName.trim() || member.name,
                              upiId: editUpi.trim(),
                            });
                            setEditingMemberId(null);
                            toast.success('Updated roommate');
                          }}
                        >
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingMemberId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold text-zinc-950 shrink-0"
                          style={{ backgroundColor: member.avatarColor }}
                        >
                          {member.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">
                            {member.name}
                            {member.id === currentMember.id ? ' · Active Profile' : ''}
                          </p>
                          <p className="text-xs text-zinc-400 font-mono-num truncate">
                            {member.upiId || 'No UPI ID set'} · {member.role}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingMemberId(member.id);
                            setEditName(member.name);
                            setEditUpi(member.upiId || '');
                          }}
                        >
                          Edit
                        </Button>
                        {member.id !== currentMember.id && members.length > 1 ? (
                          <button
                            type="button"
                            aria-label={`Remove ${member.name}`}
                            onClick={() => onRemoveMember(member.id)}
                            className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </GlassCard>

        {/* Room Switcher + Create/Join + Settings */}
        <div className="lg:col-span-5 space-y-5">
          <GlassCard className="p-5 sm:p-6 space-y-4">
            <div className="space-y-0.5">
              <h2 className="font-display text-base font-bold text-white">Your Rooms ({rooms.length})</h2>
              <p className="text-xs text-zinc-400">
                {createdCount} created by you · {joinedCount} joined
              </p>
            </div>
            <div className="space-y-2">
              {rooms.map((r) => {
                const isActive = r.id === activeRoom.id;
                const owner = isCreatedByMe(r);
                const confirming = confirmLeaveRoomId === r.id;
                return (
                  <div
                    key={r.id}
                    className={`rounded-xl border p-3 transition-colors space-y-2.5 ${
                      isActive
                        ? 'bg-teal-500/12 border-teal-400/50 text-white'
                        : 'bg-white/[0.02] border-white/[0.08] text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectRoom(r.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-sm font-semibold truncate text-white">{r.name}</p>
                        <p className="text-xs text-zinc-400 font-mono-num truncate">
                          {owner ? 'Created' : 'Joined'} · Code {r.inviteCode} · {r.currency}
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isActive ? (
                          <span className="text-xs font-semibold text-teal-300 px-1.5">Active</span>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => onSelectRoom(r.id)}
                          >
                            <DoorOpen className="h-3.5 w-3.5" />
                            <span>Enter</span>
                          </Button>
                        )}
                        <button
                          type="button"
                          aria-label={`Leave ${r.name}`}
                          onClick={() => setConfirmLeaveRoomId(confirming ? null : r.id)}
                          className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {confirming ? (
                      <div className="pt-2 border-t border-rose-500/20 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-rose-200">
                          {r.memberUids.length <= 1 ? 'Remove this room?' : 'Leave this room?'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setConfirmLeaveRoomId(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="danger"
                            disabled={leavingRoomId === r.id}
                            onClick={async () => {
                              setLeavingRoomId(r.id);
                              try {
                                await onLeaveRoom(r);
                                setConfirmLeaveRoomId(null);
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Failed to leave room');
                              } finally {
                                setLeavingRoomId(null);
                              }
                            }}
                          >
                            {leavingRoomId === r.id ? '...' : 'Leave'}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleCreateNewRoom} className="pt-2 border-t border-white/[0.06] flex gap-2">
              <Input
                aria-label="New room name"
                placeholder="New room name..."
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
              />
              <Button type="submit" variant="secondary">
                <Plus className="h-4 w-4" />
                <span>Create</span>
              </Button>
            </form>

            {!isDemoMode ? (
              <form onSubmit={handleJoinSubmit} className="flex gap-2">
                <Input
                  aria-label="Join room invite code"
                  placeholder="Enter 6-digit code..."
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={10}
                  className="font-mono-num uppercase"
                />
                <Button type="submit" variant="violet">
                  Join
                </Button>
              </form>
            ) : null}
          </GlassCard>

          <GlassCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Settings className="h-4 w-4 text-zinc-400" />
              <h2 className="font-display text-base font-bold text-white">Room Settings</h2>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-3">
              <div>
                <label htmlFor="room-name-setting" className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Room Name
                </label>
                <Input
                  id="room-name-setting"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="room-currency-setting" className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Currency
                  </label>
                  <SelectField
                    id="room-currency-setting"
                    value={roomCurrency}
                    onChange={(e) => setRoomCurrency(e.target.value)}
                  >
                    <option value="₹">₹ INR</option>
                    <option value="$">$ USD</option>
                    <option value="€">€ EUR</option>
                    <option value="£">£ GBP</option>
                  </SelectField>
                </div>

                <div className="col-span-2">
                  <label htmlFor="room-photo-setting" className="block text-xs font-medium text-zinc-400 mb-1.5">
                    Cover Photo URL
                  </label>
                  <Input
                    id="room-photo-setting"
                    value={roomPhoto}
                    onChange={(e) => setRoomPhoto(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" variant="secondary" className="w-full">
                Save Room Settings
              </Button>
            </form>
          </GlassCard>

          <PWAInstallButton variant="card" />
        </div>
      </div>
    </motion.div>
  );
}

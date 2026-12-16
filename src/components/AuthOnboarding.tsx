import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Check, KeyRound, Mail, ShieldCheck, Users } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';
import { Button, GlassCard, Input } from './ui/primitives';
import { ROOM_COVER_ASSET } from '../lib/demoData';

interface AuthOnboardingProps {
  mode: 'auth' | 'room-setup';
  initialInviteCode?: string;
  userDisplayName?: string;
  onGoogleSignIn: () => Promise<void>;
  onEmailAuth: (params: {
    isSignUp: boolean;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  onEnterDemo: () => void;
  onCreateRoom: (params: {
    roomName: string;
    memberName: string;
    upiId?: string;
  }) => Promise<void>;
  onJoinRoom: (params: {
    inviteCode: string;
    memberName: string;
    upiId?: string;
  }) => Promise<void>;
  onSignOut?: () => void;
}

export function AuthOnboarding({
  mode,
  initialInviteCode = '',
  userDisplayName = '',
  onGoogleSignIn,
  onEmailAuth,
  onEnterDemo,
  onCreateRoom,
  onJoinRoom,
  onSignOut,
}: AuthOnboardingProps) {
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [roomTab, setRoomTab] = useState<'create' | 'join'>(initialInviteCode ? 'join' : 'create');
  const [roomName, setRoomName] = useState('');
  const [memberName, setMemberName] = useState(userDisplayName);
  const [upiId, setUpiId] = useState('');
  const [inviteCode, setInviteCode] = useState(initialInviteCode);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (isSignUp && !name.trim()) {
      setError('Enter your name to create an account.');
      return;
    }
    setLoading(true);
    try {
      await onEmailAuth({
        isSignUp,
        name: name.trim(),
        email: email.trim(),
        password,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Email/Password login is not enabled yet in Firebase Console (Authentication -> Sign-in method). Use Google Sign-In or Explore Live Demo Room below.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleClick = async () => {
    setError(null);
    setLoading(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (roomTab === 'create') {
        if (!roomName.trim()) {
          setError('Enter a name for your flat or room.');
          setLoading(false);
          return;
        }
        await onCreateRoom({
          roomName: roomName.trim(),
          memberName: memberName.trim() || userDisplayName || 'Me',
          upiId: upiId.trim(),
        });
      } else {
        if (!inviteCode.trim()) {
          setError('Enter the 6-character invite code.');
          setLoading(false);
          return;
        }
        await onJoinRoom({
          inviteCode: inviteCode.trim().toUpperCase(),
          memberName: memberName.trim() || userDisplayName || 'Me',
          upiId: upiId.trim(),
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set up room.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen roomsplit-backdrop flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4 py-2">
        <BrandLogo />
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton variant="compact" />
          {mode === 'room-setup' && onSignOut ? (
            <Button variant="ghost" size="sm" onClick={onSignOut}>
              Sign out
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={onEnterDemo}>
              Try Demo Room
            </Button>
          )}
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Value Prop & Live Preview */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="lg:col-span-7 flex flex-col justify-between rounded-3xl overflow-hidden border border-white/[0.08] bg-[#0C1018]"
        >
          <div className="relative h-56 sm:h-64 w-full">
            <img
              src={ROOM_COVER_ASSET}
              alt="Modern Indian flat living room"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0C1018] via-[#0C1018]/50 to-transparent" />
            <div className="absolute bottom-4 left-6 right-6">
              <p className="text-xs font-medium text-teal-300 mb-1">
                Built for Indian flatmates · 2–8 roommates
              </p>
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-white text-balance leading-tight">
                Split only what you actually eat, drink, or use.
              </h1>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed max-w-xl">
              Stop charging vegetarian roommates for chicken or charging someone away for the weekend. RoomSplit keeps groceries, utility bills, and personal borrows in one clear UPI balance.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-white/[0.06]">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Consumption splits</p>
                <p className="text-xs text-zinc-400">
                  Check exactly who shared each bill item.
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">Loans included</p>
                <p className="text-xs text-zinc-400">
                  Cash borrows merge into the same net ledger.
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">One-tap UPI pay</p>
                <p className="text-xs text-zinc-400">
                  Full or partial payments via GPay, PhonePe & Paytm.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Right Auth or Room Setup Card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: 0.05 }}
          className="lg:col-span-5 flex"
        >
          <GlassCard className="w-full p-6 sm:p-8 flex flex-col justify-center space-y-5">
            {mode === 'auth' ? (
              <>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-bold text-white">
                    {isSignUp ? 'Create your account' : 'Sign in to RoomSplit'}
                  </h2>
                  <p className="text-sm text-zinc-400">
                    Sync expenses and UPI settlements across your flat.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  className="w-full"
                  onClick={handleGoogleClick}
                  disabled={loading}
                >
                  <ShieldCheck className="h-4 w-4 text-teal-400" />
                  <span>Continue with Google</span>
                </Button>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-white/[0.08]" />
                  <span className="shrink mx-3 text-xs text-zinc-500">or with email</span>
                  <div className="flex-grow border-t border-white/[0.08]" />
                </div>

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  {isSignUp ? (
                    <div>
                      <label htmlFor="auth-name" className="block text-xs font-medium text-zinc-400 mb-1.5">
                        Your Name
                      </label>
                      <Input
                        id="auth-name"
                        placeholder="Aarav Mehta"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                  ) : null}

                  <div>
                    <label htmlFor="auth-email" className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Email Address
                    </label>
                    <Input
                      id="auth-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>

                  <div>
                    <label htmlFor="auth-password" className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Password
                    </label>
                    <Input
                      id="auth-password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>

                  {error ? (
                    <p role="alert" className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                      {error}
                    </p>
                  ) : null}

                  <Button type="submit" size="lg" className="w-full" disabled={loading}>
                    <Mail className="h-4 w-4" />
                    <span>{isSignUp ? 'Create Account' : 'Sign In'}</span>
                  </Button>
                </form>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSignUp((v) => !v);
                      setError(null);
                    }}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {isSignUp ? 'Already have an account? Sign in' : 'New here? Create an account'}
                  </button>
                </div>

                <div className="pt-3 border-t border-white/[0.08]">
                  <Button
                    type="button"
                    variant="violet"
                    className="w-full"
                    onClick={onEnterDemo}
                  >
                    <span>Explore Live Demo Room</span>
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-bold text-white">Set up your Room</h2>
                  <p className="text-sm text-zinc-400">
                    Create a new flat workspace or join your roommates with a 6-digit code.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setRoomTab('create')}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      roomTab === 'create' ? 'bg-teal-400 text-zinc-950' : 'text-zinc-300'
                    }`}
                  >
                    Create New Room
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomTab('join')}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      roomTab === 'join' ? 'bg-violet-500 text-white' : 'text-zinc-300'
                    }`}
                  >
                    Join via Code
                  </button>
                </div>

                <form onSubmit={handleRoomSubmit} className="space-y-3.5">
                  {roomTab === 'create' ? (
                    <div>
                      <label htmlFor="setup-room-name" className="block text-xs font-medium text-zinc-400 mb-1.5">
                        Flat / Room Name
                      </label>
                      <Input
                        id="setup-room-name"
                        placeholder="e.g., Indiranagar 3BHK"
                        value={roomName}
                        onChange={(e) => setRoomName(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="setup-invite-code" className="block text-xs font-medium text-zinc-400 mb-1.5">
                        6-Character Invite Code
                      </label>
                      <Input
                        id="setup-invite-code"
                        placeholder="KRM402"
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        className="font-mono-num uppercase tracking-wider"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="setup-member-name" className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Your Name in Room
                    </label>
                    <Input
                      id="setup-member-name"
                      placeholder="Your display name"
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                    />
                  </div>

                  <div>
                    <label htmlFor="setup-upi-id" className="block text-xs font-medium text-zinc-400 mb-1.5">
                      Your UPI ID (optional)
                    </label>
                    <Input
                      id="setup-upi-id"
                      placeholder="yourname@okicici"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      className="font-mono-num text-xs"
                    />
                  </div>

                  {error ? (
                    <p role="alert" className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3.5 py-2.5">
                      {error}
                    </p>
                  ) : null}

                  <Button type="submit" size="lg" className="w-full" disabled={loading}>
                    {roomTab === 'create' ? <Users className="h-4 w-4" /> : <KeyRound className="h-4 w-4" />}
                    <span>{roomTab === 'create' ? 'Create Room' : 'Join Room'}</span>
                  </Button>
                </form>

                <button
                  type="button"
                  onClick={onEnterDemo}
                  className="text-xs text-zinc-400 hover:text-white flex items-center justify-center gap-1.5 pt-2 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5 text-teal-400" />
                  <span>Or preview with sample Koramangala flat data</span>
                </button>
              </>
            )}
          </GlassCard>
        </motion.div>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-center text-xs text-zinc-500 py-2">
        RoomSplit · Consumption-first roommate ledger & instant UPI splits
      </footer>
    </div>
  );
}

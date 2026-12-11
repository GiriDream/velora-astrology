import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../api/client';
import ThemeToggle from './ThemeToggle';

const FIELD =
  'w-full px-3.5 py-2.5 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400';
const LABEL = 'block text-sm font-medium text-slate-300 mb-1.5';

/**
 * Forgot password (exclusively via registered email / Gmail OTP):
 *   Step 1: Enter registered email -> send 6-digit OTP
 *   Step 2: Verify the 6-digit OTP -> receive single-use reset token
 *   Step 3: Set and confirm new password -> reset securely
 *   Step 4: Success
 */
export default function ForgotPassword({ initialEmail = '', onBack, onDone }) {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const normalizedEmail = email.trim().toLowerCase();

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function requestCode(e) {
    if (e) e.preventDefault();
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Please enter a valid registered email address.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await apiFetch('/auth/password/forgot', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail }),
      });
      setInfo(r.message);
      setCooldown(r.resendIn || 60);
      setCode('');
      setResetToken('');
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await apiFetch('/auth/password/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, code }),
      });
      setResetToken(r.resetToken);
      setStep(3);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(e) {
    e.preventDefault();
    setError('');
    if (password.length < 10) {
      setError('Password must be at least 10 characters long.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/auth/password/reset', {
        method: 'POST',
        body: JSON.stringify({ email: normalizedEmail, resetToken, newPassword: password }),
      });
      setStep(4);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative min-h-screen flex items-center justify-center px-5 py-10">
      <div className="absolute top-5 right-5"><ThemeToggle /></div>
      <div className="w-full max-w-md glass-card p-8 space-y-5 animate-rise">
        {step !== 4 && (
          <button
            type="button"
            onClick={step === 1 ? onBack : () => { setStep(step - 1); setError(''); }}
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-amber-300"
          >
            <ArrowLeft className="w-4 h-4" />
            {step === 1 ? 'Back to sign in' : step === 2 ? 'Change email address' : 'Back to OTP verification'}
          </button>
        )}

        {step === 1 && (
          <form onSubmit={requestCode} className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold text-slate-100 flex items-center gap-2">
                <KeyRound className="w-6 h-6 text-amber-300" /> Forgot your password?
              </h1>
              <p className="text-sm text-slate-400">
                Enter your registered email / Gmail address. We will send a 6-digit one-time password (OTP) exclusively to your email.
              </p>
            </div>
            <div>
              <label htmlFor="fp-email" className={LABEL}>Registered email / Gmail address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  id="fp-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@gmail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={`${FIELD} pl-10`}
                />
              </div>
            </div>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <button type="submit" disabled={busy} className="btn-primary w-full !py-3">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Send OTP to Email
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={verifyOtp} className="space-y-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold text-slate-100">Verify email OTP</h1>
              <p className="text-sm text-slate-400">{info}</p>
            </div>
            <div>
              <label htmlFor="fp-code" className={LABEL}>6-digit OTP code</label>
              <input
                id="fp-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className={`${FIELD} tracking-[0.4em] text-center font-semibold`}
              />
            </div>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <button type="submit" disabled={busy || code.length !== 6} className="btn-primary w-full !py-3">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Verify OTP
            </button>
            <button
              type="button"
              onClick={() => requestCode()}
              disabled={busy || cooldown > 0}
              className="w-full text-sm text-slate-400 hover:text-amber-300 disabled:opacity-50 disabled:hover:text-slate-400"
            >
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
            </button>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={submitReset} className="space-y-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-2.5 py-1">
                <ShieldCheck className="w-3.5 h-3.5" /> OTP verified for {normalizedEmail}
              </div>
              <h1 className="text-2xl font-semibold text-slate-100">Create new password</h1>
              <p className="text-sm text-slate-400">Choose a strong new password (at least 10 characters).</p>
            </div>
            <div>
              <label htmlFor="fp-new" className={LABEL}>New password <span className="text-slate-500 font-normal">(10 characters or more)</span></label>
              <input
                id="fp-new"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={FIELD}
              />
            </div>
            <div>
              <label htmlFor="fp-confirm" className={LABEL}>Confirm new password</label>
              <input
                id="fp-confirm"
                type="password"
                required
                minLength={10}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={FIELD}
              />
            </div>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <button type="submit" disabled={busy} className="btn-primary w-full !py-3">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Reset password
            </button>
          </form>
        )}

        {step === 4 && (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
            <h1 className="text-2xl font-semibold text-slate-100">Password changed</h1>
            <p className="text-sm text-slate-400">
              Your Velora Astrology password has been updated and all previous sessions were signed out. Sign in with your new password.
            </p>
            <button type="button" onClick={onDone} className="btn-primary w-full !py-3">Go to sign in</button>
          </div>
        )}
      </div>
    </main>
  );
}

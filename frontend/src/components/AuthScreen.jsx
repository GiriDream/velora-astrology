import React, { useEffect, useState } from 'react';
import { Sparkles, Loader2, ShieldCheck, ArrowLeft } from 'lucide-react';
import { apiFetch, setStoredSession } from '../api/client';
import { COUNTRY_CODES, toE164, validatePhoneInput } from '../phone';
import ThemeToggle from './ThemeToggle';
import ZodiacWheel from './ZodiacWheel';
import ForgotPassword from './ForgotPassword';

const FIELD =
  'w-full px-3.5 py-2.5 rounded-xl bg-cosmos-950/70 border border-slate-700/80 text-sm text-slate-100 focus:outline-none focus:border-amber-400';

export default function AuthScreen({
  onAuthSuccess,
  initialMode = 'login',
  initialError = '',
  initialNotice = '',
  onBack,
}) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState('male');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);
  const [forgot, setForgot] = useState(false);
  const [notice, setNotice] = useState(initialNotice);

  useEffect(() => {
    setError(initialError);
  }, [initialError]);

  useEffect(() => {
    setNotice(initialNotice);
  }, [initialNotice]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (mode === 'register') {
      const phoneProblem = validatePhoneInput(countryCode, phone);
      if (phoneProblem) {
        setError(phoneProblem);
        return;
      }
    }
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload = mode === 'login' ? { email, password } : { name, email, phone: toE164(countryCode, phone), password, gender };
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setStoredSession(data);
      onAuthSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (forgot) {
    return (
      <ForgotPassword
        initialEmail={email}
        onBack={() => setForgot(false)}
        onDone={() => { setForgot(false); setMode('login'); setPassword(''); setNotice('Your password was changed. Sign in with the new password.'); }}
      />
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      {/* Brand side */}
      <aside className="hidden lg:flex relative flex-col justify-between p-12 overflow-hidden border-r border-slate-800/60">
        <div className="flex items-center gap-2.5">
          <span className="icon-tile !h-9 !w-9"><Sparkles className="w-[18px] h-[18px]" /></span>
          <span className="font-display text-lg font-semibold text-slate-100">Velora Astrology</span>
        </div>

        <div className="relative">
          <ZodiacWheel className="w-[120%] max-w-[560px] -ml-6 h-auto opacity-90" />
        </div>

        <div className="space-y-2 max-w-md">
          <h2 className="text-3xl font-semibold text-slate-100 leading-tight">
            Check your chart against your own past first.
          </h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            Sign in to see your yogas, running Dasha and the months that favour big decisions.
          </p>
        </div>
      </aside>

      {/* Form side */}
      <main className="relative flex items-center justify-center px-5 py-10">
        <div className="absolute top-5 right-5"><ThemeToggle /></div>

        <div className="w-full max-w-md glass-card p-8 space-y-6 animate-rise">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-amber-300"
            >
              <ArrowLeft className="w-4 h-4" /> Back to home
            </button>
          )}

          <div className="space-y-1.5">
            <h1 className="text-3xl font-semibold text-slate-100">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="text-sm text-slate-400">
              {mode === 'login'
                ? 'Sign in to open your saved charts.'
                : 'It takes a minute. Birth details come next.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-cosmos-950/70 border border-slate-800/80" role="tablist">
            {[
              { id: 'login', label: 'Sign in' },
              { id: 'register', label: 'Create account' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={mode === t.id}
                onClick={() => { setMode(t.id); setError(''); setNotice(''); }}
                className={`py-2 text-sm font-semibold rounded-lg ${
                  mode === t.id
                    ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-cosmos-950 shadow'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          {notice && <p role="status" className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">{notice}</p>}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-slate-300 mb-1.5">Full name</label>
                  <input id="auth-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
                </div>
                <div>
                  <label htmlFor="auth-gender" className="block text-sm font-medium text-slate-300 mb-1.5">Gender</label>
                  <select id="auth-gender" value={gender} onChange={(e) => setGender(e.target.value)} className={FIELD}>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-300 mb-1.5">Email</label>
              <input id="auth-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={FIELD} />
            </div>

            {mode === 'register' && (
              <div>
                <label htmlFor="auth-phone" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Mobile number <span className="text-rose-400" aria-hidden="true">*</span>
                  <span className="sr-only">(required)</span>
                </label>
                <div className="flex gap-2">
                  <select aria-label="Country code" value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className={`${FIELD} !w-32 shrink-0`}>
                    {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                  </select>
                  <input
                    id="auth-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    required
                    aria-required="true"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98765 43210"
                    className={FIELD}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">Required. Enter a valid mobile number with country code.</p>
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-300 mb-1.5">
                Password {mode === 'register' && <span className="text-slate-500 font-normal">(10 characters or more)</span>}
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={mode === 'register' ? 10 : 1}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={FIELD}
              />
              {mode === 'login' && (
                <button type="button" onClick={() => { setForgot(true); setError(''); setNotice(''); }} className="mt-2 text-xs text-amber-300 hover:text-amber-200">
                  Forgot password?
                </button>
              )}
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full !py-3">
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Protected with JWT access and rotating refresh tokens</span>
          </div>
        </div>
      </main>
    </div>
  );
}

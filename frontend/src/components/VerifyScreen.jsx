import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Smartphone, LogOut } from 'lucide-react';
import { apiFetch, setStoredSession } from '../api/client';
import { COUNTRY_CODES, toE164 } from '../phone';

const FIELD =
  'w-full rounded-xl bg-cosmos-950/70 border border-slate-700/80 px-3.5 py-2.5 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/60 focus:border-amber-400/60';

const maskEmail = (e = '') => {
  const [local, domain] = e.split('@');
  return domain ? `${local.slice(0, 1)}${'•'.repeat(Math.max(local.length - 1, 2))}@${domain}` : '';
};
const maskPhone = (p = '') => (p.length > 6 ? `${p.slice(0, 3)}${'•'.repeat(Math.max(p.length - 7, 3))}${p.slice(-4)}` : '');

function ChannelCard({ icon: Icon, title, target, verified, available, state, onSend, onCode, onVerify, busy }) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-cosmos-950/50 p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-5 h-5 text-amber-300 shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-100">{title}</div>
            <div className="text-xs text-slate-400 truncate">{target || 'Not added yet'}</div>
          </div>
        </div>
        {verified ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300"><CheckCircle2 className="w-4 h-4" /> Verified</span>
        ) : (
          <button
            type="button"
            onClick={onSend}
            disabled={!available || !target || busy || state.cooldown > 0}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 text-cosmos-950 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {state.cooldown > 0 ? `Resend in ${state.cooldown}s` : state.sent ? 'Resend code' : 'Send code'}
          </button>
        )}
      </div>
      {!available && !verified && <p className="text-xs text-slate-500">This option is not available right now.</p>}
      {state.sent && !verified && (
        <div className="space-y-2">
          <label className="block text-xs text-slate-400" htmlFor={`otp-${title}`}>Enter the 6-digit code we sent to {target}</label>
          <div className="flex gap-2">
            <input
              id={`otp-${title}`}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={state.code}
              onChange={(e) => onCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => { if (e.key === 'Enter' && state.code.length === 6) onVerify(); }}
              placeholder="123456"
              className={`${FIELD} tracking-[0.4em] text-center font-semibold`}
            />
            <button
              type="button"
              onClick={onVerify}
              disabled={state.code.length !== 6 || busy}
              className="px-4 rounded-xl text-sm font-semibold bg-gradient-to-r from-amber-400 to-amber-500 text-cosmos-950 disabled:opacity-50"
            >
              Verify
            </button>
          </div>
        </div>
      )}
      {state.error && <p role="alert" className="text-xs text-rose-300">{state.error}</p>}
    </div>
  );
}

const blank = { sent: false, code: '', cooldown: 0, error: '' };

export default function VerifyScreen({ user, channels, onVerified, onLogout }) {
  const [state, setState] = useState({ email: { ...blank }, mobile: { ...blank } });
  const [busy, setBusy] = useState(false);
  const [countryCode, setCountryCode] = useState('+91');
  const [newPhone, setNewPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const available = channels || { email: true, mobile: true };

  const patch = (ch, p) => setState((s) => ({ ...s, [ch]: { ...s[ch], ...p } }));

  // resend countdown
  useEffect(() => {
    const t = setInterval(() => {
      setState((s) => ({
        email: { ...s.email, cooldown: Math.max(0, s.email.cooldown - 1) },
        mobile: { ...s.mobile, cooldown: Math.max(0, s.mobile.cooldown - 1) },
      }));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  async function send(ch) {
    setBusy(true);
    patch(ch, { error: '' });
    try {
      const r = await apiFetch('/auth/otp/send', { method: 'POST', body: JSON.stringify({ channel: ch }) });
      patch(ch, { sent: true, code: '', cooldown: r.resendIn || 60 });
    } catch (e) {
      patch(ch, { error: e.message, cooldown: e.retryAfter || 0, sent: e.code === 'RESEND_WAIT' ? true : state[ch].sent });
    } finally {
      setBusy(false);
    }
  }

  async function check(ch) {
    setBusy(true);
    patch(ch, { error: '' });
    try {
      const r = await apiFetch('/auth/otp/verify', { method: 'POST', body: JSON.stringify({ channel: ch, code: state[ch].code }) });
      setStoredSession({ user: r.user, otpChannels: r.otpChannels });
      onVerified(r.user);
    } catch (e) {
      patch(ch, { error: e.message, code: '' });
    } finally {
      setBusy(false);
    }
  }

  async function savePhone(e) {
    e.preventDefault();
    setBusy(true);
    setPhoneError('');
    try {
      const r = await apiFetch('/auth/phone', { method: 'POST', body: JSON.stringify({ phone: toE164(countryCode, newPhone) }) });
      setStoredSession({ user: r.user, otpChannels: r.otpChannels });
      onVerified(r.user); // refreshes the user (still unverified until a code is confirmed)
      patch('mobile', { ...blank });
    } catch (err) {
      setPhoneError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-5 py-10">
      <div className="w-full max-w-md glass-card p-8 space-y-5 animate-rise">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold text-slate-100">Verify your account</h1>
          <p className="text-sm text-slate-400">
            Confirm <span className="text-slate-200 font-semibold">either</span> your email <span className="text-slate-200 font-semibold">or</span> your mobile
            number with a one-time code to continue. You do not need to verify both.
          </p>
        </div>

        <ChannelCard
          icon={Mail}
          title="Email"
          target={maskEmail(user.email)}
          verified={user.emailVerified}
          available={available.email}
          state={state.email}
          busy={busy}
          onSend={() => send('email')}
          onCode={(code) => patch('email', { code })}
          onVerify={() => check('email')}
        />

        {user.phone ? (
          <ChannelCard
            icon={Smartphone}
            title="Mobile"
            target={maskPhone(user.phone)}
            verified={user.phoneVerified}
            available={available.mobile}
            state={state.mobile}
            busy={busy}
            onSend={() => send('mobile')}
            onCode={(code) => patch('mobile', { code })}
            onVerify={() => check('mobile')}
          />
        ) : (
          <form onSubmit={savePhone} className="rounded-2xl border border-slate-800/80 bg-cosmos-950/50 p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-amber-300" />
              <div className="text-sm font-semibold text-slate-100">Add your mobile number</div>
            </div>
            <div className="flex gap-2">
              <select aria-label="Country code" value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className={`${FIELD} !w-32 shrink-0`}>
                {COUNTRY_CODES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
              <input type="tel" inputMode="tel" required value={newPhone} onChange={(e) => setNewPhone(e.target.value)} placeholder="98765 43210" className={FIELD} />
            </div>
            {phoneError && <p role="alert" className="text-xs text-rose-300">{phoneError}</p>}
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl text-sm font-semibold bg-amber-500 text-cosmos-950 hover:bg-amber-400 disabled:opacity-60">Save number</button>
          </form>
        )}

        <button type="button" onClick={onLogout} className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-300">
          <LogOut className="w-3.5 h-3.5" /> Sign out
        </button>
      </div>
    </main>
  );
}

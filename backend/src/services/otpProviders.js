/**
 * services/otpProviders.js: delivery of one-time codes by email (SMTP) and SMS (Twilio / MSG91).
 * Providers are plain HTTPS/SMTP calls; failures are reported without leaking provider details.
 * The `console` provider is for development/tests only: it prints the code in development and records it in an
 * in-memory outbox in tests. Production refuses to start with it (see config/env.js).
 */
const env = require('../config/env');
const { maskEmail, maskPhone } = require('../utils/phone');

const outbox = []; // test-only record of messages that were "sent"
let transporter = null;

const subjectFor = (purpose) => (purpose === 'reset' ? 'Your Velora Astrology password reset code' : 'Your Velora Astrology verification code');
const resetEmailText = (code) => `Your Velora Astrology password reset code is ${code}.\nIt is valid for ${env.OTP_TTL_MINUTES} minutes. Do not share it with anyone. If you did not ask to reset your password, ignore this email: your password has not been changed.\n\nஉங்கள் வெலோரா ஜோதிட கடவுச்சொல் மீட்புக் குறியீடு: ${code}. இது ${env.OTP_TTL_MINUTES} நிமிடங்களுக்குச் செல்லும். நீங்கள் கேட்கவில்லை என்றால் இதைப் புறக்கணிக்கவும்; உங்கள் கடவுச்சொல் மாறவில்லை.`;
const emailText = (code) => `Your Velora Astrology verification code is ${code}.\nIt is valid for ${env.OTP_TTL_MINUTES} minutes. Do not share it with anyone. If you did not request it, you can ignore this email.\n\nஉங்கள் வெலோரா ஜோதிட சரிபார்ப்புக் குறியீடு: ${code}. இது ${env.OTP_TTL_MINUTES} நிமிடங்களுக்குச் செல்லும். யாருடனும் பகிர வேண்டாம்.`;
const emailHtml = (code, purpose) => {
  const title = purpose === 'reset' ? 'Password Reset Code' : 'Account Verification Code';
  const intro = purpose === 'reset'
    ? 'Use the one-time password below to reset your Velora Astrology account password.'
    : 'Use the one-time password below to verify your Velora Astrology account.';
  return `
  <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;background:#0a0920;color:#e2e8f0;border-radius:14px;border:1px solid #1e293b;">
    <div style="font-size:18px;font-weight:700;color:#fbbf24;margin-bottom:8px;">Velora Astrology</div>
    <h2 style="font-size:20px;margin:0 0 12px;color:#f8fafc;">${title}</h2>
    <p style="font-size:14px;line-height:1.5;color:#cbd5e1;margin:0 0 18px;">${intro}</p>
    <div style="font-size:30px;font-weight:700;letter-spacing:8px;text-align:center;padding:16px;background:#111033;border:1px solid #334155;border-radius:10px;color:#fbbf24;margin-bottom:18px;">${code}</div>
    <p style="font-size:12px;line-height:1.5;color:#94a3b8;margin:0;">This code expires in ${env.OTP_TTL_MINUTES} minutes. Never share it with anyone. If you did not request this, you can safely ignore this email.</p>
  </div>`;
};
const smsText = (code, purpose) => (purpose === 'reset'
  ? `Your Velora Astrology password reset code is ${code}. Valid for ${env.OTP_TTL_MINUTES} minutes. Do not share it.`
  : `Your Velora Astrology verification code is ${code}. Valid for ${env.OTP_TTL_MINUTES} minutes. Do not share it.`);

function consoleSend(kind, to, code, purpose = 'verify') {
  if (env.NODE_ENV === 'test') {
    outbox.push({ kind, to, code, purpose });
    return;
  }
  // Development only. Production is blocked at startup, so codes never reach production logs.
  // eslint-disable-next-line no-console
  console.log(`[otp:dev] ${purpose} ${kind} code for ${kind === 'email' ? maskEmail(to) : maskPhone(to)}: ${code}`);
}

function parseFrom(raw) {
  const s = String(raw || '').trim();
  const m = /^(.*?)<([^>]+)>$/.exec(s);
  if (m) return { name: m[1].trim().replace(/^["']|["']$/g, '') || 'Velora Astrology', email: m[2].trim() };
  return { name: 'Velora Astrology', email: s };
}

async function sendEmail(to, code, purpose) {
  const provider = env.OTP_EMAIL_PROVIDER;
  if (provider === 'console') return consoleSend('email', to, code, purpose);

  const subject = subjectFor(purpose);
  const text = purpose === 'reset' ? resetEmailText(code) : emailText(code);
  const html = emailHtml(code, purpose);
  const fromRaw = env.EMAIL_FROM || env.SMTP_FROM;

  if (provider === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: parseFrom(fromRaw),
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Brevo HTTP ${res.status}`);
    return undefined;
  }

  if (provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: fromRaw, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Resend HTTP ${res.status}`);
    return undefined;
  }

  if (provider === 'webhook') {
    const res = await fetch(env.EMAIL_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(env.EMAIL_WEBHOOK_SECRET ? { secret: env.EMAIL_WEBHOOK_SECRET } : {}),
        to,
        subject,
        text,
        html,
        purpose,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
    const body = await res.json().catch(() => null);
    if (body && body.ok === false) throw new Error(body.error || 'Webhook delivery failed');
    return undefined;
  }

  if (provider === 'smtp') {
    if (!transporter) {
      // eslint-disable-next-line global-require
      const nodemailer = require('nodemailer');
      transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE === 'true',
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });
    }
    await transporter.sendMail({
      from: fromRaw,
      to,
      subject,
      text,
      html,
    });
    return undefined;
  }

  throw new Error('Email provider not configured');
}

async function sendSms(to, code, purpose) {
  const provider = env.OTP_SMS_PROVIDER;
  if (provider === 'console') return consoleSend('mobile', to, code, purpose);

  if (provider === 'twilio') {
    const body = new URLSearchParams({ To: to, From: env.TWILIO_FROM, Body: smsText(code, purpose) });
    const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.TWILIO_ACCOUNT_SID)}/Messages.json`, {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Twilio HTTP ${res.status}`);
    return undefined;
  }

  if (provider === 'msg91') {
    // MSG91 OTP API: we generate the code ourselves and verify it locally; MSG91 only delivers it.
    const url = new URL('https://control.msg91.com/api/v5/otp');
    url.searchParams.set('template_id', env.MSG91_TEMPLATE_ID);
    url.searchParams.set('mobile', to.replace(/^\+/, ''));
    url.searchParams.set('otp', code);
    const res = await fetch(url, { method: 'POST', headers: { authkey: env.MSG91_AUTH_KEY, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`MSG91 HTTP ${res.status}`);
    return undefined;
  }
  throw new Error('SMS provider not configured');
}

const channelEnabled = (channel) => (channel === 'email' ? env.OTP_EMAIL_PROVIDER !== 'none' : env.OTP_SMS_PROVIDER !== 'none');

async function deliver(channel, to, code, purpose = 'verify') {
  return channel === 'email' ? sendEmail(to, code, purpose) : sendSms(to, code, purpose);
}

module.exports = { deliver, channelEnabled, outbox };

/**
 * config/env.js — Centralized, Zod-validated environment configuration
 */
const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/vedic_astro'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev_access_secret_change_in_production_32chars'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev_refresh_secret_change_in_production_32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  EPHEMERIS_DRIVER: z.enum(['auto', 'swisseph', 'astronomy']).default('auto'),
  AI_PROVIDER: z.enum(['auto', 'gemini', 'openai', 'rule-based']).default('auto'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  GEOCODE_USER_AGENT: z.string().default('VeloraAstrology/1.0 (contact@veloraastrology.local)'),
  ADMIN_EMAILS: z.string().optional().default(''),

  // --- Security ---
  JWT_ISSUER: z.string().default('velora-astrology'),
  JWT_AUDIENCE: z.string().default('velora-web'),
  // Refresh-token cookie. SameSite=none is only for a frontend on a different *site* than the API
  // (needs HTTPS; same-site deployment such as app.example.com + api.example.com is preferred).
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  // Number of reverse proxies in front of the app (Render/Railway/Nginx = 1). Needed for correct client IPs.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  FORCE_HTTPS: z.enum(['true', 'false']).default('true'),
  PUBLIC_API_HOST: z.string().optional().default(''),
  BCRYPT_COST: z.coerce.number().int().min(10).max(14).default(12),
  // Seconds an authenticated user's token-version lookup is cached in memory (0 disables). Revocation is instant on this server.
  AUTH_CACHE_SECONDS: z.coerce.number().int().min(0).max(300).default(30),
  // --- One-time codes (OTP) for email / mobile verification ---
  // Providers: email = console|smtp|brevo|resend|webhook|none, sms = console|twilio|msg91|none.
  // `console` prints codes to the server terminal in development only (never in production). `none` disables that channel.
  OTP_EMAIL_PROVIDER: z.enum(['console', 'smtp', 'brevo', 'resend', 'webhook', 'none']).optional(),
  OTP_SMS_PROVIDER: z.enum(['console', 'twilio', 'msg91', 'none']).optional(),
  OTP_HMAC_SECRET: z.string().optional(),
  OTP_TTL_MINUTES: z.coerce.number().int().min(2).max(30).default(10),
  OTP_RESEND_SECONDS: z.coerce.number().int().min(15).max(600).default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(10).default(5),
  OTP_MAX_SENDS_PER_HOUR: z.coerce.number().int().min(2).max(20).default(5),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  BREVO_API_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_WEBHOOK_URL: z.string().optional(),
  EMAIL_WEBHOOK_SECRET: z.string().optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_FROM: z.string().optional(),
  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_TEMPLATE_ID: z.string().optional(),
  // 4 or 6 forces IPv4/IPv6 for the MongoDB connection (helps when Atlas is slow to connect on some networks); 0 = automatic
  MONGO_FAMILY: z.coerce.number().int().refine((n) => [0, 4, 6].includes(n), 'MONGO_FAMILY must be 0, 4 or 6').default(0),
  AUTH_MAX_FAILED_LOGINS: z.coerce.number().int().min(3).max(50).default(8),
  AUTH_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;
env.CORS_ORIGINS = env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
env.ADMIN_EMAIL_SET = new Set(env.ADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
// Secure cookies by default in production; override only for local HTTP testing.
env.COOKIE_SECURE_BOOL = env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production';

// OTP provider defaults: console in development/test, disabled in production until configured.
const otpDefault = env.NODE_ENV === 'production' ? 'none' : 'console';
env.OTP_EMAIL_PROVIDER = env.OTP_EMAIL_PROVIDER || otpDefault;
env.OTP_SMS_PROVIDER = env.OTP_SMS_PROVIDER || otpDefault;
env.OTP_HMAC_SECRET = env.OTP_HMAC_SECRET || `${env.JWT_ACCESS_SECRET}:otp-v1`;

if (env.OTP_EMAIL_PROVIDER === 'smtp' && !(env.SMTP_HOST && (env.SMTP_FROM || env.EMAIL_FROM))) {
  throw new Error('OTP_EMAIL_PROVIDER=smtp requires SMTP_HOST and SMTP_FROM (and usually SMTP_USER / SMTP_PASS).');
}
if (env.OTP_EMAIL_PROVIDER === 'brevo' && !(env.BREVO_API_KEY && (env.EMAIL_FROM || env.SMTP_FROM))) {
  throw new Error('OTP_EMAIL_PROVIDER=brevo requires BREVO_API_KEY and EMAIL_FROM (or SMTP_FROM).');
}
if (env.OTP_EMAIL_PROVIDER === 'resend' && !(env.RESEND_API_KEY && (env.EMAIL_FROM || env.SMTP_FROM))) {
  throw new Error('OTP_EMAIL_PROVIDER=resend requires RESEND_API_KEY and EMAIL_FROM (or SMTP_FROM).');
}
if (env.OTP_EMAIL_PROVIDER === 'webhook' && !/^https:\/\//.test(env.EMAIL_WEBHOOK_URL || '')) {
  throw new Error('OTP_EMAIL_PROVIDER=webhook requires an https:// EMAIL_WEBHOOK_URL.');
}
if (env.OTP_SMS_PROVIDER === 'twilio' && !(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM)) {
  throw new Error('OTP_SMS_PROVIDER=twilio requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM.');
}
if (env.OTP_SMS_PROVIDER === 'msg91' && !(env.MSG91_AUTH_KEY && env.MSG91_TEMPLATE_ID)) {
  throw new Error('OTP_SMS_PROVIDER=msg91 requires MSG91_AUTH_KEY and MSG91_TEMPLATE_ID.');
}

if (env.NODE_ENV === 'production') {
  if (env.OTP_EMAIL_PROVIDER === 'console' || env.OTP_SMS_PROVIDER === 'console') {
    throw new Error('The console OTP provider prints codes to the log and is not allowed in production.');
  }
  if (env.OTP_EMAIL_PROVIDER === 'none' && env.OTP_SMS_PROVIDER === 'none') {
    throw new Error('Production requires at least one OTP provider (OTP_EMAIL_PROVIDER or OTP_SMS_PROVIDER).');
  }
  if (!process.env.OTP_HMAC_SECRET || process.env.OTP_HMAC_SECRET.length < 32
    || [env.JWT_ACCESS_SECRET, env.JWT_REFRESH_SECRET].includes(process.env.OTP_HMAC_SECRET)) {
    throw new Error('Production requires a strong OTP_HMAC_SECRET (32+ chars) different from the JWT secrets.');
  }
}

if (env.NODE_ENV === 'production') {
  const weak = (v) => v.length < 32 || /^(dev_|replace_|change)/i.test(v);
  if (weak(env.JWT_ACCESS_SECRET) || weak(env.JWT_REFRESH_SECRET)) {
    throw new Error('Production requires strong (32+ chars, non-placeholder) JWT_ACCESS_SECRET and JWT_REFRESH_SECRET.');
  }
  if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different.');
  }
  if (!process.env.CORS_ORIGIN || env.CORS_ORIGINS.some((o) => !/^https:\/\//.test(o))) {
    throw new Error('Production requires CORS_ORIGIN to be set explicitly, with https:// origins only.');
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('Production requires an explicit MONGODB_URI.');
  }
  if (!env.COOKIE_SECURE_BOOL || (env.COOKIE_SAMESITE === 'none' && !env.COOKIE_SECURE_BOOL)) {
    throw new Error('Production requires Secure cookies.');
  }
}

module.exports = env;

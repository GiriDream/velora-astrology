/**
 * otp.test.js: registration with email + mobile, and one-time-code verification (at least one channel required).
 * Models are replaced by small in-memory fakes, so no MongoDB is needed.
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');
const { execFileSync } = require('child_process');
const path = require('path');

jest.mock('../src/models/User', () => {
  const store = new Map();
  let seq = 1;
  const newId = () => (seq++).toString(16).padStart(24, '0');
  const q = (v) => ({
    select() { return this; },
    lean() { return Promise.resolve(v ? { ...v } : v); },
    then: (a, b) => Promise.resolve(v).then(a, b),
  });
  const makeDoc = (data) => ({
    emailVerified: false, phoneVerified: false, ...data,
    _id: newId(), tokenVersion: 0, failedLoginCount: 0, lockUntil: null, refreshTokens: [], createdAt: new Date(),
    async save() { store.set(this._id, this); return this; },
    toJSON() {
      const { passwordHash, refreshTokens, tokenVersion, failedLoginCount, lockUntil, save, toJSON, ...rest } = this; // eslint-disable-line
      return rest;
    },
  });
  const matches = (u, f) => (f.email !== undefined && u.email === f.email) || (f.phone !== undefined && u.phone === f.phone) || (f._id !== undefined && String(u._id) === String(f._id));
  return {
    __store: store,
    create: jest.fn(async (data) => { const d = makeDoc(data); await d.save(); return d; }),
    findOne: jest.fn((f) => q([...store.values()].find((u) => matches(u, f)) || null)),
    findById: jest.fn((id) => q(store.get(String(id)) || null)),
    updateOne: jest.fn(async (f, u) => { const d = store.get(String(f._id)); if (d) Object.assign(d, u.$set); }),
    deleteOne: jest.fn(async (f) => { store.delete(String(f._id)); }),
  };
});

jest.mock('../src/models/Otp', () => {
  const store = new Map();
  let seq = 1;
  const key = (f) => `${f.userId}|${f.channel}`;
  const q = (v) => ({ select() { return this; }, then: (a, b) => Promise.resolve(v).then(a, b) });
  return {
    __store: store,
    findOne: jest.fn((f) => q(store.get(key(f)) || null)),
    findOneAndUpdate: jest.fn((f, u, opts = {}) => {
      let doc = store.get(key(f));
      if (!doc && opts.upsert) { doc = { _id: `otp${seq++}`, userId: f.userId, channel: f.channel, attempts: 0 }; store.set(key(f), doc); }
      if (!doc) return q(null);
      if (u.$set) Object.assign(doc, u.$set);
      if (u.$inc) Object.keys(u.$inc).forEach((k) => { doc[k] = (doc[k] || 0) + u.$inc[k]; });
      return q(doc);
    }),
    updateOne: jest.fn(async (f, u) => { const d = store.get(key(f)); if (d && u.$set) Object.assign(d, u.$set); }),
    deleteOne: jest.fn(async (f) => { for (const [k, v] of store) if (v._id === f._id) store.delete(k); }),
    deleteMany: jest.fn(async (f) => { for (const [k, v] of store) if (String(v.userId) === String(f.userId) && (!f.channel || v.channel === f.channel)) store.delete(k); }),
  };
});
jest.mock('../src/models/PasswordReset', () => ({ deleteMany: jest.fn(), findOne: jest.fn(), findOneAndUpdate: jest.fn(), updateOne: jest.fn(), deleteOne: jest.fn() }));
jest.mock('../src/models/KundliProfile', () => ({ deleteMany: jest.fn(), findOne: jest.fn(), find: jest.fn(), exists: jest.fn() }));
jest.mock('../src/models/PredictionTimeline', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/AccuracyFeedback', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/ChatHistory', () => ({ deleteMany: jest.fn() }));

const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/models/User');
const Otp = require('../src/models/Otp');
const KundliProfile = require('../src/models/KundliProfile');
const { outbox } = require('../src/services/otpProviders');
const { generateCode, hashCode } = require('../src/services/otp');
const { normalizePhone, maskPhone, maskEmail } = require('../src/utils/phone');

const PW = 'Correct-Horse-9Battery';
let n = 0;
const uniqueEmail = () => `otp${Date.now()}${n++}@example.com`;
const uniquePhone = () => `+9198765${String(20000 + n++).slice(-5)}`;

async function signUp(over = {}) {
  const email = over.email || uniqueEmail();
  const phone = over.phone || uniquePhone();
  const res = await request(app).post('/api/auth/register').send({ name: 'Test User', email, phone, password: PW, ...over });
  const auth = res.body.accessToken ? { Authorization: `Bearer ${res.body.accessToken}` } : {};
  const userId = res.body.accessToken ? jwt.decode(res.body.accessToken).sub : null;
  return { res, email, phone, auth, userId };
}
const send = (auth, channel) => request(app).post('/api/auth/otp/send').set(auth).send({ channel });
const verify = (auth, channel, code) => request(app).post('/api/auth/otp/verify').set(auth).send({ channel, code });
const lastCode = () => outbox[outbox.length - 1].code;
const otpRecord = (userId, channel) => Otp.__store.get(`${userId}|${channel}`);

beforeEach(() => { outbox.length = 0; KundliProfile.exists.mockReset(); KundliProfile.exists.mockResolvedValue(false); });

describe('Registration collects email AND mobile number', () => {
  test('phone is required, validated and stored in E.164 form', async () => {
    const noPhone = await request(app).post('/api/auth/register').send({ name: 'T User', email: uniqueEmail(), password: PW });
    expect(noPhone.status).toBe(400);
    for (const bad of ['12345', 'abcdefghij', '+1', '9876543210'.slice(0, 5)]) {
      const r = await request(app).post('/api/auth/register').send({ name: 'T User', email: uniqueEmail(), phone: bad, password: PW });
      expect(r.status).toBe(400);
    }
    const ok = await request(app).post('/api/auth/register').send({ name: 'T User', email: uniqueEmail(), phone: '+91 98765 43210', password: PW });
    expect(ok.status).toBe(201);
    expect(ok.body.user.phone).toBe('+919876543210');
    expect(ok.body.user.verified).toBe(false);
    expect(ok.body.user.emailVerified).toBe(false);
    expect(ok.body.user.phoneVerified).toBe(false);
    expect(ok.body.otpChannels).toEqual({ email: true, mobile: true });
  });

  test('email or mobile already used by a verified account gives one generic 409', async () => {
    const a = await signUp();
    await send(a.auth, 'email');
    await verify(a.auth, 'email', lastCode());
    const sameEmail = await signUp({ email: a.email });
    const samePhone = await signUp({ phone: a.phone });
    expect(sameEmail.res.status).toBe(409);
    expect(samePhone.res.status).toBe(409);
    expect(sameEmail.res.body.error).toBe(samePhone.res.body.error);
  });

  test('a never-verified, data-less registration cannot squat an email/number forever; others are protected', async () => {
    const old = await signUp();
    const acct = User.__store.get(old.userId);
    acct.createdAt = new Date(Date.now() - 60 * 60 * 1000); // an hour old, nothing verified
    const again = await signUp({ email: old.email, phone: old.phone });
    expect(again.res.status).toBe(201);
    expect(User.__store.has(old.userId)).toBe(false);

    // an account that already holds data is never released
    const withData = await signUp();
    User.__store.get(withData.userId).createdAt = new Date(Date.now() - 3600_000);
    KundliProfile.exists.mockResolvedValue(true);
    expect((await signUp({ email: withData.email })).res.status).toBe(409);
    KundliProfile.exists.mockResolvedValue(false);

    // a legacy account (no mobile number) is never released
    const legacy = await signUp();
    const lu = User.__store.get(legacy.userId);
    delete lu.phone;
    lu.createdAt = new Date(Date.now() - 3600_000);
    expect((await signUp({ email: legacy.email })).res.status).toBe(409);

    // a brand-new unverified one is protected for 30 minutes
    const fresh = await signUp();
    expect((await signUp({ email: fresh.email })).res.status).toBe(409);
  });

  test('phone helpers normalise and mask', () => {
    expect(normalizePhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalizePhone('9876543210')).toBeNull();
    expect(normalizePhone('+91123')).toBeNull();
    expect(maskPhone('+919876543210')).toMatch(/^\+91•+3210$/);
    expect(maskEmail('giri@example.com')).toBe('g•••@example.com');
  });
});

describe('The app stays locked until ONE channel is verified', () => {
  test('unverified accounts get 403 VERIFICATION_REQUIRED on product routes but can still use auth routes', async () => {
    const { auth } = await signUp();
    const locked = await request(app).get('/api/kundli/abc').set(auth);
    expect(locked.status).toBe(403);
    expect(locked.body.code).toBe('VERIFICATION_REQUIRED');
    for (const p of ['/api/horoscope/x', '/api/forecast/x', '/api/report/x', '/api/predictions/x', '/api/ai/chat/x', '/api/feedback/x']) {
      // eslint-disable-next-line no-await-in-loop
      expect((await request(app).get(p).set(auth)).status).toBe(403);
    }
    expect((await request(app).get('/api/auth/me').set(auth)).status).toBe(200);
    expect((await send(auth, 'email')).status).toBe(200);
  });

  test('verifying EMAIL alone unlocks the app (mobile stays unverified)', async () => {
    const { auth, email } = await signUp();
    const sent = await send(auth, 'email');
    expect(sent.status).toBe(200);
    expect(sent.body).toMatchObject({ sent: true });
    expect(outbox.at(-1)).toMatchObject({ kind: 'email', to: email });
    expect(lastCode()).toMatch(/^\d{6}$/);

    const ok = await verify(auth, 'email', lastCode());
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ verified: true, emailVerified: true, phoneVerified: false });
    expect((await request(app).get('/api/kundli/abc').set(auth)).status).toBe(400); // past the gate (bad id)
  });

  test('verifying MOBILE alone unlocks the app (email stays unverified)', async () => {
    const { auth, phone } = await signUp();
    expect((await send(auth, 'mobile')).status).toBe(200);
    expect(outbox.at(-1)).toMatchObject({ kind: 'mobile', to: phone });
    const ok = await verify(auth, 'mobile', lastCode());
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ verified: true, emailVerified: false, phoneVerified: true });
    expect((await request(app).get('/api/kundli/abc').set(auth)).status).toBe(400);
  });

  test('login reports the verification state', async () => {
    const { email, auth } = await signUp();
    const before = await request(app).post('/api/auth/login').send({ email, password: PW });
    expect(before.body.user.verified).toBe(false);
    await send(auth, 'email');
    await verify(auth, 'email', lastCode());
    const after = await request(app).post('/api/auth/login').send({ email, password: PW });
    expect(after.body.user.verified).toBe(true);
  });

  test('verification takes effect immediately even with the auth cache enabled', async () => {
    process.env.AUTH_CACHE_TEST = '1';
    try {
      const { auth } = await signUp();
      expect((await request(app).get('/api/kundli/abc').set(auth)).status).toBe(403); // cached as unverified
      await send(auth, 'email');
      await verify(auth, 'email', lastCode());
      expect((await request(app).get('/api/kundli/abc').set(auth)).status).toBe(400);
    } finally {
      delete process.env.AUTH_CACHE_TEST;
    }
  });
});

describe('One-time code security', () => {
  test('only a hash of the code is stored, never the code', async () => {
    const { auth, userId } = await signUp();
    await send(auth, 'email');
    const rec = otpRecord(userId, 'email');
    expect(rec.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(rec)).not.toContain(lastCode());
    expect(rec.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(rec.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + env.OTP_TTL_MINUTES * 60_000 + 1000);
  });

  test('codes are 6 digits, random, and bound to user, channel and target', () => {
    const codes = Array.from({ length: 300 }, generateCode);
    codes.forEach((c) => expect(c).toMatch(/^\d{6}$/));
    expect(new Set(codes).size).toBeGreaterThan(250);
    const base = { userId: 'u1', channel: 'email', target: 'a@b.co', code: '123456' };
    expect(hashCode(base)).toBe(hashCode({ ...base }));
    expect(hashCode(base)).not.toBe(hashCode({ ...base, userId: 'u2' }));
    expect(hashCode(base)).not.toBe(hashCode({ ...base, channel: 'mobile' }));
    expect(hashCode(base)).not.toBe(hashCode({ ...base, target: 'x@y.co' }));
  });

  test('a wrong code is rejected with a generic message; the right code then works once', async () => {
    const { auth } = await signUp();
    await send(auth, 'email');
    const code = lastCode();
    const wrong = code === '000000' ? '000001' : '000000';
    const bad = await verify(auth, 'email', wrong);
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('INVALID_CODE');
    expect((await verify(auth, 'email', code)).status).toBe(200);
    expect((await verify(auth, 'email', code)).status).toBe(400); // single use
  });

  test('too many wrong attempts lock the code, even the correct one', async () => {
    const { auth, userId } = await signUp();
    await send(auth, 'email');
    const code = lastCode();
    const wrong = code === '000000' ? '000001' : '000000';
    for (let i = 0; i < env.OTP_MAX_ATTEMPTS; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      expect((await verify(auth, 'email', wrong)).status).toBe(400);
    }
    const locked = await verify(auth, 'email', code);
    expect(locked.status).toBe(429);
    expect(locked.body.code).toBe('TOO_MANY_ATTEMPTS');
    // a fresh code (after the resend wait) works again
    otpRecord(userId, 'email').lastSentAt = new Date(Date.now() - 120_000);
    expect((await send(auth, 'email')).status).toBe(200);
    expect((await verify(auth, 'email', lastCode())).status).toBe(200);
  });

  test('expired codes are rejected', async () => {
    const { auth, userId } = await signUp();
    await send(auth, 'email');
    otpRecord(userId, 'email').expiresAt = new Date(Date.now() - 1000);
    const r = await verify(auth, 'email', lastCode());
    expect(r.status).toBe(400);
    expect(r.body.code).toBe('INVALID_CODE');
  });

  test('resend cooldown and hourly send cap', async () => {
    const { auth, userId } = await signUp();
    expect((await send(auth, 'email')).status).toBe(200);
    const wait = await send(auth, 'email');
    expect(wait.status).toBe(429);
    expect(wait.body.code).toBe('RESEND_WAIT');
    expect(wait.body.retryAfter).toBeGreaterThan(0);
    expect(wait.body.retryAfter).toBeLessThanOrEqual(env.OTP_RESEND_SECONDS);

    for (let i = 1; i < env.OTP_MAX_SENDS_PER_HOUR; i += 1) {
      otpRecord(userId, 'email').lastSentAt = new Date(Date.now() - 120_000);
      // eslint-disable-next-line no-await-in-loop
      expect((await send(auth, 'email')).status).toBe(200);
    }
    otpRecord(userId, 'email').lastSentAt = new Date(Date.now() - 120_000);
    const capped = await send(auth, 'email');
    expect(capped.status).toBe(429);
    expect(capped.body.code).toBe('SEND_LIMIT');
  });

  test('a disabled channel answers 503, not a crash', async () => {
    const saved = env.OTP_SMS_PROVIDER;
    env.OTP_SMS_PROVIDER = 'none';
    try {
      const { auth } = await signUp();
      const r = await send(auth, 'mobile');
      expect(r.status).toBe(503);
      expect(r.body.code).toBe('CHANNEL_UNAVAILABLE');
      expect((await send(auth, 'email')).status).toBe(200);
    } finally {
      env.OTP_SMS_PROVIDER = saved;
    }
  });

  test('a code is bound to the number it was sent to: changing the number invalidates it', async () => {
    const { auth, userId } = await signUp();
    await send(auth, 'mobile');
    const oldCode = lastCode();
    const change = await request(app).post('/api/auth/phone').set(auth).send({ phone: uniquePhone() });
    expect(change.status).toBe(200);
    expect(otpRecord(userId, 'mobile')).toBeUndefined();
    expect((await verify(auth, 'mobile', oldCode)).status).toBe(400);
  });

  test('codes never reach the logs outside development', async () => {
    const spy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const { auth } = await signUp();
    await send(auth, 'email');
    const code = lastCode();
    expect(spy.mock.calls.flat().join(' ')).not.toContain(code);
    spy.mockRestore();
  });

  test('send endpoint is rate limited per IP+user', async () => {
    process.env.RATE_LIMIT_TEST = '1';
    try {
      const { auth } = await signUp();
      const codes = [];
      for (let i = 0; i < 12; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        codes.push((await send(auth, 'email')).body.error);
      }
      expect(codes.slice(-1)[0]).toMatch(/Too many requests/);
    } finally {
      delete process.env.RATE_LIMIT_TEST;
    }
  });

  test('input is validated (channel and 6-digit code)', async () => {
    const { auth } = await signUp();
    expect((await request(app).post('/api/auth/otp/send').set(auth).send({ channel: 'fax' })).status).toBe(400);
    expect((await verify(auth, 'email', '12345')).status).toBe(400);
    expect((await verify(auth, 'email', 'abcdef')).status).toBe(400);
    expect((await request(app).post('/api/auth/otp/send').send({ channel: 'email' })).status).toBe(401);
  });
});

describe('Older accounts without a mobile number', () => {
  test('can add one (not a duplicate, not once verified) and then verify with it', async () => {
    const a = await signUp();
    const legacy = User.__store.get(a.userId);
    delete legacy.phone;
    expect((await send(a.auth, 'mobile')).body.code).toBe('NO_TARGET');

    const other = await signUp();
    const taken = await request(app).post('/api/auth/phone').set(a.auth).send({ phone: other.phone });
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe('PHONE_TAKEN');

    const fresh = uniquePhone();
    const set = await request(app).post('/api/auth/phone').set(a.auth).send({ phone: fresh });
    expect(set.status).toBe(200);
    expect(set.body.user.phone).toBe(fresh);
    await send(a.auth, 'mobile');
    expect((await verify(a.auth, 'mobile', lastCode())).body.user.phoneVerified).toBe(true);
    expect((await request(app).post('/api/auth/phone').set(a.auth).send({ phone: uniquePhone() })).status).toBe(409);
  });
});

describe('Account deletion also removes verification records', () => {
  test('Otp records are deleted with the account', async () => {
    const { auth, userId } = await signUp();
    await send(auth, 'email');
    Otp.deleteMany.mockClear();
    const del = await request(app).delete('/api/auth/me').set(auth).send({ password: PW });
    expect(del.status).toBe(200);
    expect(Otp.deleteMany).toHaveBeenCalledWith({ userId: expect.anything() });
    expect(String(Otp.deleteMany.mock.calls[0][0].userId)).toBe(userId);
  });
});

describe('Production configuration is safe', () => {
  const run = (extra) => {
    try {
      execFileSync(process.execPath, ['-e', "require('./src/config/env');console.log('OK')"], {
        cwd: path.join(__dirname, '..'),
        env: {
          PATH: process.env.PATH, NODE_ENV: 'production', MONGODB_URI: 'mongodb://h/db', CORS_ORIGIN: 'https://app.example.com',
          JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40), ...extra,
        },
        stdio: 'pipe',
      });
      return 'OK';
    } catch (e) {
      return String(e.stderr);
    }
  };

  test('refuses the console OTP provider, missing OTP secret and no OTP provider at all', () => {
    expect(run({ OTP_EMAIL_PROVIDER: 'console', OTP_HMAC_SECRET: 'c'.repeat(40) })).toMatch(/not allowed in production/);
    expect(run({})).toMatch(/at least one OTP provider/i);
    expect(run({ OTP_EMAIL_PROVIDER: 'smtp', SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'a@b.co' })).toMatch(/OTP_HMAC_SECRET/);
    expect(run({ OTP_EMAIL_PROVIDER: 'smtp', SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'a@b.co', OTP_HMAC_SECRET: 'a'.repeat(40) })).toMatch(/OTP_HMAC_SECRET/); // same as a JWT secret
    expect(run({ OTP_EMAIL_PROVIDER: 'smtp', SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'a@b.co', OTP_HMAC_SECRET: 'c'.repeat(40) })).toBe('OK');
  });

  test('providers must be fully configured', () => {
    expect(run({ OTP_EMAIL_PROVIDER: 'smtp', OTP_HMAC_SECRET: 'c'.repeat(40) })).toMatch(/SMTP_HOST/);
    expect(run({ OTP_SMS_PROVIDER: 'twilio', OTP_HMAC_SECRET: 'c'.repeat(40) })).toMatch(/TWILIO/);
    expect(run({ OTP_SMS_PROVIDER: 'msg91', OTP_HMAC_SECRET: 'c'.repeat(40) })).toMatch(/MSG91/);
  });
});

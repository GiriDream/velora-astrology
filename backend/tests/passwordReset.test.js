/**
 * passwordReset.test.js: "Forgot password" by one-time code (sent only to a VERIFIED email/mobile).
 * In-memory fakes replace the models, so no MongoDB is needed.
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.OTP_EMAIL_PROVIDER = 'console';
process.env.OTP_SMS_PROVIDER = 'console';

jest.mock('../src/models/User', () => {
  const store = new Map();
  let seq = 1;
  const newId = () => (seq++).toString(16).padStart(24, '0');
  const q = (v) => ({ select() { return this; }, lean() { return Promise.resolve(v ? { ...v } : v); }, then: (a, b) => Promise.resolve(v).then(a, b) });
  const makeDoc = (data) => ({
    emailVerified: false, phoneVerified: false, ...data,
    _id: newId(), tokenVersion: 0, failedLoginCount: 0, lockUntil: null, refreshTokens: [], createdAt: new Date(),
    async save() { store.set(this._id, this); return this; },
    toJSON() { const { passwordHash, refreshTokens, tokenVersion, failedLoginCount, lockUntil, save, toJSON, ...rest } = this; return rest; }, // eslint-disable-line
  });
  const matches = (u, f) => (f.email !== undefined && u.email === f.email) || (f.phone !== undefined && u.phone === f.phone) || (f._id !== undefined && String(u._id) === String(f._id));
  return {
    __store: store,
    create: jest.fn(async (data) => { const d = makeDoc(data); await d.save(); return d; }),
    findOne: jest.fn((f) => q([...store.values()].find((u) => matches(u, f)) || null)),
    findById: jest.fn((id) => q(store.get(String(id)) || null)),
    updateOne: jest.fn(async (f, u) => {
      const d = store.get(String(f._id));
      if (!d) return;
      if (u.$set) Object.assign(d, u.$set);
      if (u.$inc) Object.keys(u.$inc).forEach((k) => { d[k] = (d[k] || 0) + u.$inc[k]; });
    }),
    deleteOne: jest.fn(async (f) => { store.delete(String(f._id)); }),
  };
});

const makeCodeModel = () => {
  const store = new Map();
  let seq = 1;
  const key = (f) => `${f.userId}|${f.channel}`;
  const q = (v) => ({ select() { return this; }, then: (a, b) => Promise.resolve(v).then(a, b) });
  return {
    __store: store,
    findOne: jest.fn((f) => q(store.get(key(f)) || null)),
    findOneAndUpdate: jest.fn((f, u, opts = {}) => {
      let doc = store.get(key(f));
      if (!doc && opts.upsert) { doc = { _id: `c${seq++}`, userId: f.userId, channel: f.channel, attempts: 0 }; store.set(key(f), doc); }
      if (!doc) return q(null);
      if (u.$set) Object.assign(doc, u.$set);
      if (u.$inc) Object.keys(u.$inc).forEach((k) => { doc[k] = (doc[k] || 0) + u.$inc[k]; });
      return q(doc);
    }),
    updateOne: jest.fn(async (f, u) => {
      let d = null;
      if (f._id !== undefined) {
        for (const v of store.values()) { if (v._id === f._id) { d = v; break; } }
      } else {
        d = store.get(key(f));
      }
      if (d && u.$set) Object.assign(d, u.$set);
    }),
    deleteOne: jest.fn(async (f) => { for (const [k, v] of store) if (v._id === f._id) store.delete(k); }),
    deleteMany: jest.fn(async (f) => { for (const [k, v] of store) if (String(v.userId) === String(f.userId) && (!f.channel || v.channel === f.channel)) store.delete(k); }),
  };
};
jest.mock('../src/models/Otp', () => makeCodeModel());
jest.mock('../src/models/PasswordReset', () => makeCodeModel());
jest.mock('../src/models/KundliProfile', () => ({ deleteMany: jest.fn(), findOne: jest.fn(), find: jest.fn(), exists: jest.fn() }));
jest.mock('../src/models/PredictionTimeline', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/AccuracyFeedback', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/ChatHistory', () => ({ deleteMany: jest.fn() }));

const app = require('../src/app');
const env = require('../src/config/env');
const User = require('../src/models/User');
const Otp = require('../src/models/Otp');
const PasswordReset = require('../src/models/PasswordReset');
const KundliProfile = require('../src/models/KundliProfile');
const { outbox } = require('../src/services/otpProviders');

const OLD_PW = 'Correct-Horse-9Battery';
const NEW_PW = 'Fresh-Purple-Mango-42';
let n = 0;
const uniqueEmail = () => `reset${Date.now()}${n++}@example.com`;
const uniquePhone = () => `+9198765${String(30000 + n++).slice(-5)}`;
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
async function waitForOutbox(count = 1) {
  for (let i = 0; i < 200 && outbox.length < count; i += 1) await sleep(10); // eslint-disable-line no-await-in-loop
}

async function makeAccount({ emailVerified = false, phoneVerified = false } = {}) {
  const email = uniqueEmail();
  const phone = uniquePhone();
  const res = await request(app).post('/api/auth/register').send({ name: 'Reset User', email, phone, password: OLD_PW });
  const userId = jwt.decode(res.body.accessToken).sub;
  const doc = User.__store.get(userId);
  doc.emailVerified = emailVerified;
  doc.phoneVerified = phoneVerified;
  return { email, phone, userId, doc, res };
}
const forgot = (identifier) => request(app).post('/api/auth/password/forgot').send({ identifier });
const reset = (identifier, code, newPassword = NEW_PW) => request(app).post('/api/auth/password/reset').send({ identifier, code, newPassword });
const resetRecord = (userId, channel) => PasswordReset.__store.get(`${userId}|${channel}`);

beforeEach(() => { outbox.length = 0; KundliProfile.exists.mockReset(); KundliProfile.exists.mockResolvedValue(false); });

describe('Requesting a reset code', () => {
  test('answers identically for existing and unknown accounts (no account enumeration)', async () => {
    const a = await makeAccount({ emailVerified: true });
    const known = await forgot(a.email);
    const unknown = await forgot('nobody-here@example.com');
    const junk = await forgot('+123456');
    expect(known.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(junk.body).toEqual(known.body);
    expect(known.body.message).toMatch(/If an account matches/);
    await waitForOutbox(1);
    expect(outbox).toHaveLength(1); // only the real account got a code
  });

  test('sends to the verified email, as a reset code, and stores only a hash', async () => {
    const a = await makeAccount({ emailVerified: true });
    await forgot(a.email);
    await waitForOutbox(1);
    expect(outbox[0]).toMatchObject({ kind: 'email', to: a.email, purpose: 'reset' });
    expect(outbox[0].code).toMatch(/^\d{6}$/);
    const rec = resetRecord(a.userId, 'email');
    expect(rec.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(rec)).not.toContain(outbox[0].code);
    expect(Otp.__store.size).toBe(0); // never mixed with verification codes
  });

  test('sends OTP exclusively to verified email (never via SMS/mobile)', async () => {
    // mobile number typed -> ignored; no SMS sent
    const m = await makeAccount({ phoneVerified: true });
    await forgot(m.phone);
    await sleep(150);
    expect(outbox).toHaveLength(0);

    // email typed, but only phone is verified (email unverified) -> nothing sent
    await forgot(m.email);
    await sleep(150);
    expect(outbox).toHaveLength(0);

    // verified email -> sends OTP via email even if SMS provider is disabled
    const saved = env.OTP_SMS_PROVIDER;
    env.OTP_SMS_PROVIDER = 'none';
    try {
      const a = await makeAccount({ emailVerified: true, phoneVerified: true });
      await forgot(a.email);
      await waitForOutbox(1);
      expect(outbox[0]).toMatchObject({ kind: 'email', to: a.email, purpose: 'reset' });
    } finally {
      env.OTP_SMS_PROVIDER = saved;
    }

    // nothing verified at all -> nothing is sent anywhere
    outbox.length = 0;
    const none = await makeAccount();
    await forgot(none.email);
    await forgot(none.phone);
    await sleep(150);
    expect(outbox).toHaveLength(0);
  });

  test('resend cooldown is silent (same answer) and sends no second code', async () => {
    const a = await makeAccount({ emailVerified: true });
    await forgot(a.email);
    await waitForOutbox(1);
    const again = await forgot(a.email);
    expect(again.status).toBe(200);
    await sleep(150);
    expect(outbox).toHaveLength(1);
  });

  test('the endpoint is rate limited per IP', async () => {
    process.env.RATE_LIMIT_TEST = '1';
    try {
      const codes = [];
      for (let i = 0; i < 10; i += 1) codes.push((await forgot(`nobody${i}@example.com`)).status); // eslint-disable-line no-await-in-loop
      expect(codes.slice(0, 8).every((c) => c === 200)).toBe(true);
      expect(codes.slice(8).every((c) => c === 429)).toBe(true);
    } finally {
      delete process.env.RATE_LIMIT_TEST;
    }
  });
});

describe('Resetting with the code', () => {
  test('sets the new password, revokes every session, clears lockouts and the code is single use', async () => {
    const a = await makeAccount({ emailVerified: true });
    const login = await request(app).post('/api/auth/login').send({ email: a.email, password: OLD_PW });
    expect(login.status).toBe(200);
    const oldAccess = login.body.accessToken;
    const oldCookie = login.headers['set-cookie'].find((c) => c.startsWith('velora_rt=')).split(';')[0];
    a.doc.failedLoginCount = 3;
    a.doc.lockUntil = new Date(Date.now() + 600_000);

    await forgot(a.email);
    await waitForOutbox(1);
    const code = outbox[0].code;
    const done = await reset(a.email, code);
    expect(done.status).toBe(200);
    expect(done.body.message).toMatch(/changed/i);
    expect(JSON.stringify(done.body)).not.toMatch(/accessToken|refresh/i); // does not log the user in

    // new password works, old one does not
    expect((await request(app).post('/api/auth/login').send({ email: a.email, password: NEW_PW })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: a.email, password: OLD_PW })).status).toBe(401);
    // previous sessions are dead
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${oldAccess}`)).status).toBe(401);
    expect((await request(app).post('/api/auth/refresh').set({ 'X-Requested-With': 'velora-web', Cookie: oldCookie })).status).toBe(401);
    expect(a.doc.lockUntil).toBeNull();
    expect(resetRecord(a.userId, 'email')).toBeUndefined();
    // the code cannot be replayed
    expect((await reset(a.email, code, 'Another-Strong-Pass-77')).status).toBe(400);
  });

  test('supports two-step OTP verification (/password/verify-otp) followed by resetToken password reset', async () => {
    const a = await makeAccount({ emailVerified: true });
    await forgot(a.email);
    await waitForOutbox(1);
    const code = outbox[0].code;

    const ver = await request(app).post('/api/auth/password/verify-otp').send({ email: a.email, code });
    expect(ver.status).toBe(200);
    expect(ver.body.ok).toBe(true);
    expect(typeof ver.body.resetToken).toBe('string');

    const done = await request(app).post('/api/auth/password/reset').send({
      email: a.email,
      resetToken: ver.body.resetToken,
      newPassword: NEW_PW,
    });
    expect(done.status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email: a.email, password: NEW_PW })).status).toBe(200);
    // resetToken is single-use
    const replay = await request(app).post('/api/auth/password/reset').send({
      email: a.email,
      resetToken: ver.body.resetToken,
      newPassword: 'Another-Strong-Pass-77',
    });
    expect(replay.status).toBe(400);
  });

  test('a wrong code, an unknown account and an expired code all give the same generic error', async () => {
    const a = await makeAccount({ emailVerified: true });
    await forgot(a.email);
    await waitForOutbox(1);
    const code = outbox[0].code;
    const wrong = code === '000000' ? '000001' : '000000';
    const bad1 = await reset(a.email, wrong);
    const bad2 = await reset('ghost@example.com', wrong);
    expect(bad1.status).toBe(400);
    expect(bad1.body.code).toBe('INVALID_CODE');
    expect(bad2.body).toEqual(bad1.body);
    resetRecord(a.userId, 'email').expiresAt = new Date(Date.now() - 1000);
    expect((await reset(a.email, code)).body).toEqual(bad1.body);
  });

  test('too many wrong guesses lock the code, even the correct one', async () => {
    const a = await makeAccount({ emailVerified: true });
    await forgot(a.email);
    await waitForOutbox(1);
    const code = outbox[0].code;
    const wrong = code === '000000' ? '000001' : '000000';
    for (let i = 0; i < env.OTP_MAX_ATTEMPTS; i += 1) expect((await reset(a.email, wrong)).status).toBe(400); // eslint-disable-line no-await-in-loop
    const locked = await reset(a.email, code);
    expect(locked.status).toBe(429);
    expect(locked.body.code).toBe('TOO_MANY_ATTEMPTS');
    // the old password still works: nothing changed
    expect((await request(app).post('/api/auth/login').send({ email: a.email, password: OLD_PW })).status).toBe(200);
  });

  test('the new password must meet the password policy (and nothing is consumed)', async () => {
    const a = await makeAccount({ emailVerified: true });
    await forgot(a.email);
    await waitForOutbox(1);
    for (const weak of ['short1', 'password123', `${a.email.split('@')[0]}-1234`]) {
      const r = await reset(a.email, outbox[0].code, weak); // eslint-disable-line no-await-in-loop
      expect(r.status).toBe(400);
      expect(r.body.details.newPassword.length).toBeGreaterThan(0);
    }
    expect((await reset(a.email, outbox[0].code)).status).toBe(200); // the code was not burnt by the policy errors
  });

  test('codes are bound to their purpose: verification and reset codes are not interchangeable', async () => {
    const a = await makeAccount({ emailVerified: true });
    // a reset code cannot verify an email/mobile
    await forgot(a.email);
    await waitForOutbox(1);
    const resetCode = outbox[0].code;
    const auth = { Authorization: `Bearer ${jwt.sign({ sub: a.userId, tv: 0 }, env.JWT_ACCESS_SECRET, { issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE })}` };
    const asVerify = await request(app).post('/api/auth/otp/verify').set(auth).send({ channel: 'mobile', code: resetCode });
    expect(asVerify.status).toBe(400);

    // a verification code cannot reset a password
    outbox.length = 0;
    const b = await makeAccount();
    const authB = { Authorization: `Bearer ${b.res.body.accessToken}` };
    await request(app).post('/api/auth/otp/send').set(authB).send({ channel: 'email' });
    const verifyCode = outbox[0].code;
    b.doc.emailVerified = true; // pretend verified so a reset code could be requested
    expect((await reset(b.email, verifyCode)).status).toBe(400);
  });

  test('input is validated', async () => {
    expect((await request(app).post('/api/auth/password/reset').send({ identifier: 'a@b.co', code: '12', newPassword: NEW_PW })).status).toBe(400);
    expect((await request(app).post('/api/auth/password/reset').send({ identifier: 'a@b.co', code: '123456' })).status).toBe(400);
    expect((await request(app).post('/api/auth/password/forgot').send({})).status).toBe(400);
    expect((await request(app).post('/api/auth/password/forgot').send({ identifier: { $ne: null } })).status).toBe(400);
  });
});

describe('Cleanup', () => {
  test('deleting an account removes its reset records too', async () => {
    const a = await makeAccount({ emailVerified: true });
    PasswordReset.deleteMany.mockClear();
    const auth = { Authorization: `Bearer ${a.res.body.accessToken}` };
    const del = await request(app).delete('/api/auth/me').set(auth).send({ password: OLD_PW });
    expect(del.status).toBe(200);
    expect(PasswordReset.deleteMany).toHaveBeenCalled();
    expect(String(PasswordReset.deleteMany.mock.calls[0][0].userId)).toBe(a.userId);
  });
});

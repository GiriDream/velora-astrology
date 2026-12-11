/**
 * tests/admin.test.js — RBAC, user directory with mobile number & profile count,
 * user activity details, block/unblock enforcement, role updates, deletion, and
 * mandatory mobile number registration validation.
 */
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.OTP_EMAIL_PROVIDER = 'console';
process.env.OTP_SMS_PROVIDER = 'console';

jest.mock('../src/models/User', () => {
  const store = new Map();
  let seq = 1;
  const newId = () => (seq++).toString(16).padStart(24, '0');
  const q = (v) => ({
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean() { return Promise.resolve(Array.isArray(v) ? v.map((x) => ({ ...x })) : (v ? { ...v } : v)); },
    then: (a, b) => Promise.resolve(v).then(a, b),
  });
  const makeDoc = (data) => ({
    emailVerified: false,
    phoneVerified: false,
    role: 'user',
    isBlocked: false,
    blockedAt: null,
    blockedReason: '',
    lastLoginAt: null,
    ...data,
    _id: newId(),
    tokenVersion: 0,
    failedLoginCount: 0,
    lockUntil: null,
    refreshTokens: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    async save() { store.set(this._id, this); return this; },
    toJSON() {
      const { passwordHash, refreshTokens, tokenVersion, failedLoginCount, lockUntil, save, toJSON, ...rest } = this; // eslint-disable-line
      return rest;
    },
  });
  const matches = (u, f = {}) => {
    if (f._id !== undefined && String(u._id) !== String(f._id)) return false;
    if (f.email !== undefined) {
      if (f.email instanceof RegExp) { if (!f.email.test(u.email)) return false; }
      else if (u.email !== f.email) return false;
    }
    if (f.phone !== undefined) {
      if (f.phone instanceof RegExp) { if (!f.phone.test(u.phone || '')) return false; }
      else if (u.phone !== f.phone) return false;
    }
    if (f.role !== undefined && u.role !== f.role) return false;
    if (f.isBlocked === true && !u.isBlocked) return false;
    if (f.isBlocked && f.isBlocked.$ne === true && u.isBlocked) return false;
    if (f.emailVerified && f.emailVerified.$ne === true && u.emailVerified) return false;
    if (f.phoneVerified && f.phoneVerified.$ne === true && u.phoneVerified) return false;
    if (f.emailVerified === true && !u.emailVerified) return false;
    if (f.phoneVerified === true && !u.phoneVerified) return false;
    if (f.$and) return f.$and.every((sub) => matches(u, sub));
    if (f.$or) return f.$or.some((sub) => matches(u, sub));
    if (f.name instanceof RegExp && !f.name.test(u.name)) return false;
    return true;
  };
  return {
    __store: store,
    collection: { name: 'users' },
    create: jest.fn(async (data) => { const d = makeDoc(data); await d.save(); return d; }),
    findOne: jest.fn((f) => q([...store.values()].find((u) => matches(u, f)) || null)),
    findById: jest.fn((id) => q(store.get(String(id)) || null)),
    find: jest.fn((f) => q([...store.values()].filter((u) => matches(u, f)))),
    countDocuments: jest.fn(async (f = {}) => [...store.values()].filter((u) => matches(u, f)).length),
    updateOne: jest.fn(async (f, u) => {
      const d = store.get(String(f._id));
      if (!d) return;
      if (u.$set) Object.assign(d, u.$set);
      if (u.$inc) Object.keys(u.$inc).forEach((k) => { d[k] = (d[k] || 0) + u.$inc[k]; });
    }),
    findByIdAndUpdate: jest.fn((id, u) => {
      const d = store.get(String(id));
      if (!d) return q(null);
      if (u.$set) Object.assign(d, u.$set);
      if (u.$inc) Object.keys(u.$inc).forEach((k) => { d[k] = (d[k] || 0) + u.$inc[k]; });
      return q(d);
    }),
    deleteOne: jest.fn(async (f) => { store.delete(String(f._id)); }),
  };
});

jest.mock('../src/models/KundliProfile', () => ({
  collection: { name: 'kundliprofiles' },
  __rows: [],
  find: jest.fn(() => ({ select() { return this; }, sort() { return this; }, lean() { return Promise.resolve([]); }, then: (a, b) => Promise.resolve([]).then(a, b) })),
  countDocuments: jest.fn(async () => 4),
  aggregate: jest.fn(async () => []),
  deleteMany: jest.fn(),
  exists: jest.fn(async () => false),
}));
jest.mock('../src/models/PredictionTimeline', () => ({
  countDocuments: jest.fn(async () => 3),
  deleteMany: jest.fn(),
}));
jest.mock('../src/models/ChatHistory', () => ({
  find: jest.fn(() => ({ select() { return this; }, lean() { return Promise.resolve([]); }, then: (a, b) => Promise.resolve([]).then(a, b) })),
  countDocuments: jest.fn(async () => 2),
  aggregate: jest.fn(async () => []),
  deleteMany: jest.fn(),
}));
jest.mock('../src/models/AccuracyFeedback', () => ({
  find: jest.fn(() => ({ select() { return this; }, sort() { return this; }, lean() { return Promise.resolve([]); }, then: (a, b) => Promise.resolve([]).then(a, b) })),
  aggregate: jest.fn(async () => [{ _id: 'yes', count: 3 }, { _id: 'no', count: 1 }]),
  deleteMany: jest.fn(),
}));
jest.mock('../src/models/Otp', () => ({ deleteMany: jest.fn() }));
jest.mock('../src/models/PasswordReset', () => ({ deleteMany: jest.fn() }));

const app = require('../src/app');
const User = require('../src/models/User');
const KundliProfile = require('../src/models/KundliProfile');

const PW = 'Correct-Horse-9Battery';
let seq = 0;

async function signup({ name = 'User', role = 'user', verified = true } = {}) {
  seq += 1;
  const email = `admin_test_${Date.now()}_${seq}@gmail.com`;
  const phone = `+9198765${String(40000 + seq).slice(-5)}`;
  const res = await request(app).post('/api/auth/register').send({ name, email, phone, password: PW });
  const id = jwt.decode(res.body.accessToken).sub;
  const doc = User.__store.get(id);
  doc.emailVerified = verified;
  doc.role = role;
  return {
    id,
    email,
    phone,
    doc,
    token: res.body.accessToken,
    auth: { Authorization: `Bearer ${res.body.accessToken}` },
  };
}

describe('Mandatory mobile number in registration', () => {
  test('rejects registration when phone is missing or invalid', async () => {
    const missing = await request(app).post('/api/auth/register').send({
      name: 'No Phone',
      email: 'nophone@gmail.com',
      password: PW,
    });
    expect(missing.status).toBe(400);

    const invalid = await request(app).post('/api/auth/register').send({
      name: 'Bad Phone',
      email: 'badphone@gmail.com',
      phone: '12345',
      password: PW,
    });
    expect(invalid.status).toBe(400);
  });
});

describe('Admin Panel RBAC & Management APIs', () => {
  test('blocks unauthenticated and non-admin users with 401 / 403', async () => {
    expect((await request(app).get('/api/admin/stats')).status).toBe(401);
    const regular = await signup({ name: 'Regular User', role: 'user' });
    const denied = await request(app).get('/api/admin/stats').set(regular.auth);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('ADMIN_REQUIRED');
  });

  test('admin can fetch platform stats and search users including mobile numbers', async () => {
    const admin = await signup({ name: 'Admin Owner', role: 'admin' });
    const member = await signup({ name: 'Kavya Nair', role: 'user' });

    KundliProfile.aggregate.mockResolvedValueOnce([{ _id: member.id, count: 2 }]);

    const stats = await request(app).get('/api/admin/stats').set(admin.auth);
    expect(stats.status).toBe(200);
    expect(stats.body.users.total).toBeGreaterThanOrEqual(2);
    expect(stats.body.content.profiles).toBe(4);
    expect(stats.body.content.accuracyPercent).toBe(75);

    const list = await request(app)
      .get(`/api/admin/users?q=${encodeURIComponent(member.phone)}`)
      .set(admin.auth);
    expect(list.status).toBe(200);
    expect(list.body.users).toHaveLength(1);
    expect(list.body.users[0]).toMatchObject({
      name: 'Kavya Nair',
      email: member.email,
      phone: member.phone,
      profileCount: 2,
      isBlocked: false,
    });
  });

  test('admin can view user details, block/unblock, change role, and delete user', async () => {
    const admin = await signup({ name: 'Admin Two', role: 'admin' });
    const target = await signup({ name: 'Target User', role: 'user' });

    const detail = await request(app).get(`/api/admin/users/${target.id}`).set(admin.auth);
    expect(detail.status).toBe(200);
    expect(detail.body.user.phone).toBe(target.phone);

    // Self-block prevented
    const selfBlock = await request(app)
      .patch(`/api/admin/users/${admin.id}/status`)
      .set(admin.auth)
      .send({ isBlocked: true });
    expect(selfBlock.status).toBe(400);

    // Block target -> active token & login immediately rejected with 403 ACCOUNT_BLOCKED
    const blocked = await request(app)
      .patch(`/api/admin/users/${target.id}/status`)
      .set(admin.auth)
      .send({ isBlocked: true, reason: 'Abuse check' });
    expect(blocked.status).toBe(200);
    expect(blocked.body.user.isBlocked).toBe(true);

    const targetApiCall = await request(app).get('/api/auth/me').set(target.auth);
    expect([401, 403]).toContain(targetApiCall.status);

    const blockedLogin = await request(app).post('/api/auth/login').send({ email: target.email, password: PW });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.code).toBe('ACCOUNT_BLOCKED');

    // Unblock target
    const unblocked = await request(app)
      .patch(`/api/admin/users/${target.id}/status`)
      .set(admin.auth)
      .send({ isBlocked: false });
    expect(unblocked.status).toBe(200);
    expect(unblocked.body.user.isBlocked).toBe(false);

    // Promote to admin
    const promoted = await request(app)
      .patch(`/api/admin/users/${target.id}/role`)
      .set(admin.auth)
      .send({ role: 'admin' });
    expect(promoted.status).toBe(200);
    expect(promoted.body.user.role).toBe('admin');

    // Delete user
    const del = await request(app).delete(`/api/admin/users/${target.id}`).set(admin.auth);
    expect(del.status).toBe(200);
    expect(User.__store.has(target.id)).toBe(false);
  });

  test('all admin queries stay intact under mongoose sanitizeFilter=true', async () => {
    const sanitizeFilter = require('mongoose/lib/helpers/query/sanitizeFilter'); // eslint-disable-line global-require
    const admin = await signup({ name: 'Sanitize Admin', role: 'admin' });
    User.countDocuments.mockClear();
    User.find.mockClear();

    const stats = await request(app).get('/api/admin/stats').set(admin.auth);
    expect(stats.status).toBe(200);
    expect(User.countDocuments).toHaveBeenCalled();
    for (const [filterArg] of User.countDocuments.mock.calls) {
      const copy = sanitizeFilter({ ...filterArg });
      if (copy.createdAt) {
        expect(copy.createdAt.$gte).toBeInstanceOf(Date);
        expect(copy.createdAt.$eq).toBeUndefined();
      }
    }

    const active = await request(app).get('/api/admin/users?status=active').set(admin.auth);
    expect(active.status).toBe(200);
    const [activeFilter] = User.find.mock.calls.at(-1);
    const sanitizedActive = sanitizeFilter({ ...activeFilter });
    expect(sanitizedActive.isBlocked.$ne).toBe(true);
    expect(sanitizedActive.isBlocked.$eq).toBeUndefined();

    const unverified = await request(app).get('/api/admin/users?status=unverified').set(admin.auth);
    expect(unverified.status).toBe(200);
    const [unverifiedFilter] = User.find.mock.calls.at(-1);
    const sanitizedUnverified = sanitizeFilter({ ...unverifiedFilter });
    expect(sanitizedUnverified.emailVerified.$ne).toBe(true);
    expect(sanitizedUnverified.emailVerified.$eq).toBeUndefined();
  });
});
